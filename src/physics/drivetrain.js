import { getGroundHeight, getGroundSlope, getWheelObstacleInfo, DRIVEWAY } from '../world/terrain.js';

// Gear ratios for a realistic Brazilian 1.0/1.4 manual hatchback
export const GEAR_RATIOS = {
  R: -3.55,
  N: 0,
  '1': 3.65,
  '2': 2.05,
  '3': 1.38,
  '4': 1.02,
  '5': 0.80,
};

const FINAL_DRIVE = 4.15;
const WHEEL_RADIUS = 0.31; // meters
const CAR_MASS = 1080;     // kg
const WHEELBASE = 2.52;    // meters
const GRAVITY = 9.81;

const IDLE_RPM = 850;
const STALL_RPM = 460;
const MAX_RPM = 6500;

export class CarPhysics {
  constructor() {
    this.reset(10.8, 0, -Math.PI / 2);
  }

  reset(x, z, yaw = 0) {
    this.x = x;
    this.z = z;
    this.y = getGroundHeight(x, z);
    this.yaw = yaw; // 0 faces -Z; -Math.PI/2 faces +X; +Math.PI/2 faces -X
    this.pitch = 0;
    this.roll = 0;

    this.speed = 0;          // m/s signed along car forward axis
    this.steerAngle = 0;     // radians
    this.wheelSpin = 0;      // radians

    // Engine & Drivetrain
    this.engineState = 'RUNNING'; // 'RUNNING' | 'STALLED' | 'STARTING'
    this.startTimer = 0;
    this.rpm = IDLE_RPM;
    this.gear = 'N';

    // Pedals (0..1)
    this.clutch = 0;         // 0 = released (engaged), 1 = fully pressed (disengaged)
    this.clutchTarget = null; // When non-null, holds clutch at exact analog % (Scroll / Q-E)
    this.gas = 0;
    this.brake = 0;
    this.handbrake = false;

    // Telemetry & feedback flags
    this.inBiteZone = false;
    this.biteAmount = 0;     // 0..1 how strongly clutch is transmitting torque
    this.isShuddering = false;
    this.onCurb = false;
    this.onLombada = false;
    this.curbHitEvent = false;
    this.stallEvent = false;
    this.stallReason = '';
    this.slopePercent = 0;
    this.lombadaMaxSpeed = 0;
    this.stallsCount = 0;
    this.grindsCount = 0;
    this.wasOnCurb = false;
  }

  /**
   * Engine torque curve (Nm) as a function of RPM.
   */
  getEngineTorque(rpm, throttle) {
    if (this.engineState !== 'RUNNING') return 0;
    // Realistic 1.4 hatchback torque curve: strong low-end response + ECU idle anti-stall creep
    const norm = Math.max(0, Math.min(1, (rpm - 500) / 5500));
    const maxTorque = 115 + 55 * Math.sin(norm * Math.PI * 0.85);
    // Modern ECU idle air valve adds anti-stall creep torque around idle (allows smooth flat meia-embreagem!)
    const idleAssist = rpm < IDLE_RPM + 220 ? Math.min(48, (IDLE_RPM + 220 - rpm) * 0.16) : 0;
    const engineBrake = (1 - throttle) * (rpm > IDLE_RPM + 100 ? (rpm - IDLE_RPM - 100) * 0.012 : 0);
    return maxTorque * Math.pow(throttle, 0.85) + idleAssist - engineBrake;
  }

  /**
   * Computes clutch engagement factor (0 = fully disengaged, 1 = fully locked)
   * with a tactile bite zone between pedal 0.32 and 0.72.
   */
  getClutchEngagement() {
    // clutch pedal: 1.0 = floor (disengaged), 0.0 = top (engaged)
    if (this.clutch >= 0.72) return 0;
    if (this.clutch <= 0.30) return 1;
    // Smooth S-curve across the bite zone (0.30 .. 0.72)
    const t = (0.72 - this.clutch) / (0.72 - 0.30);
    return t * t * (3 - 2 * t);
  }

  tryStartEngine() {
    if (this.engineState === 'RUNNING') return true;
    // Real car rule: must be in Neutral OR clutch pressed > 70%
    if (this.gear !== 'N' && this.clutch < 0.7) {
      return false;
    }
    this.engineState = 'STARTING';
    this.startTimer = 0.55;
    return true;
  }

  adjustClutchAnalog(delta) {
    const base = this.clutchTarget !== null ? this.clutchTarget : this.clutch;
    const next = Math.max(0, Math.min(1, base + delta));
    this.clutchTarget = next <= 0.01 ? null : next;
  }

