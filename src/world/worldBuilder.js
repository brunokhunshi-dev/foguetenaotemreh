import * as THREE from 'three';
import {
  getGroundHeight,
  ROAD_HALF_WIDTH,
  DRIVEWAY,
  LOMBADA,
  WORLD_MAX_Z,
  WORLD_MIN_Z,
} from './terrain.js';

function createAsphaltTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#2d3138';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 4500; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const v = 35 + Math.floor(Math.random() * 32);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    ctx.fillRect(x, y, 2, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 220);
  return tex;
}

function buildTerrainStrip(xMin, xMax, zStart, zEnd, segsX, segsZ, material, yOffset = 0) {
  const width = xMax - xMin;
  const length = Math.abs(zEnd - zStart);
  const geo = new THREE.PlaneGeometry(width, length, segsX, segsZ);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position;
  const centerX = (xMin + xMax) * 0.5;
  const centerZ = (zStart + zEnd) * 0.5;

  for (let i = 0; i < pos.count; i++) {
    const wx = pos.getX(i) + centerX;
    const wz = pos.getZ(i) + centerZ;
    const wy = getGroundHeight(wx, wz) + yOffset;
    pos.setXYZ(i, wx, wy, wz);
  }
  geo.computeVertexNormals();

  const mesh = new THREE.Mesh(geo, material);
  mesh.receiveShadow = true;
  return mesh;
}

function createTrafficLight(x, z) {
  const group = new THREE.Group();
  const baseY = getGroundHeight(x, z);
  group.position.set(x, baseY, z);

  const poleMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.6, roughness: 0.4 });
  const housingMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.6 });

  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 5.4, 10), poleMat);
  pole.position.y = 2.7;
  pole.castShadow = true;
  group.add(pole);

  const arm = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.14, 0.14), poleMat);
  arm.position.set(-1.7, 5.2, 0);
  arm.castShadow = true;
  group.add(arm);

  const box = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.35, 0.36), housingMat);
  box.position.set(-2.4, 4.7, 0);
  box.castShadow = true;
  group.add(box);

  const redMat = new THREE.MeshStandardMaterial({ color: 0x330000, emissive: 0xff1e1e, emissiveIntensity: 0 });
  const yellowMat = new THREE.MeshStandardMaterial({ color: 0x332b00, emissive: 0xfacc15, emissiveIntensity: 0 });
  const greenMat = new THREE.MeshStandardMaterial({ color: 0x003311, emissive: 0x22c55e, emissiveIntensity: 0 });

  const lensGeo = new THREE.CircleGeometry(0.15, 18);

  const redLens = new THREE.Mesh(lensGeo, redMat);
  redLens.position.set(-2.4, 5.08, 0.19);
  group.add(redLens);

  const yellowLens = new THREE.Mesh(lensGeo, yellowMat);
  yellowLens.position.set(-2.4, 4.70, 0.19);
  group.add(yellowLens);

  const greenLens = new THREE.Mesh(lensGeo, greenMat);
  greenLens.position.set(-2.4, 4.32, 0.19);
  group.add(greenLens);

  return {
    group,
    state: 'green',
    setState(state) {
      this.state = state;
      redMat.emissiveIntensity = state === 'red' ? 3.5 : 0.05;
      yellowMat.emissiveIntensity = state === 'yellow' ? 3.5 : 0.05;
      greenMat.emissiveIntensity = state === 'green' ? 3.5 : 0.05;
    },
  };
}

function createHighwayGantry(z, labelText) {
  const group = new THREE.Group();
  const baseY = getGroundHeight(0, z);
  group.position.set(0, baseY, z);

  const metalMat = new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.7, roughness: 0.35 });
  for (const side of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.20, 6.2, 10), metalMat);
    leg.position.set(side * 5.2, 3.1, 0);
    leg.castShadow = true;
    group.add(leg);
  }
  const beam = new THREE.Mesh(new THREE.BoxGeometry(10.8, 0.25, 0.25), metalMat);
  beam.position.set(0, 6.1, 0);
  group.add(beam);

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#15803d';
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, 496, 112);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 42px Segoe UI, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(labelText, 256, 66);

  const signTex = new THREE.CanvasTexture(canvas);
  signTex.colorSpace = THREE.SRGBColorSpace;
  const sign = new THREE.Mesh(
    new THREE.BoxGeometry(5.6, 1.35, 0.12),
    new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.4 })
  );
  sign.position.set(0, 5.4, 0.14);
  group.add(sign);

  return group;
}

