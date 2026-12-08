import * as THREE from 'three';
import {
  getGroundHeight,
  ROAD_HALF_WIDTH,
  DRIVEWAY,
  HILL,
  LOMBADA,
} from './terrain.js';

/**
 * Generates a procedural asphalt texture with subtle grain.
 */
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
  tex.repeat.set(3, 90);
  return tex;
}

/**
 * Builds a height-displaced ribbon mesh along Z using getGroundHeight().
 */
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

/**
 * Builds a working 3D traffic light (semáforo) that can switch Red / Yellow / Green.
 */
function createTrafficLight(x, z) {
  const group = new THREE.Group();
  const baseY = getGroundHeight(x, z);
  group.position.set(x, baseY, z);

  const poleMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.6, roughness: 0.4 });
  const housingMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.6 });

  // Vertical pole
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 5.4, 10), poleMat);
  pole.position.y = 2.7;
  pole.castShadow = true;
  group.add(pole);

  // Overhanging arm extending left over the right lane
  const arm = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.14, 0.14), poleMat);
  arm.position.set(-1.7, 5.2, 0);
  arm.castShadow = true;
  group.add(arm);

  // Light housing facing +Z (toward approaching driver!)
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

/**
 * Builds the entire continuous 3D neighborhood world for all 6 stages.
 */
