import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { CarPhysics } from './physics/drivetrain.js';
import { HPatternShifter } from './controls/shifter.js';
import { EngineAudio } from './audio/engineAudio.js';
import { createCarMesh } from './world/carMesh.js';
import { buildWorld } from './world/worldBuilder.js';
import { STAGES, FREE_ROAM_SPOTS, updateFreeRoam } from './stages/stages.js';

// === 1. THREE.JS RENDERER & SCENE SETUP (r186 conventions) ===
const canvas = document.getElementById('game-canvas');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9bd0f5);
scene.fog = new THREE.Fog(0x9bd0f5, 55, 220);

// Environment reflections (IBL) for realistic clearcoat car paint
const pmrem = new THREE.PMREMGenerator(renderer);
const roomEnv = new RoomEnvironment();
scene.environment = pmrem.fromScene(roomEnv, 0.04).texture;
scene.environmentIntensity = 0.65;
roomEnv.dispose();
pmrem.dispose();

const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.1, 350);

// Outdoor Daylight Setup
const hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x5c6b57, 0.85);
scene.add(hemiLight);

const sunLight = new THREE.DirectionalLight(0xfff5e4, 2.6);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(2048, 2048);
sunLight.shadow.camera.near = 1;
sunLight.shadow.camera.far = 90;
sunLight.shadow.camera.left = -22;
sunLight.shadow.camera.right = 22;
sunLight.shadow.camera.top = 22;
sunLight.shadow.camera.bottom = -22;
sunLight.shadow.normalBias = 0.03;
sunLight.shadow.bias = -0.0002;
scene.add(sunLight);
scene.add(sunLight.target);

// === 2. WORLD, CAR, PHYSICS, SHIFTER, AUDIO ===
const world = buildWorld(scene);
const car = new CarPhysics();
const carMesh = createCarMesh();
scene.add(carMesh.root);

const audio = new EngineAudio();

// Center alert helper
const elAlert = document.getElementById('center-alert');
let alertTimeout = null;
function showAlert(msg, durationMs = 2000) {
  elAlert.textContent = msg;
  elAlert.classList.remove('hidden');
  if (alertTimeout) clearTimeout(alertTimeout);
  alertTimeout = setTimeout(() => elAlert.classList.add('hidden'), durationMs);
}

const shifter = new HPatternShifter({
  getClutch: () => car.clutch,
  getSpeed: () => car.speed,
  onGearChange: (newGear, silent) => {
    car.gear = newGear;
    if (!silent) audio.playShiftClunk();
  },
  onGrind: (msg) => {
    car.grindsCount++;
    audio.playGearGrind();
    showAlert(`⚙️ ${msg}`, 2200);
  },
});

// === 3. KEYBOARD INPUT ===
const keys = new Set();
window.addEventListener('keydown', (e) => {
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
    e.preventDefault();
  }
  if (!keys.has(e.code)) {
    // One-shot actions
    if (e.code === 'Space') {
      car.handbrake = !car.handbrake;
      audio.playShiftClunk();
    } else if (e.code === 'KeyR' || (e.code === 'Enter' && car.engineState === 'STALLED')) {
      if (!car.tryStartEngine()) {
        showAlert('Pise na Embreagem (Shift) ou coloque em Neutro (N) para dar partida!', 2200);
      }
    } else if (e.code === 'KeyV') {
      cycleCamera();
    }
  }
  keys.add(e.code);
});

window.addEventListener('keyup', (e) => {
  keys.delete(e.code);
});

window.addEventListener('blur', () => {
  keys.clear();
});

// Mouse Wheel = Analog Clutch Pedal! (Scroll down = press clutch, Scroll up = release clutch slowly & hold position)
window.addEventListener(
  'wheel',
  (e) => {
    if (!gameStarted) return;
    if (e.target.closest('select, .overlay')) return;
    e.preventDefault();
    const step = e.deltaY > 0 ? 0.06 : -0.06;
    car.adjustClutchAnalog(step);
  },
  { passive: false }
);

