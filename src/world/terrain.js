// Single source of truth for terrain elevation, slopes, curb (guia), and speed bump (lombada)
// Road runs along -Z (from z = +15 down to z = -380), centered at x = 0, road width = 9m (-4.5 to +4.5).

export const ROAD_HALF_WIDTH = 4.5;
export const SIDEWALK_HEIGHT = 0.16;

// Driveway on the right side (+X) around z = 0 (-4.2 to +4.2)
export const DRIVEWAY = {
  zMin: -4.2,
  zMax: 4.2,
  curbX: 4.65,       // Where the curb lip sits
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
  // Base road elevation along Z (flat until -220, smooth uphill to -295, flat plateau after)
  let baseRoadY = 0;
  if (z < HILL.zStart) {
    if (z <= HILL.zEnd) {
      baseRoadY = HILL.height;
    } else {
      const t = smoothstep(HILL.zStart, HILL.zEnd, z);
      baseRoadY = t * HILL.height;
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
    // Curb lip right at x = 4.5 .. 4.95
    const curbTransition = smoothstep(4.5, 4.95, x);
    // Plus a slight lip bump right at x = 4.72 so tires visibly rise/catch
    const lipDist = Math.abs(x - 4.72);
    const lipBump = lipDist < 0.22 ? Math.cos((lipDist / 0.22) * (Math.PI / 2)) * 0.055 : 0;

    // Sloped driveway from x=4.95 (y=0.16) up to x=14.5 (y=0.95)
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
 * Returns { onCurb, curbResistance, onLombada }.
 */
export function getWheelObstacleInfo(wx, wz) {
  let onCurb = false;
  let curbResistance = 0;

  // Driveway curb lip (where tire catches when reversing off the sloped sidewalk)
  if (wz >= DRIVEWAY.zMin - 0.5 && wz <= DRIVEWAY.zMax + 0.5) {
    const dist = Math.abs(wx - DRIVEWAY.curbX);
    if (dist < DRIVEWAY.curbHalfWidth) {
      onCurb = true;
      // Bell-shaped resistance peak at the curb edge: requires real bite-point torque to overcome smoothly!
      const intensity = Math.cos((dist / DRIVEWAY.curbHalfWidth) * (Math.PI / 2));
      curbResistance = 1950 * intensity; // Newtons of rolling snag resistance per wheel on the lip
    }
  } else if (Math.abs(wx) > ROAD_HALF_WIDTH - 0.1 && Math.abs(wx) < ROAD_HALF_WIDTH + 0.35) {
    // Normal high sidewalk curb along the rest of the street
    onCurb = true;
    curbResistance = 2400;
  }

  const onLombada =
    Math.abs(wx) <= ROAD_HALF_WIDTH &&
    Math.abs(wz - LOMBADA.zCenter) < LOMBADA.halfLength;

  return { onCurb, curbResistance, onLombada };
}
