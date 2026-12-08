// Realistic Mouse-Driven H-Pattern Gear Shifter
// Hold Left Mouse Button anywhere on the canvas/shifter and move the mouse
// through the physical H-gate channels:
//    1 (-1,-1)   3 (0,-1)   5 (+1,-1)
//       |           |          |
//       +--------- N (0,0) ----+
//       |           |          |
//    2 (-1,+1)   4 (0,+1)   R (+1,+1)

const GEAR_POSITIONS = {
  '1': { x: -1, y: -1 },
  '2': { x: -1, y: 1 },
  '3': { x: 0, y: -1 },
  '4': { x: 0, y: 1 },
  '5': { x: 1, y: -1 },
  'R': { x: 1, y: 1 },
  'N': { x: 0, y: 0 },
};

const COLUMNS = [-1, 0, 1];

export class HPatternShifter {
  constructor({ onGearChange, onGrind, getClutch, getSpeed }) {
    this.onGearChange = onGearChange;
    this.onGrind = onGrind;
    this.getClutch = getClutch;
    this.getSpeed = getSpeed;

    // Stick normalized position: x in [-1, 1], y in [-1, 1] (-1 = up, +1 = down)
    this.x = 0;
    this.y = 0;
    this.gear = 'N';

    this.isGrabbing = false;
    this.lastClientX = 0;
    this.lastClientY = 0;
    this.grindCooldown = 0;
    this.shakeTime = 0;

    // Mouse sensitivity: ~65px per half-gate feels very natural on desktop
    this.sensitivity = 0.0155;

    this._onPointerDown = this._onPointerDown.bind(this);
    this._onPointerMove = this._onPointerMove.bind(this);
    this._onPointerUp = this._onPointerUp.bind(this);

    window.addEventListener('pointerdown', this._onPointerDown);
    window.addEventListener('pointermove', this._onPointerMove);
    window.addEventListener('pointerup', this._onPointerUp);
    window.addEventListener('pointercancel', this._onPointerUp);
  }

  setGearImmediate(gear) {
    const pos = GEAR_POSITIONS[gear] || GEAR_POSITIONS.N;
    this.gear = gear;
    this.x = pos.x;
    this.y = pos.y;
    this.onGearChange(gear, true);
  }

  _onPointerDown(e) {
    if (e.button !== 0) return; // Left mouse button only
    // Ignore clicks on UI buttons, selects, or overlays
    if (e.target.closest('button, select, option, .overlay, .stage-complete')) return;

    this.isGrabbing = true;
    this.lastClientX = e.clientX;
    this.lastClientY = e.clientY;
    document.body.style.cursor = 'grabbing';
  }

  _onPointerMove(e) {
    if (!this.isGrabbing) return;

    const dx = (e.clientX - this.lastClientX) * this.sensitivity;
    const dy = (e.clientY - this.lastClientY) * this.sensitivity;
    this.lastClientX = e.clientX;
    this.lastClientY = e.clientY;

    this._applyGateMovement(dx, dy);
  }

  _onPointerUp() {
    if (!this.isGrabbing) return;
    this.isGrabbing = false;
    document.body.style.cursor = 'default';
  }

  _nearestColumn(x) {
    let best = 0;
    let bestDist = Infinity;
    for (const col of COLUMNS) {
      const d = Math.abs(x - col);
      if (d < bestDist) {
        bestDist = d;
        best = col;
      }
    }
    return best;
  }

  _targetGearFor(col, dirY) {
    if (col === -1) return dirY < 0 ? '1' : '2';
    if (col === 0) return dirY < 0 ? '3' : '4';
    return dirY < 0 ? '5' : 'R';
  }

  _applyGateMovement(dx, dy) {
    const neutralBand = 0.24;

    // 1. Horizontal movement is only free inside the neutral crossbar
    if (Math.abs(this.y) <= neutralBand) {
      this.x = Math.max(-1, Math.min(1, this.x + dx));
    } else {
      // Inside a vertical gate: stick is guided along the column walls
      const col = this._nearestColumn(this.x);
      this.x += dx * 0.15;
      this.x = Math.max(col - 0.08, Math.min(col + 0.08, this.x));
    }

    // 2. Vertical movement is only allowed when aligned with one of the 3 vertical columns
    const col = this._nearestColumn(this.x);
    const distToCol = Math.abs(this.x - col);
    let nextY = this.y;

    if (distToCol < 0.24) {
      nextY = Math.max(-1, Math.min(1, this.y + dy));
      // Gently magnetize X toward the column center as you enter a vertical slot
      if (Math.abs(nextY) > neutralBand) {
        this.x += (col - this.x) * 0.45;
      }
    } else {
      // Between columns: stay clamped in neutral crossbar
      nextY = Math.max(-neutralBand * 0.5, Math.min(neutralBand * 0.5, this.y + dy * 0.2));
    }

    // 3. Check clutch interlock when trying to push into a gear slot
    const tryingToEngage = Math.abs(nextY) > 0.52 && Math.abs(this.y) <= 0.58;
    if (tryingToEngage) {
      const targetGear = this._targetGearFor(col, nextY);
      const clutch = this.getClutch();
      const speed = this.getSpeed();

      if (targetGear !== this.gear) {
        if (clutch < 0.60) {
          // Blocked! Gear grinds because clutch is not pressed!
          this.y = Math.sign(nextY) * 0.36;
          this.shakeTime = 0.35;
          if (this.grindCooldown <= 0) {
            this.grindCooldown = 0.45;
            this.onGrind('Pise na embreagem (Shift) antes de engatar a marcha!');
          }
          return;
        }
        if (targetGear === 'R' && speed > 1.2) {
          // Blocked! Cannot shift into Reverse while moving forward!
          this.y = 0.36;
          this.shakeTime = 0.35;
          if (this.grindCooldown <= 0) {
            this.grindCooldown = 0.5;
            this.onGrind('Pare o carro completamente antes de engatar a Ré (R)!');
          }
          return;
        }
      }
    }

    this.y = nextY;

    // 4. Determine resulting gear
    let newGear = this.gear;
    if (Math.abs(this.y) < 0.35) {
      newGear = 'N';
    } else if (Math.abs(this.y) >= 0.68) {
      newGear = this._targetGearFor(col, this.y);
    }

    if (newGear !== this.gear) {
      this.gear = newGear;
      this.onGearChange(newGear, false);
    }
  }

  update(dt) {
    if (this.grindCooldown > 0) this.grindCooldown -= dt;
    if (this.shakeTime > 0) this.shakeTime = Math.max(0, this.shakeTime - dt);

    // When not holding the mouse button, settle nicely into the current detent (gear or center Neutral)
    if (!this.isGrabbing) {
      const target = GEAR_POSITIONS[this.gear] || GEAR_POSITIONS.N;
      const spring = Math.min(1, dt * 14);
      this.x += (target.x - this.x) * spring;
      this.y += (target.y - this.y) * spring;
    }
  }

  dispose() {
    window.removeEventListener('pointerdown', this._onPointerDown);
    window.removeEventListener('pointermove', this._onPointerMove);
    window.removeEventListener('pointerup', this._onPointerUp);
    window.removeEventListener('pointercancel', this._onPointerUp);
  }
}