// Gamepad API support (Xbox / PlayStation controllers: LT = analog clutch, RT = gas, B/LB = brake, Left Stick = steer)
function readGamepadInputs() {
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  const gp = pads && pads[0];
  if (!gp) {
    return { gamepadClutch: null, gamepadGas: null, gamepadBrake: null, gamepadSteer: null };
  }
  const lt = gp.buttons[6] ? gp.buttons[6].value : 0; // Left Trigger = Clutch
  const rt = gp.buttons[7] ? gp.buttons[7].value : 0; // Right Trigger = Gas
  const lb = gp.buttons[4] ? gp.buttons[4].value : 0; // LB or B = Brake
  const btnB = gp.buttons[1] ? gp.buttons[1].value : 0;
  const steer = gp.axes[0] || 0;
  return {
    gamepadClutch: lt,
    gamepadGas: rt,
    gamepadBrake: Math.max(lb, btnB),
    gamepadSteer: steer,
  };
}

// === 4. CAMERA MODES ===
// 0 = 3rd Person Chase, 1 = 1st Person Cockpit (see steering wheel & 3D gear stick!), 2 = Curb/Wheel Cam
const CAMERA_NAMES = ['3ª Pessoa', 'Cockpit (1ª Pessoa)', 'Roda / Guia'];
let cameraMode = 0;
const camPosSmooth = new THREE.Vector3();
const camLookSmooth = new THREE.Vector3();

function cycleCamera() {
  cameraMode = (cameraMode + 1) % CAMERA_NAMES.length;
  document.getElementById('btn-camera').textContent = `🎥 Câmera: ${CAMERA_NAMES[cameraMode]}`;
}

function updateCamera(dt, snap = false) {
  const fwdX = -Math.sin(car.yaw);
  const fwdZ = -Math.cos(car.yaw);
  const rightX = Math.cos(car.yaw);
  const rightZ = -Math.sin(car.yaw);

  const targetPos = new THREE.Vector3();
  const targetLook = new THREE.Vector3();

  if (cameraMode === 0) {
    // 3rd person chase (automatically swings slightly when in Reverse so you see behind!)
    const dist = car.gear === 'R' ? 5.8 : 5.4;
    const height = 2.45;
    targetPos.set(car.x - fwdX * dist, car.y + height, car.z - fwdZ * dist);
    targetLook.set(car.x + fwdX * 3.5, car.y + 0.9, car.z + fwdZ * 3.5);
  } else if (cameraMode === 1) {
    // 1st person driver cockpit (left seat, looking forward + slightly down to see wheel & shifter)
    targetPos.set(
      car.x - rightX * 0.36 + fwdX * 0.08,
      car.y + 1.24,
      car.z - rightZ * 0.36 + fwdZ * 0.08
    );
    targetLook.set(
      car.x + fwdX * 14 - rightX * 0.15,
      car.y + 0.95,
      car.z + fwdZ * 14 - rightZ * 0.15
    );
  } else {
    // Low side-rear wheel/curb camera (amazing for seeing the rear tire on the curb in Stage 1!)
    targetPos.set(
      car.x + rightX * 3.6 - fwdX * 2.2,
      car.y + 1.15,
      car.z + rightZ * 3.6 - fwdZ * 2.2
    );
    targetLook.set(car.x - fwdX * 0.9, car.y + 0.45, car.z - fwdZ * 0.9);
  }

  if (snap || cameraMode === 1) {
    camPosSmooth.copy(targetPos);
    camLookSmooth.copy(targetLook);
  } else {
    const t = Math.min(1, dt * 7.5);
    camPosSmooth.lerp(targetPos, t);
    camLookSmooth.lerp(targetLook, t);
  }

  camera.position.copy(camPosSmooth);
  camera.lookAt(camLookSmooth);
}

// === 5. STAGE & FREE ROAM MANAGER ===
let currentStageIdx = 0;
let isFreeRoam = false;
let currentFreeSpot = FREE_ROAM_SPOTS[0];
let stageState = {};
let stageCompleted = false;
let gameStarted = false;

