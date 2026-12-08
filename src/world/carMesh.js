import * as THREE from 'three';

/**
 * Builds a detailed procedural 3D manual hatchback car with:
 * - Clearcoat metallic body paint (MeshPhysicalMaterial)
 * - 4 animated wheels (front steering pivots + spin)
 * - Working brake lights & white reverse lights
 * - Interior cockpit with rotating steering wheel & live 3D gear stick!
 */
export function createCarMesh() {
  const root = new THREE.Group();

  // Chassis group (pitches/rolls/shudders slightly with engine & terrain)
  const chassis = new THREE.Group();
  root.add(chassis);

  // Materials
  const paintMat = new THREE.MeshPhysicalMaterial({
    color: 0xd93829, // Vibrant Brazilian red hatchback
    metalness: 0.35,
    roughness: 0.25,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
  });

  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x1e222a,
    roughness: 0.75,
    metalness: 0.1,
  });

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x1a2838,
    roughness: 0.08,
    metalness: 0.1,
    transparent: true,
    opacity: 0.45,
    side: THREE.DoubleSide,
  });

  const interiorMat = new THREE.MeshStandardMaterial({
    color: 0x262a33,
    roughness: 0.85,
  });

  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    metalness: 0.85,
    roughness: 0.2,
  });

  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfff8dc,
    emissive: 0xfff3b0,
    emissiveIntensity: 1.5,
  });

  const brakeLightMat = new THREE.MeshStandardMaterial({
    color: 0x881111,
    emissive: 0xff1111,
    emissiveIntensity: 0.25,
  });

  const reverseLightMat = new THREE.MeshStandardMaterial({
    color: 0xcccccc,
    emissive: 0xffffff,
    emissiveIntensity: 0.0,
  });

  // Lower body (car faces -Z!)
  const lowerBody = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.56, 3.85), paintMat);
  lowerBody.position.set(0, 0.58, 0);
  lowerBody.castShadow = true;
  lowerBody.receiveShadow = true;
  chassis.add(lowerBody);

  // Hood slope front (-Z)
  const hood = new THREE.Mesh(new THREE.BoxGeometry(1.70, 0.18, 1.05), paintMat);
  hood.position.set(0, 0.86, -1.28);
  hood.rotation.x = 0.09;
  hood.castShadow = true;
  chassis.add(hood);

  // Front & rear bumpers
  const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(1.80, 0.28, 0.22), trimMat);
  frontBumper.position.set(0, 0.40, -1.92);
  frontBumper.castShadow = true;
  chassis.add(frontBumper);

  const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(1.80, 0.30, 0.22), trimMat);
  rearBumper.position.set(0, 0.42, 1.92);
  rearBumper.castShadow = true;
  chassis.add(rearBumper);

  // Cabin pillars & roof (hollowed so cockpit camera sees cleanly through windshield!)
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.10, 1.85), paintMat);
  roof.position.set(0, 1.44, 0.22);
  roof.castShadow = true;
  chassis.add(roof);

  // A-pillars, B-pillars, C-pillars
  const pillarGeoA = new THREE.BoxGeometry(0.08, 0.62, 0.09);
  for (const side of [-1, 1]) {
    const aPillar = new THREE.Mesh(pillarGeoA, paintMat);
    aPillar.position.set(side * 0.74, 1.15, -0.78);
    aPillar.rotation.x = 0.42;
    chassis.add(aPillar);

    const bPillar = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.58, 0.10), trimMat);
    bPillar.position.set(side * 0.75, 1.15, 0.18);
    chassis.add(bPillar);

    const cPillar = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.58, 0.22), paintMat);
    cPillar.position.set(side * 0.73, 1.14, 1.15);
    cPillar.rotation.x = -0.22;
    chassis.add(cPillar);

    // Side mirrors
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.11, 0.12), paintMat);
    mirror.position.set(side * 0.94, 0.98, -0.68);
    chassis.add(mirror);
  }

  // Windshield & rear glass (subtle tint so cockpit view is clear)
  const windshield = new THREE.Mesh(new THREE.PlaneGeometry(1.44, 0.66), glassMat);
  windshield.position.set(0, 1.16, -0.78);
  windshield.rotation.x = -Math.PI * 0.36;
  chassis.add(windshield);

  const rearGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.42, 0.56), glassMat);
  rearGlass.position.set(0, 1.16, 1.24);
  rearGlass.rotation.x = Math.PI * 0.12;
  chassis.add(rearGlass);

  // Headlights (-Z front)
  for (const side of [-1, 1]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.08), headlightMat);
    hl.position.set(side * 0.60, 0.68, -1.93);
    chassis.add(hl);

    // Brake lights (+Z rear)
    const bl = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.15, 0.08), brakeLightMat);
    bl.position.set(side * 0.62, 0.70, 1.93);
    chassis.add(bl);

    // Reverse lights (+Z rear inner)
    const rl = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.11, 0.08), reverseLightMat);
    rl.position.set(side * 0.34, 0.68, 1.93);
    chassis.add(rl);
  }

  // License plate
  const plate = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 0.13, 0.03),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 })
  );
  plate.position.set(0, 0.46, 2.02);
  chassis.add(plate);

  // === INTERIOR COCKPIT (visible in 1st-person camera) ===
  const dash = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.24, 0.48), interiorMat);
  dash.position.set(0, 0.88, -0.66);
  chassis.add(dash);

  const centerConsole = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.22, 0.85), interiorMat);
  centerConsole.position.set(0, 0.66, -0.18);
  chassis.add(centerConsole);

  // Steering wheel (Left-hand drive, Brazil: x = -0.36)
  const steeringPivot = new THREE.Group();
  steeringPivot.position.set(-0.36, 0.96, -0.44);
  steeringPivot.rotation.x = -0.35;
  chassis.add(steeringPivot);

  const wheelRim = new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.02, 10, 24), trimMat);
  steeringPivot.add(wheelRim);

  const wheelHub = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.03, 14), trimMat);
  wheelHub.rotation.x = Math.PI / 2;
  steeringPivot.add(wheelHub);

  const spoke1 = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.026, 0.02), trimMat);
  steeringPivot.add(spoke1);
  const spoke2 = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.15, 0.02), trimMat);
  spoke2.position.y = -0.075;
  steeringPivot.add(spoke2);

  // Top center red marker on steering wheel so player sees wheel angle clearly
  const topMark = new THREE.Mesh(
    new THREE.BoxGeometry(0.025, 0.042, 0.042),
    new THREE.MeshStandardMaterial({ color: 0xef4444 })
  );
  topMark.position.y = 0.165;
  steeringPivot.add(topMark);

  // 3D Gear Stick Pivot on Center Console (tilts in real time with mouse H-shifter!)
  const gearStickPivot = new THREE.Group();
  gearStickPivot.position.set(0, 0.72, -0.26);
  chassis.add(gearStickPivot);

  const stickBoot = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.10, 10), trimMat);
  stickBoot.position.y = 0.03;
  gearStickPivot.add(stickBoot);

  const stickRod = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.014, 0.24, 10), chromeMat);
  stickRod.position.y = 0.13;
  gearStickPivot.add(stickRod);

  const stickKnob = new THREE.Mesh(new THREE.SphereGeometry(0.034, 14, 12), trimMat);
  stickKnob.position.y = 0.25;
  gearStickPivot.add(stickKnob);

  // === 4 WHEELS ===
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x16181d, roughness: 0.9 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.75, roughness: 0.25 });

  const tireGeo = new THREE.CylinderGeometry(0.31, 0.31, 0.22, 22);
  tireGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(0.19, 0.19, 0.23, 12);
  rimGeo.rotateZ(Math.PI / 2);
  const lugGeo = new THREE.BoxGeometry(0.24, 0.045, 0.30);

  const wheelConfigs = [
    { name: 'FL', x: -0.86, z: -1.26, front: true },
    { name: 'FR', x: 0.86, z: -1.26, front: true },
    { name: 'RL', x: -0.86, z: 1.26, front: false },
    { name: 'RR', x: 0.86, z: 1.26, front: false },
  ];

  const frontPivots = [];
  const wheelSpinners = [];

  for (const cfg of wheelConfigs) {
    const steerGroup = new THREE.Group();
    steerGroup.position.set(cfg.x, 0.31, cfg.z);
    root.add(steerGroup);

    const spinGroup = new THREE.Group();
    steerGroup.add(spinGroup);

    const tire = new THREE.Mesh(tireGeo, tireMat);
    tire.castShadow = true;
    spinGroup.add(tire);

    const rim = new THREE.Mesh(rimGeo, rimMat);
    spinGroup.add(rim);

    // Cross spoke so wheel rotation is super visible!
    const spokeA = new THREE.Mesh(lugGeo, trimMat);
    spinGroup.add(spokeA);
    const spokeB = new THREE.Mesh(lugGeo, trimMat);
    spokeB.rotation.x = Math.PI / 2;
    spinGroup.add(spokeB);

    if (cfg.front) frontPivots.push(steerGroup);
    wheelSpinners.push(spinGroup);
  }

  return {
    root,
    chassis,
    frontPivots,
    wheelSpinners,
    steeringPivot,
    gearStickPivot,
    brakeLightMat,
    reverseLightMat,
    updateVisuals(car, shifter, time) {
      root.position.set(car.x, car.y, car.z);
      root.rotation.y = car.yaw;

      // Engine shudder vibration when near stall
      const shudder = car.isShuddering ? Math.sin(time * 55) * 0.012 : 0;
      chassis.position.y = shudder;
      chassis.rotation.x = car.pitch + (car.isShuddering ? Math.sin(time * 48) * 0.008 : 0);
      chassis.rotation.z = -car.roll;

      // Wheels steer & spin
      for (const p of frontPivots) p.rotation.y = car.steerAngle;
      for (const s of wheelSpinners) s.rotation.x = -car.wheelSpin;

      // Steering wheel turns ~2.8x tire angle
      steeringPivot.rotation.z = car.steerAngle * 3.0;

      // 3D Gear stick moves in real time with mouse H-shifter!
      gearStickPivot.rotation.z = -shifter.x * 0.28;
      gearStickPivot.rotation.x = shifter.y * 0.30;

      // Brake & Reverse lights
      brakeLightMat.emissiveIntensity = car.brake > 0.05 ? 3.2 : 0.25;
      reverseLightMat.emissiveIntensity = car.gear === 'R' ? 2.6 : 0.0;
    },
  };
}