/**
 * Builds the entire continuous 950m 3D neighborhood + expressway world for all 10 stages & Free Mode.
 */
export function buildWorld(scene) {
  const worldGroup = new THREE.Group();
  scene.add(worldGroup);

  // 1. Main Road Asphalt (from z = +18 to z = -940)
  const asphaltTex = createAsphaltTexture();
  const roadMat = new THREE.MeshStandardMaterial({
    map: asphaltTex,
    roughness: 0.88,
    metalness: 0.05,
  });
  worldGroup.add(buildTerrainStrip(-ROAD_HALF_WIDTH, ROAD_HALF_WIDTH, WORLD_MAX_Z, WORLD_MIN_Z, 10, 380, roadMat, 0));

  // 2. Left & Right Sidewalks + Grass margins
  const sidewalkMat = new THREE.MeshStandardMaterial({ color: 0xb8bec8, roughness: 0.9 });
  const grassMat = new THREE.MeshStandardMaterial({ color: 0x4d7c4a, roughness: 0.95 });

  worldGroup.add(buildTerrainStrip(-8.5, -ROAD_HALF_WIDTH, WORLD_MAX_Z, WORLD_MIN_Z, 4, 280, sidewalkMat, 0));
  worldGroup.add(buildTerrainStrip(-34, -8.5, WORLD_MAX_Z, WORLD_MIN_Z, 2, 110, grassMat, 0));

  worldGroup.add(buildTerrainStrip(ROAD_HALF_WIDTH, 8.5, WORLD_MAX_Z, DRIVEWAY.zMax, 4, 12, sidewalkMat, 0));
  worldGroup.add(buildTerrainStrip(ROAD_HALF_WIDTH, 8.5, DRIVEWAY.zMin, WORLD_MIN_Z, 4, 280, sidewalkMat, 0));
  worldGroup.add(buildTerrainStrip(8.5, 34, WORLD_MAX_Z, DRIVEWAY.zMax, 2, 10, grassMat, 0));
  worldGroup.add(buildTerrainStrip(8.5, 34, DRIVEWAY.zMin, WORLD_MIN_Z, 2, 110, grassMat, 0));

  // 3. Stage 1 Sloped Driveway & Visible Yellow Curb (A Guia da Calçada!)
  const drivewayMat = new THREE.MeshStandardMaterial({ color: 0xcbd2db, roughness: 0.85 });
  worldGroup.add(
    buildTerrainStrip(ROAD_HALF_WIDTH, DRIVEWAY.xEnd, DRIVEWAY.zMax, DRIVEWAY.zMin, 24, 10, drivewayMat, 0.004)
  );

  const curbBlockMat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.7 });
  const curbBlock = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, DRIVEWAY.zMax - DRIVEWAY.zMin), curbBlockMat);
  curbBlock.position.set(4.68, 0.08, 0);
  curbBlock.receiveShadow = true;
  curbBlock.castShadow = true;
  worldGroup.add(curbBlock);

  // Garage / House at top of driveway
  const garageMat = new THREE.MeshStandardMaterial({ color: 0xf1e6d2, roughness: 0.8 });
  const garageRoofMat = new THREE.MeshStandardMaterial({ color: 0x9a3412, roughness: 0.85 });
  const garageY = getGroundHeight(14.5, 0);
  const garageHouse = new THREE.Mesh(new THREE.BoxGeometry(6, 4.2, 8.5), garageMat);
  garageHouse.position.set(17.2, garageY + 2.1, 0);
  garageHouse.castShadow = true;
  garageHouse.receiveShadow = true;
  worldGroup.add(garageHouse);

  const garageDoor = new THREE.Mesh(
    new THREE.BoxGeometry(0.15, 2.5, 4.6),
    new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.5, metalness: 0.3 })
  );
  garageDoor.position.set(14.2, garageY + 1.25, 0);
  worldGroup.add(garageDoor);

  const garageRoof = new THREE.Mesh(new THREE.ConeGeometry(6.2, 1.8, 4), garageRoofMat);
  garageRoof.position.set(17.2, garageY + 5.1, 0);
  garageRoof.rotation.y = Math.PI / 4;
  worldGroup.add(garageRoof);

  // 4. Road Markings: Center yellow dashed line (all 950m)
  const yellowPaintMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.7 });
  const whitePaintMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.7 });

  const dashGeo = new THREE.BoxGeometry(0.14, 0.02, 3.0);
  for (let z = 10; z >= WORLD_MIN_Z + 12; z -= 7.0) {
    if (
      (z < -85 && z > -94) ||
      (z < -252 && z > -262) ||
      (z < -318 && z > -322) ||
      (z < -800 && z > -810)
    ) {
      continue;
    }
    const dash = new THREE.Mesh(dashGeo, yellowPaintMat);
    dash.position.set(0, getGroundHeight(0, z) + 0.014, z);
    const dy = getGroundHeight(0, z - 1) - getGroundHeight(0, z + 1);
    dash.rotation.x = Math.atan2(dy, 2);
    worldGroup.add(dash);
  }

  function addCrosswalk(zCenter) {
    for (let x = -3.6; x <= 3.6; x += 0.9) {
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.02, 3.2), whitePaintMat);
      const y = getGroundHeight(x, zCenter) + 0.015;
      stripe.position.set(x, y, zCenter);
      const dy = getGroundHeight(x, zCenter - 1) - getGroundHeight(x, zCenter + 1);
      stripe.rotation.x = Math.atan2(dy, 2);
      worldGroup.add(stripe);
    }
    const stopZ = zCenter + 3.0;
    const stopLine = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.02, 0.45), whitePaintMat);
    stopLine.position.set(2.2, getGroundHeight(2.2, stopZ) + 0.016, stopZ);
    const dy = getGroundHeight(2.2, stopZ - 0.5) - getGroundHeight(2.2, stopZ + 0.5);
    stopLine.rotation.x = Math.atan2(dy, 1);
    worldGroup.add(stopLine);
  }

  // Stage 3 Crosswalk & Traffic Light #1
  addCrosswalk(-90);
  const trafficLight1 = createTrafficLight(4.9, -92);
  trafficLight1.setState('green');
  worldGroup.add(trafficLight1.group);

  // Stage 5 Hill-Start Crosswalk & Traffic Light #2
  addCrosswalk(-258);
  const trafficLight2 = createTrafficLight(4.9, -260);
  trafficLight2.setState('red');
  worldGroup.add(trafficLight2.group);

  // Stage 6 Speed Bump (Lombada)
  for (let x = -4.0; x <= 4.0; x += 1.0) {
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.03, 2.2), yellowPaintMat);
    stripe.position.set(x, getGroundHeight(x, LOMBADA.zCenter) + 0.015, LOMBADA.zCenter);
    worldGroup.add(stripe);
  }

  // Highway Gantries (Stage 7 Downhill & Stage 8 Expressway)
  worldGroup.add(createHighwayGantry(-352, 'DESCIDA — USE 2ª MARCHA'));
  worldGroup.add(createHighwayGantry(-465, 'VIA EXPRESSA — 100 km/h'));
  worldGroup.add(createHighwayGantry(-735, 'REDUZA — SEMÁFORO À FRENTE'));

  // Stage 9 Expressway Exit Crosswalk & Traffic Light #3
  addCrosswalk(-805);
  const trafficLight3 = createTrafficLight(4.9, -807);
  trafficLight3.setState('green');
  worldGroup.add(trafficLight3.group);

  // Stage 10 Final Parking Bay (Vaga de Estacionamento at z = -892, x = +2.3)
  const parkZ = -892;
  const parkY = getGroundHeight(2.3, parkZ) + 0.02;
  const parkBorderMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 0.45,
  });
  const parkLines = [
    [2.3, parkZ - 3.2, 2.8, 0.16],
    [2.3, parkZ + 3.2, 2.8, 0.16],
    [0.9, parkZ, 0.16, 6.4],
    [3.7, parkZ, 0.16, 6.4],
  ];
  for (const [px, pz, w, l] of parkLines) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(w, 0.03, l), parkBorderMat);
    bar.position.set(px, parkY, pz);
    worldGroup.add(bar);
  }

  // 5. Neighborhood Buildings, Trees, and Street Lamps (shared materials for fast rendering!)
  const houseColors = [0xfef3c7, 0xdbeafe, 0xfce7f3, 0xdcfce7, 0xfde68a, 0xe2e8f0];
  const houseMats = houseColors.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.85 }));
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x7c2d12, roughness: 0.9 });
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c4033, roughness: 0.95 });
  const foliageMat = new THREE.MeshStandardMaterial({ color: 0x2f6f3e, roughness: 0.88 });
  const lampPoleMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.6, roughness: 0.4 });
  const guardRailMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.65, roughness: 0.35 });

  const trunkGeo = new THREE.CylinderGeometry(0.18, 0.26, 2.4, 7);
  const foliageGeo = new THREE.DodecahedronGeometry(1.5, 0);
  const lampPoleGeo = new THREE.CylinderGeometry(0.08, 0.10, 5.2, 8);

  for (let z = 12; z >= WORLD_MIN_Z + 20; z -= 22) {
    const isExpressway = z < -455 && z > -755;

    for (const side of [-1, 1]) {
      if (side === 1 && z > -10 && z < 10) continue;

      if (!isExpressway) {
        const hx = side * (13.5 + ((Math.abs(z) * 7) % 4));
        const hy = getGroundHeight(hx, z);
        const hW = 5.5 + ((Math.abs(z) * 3) % 3);
        const hH = 3.8 + ((Math.abs(z) * 5) % 5);
        const hD = 7.5 + ((Math.abs(z) * 11) % 4);
        const mat = houseMats[Math.abs(z + side * 3) % houseMats.length];

        const building = new THREE.Mesh(new THREE.BoxGeometry(hW, hH, hD), mat);
        building.position.set(hx, hy + hH * 0.5, z);
        building.castShadow = true;
        building.receiveShadow = true;
        worldGroup.add(building);

        const bRoof = new THREE.Mesh(new THREE.BoxGeometry(hW + 0.4, 0.4, hD + 0.4), roofMat);
        bRoof.position.set(hx, hy + hH + 0.2, z);
        worldGroup.add(bRoof);
      } else {
        // Highway guardrail along the expressway
        const gx = side * 5.1;
        const gy = getGroundHeight(gx, z);
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.65, 22), guardRailMat);
        rail.position.set(gx, gy + 0.5, z);
        worldGroup.add(rail);
      }

      // Trees along the avenue & highway
      const tx = side * (isExpressway ? 10.5 : 6.8);
      const ty = getGroundHeight(tx, z + 7);
      const trunk = new THREE.Mesh(trunkGeo, trunkMat);
      trunk.position.set(tx, ty + 1.2, z + 7);
      trunk.castShadow = true;
      worldGroup.add(trunk);

      const foliage = new THREE.Mesh(foliageGeo, foliageMat);
      foliage.position.set(tx, ty + 3.0, z + 7);
      foliage.castShadow = true;
      worldGroup.add(foliage);
    }

    if (Math.abs(z) % 44 === 0) {
      const lx = -5.1;
      const ly = getGroundHeight(lx, z);
      const lp = new THREE.Mesh(lampPoleGeo, lampPoleMat);
      lp.position.set(lx, ly + 2.6, z);
      worldGroup.add(lp);
    }
  }

  // 6. Floating Objective Beacon
  const beaconGroup = new THREE.Group();
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0x22c55e,
    transparent: true,
    opacity: 0.65,
    side: THREE.DoubleSide,
  });
  const beaconRing = new THREE.Mesh(new THREE.RingGeometry(1.5, 2.05, 32), ringMat);
  beaconRing.rotation.x = -Math.PI / 2;
  beaconGroup.add(beaconRing);

  const arrowMat = new THREE.MeshStandardMaterial({
    color: 0x22c55e,
    emissive: 0x16a34a,
    emissiveIntensity: 0.9,
  });
  const beaconArrow = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.1, 4), arrowMat);
  beaconArrow.rotation.x = Math.PI;
  beaconArrow.position.y = 2.6;
  beaconGroup.add(beaconArrow);
  worldGroup.add(beaconGroup);

  return {
    worldGroup,
    trafficLight1,
    trafficLight2,
    trafficLight3,
    beaconGroup,
    setBeacon(x, z, colorHex = 0x22c55e, visible = true) {
      beaconGroup.visible = visible;
      if (!visible) return;
      const y = getGroundHeight(x, z) + 0.06;
      beaconGroup.position.set(x, y, z);
      ringMat.color.setHex(colorHex);
      arrowMat.color.setHex(colorHex);
      arrowMat.emissive.setHex(colorHex);
    },
    animateBeacon(elapsed) {
      if (!beaconGroup.visible) return;
      beaconArrow.position.y = 2.4 + Math.sin(elapsed * 4) * 0.35;
      beaconArrow.rotation.y = elapsed * 2.2;
    },
  };
}