const elStageNum = document.getElementById('stage-number');
const elStageTitle = document.getElementById('stage-title');
const elStageSelect = document.getElementById('stage-select');
const elFreeTeleportBar = document.getElementById('free-teleport-bar');
const elInstStep = document.getElementById('instructor-step');
const elInstTip = document.getElementById('instructor-tip');
const elCompleteModal = document.getElementById('stage-complete');
const elCompleteTitle = document.getElementById('complete-title');
const elCompleteStats = document.getElementById('complete-stats');
const elBtnNext = document.getElementById('btn-next-stage');

// Build Quick-Teleport buttons for Free Roam Mode
for (const spot of FREE_ROAM_SPOTS) {
  const btn = document.createElement('button');
  btn.textContent = spot.label;
  btn.addEventListener('click', () => {
    currentFreeSpot = spot;
    car.reset(spot.x, spot.z, spot.yaw);
    car.handbrake = !!spot.handbrake;
    shifter.setGearImmediate(spot.gear || 'N');
    updateCamera(0.016, true);
    showAlert(`📍 Teleportado para: ${spot.label}`, 1600);
  });
  elFreeTeleportBar.appendChild(btn);
}

function enterFreeRoam(spot = FREE_ROAM_SPOTS[0]) {
  isFreeRoam = true;
  currentFreeSpot = spot;
  stageCompleted = false;
  elCompleteModal.classList.add('hidden');
  elFreeTeleportBar.classList.remove('hidden');

  car.reset(spot.x, spot.z, spot.yaw);
  car.handbrake = !!spot.handbrake;
  shifter.setGearImmediate(spot.gear || 'N');
  updateCamera(0.016, true);

  world.setBeacon(0, 0, 0x22c55e, false);
  elStageNum.textContent = 'MODO LIVRE';
  elStageTitle.textContent = 'Treino Aberto (950m de Mapa)';
  elStageSelect.value = 'free';
}

function loadStage(idx, continuous = false) {
  isFreeRoam = false;
  currentStageIdx = idx;
  const stage = STAGES[idx];
  stageState = {};
  stageCompleted = false;
  elCompleteModal.classList.add('hidden');
  elFreeTeleportBar.classList.add('hidden');

  if (!continuous) {
    car.reset(stage.spawn.x, stage.spawn.z, stage.spawn.yaw);
    car.handbrake = !!stage.spawn.handbrake;
    // Always spawn safely in Neutral when starting from 0 km/h so the engine doesn't stall on spawn
    shifter.setGearImmediate('N');
    updateCamera(0.016, true);
  } else {
    car.stallsCount = 0;
    car.grindsCount = 0;
    car.lombadaMaxSpeed = 0;
  }

  stage.init(stageState, world);
  world.setBeacon(stage.beacon.x, stage.beacon.z, stage.beacon.color, true);

  elStageNum.textContent = `FASE ${idx + 1} / ${STAGES.length}`;
  elStageTitle.textContent = stage.title;
  elStageSelect.value = String(idx);
}

// === 6. HUD ELEMENTS & UI BINDINGS ===
const elStartOverlay = document.getElementById('start-overlay');
const elHud = document.getElementById('hud');
const elBarClutch = document.getElementById('bar-clutch');
const elValClutchPct = document.getElementById('val-clutch-pct');
const elBarBrake = document.getElementById('bar-brake');
const elBarGas = document.getElementById('bar-gas');
const elIndHandbrake = document.getElementById('ind-handbrake');
const elIndEngine = document.getElementById('ind-engine');
const elIndSlope = document.getElementById('ind-slope');
const elIndCurb = document.getElementById('ind-curb');
const elRpmArc = document.getElementById('rpm-arc');
const elValRpm = document.getElementById('val-rpm');
const elValGear = document.getElementById('val-gear');
const elValSpeed = document.getElementById('val-speed');
const elStallBanner = document.getElementById('stall-banner');
const elShifterWidget = document.getElementById('shifter-widget');
const elShifterKnob = document.getElementById('shifter-knob');
const elClutchDot = document.getElementById('shifter-clutch-dot');

document.getElementById('btn-start').addEventListener('click', () => {
  audio.init();
  gameStarted = true;
  elStartOverlay.classList.add('hidden');
  elHud.classList.remove('hidden');
  loadStage(0, false);
});