export function buildWorld(scene) {
  const worldGroup = new THREE.Group();
  scene.add(worldGroup);

  // 1. Main Road Asphalt (from z = +18 to z = -378)
  const asphaltTex = createAsphaltTexture();
  const roadMat = new THREE.MeshStandardMaterial({
    map: asphaltTex,
    roughness: 0.88,
    metalness: 0.05,
  });
  worldGroup.add(buildTerrainStrip(-ROAD_HALF_WIDTH, ROAD_HALF_WIDTH, 18, -378, 10, 220, roadMat, 0));

  // 2. Left & Right Sidewalks + Grass margins
  const sidewalkMat = new THREE.MeshStandardMaterial({ color: 0xb8bec8, roughness: 0.9 });
  const grassMat = new THREE.MeshStandardMaterial({ color: 0x4d7c4a, roughness: 0.95 });

  // Left sidewalk & grass
  worldGroup.add(buildTerrainStrip(-8.5, -ROAD_HALF_WIDTH, 18, -378, 4, 160, sidewalkMat, 0));
  worldGroup.add(buildTerrainStrip(-34, -8.5, 18, -378, 2, 60, grassMat, 0));

  // Right sidewalk (split around driveway so driveway has distinct concrete ramp texture)
  worldGroup.add(buildTerrainStrip(ROAD_HALF_WIDTH, 8.5, 18, DRIVEWAY.zMax, 4, 12, sidewalkMat, 0));
  worldGroup.add(buildTerrainStrip(ROAD_HALF_WIDTH, 8.5, DRIVEWAY.zMin, -378, 4, 160, sidewalkMat, 0));
  worldGroup.add(buildTerrainStrip(8.5, 34, 18, DRIVEWAY.zMax, 2, 10, grassMat, 0));
  worldGroup.add(buildTerrainStrip(8.5, 34, DRIVEWAY.zMin, -378, 2, 60, grassMat, 0));

  // 3. Stage 1 Sloped Driveway & Visible Concrete Curb (A Guia da Calçada!)
  const drivewayMat = new THREE.MeshStandardMaterial({ color: 0xcbd2db, roughness: 0.85 });
  worldGroup.add(
    buildTerrainStrip(ROAD_HALF_WIDTH, DRIVEWAY.xEnd, DRIVEWAY.zMax, DRIVEWAY.zMin, 24, 10, drivewayMat, 0.004)
  );

  // Distinct painted yellow/concrete curb block right at x = 4.68 so the player clearly sees the "guia da calçada"
  const curbBlockMat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.7 });
  const curbBlock = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, DRIVEWAY.zMax - DRIVEWAY.zMin), curbBlockMat);
  curbBlock.position.set(4.68, 0.08, 0);
  curbBlock.receiveShadow = true;
  curbBlock.castShadow = true;
  worldGroup.add(curbBlock);

  // Garage / House at top of driveway (x = 14.5, z = 0)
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

  // 4. Road Markings: Center yellow dashed line
  const yellowPaintMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.7 });
  const whitePaintMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.7 });

  const dashGeo = new THREE.BoxGeometry(0.14, 0.02, 2.8);
  for (let z = 10; z >= -370; z -= 6.0) {
    // Skip crosswalks
    if ((z < -85 && z > -94) || (z < -252 && z > -262) || (z < -318 && z > -322)) continue;
    const dash = new THREE.Mesh(dashGeo, yellowPaintMat);
    dash.position.set(0, getGroundHeight(0, z) + 0.012, z);
    // Align dash pitch with hill slope
    const dy = getGroundHeight(0, z - 1) - getGroundHeight(0, z + 1);
    dash.rotation.x = Math.atan2(dy, 2);
    worldGroup.add(dash);
  }

  // Crosswalk & Stop Line helper
  function addCrosswalk(zCenter) {
    for (let x = -3.6; x <= 3.6; x += 0.9) {
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.02, 3.2), whitePaintMat);
      const y = getGroundHeight(x, zCenter) + 0.015;
      stripe.position.set(x, y, zCenter);
      const dy = getGroundHeight(x, zCenter - 1) - getGroundHeight(x, zCenter + 1);
      stripe.rotation.x = Math.atan2(dy, 2);
      worldGroup.add(stripe);
    }
    // Stop line on right lane (before crosswalk, at zCenter + 2.8)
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

  // Stage 5 Hill-Start Crosswalk & Traffic Light #2 (halfway up the 9% hill!)
  addCrosswalk(-258);
  const trafficLight2 = createTrafficLight(4.9, -260);
  trafficLight2.setState('red');
  worldGroup.add(trafficLight2.group);

  // Stage 6 Speed Bump (Lombada) yellow/black stripes
  for (let x = -4.0; x <= 4.0; x += 1.0) {
    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(0.55, 0.03, 2.2),
      yellowPaintMat
    );
    stripe.position.set(x, getGroundHeight(x, LOMBADA.zCenter) + 0.015, LOMBADA.zCenter);
    worldGroup.add(stripe);
  }

  // Stage 6 Final Parking Bay (Vaga de Estacionamento at z = -352, x = +2.3)
  const parkY = getGroundHeight(2.3, -352) + 0.02;
  const parkBorderMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 0.45,
  });
  const parkLines = [
    [2.3, -355.2, 2.8, 0.16],
    [2.3, -348.8, 2.8, 0.16],
    [0.9, -352.0, 0.16, 6.4],
    [3.7, -352.0, 0.16, 6.4],
  ];
  for (const [px, pz, w, l] of parkLines) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(w, 0.03, l), parkBorderMat);
    bar.position.set(px, parkY, pz);
    worldGroup.add(bar);
  }

  // 5. Neighborhood Buildings, Trees, and Street Lamps (for strong speed perception!)
  const houseColors = [0xfef3c7, 0xdbeafe, 0xfce7f3, 0xdcfce7, 0xfde68a, 0xe2e8f0];
  const houseMats = houseColors.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.85 }));
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x7c2d12, roughness: 0.9 });
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c4033, roughness: 0.95 });
  const foliageMat = new THREE.MeshStandardMaterial({ color: 0x2f6f3e, roughness: 0.88 });
  const lampPoleMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.6, roughness: 0.4 });

  const trunkGeo = new THREE.CylinderGeometry(0.18, 0.26, 2.4, 7);
  const foliageGeo = new THREE.DodecahedronGeometry(1.5, 0);
  const lampPoleGeo = new THREE.CylinderGeometry(0.08, 0.10, 5.2, 8);

  for (let z = 12; z >= -368; z -= 18) {
    for (const side of [-1, 1]) {
      // Leave space for the Stage 1 driveway on the right side near z = 0
      if (side === 1 && z > -10 && z < 10) continue;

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

      // Tree near sidewalk
      const tx = side * 6.8;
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

    // Street lamp every 36m
    if (Math.abs(z) % 36 === 0) {
      const lx = -5.1;
      const ly = getGroundHeight(lx, z);
      const lp = new THREE.Mesh(lampPoleGeo, lampPoleMat);
      lp.position.set(lx, ly + 2.6, z);
      worldGroup.add(lp);
    }
  }

  // 6. Floating Objective Beacon / Target Zone Ring (moves dynamically to current stage goal)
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