  step(dt, inputs) {
    const safeDt = Math.min(dt, 0.05);
    this.curbHitEvent = false;
    this.stallEvent = false;

    // 1. Progressive & Analog Clutch Modulation:
    // Priority: Gamepad analog trigger > Shift (floor) > C (bite hold) > Q/E fine step > Scroll hold > smooth release
    if (inputs.gamepadClutch !== null && inputs.gamepadClutch > 0.02) {
      this.clutchTarget = null;
      this.clutch = inputs.gamepadClutch;
    } else if (inputs.clutchDown) {
      // Shift floors the clutch quickly; clears manual hold so releasing Shift releases naturally
      // unless the user is holding C (bite-point catch)
      this.clutchTarget = null;
      this.clutch = Math.min(1, this.clutch + safeDt * 4.5);
    } else if (inputs.clutchBiteHold) {
      // Holding C smoothly catches and holds the pedal right in the sweet spot (48% = meia-embreagem!)
      this.clutchTarget = null;
      const biteSweetSpot = 0.48;
      this.clutch += (biteSweetSpot - this.clutch) * Math.min(1, safeDt * 7.0);
    } else if (inputs.clutchStepDown || inputs.clutchStepUp) {
      // Q (press slowly) / E (release slowly) acts like an analog slider that stays where you leave it!
      const dir = (inputs.clutchStepDown ? 1 : 0) - (inputs.clutchStepUp ? 1 : 0);
      const base = this.clutchTarget !== null ? this.clutchTarget : this.clutch;
      const next = Math.max(0, Math.min(1, base + dir * safeDt * 0.65));
      this.clutchTarget = next <= 0.01 ? null : next;
      this.clutch = next;
    } else if (this.clutchTarget !== null) {
      // Scroll-wheel or Q/E locked position: hold steady like your left foot!
      this.clutch += (this.clutchTarget - this.clutch) * Math.min(1, safeDt * 16);
    } else {
      // Normal release after letting go of Shift: slows gently through the bite zone (0.30..0.72)
      const inBite = this.clutch > 0.28 && this.clutch < 0.74;
      const releaseRate = inBite ? 0.55 : 1.75;
      this.clutch = Math.max(0, this.clutch - safeDt * releaseRate);
    }

    // Gas pedal (gamepad analog or progressive keyboard)
    if (inputs.gamepadGas !== null && inputs.gamepadGas > 0.02) {
      this.gas = inputs.gamepadGas;
    } else if (inputs.gasDown) {
      this.gas = Math.min(1, this.gas + safeDt * 2.4);
    } else {
      this.gas = Math.max(0, this.gas - safeDt * 4.2);
    }

    // Brake pedal (gamepad analog or progressive keyboard)
    if (inputs.gamepadBrake !== null && inputs.gamepadBrake > 0.02) {
      this.brake = inputs.gamepadBrake;
    } else if (inputs.brakeDown) {
      this.brake = Math.min(1, this.brake + safeDt * 3.2);
    } else {
      this.brake = Math.max(0, this.brake - safeDt * 5.0);
    }

    // Steering (gamepad analog or smooth keyboard with self-centering)
    const maxSteer = 0.55; // ~31.5 deg
    if (inputs.gamepadSteer !== null && Math.abs(inputs.gamepadSteer) > 0.06) {
      this.steerAngle = -inputs.gamepadSteer * maxSteer;
    } else {
      const steerTarget = (inputs.steerLeft ? 1 : 0) - (inputs.steerRight ? 1 : 0);
      if (steerTarget !== 0) {
        this.steerAngle += steerTarget * safeDt * 2.0;
        this.steerAngle = Math.max(-maxSteer, Math.min(maxSteer, this.steerAngle));
      } else {
        const centerRate = 1.8 + Math.abs(this.speed) * 0.35;
        if (Math.abs(this.steerAngle) < centerRate * safeDt) {
          this.steerAngle = 0;
        } else {
          this.steerAngle -= Math.sign(this.steerAngle) * centerRate * safeDt;
        }
      }
    }

    // Starter motor cranking
    if (this.engineState === 'STARTING') {
      this.startTimer -= safeDt;
      this.rpm = 350 + Math.random() * 120;
      if (this.startTimer <= 0) {
        this.engineState = 'RUNNING';
        this.rpm = IDLE_RPM + 350;
      }
    }

    // 2. Forward & Right unit vectors (yaw = 0 faces -Z)
    const fwdX = -Math.sin(this.yaw);
    const fwdZ = -Math.cos(this.yaw);
    const rightX = Math.cos(this.yaw);
    const rightZ = -Math.sin(this.yaw);

    // 3. Evaluate all 4 wheels against terrain & curb/lombada
    const halfL = WHEELBASE * 0.5;
    const halfW = 0.78;
    const wheelOffsets = [
      { f: halfL, r: -halfW },  // FL
      { f: halfL, r: halfW },   // FR
      { f: -halfL, r: -halfW }, // RL
      { f: -halfL, r: halfW },  // RR
    ];

    let totalCurbResistance = 0;
    let anyCurb = false;
    let anyLombada = false;
    const wheelHeights = [];

    for (const w of wheelOffsets) {
      const wx = this.x + fwdX * w.f + rightX * w.r;
      const wz = this.z + fwdZ * w.f + rightZ * w.r;
      wheelHeights.push(getGroundHeight(wx, wz));
      const obs = getWheelObstacleInfo(wx, wz);
      if (obs.onCurb) {
        anyCurb = true;
        totalCurbResistance += obs.curbResistance;
      }
      if (obs.onLombada) {
        anyLombada = true;
      }
    }

    this.onCurb = anyCurb;
    this.onLombada = anyLombada;
    if (anyCurb && !this.wasOnCurb && Math.abs(this.speed) > 0.25) {
      this.curbHitEvent = true;
    }
    this.wasOnCurb = anyCurb;

    if (anyLombada) {
      const kmh = Math.abs(this.speed) * 3.6;
      if (kmh > this.lombadaMaxSpeed) this.lombadaMaxSpeed = kmh;
    }

    // Pitch & roll from wheel heights
    const frontY = (wheelHeights[0] + wheelHeights[1]) * 0.5;
    const rearY = (wheelHeights[2] + wheelHeights[3]) * 0.5;
    const leftY = (wheelHeights[0] + wheelHeights[2]) * 0.5;
    const rightY = (wheelHeights[1] + wheelHeights[3]) * 0.5;
    const targetPitch = Math.atan2(frontY - rearY, WHEELBASE);
    const targetRoll = Math.atan2(leftY - rightY, halfW * 2);
    this.pitch += (targetPitch - this.pitch) * Math.min(1, safeDt * 12);
    this.roll += (targetRoll - this.roll) * Math.min(1, safeDt * 12);

    // 4. Gravity along car's forward axis
    const slope = getGroundSlope(this.x, this.z);
    const forwardSlope = slope.dx * fwdX + slope.dz * fwdZ; // positive = uphill ahead
    this.slopePercent = Math.round(forwardSlope * 100);
    const gravityForce = -CAR_MASS * GRAVITY * Math.sin(Math.atan(forwardSlope));

    // 5. Clutch & Drivetrain coupling
    const engagement = this.getClutchEngagement();
    this.biteAmount = engagement;
    this.inBiteZone = this.clutch > 0.30 && this.clutch < 0.72;

    const gearRatio = GEAR_RATIOS[this.gear] || 0;
    const totalRatio = gearRatio * FINAL_DRIVE;
    const isInGear = gearRatio !== 0;

    // Wheel RPM reflected through the gearbox
    const wheelRpm = (this.speed / (2 * Math.PI * WHEEL_RADIUS)) * 60;
    const targetEngineRpmFromWheels = wheelRpm * totalRatio;

    let driveForce = 0;

    if (this.engineState === 'RUNNING') {
      const engineTorque = this.getEngineTorque(this.rpm, this.gas);

      if (!isInGear || engagement < 0.01) {
        // Free-revving engine (Neutral or clutch floored)
        const freeTarget = IDLE_RPM + this.gas * (MAX_RPM - IDLE_RPM);
        const revRate = this.gas > 0.05 ? 6.5 : 3.2;
        this.rpm += (freeTarget - this.rpm) * Math.min(1, safeDt * revRate);
      } else {
        // Clutch is transmitting torque between engine and wheels!
        const rpmDiff = this.rpm - targetEngineRpmFromWheels;
        // Progressive clutch torque capacity: smooth controllable creep in bite zone, firm lockup when released
        const maxClutchTorque = 175 * engagement;
        const clutchTorque = Math.max(-maxClutchTorque, Math.min(maxClutchTorque, rpmDiff * 0.14 * engagement));

        // Force delivered to the road by the tires
        const wheelTorque = clutchTorque * totalRatio * 0.90;
        driveForce = wheelTorque / WHEEL_RADIUS;

        // Engine RPM response: engine torque pushes RPM up, clutch load pulls RPM toward wheel speed
        const netEngineTorque = engineTorque - clutchTorque;
        const engineInertia = 0.24; // kg*m^2
        const rpmAccel = (netEngineTorque / engineInertia) * (60 / (2 * Math.PI)) * 0.12;
        this.rpm += rpmAccel * safeDt;

        // Blend tightly toward wheel RPM when clutch is fully engaged (> 0.85)
        if (engagement > 0.85) {
          this.rpm += (targetEngineRpmFromWheels - this.rpm) * Math.min(1, safeDt * 7.5 * engagement);
        }

        // Prevent revving above limiter
        this.rpm = Math.min(MAX_RPM, this.rpm);
      }

      // Check for engine lugging / shudder & stall!
      this.isShuddering = isInGear && engagement > 0.25 && this.rpm < 720 && this.rpm >= STALL_RPM;

      if (isInGear && engagement > 0.35 && this.rpm < STALL_RPM) {
        // Engine stalled!
        this.engineState = 'STALLED';
        this.rpm = 0;
        this.stallEvent = true;
        this.stallsCount++;
        if (anyCurb) {
          this.stallReason = 'O pneu enroscou na guia e faltou embreagem/acelerador!';
        } else if (Math.abs(this.speed) < 0.3 && this.gas < 0.08) {
          this.stallReason = 'Soltou a embreagem rápido demais sem achar o ponto!';
        } else {
          this.stallReason = 'O carro morreu! Pise na embreagem antes de parar totalmente.';
        }
      }

      // Keep idle stable when not stalled
      if (this.engineState === 'RUNNING' && (!isInGear || engagement < 0.2)) {
        this.rpm = Math.max(IDLE_RPM - 30, this.rpm);
      }
    } else if (this.engineState === 'STALLED') {
      this.rpm = Math.max(0, this.rpm - safeDt * 2000);
      // Stalled engine in gear acts as strong engine braking
      if (isInGear && engagement > 0.2) {
        driveForce = -Math.sign(this.speed) * 2800 * engagement;
      }
    }

    // 6. Resistances: Rolling resistance, Aerodynamic drag, Curb snag, Brakes, Handbrake
    const rollingRes = 180;
    const aeroDrag = 0.45 * this.speed * Math.abs(this.speed);
    const brakeForce = this.brake * 8200 + (this.handbrake ? 6500 : 0);

    // Total longitudinal force before friction clamping
    let netForce = driveForce + gravityForce - aeroDrag;

    // Opposing resistance (rolling + curb snag + brakes)
    const totalResist = rollingRes + totalCurbResistance + brakeForce;

    if (Math.abs(this.speed) < 0.06) {
      // Static friction check: car only starts moving if netForce overcomes static resistance
      if (Math.abs(netForce) <= totalResist) {
        this.speed = 0;
      } else {
        const effectiveForce = netForce - Math.sign(netForce) * totalResist;
        this.speed += (effectiveForce / CAR_MASS) * safeDt;
      }
    } else {
      const resistDir = Math.sign(this.speed);
      const prevSign = Math.sign(this.speed);
      const accel = (netForce - resistDir * totalResist) / CAR_MASS;
      this.speed += accel * safeDt;
      // Prevent brake/friction from reversing the car's direction
      if (Math.sign(this.speed) !== prevSign && Math.abs(driveForce + gravityForce) < totalResist) {
        this.speed = 0;
      }
    }

    // Clamp max reverse/forward speed
    this.speed = Math.max(-10, Math.min(28, this.speed));

    // 7. Integrate bicycle kinematics (position & yaw)
    if (Math.abs(this.speed) > 0.001) {
      const angularVel = (this.speed / WHEELBASE) * Math.tan(this.steerAngle);
      this.yaw += angularVel * safeDt;

      const newFwdX = -Math.sin(this.yaw);
      const newFwdZ = -Math.cos(this.yaw);
      this.x += newFwdX * this.speed * safeDt;
      this.z += newFwdZ * this.speed * safeDt;

      // Wheel visual spin
      this.wheelSpin += (this.speed / WHEEL_RADIUS) * safeDt;
    }

    // Keep car inside world bounds (gentle curb/wall containment)
    const maxRightX = (this.z >= DRIVEWAY.zMin - 0.8 && this.z <= DRIVEWAY.zMax + 0.8) ? 13.5 : 5.6;
    const minLeftX = -5.6;
    if (this.x > maxRightX) {
      this.x = maxRightX;
      this.speed *= 0.3;
    } else if (this.x < minLeftX) {
      this.x = minLeftX;
      this.speed *= 0.3;
    }
    if (this.z > 12) {
      this.z = 12;
      this.speed *= 0.3;
    } else if (this.z < -372) {
      this.z = -372;
      this.speed *= 0.3;
    }

    // Update ground height smoothly
    const targetY = (frontY + rearY) * 0.5;
    this.y += (targetY - this.y) * Math.min(1, safeDt * 18);
  }

  getSpeedKmh() {
    return Math.abs(this.speed) * 3.6;
  }
}