document.getElementById('btn-start-free').addEventListener('click', () => {
  audio.init();
  gameStarted = true;
  elStartOverlay.classList.add('hidden');
  elHud.classList.remove('hidden');
  enterFreeRoam(FREE_ROAM_SPOTS[4]); // Starts on the open expressway/street ready to drive, or teleport anywhere!
});

elStageSelect.addEventListener('change', (e) => {
  if (e.target.value === 'free') {
    enterFreeRoam(FREE_ROAM_SPOTS[0]);
  } else {
    loadStage(Number(e.target.value), false);
  }
});

document.getElementById('btn-reset-stage').addEventListener('click', () => {
  if (isFreeRoam) {
    enterFreeRoam(currentFreeSpot);
  } else {
    loadStage(currentStageIdx, false);
  }
});

document.getElementById('btn-camera').addEventListener('click', cycleCamera);

let isMuted = false;
document.getElementById('btn-mute').addEventListener('click', (e) => {
  isMuted = !isMuted;
  audio.setMuted(isMuted);
  e.target.textContent = isMuted ? '🔇 Mudo' : '🔊 Som';
});

document.getElementById('btn-ignite').addEventListener('click', () => {
  if (!car.tryStartEngine()) {
    showAlert('Pise na Embreagem (Shift) ou coloque em Neutro (N) para dar partida!', 2200);
  }
});

elBtnNext.addEventListener('click', () => {
  if (currentStageIdx < STAGES.length - 1) {
    // Stage 1->2, 2->3, 3->4, 4->5, 5->6 flow continuously from current position!
    loadStage(currentStageIdx + 1, true);
  } else {
    loadStage(0, false);
  }
});

document.getElementById('btn-replay-stage').addEventListener('click', () => {
  loadStage(currentStageIdx, false);
});

function updateHUD() {
  // Pedals
  const clutchPct = Math.round(car.clutch * 100);
  elBarClutch.style.height = `${clutchPct}%`;
  elBarClutch.classList.toggle('in-bite', car.inBiteZone);
  if (elValClutchPct) {
    elValClutchPct.textContent = `${clutchPct}%${car.clutchTarget !== null ? ' 🔒' : ''}`;
  }
  elBarBrake.style.height = `${Math.round(car.brake * 100)}%`;
  elBarGas.style.height = `${Math.round(car.gas * 100)}%`;

  // Indicators
  elIndHandbrake.className = `ind-badge ${car.handbrake ? 'danger' : ''}`;
  elIndHandbrake.innerHTML = car.handbrake
    ? '🅿️ MÃO: PUXADO (<kbd>Espaço</kbd>)'
    : '🅿️ Mão: solto (<kbd>Espaço</kbd>)';

  if (car.engineState === 'RUNNING') {
    elIndEngine.className = 'ind-badge active';
    elIndEngine.textContent = '🔑 MOTOR LIGADO';
  } else if (car.engineState === 'STARTING') {
    elIndEngine.className = 'ind-badge warn';
    elIndEngine.textContent = '🔑 DANDO PARTIDA...';
  } else {
    elIndEngine.className = 'ind-badge danger';
    elIndEngine.textContent = '⚠️ MOTOR MORREU (R)';
  }

  elIndSlope.textContent = `📐 INCLINAÇÃO: ${car.slopePercent > 0 ? '+' : ''}${car.slopePercent}%`;
  elIndSlope.className = `ind-badge ${Math.abs(car.slopePercent) >= 6 ? 'warn' : ''}`;

  elIndCurb.classList.toggle('hidden', !car.onCurb);
  if (car.onCurb) elIndCurb.className = 'ind-badge warn';

  // Stall banner
  elStallBanner.classList.toggle('hidden', car.engineState !== 'STALLED');

  // Tachometer & Speedometer
  const rpmNorm = Math.max(0, Math.min(1, car.rpm / 6500));
  elRpmArc.style.strokeDashoffset = String(145 * (1 - rpmNorm));
  elRpmArc.style.stroke = car.rpm > 4800 ? '#ef4444' : car.isShuddering ? '#facc15' : '#38bdf8';
  elValRpm.textContent = String(Math.round(car.rpm));

  elValGear.textContent = car.gear;
  elValGear.classList.toggle('rev', car.gear === 'R');
  elValSpeed.innerHTML = `${Math.round(car.getSpeedKmh())} <span>km/h</span>`;

  // Interactive Mouse H-Shifter Widget
  // Map shifter.x [-1..1] -> [30..130]px, shifter.y [-1..1] -> [22..98]px
  const knobX = 80 + shifter.x * 50;
  const knobY = 60 + shifter.y * 38;
  elShifterKnob.style.left = `${knobX}px`;
  elShifterKnob.style.top = `${knobY}px`;
  elShifterKnob.textContent = car.gear;

  elShifterWidget.classList.toggle('grabbing', shifter.isGrabbing);
  elShifterWidget.classList.toggle('grinding', shifter.shakeTime > 0);
  elClutchDot.classList.toggle('ready', car.clutch >= 0.60);
  elClutchDot.textContent = car.clutch >= 0.60 ? 'Embreagem OK' : 'Pise Shift';
}

