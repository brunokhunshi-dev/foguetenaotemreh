// Single source of truth for terrain elevation, slopes, curb (guia), and speed bump (lombada)
// Road runs along -Z (from z = +18 down to z = -940), centered at x = 0, road width = 9m (-4.5 to +4.5).

export const ROAD_HALF_WIDTH = 4.5;
export const SIDEWALK_HEIGHT = 0.16;
export const WORLD_MAX_Z = 18;
export const WORLD_MIN_Z = -940;

// Driveway on the right side (+X) around z = 0 (-4.2 to +4.2)
export const DRIVEWAY = {
  zMin: -4.2,
  zMax: 4.2,
  curbX: 4.65,
  curbHalfWidth: 0.28,
  xStart: 4.5,
  xEnd: 14.5,
};

// Uphill hill-start section (Stage 5)
export const HILL = {
  zStart: -220,
  zEnd: -295,
  height: 5.2,
};

// Downhill engine-braking section (Stage 7)
export const DOWNHILL = {
  zStart: -355,
  zEnd: -445,
};

// Speed bump / Lombada (Stage 6)
export const LOMBADA = {
  zCenter: -320,
  halfLength: 1.6,
  height: 0.14,
};

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Returns the ground elevation Y at world (x, z).
 */
export function getGroundHeight(x, z) {
  // Base road elevation along Z:
  //   0.. -220 : flat (y = 0)
  // -220..-295 : uphill climb to y = 5.2m (Stage 5)
  // -295..-355 : upper plateau y = 5.2m (Stage 6 + lombada)
  // -355..-445 : downhill descent back to y = 0m (Stage 7)
  // -445..-940 : expressway & final urban stretch y = 0m (Stages 8-10)
  let baseRoadY = 0;
  if (z < HILL.zStart && z > DOWNHILL.zEnd) {
    if (z >= HILL.zEnd) {
      baseRoadY = smoothstep(HILL.zStart, HILL.zEnd, z) * HILL.height;
    } else if (z >= DOWNHILL.zStart) {
      baseRoadY = HILL.height;
    } else {
      baseRoadY = (1 - smoothstep(DOWNHILL.zStart, DOWNHILL.zEnd, z)) * HILL.height;
    }
  }

  // Speed bump (lombada) on the road in Stage 6
  let bumpY = 0;
  if (Math.abs(x) <= ROAD_HALF_WIDTH + 0.1) {
    const dz = Math.abs(z - LOMBADA.zCenter);
    if (dz < LOMBADA.halfLength) {
      bumpY = Math.cos((dz / LOMBADA.halfLength) * (Math.PI / 2)) * LOMBADA.height;
    }
  }

  // Driveway & Curb zone (Stage 1)
  if (x > ROAD_HALF_WIDTH && z >= DRIVEWAY.zMin && z <= DRIVEWAY.zMax) {
    const curbTransition = smoothstep(4.5, 4.95, x);
    const lipDist = Math.abs(x - 4.72);
    const lipBump = lipDist < 0.22 ? Math.cos((lipDist / 0.22) * (Math.PI / 2)) * 0.055 : 0;
    const slopeDist = Math.max(0, x - 4.95);
    const drivewaySlope = slopeDist * 0.085;
    return baseRoadY + curbTransition * SIDEWALK_HEIGHT + lipBump + drivewaySlope;
  }

  // Regular raised sidewalks outside the road
  if (Math.abs(x) > ROAD_HALF_WIDTH) {
    const edge = smoothstep(ROAD_HALF_WIDTH, ROAD_HALF_WIDTH + 0.25, Math.abs(x));
    return baseRoadY + edge * SIDEWALK_HEIGHT;
  }

  return baseRoadY + bumpY;
}

/**
 * Returns surface slope vector (dh/dx, dh/dz) via finite difference.
 */
export function getGroundSlope(x, z) {
  const eps = 0.25;
  const hx1 = getGroundHeight(x - eps, z);
  const hx2 = getGroundHeight(x + eps, z);
  const hz1 = getGroundHeight(x, z - eps);
  const hz2 = getGroundHeight(x, z + eps);
  return {
    dx: (hx2 - hx1) / (2 * eps),
    dz: (hz2 - hz1) / (2 * eps),
  };
}

/**
 * Evaluates whether a wheel at (wx, wz) is snagging on the curb lip (guia da calçada)
 * or crossing the speed bump (lombada).
 */
export function getWheelObstacleInfo(wx, wz) {
  let onCurb = false;
  let curbResistance = 0;

  if (wz >= DRIVEWAY.zMin - 0.5 && wz <= DRIVEWAY.zMax + 0.5) {
    const dist = Math.abs(wx - DRIVEWAY.curbX);
    if (dist < DRIVEWAY.curbHalfWidth) {
      onCurb = true;
      const intensity = Math.cos((dist / DRIVEWAY.curbHalfWidth) * (Math.PI / 2));
      curbResistance = 1950 * intensity;
    }
  } else if (Math.abs(wx) > ROAD_HALF_WIDTH - 0.1 && Math.abs(wx) < ROAD_HALF_WIDTH + 0.35) {
    onCurb = true;
    curbResistance = 2400;
  }

  const onLombada =
    Math.abs(wx) <= ROAD_HALF_WIDTH &&
    Math.abs(wz - LOMBADA.zCenter) < LOMBADA.halfLength;

  return { onCurb, curbResistance, onLombada };
}