// === 7. MAIN ANIMATION LOOP (THREE.Timer + setAnimationLoop) ===
const timer = new THREE.Timer();
timer.connect(document);

// Initial scene view before clicking Start
loadStage(0, false);

function animate() {
  timer.update();
  const dt = Math.min(timer.getDelta(), 0.05);
  const elapsed = timer.getElapsed();

  if (gameStarted) {
    const gp = readGamepadInputs();
    const inputs = {
      clutchDown: keys.has('ShiftLeft') || keys.has('ShiftRight') || keys.has('KeyZ'),
      clutchBiteHold: keys.has('KeyC'),
      clutchStepDown: keys.has('KeyQ'),
      clutchStepUp: keys.has('KeyE'),
      gasDown: keys.has('KeyW') || keys.has('ArrowUp'),
      brakeDown: keys.has('KeyS') || keys.has('ArrowDown'),
      steerLeft: keys.has('KeyA') || keys.has('ArrowLeft'),
      steerRight: keys.has('KeyD') || keys.has('ArrowRight'),
      ...gp,
    };

    car.step(dt, inputs);
    shifter.update(dt);

    // One-shot physics audio events
    if (car.stallEvent) {
      audio.playStall();
      showAlert(`⚠️ ${car.stallReason}`, 3000);
    }
    if (car.curbHitEvent) {
      audio.playCurbThump();
    }

    audio.update(car.rpm, car.gas, car.engineState, car.isShuddering);

    // Stage or Free Roam logic
    if (isFreeRoam) {
      const res = updateFreeRoam(car, world, elapsed);
      if (res) {
        if (res.step) elInstStep.textContent = res.step;
        if (res.tip) elInstTip.textContent = res.tip;
      }
    } else if (!stageCompleted) {
      const stage = STAGES[currentStageIdx];
      const res = stage.update(car, stageState, world, dt);
      if (res) {
        if (res.completed) {
          stageCompleted = true;
          audio.playSuccessChime();
          elCompleteTitle.textContent =
            currentStageIdx === STAGES.length - 1 ? 'Circuito Completo!' : `Fase ${currentStageIdx + 1} Concluída!`;
          elCompleteStats.textContent = res.summary;
          elBtnNext.textContent =
            currentStageIdx === STAGES.length - 1
              ? 'Jogar Novamente desde a Fase 1 ↺'
              : 'Continuar para Próxima Fase →';
          elCompleteModal.classList.remove('hidden');
        } else {
          if (res.step) elInstStep.textContent = res.step;
          if (res.tip) elInstTip.textContent = res.tip;
        }
      }
    }

    updateHUD();
  }

  // Update 3D car & moving sun shadow frustum
  carMesh.updateVisuals(car, shifter, elapsed);
  sunLight.position.set(car.x + 18, car.y + 32, car.z + 14);
  sunLight.target.position.set(car.x, car.y, car.z);

  world.animateBeacon(elapsed);
  updateCamera(dt, !gameStarted);

  renderer.render(scene, camera);
}

renderer.setAnimationLoop(animate);

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});
