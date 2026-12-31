import type {
  CarState,
  CollisionEvent,
  DriveInput,
  LevelDef,
  ObstacleDef,
  ParkingStatus,
  ParkingZoneDef,
  ScoringResult,
  TransmissionMode,
  VehicleSpec,
  VehicleUpgradeLevels,
} from './types';

export interface Vec2 {
  x: number;
  z: number;
}

export interface EffectiveStats {
  maxSpeed: number;
  maxReverseSpeed: number;
  acceleration: number;
  brakeForce: number;
  maxSteerAngle: number;
  steerSpeed: number;
  grip: number;
}

export function getEffectiveStats(
  spec: VehicleSpec,
  upgrades?: VehicleUpgradeLevels,
): EffectiveStats {
  const eng = upgrades?.engine ?? 0;
  const brk = upgrades?.brakes ?? 0;
  const hnd = upgrades?.handling ?? 0;
  return {
    maxSpeed: spec.maxSpeed * (1 + eng * 0.08),
    maxReverseSpeed: spec.maxReverseSpeed * (1 + eng * 0.06),
    acceleration: spec.acceleration * (1 + eng * 0.11),
    brakeForce: spec.brakeForce * (1 + brk * 0.12),
    maxSteerAngle: spec.maxSteerAngle * (1 + hnd * 0.04),
    steerSpeed: spec.steerSpeed * (1 + hnd * 0.1),
    grip: spec.grip * (1 + hnd * 0.08),
  };
}

export function createInitialCarState(x: number, z: number, heading: number): CarState {
  return {
    x,
    z,
    heading,
    speed: 0,
    vx: 0,
    vz: 0,
    steerAngle: 0,
    wheelSpin: 0,
    gear: 1,
    rpm: 0.12,
    pitch: 0,
    roll: 0,
    pitchVel: 0,
    rollVel: 0,
    bounce: 0,
    bounceVel: 0,
    braking: false,
    handbraking: false,
    reversing: false,
    throttle: 0,
    damage: 0,
    steeringSmoothness: 100,
    lastSteerInput: 0,
  };
}

export function normalizeAngle(angle: number): number {
  let a = angle;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function getCarCorners(
  x: number,
  z: number,
  heading: number,
  width: number,
  length: number,
): Vec2[] {
  const hw = width * 0.5;
  const hl = length * 0.5;
  const sin = Math.sin(heading);
  const cos = Math.cos(heading);
  // Local forward is +Z -> world (sin, cos); local right is -X -> world (-cos, sin)
  const fx = sin * hl;
  const fz = cos * hl;
  const rx = -cos * hw;
  const rz = sin * hw;
  return [
    { x: x + fx + rx, z: z + fz + rz }, // front-right
    { x: x + fx - rx, z: z + fz - rz }, // front-left
    { x: x - fx - rx, z: z - fz - rz }, // rear-left
    { x: x - fx + rx, z: z - fz + rz }, // rear-right
  ];
}

function getBoxAxes(heading: number): [Vec2, Vec2] {
  const sin = Math.sin(heading);
  const cos = Math.cos(heading);
  return [
    { x: sin, z: cos }, // forward
    { x: -cos, z: sin }, // right
  ];
}

function projectCorners(corners: Vec2[], axis: Vec2): [number, number] {
  let min = corners[0].x * axis.x + corners[0].z * axis.z;
  let max = min;
  for (let i = 1; i < corners.length; i++) {
    const p = corners[i].x * axis.x + corners[i].z * axis.z;
    if (p < min) min = p;
    if (p > max) max = p;
  }
  return [min, max];
}

export interface SatResult {
  collided: boolean;
  overlap: number;
  normalX: number;
  normalZ: number;
}

/** Separating Axis Theorem check between two oriented 2D rectangles */
export function testObbObb(
  ax: number,
  az: number,
  aHeading: number,
  aWidth: number,
  aLength: number,
  bx: number,
  bz: number,
  bHeading: number,
  bWidth: number,
  bLength: number,
): SatResult {
  const cornersA = getCarCorners(ax, az, aHeading, aWidth, aLength);
  const cornersB = getCarCorners(bx, bz, bHeading, bWidth, bLength);
  const axesA = getBoxAxes(aHeading);
  const axesB = getBoxAxes(bHeading);
  const axes = [axesA[0], axesA[1], axesB[0], axesB[1]];

  let minOverlap = Infinity;
  let bestX = 0;
  let bestZ = 0;

  for (const axis of axes) {
    const [minA, maxA] = projectCorners(cornersA, axis);
    const [minB, maxB] = projectCorners(cornersB, axis);
    const overlap = Math.min(maxA, maxB) - Math.max(minA, minB);
    if (overlap <= 0) {
      return { collided: false, overlap: 0, normalX: 0, normalZ: 0 };
    }
    if (overlap < minOverlap) {
      minOverlap = overlap;
      bestX = axis.x;
      bestZ = axis.z;
    }
  }

  // Ensure normal points from B toward A (push A out of B)
  const dx = ax - bx;
  const dz = az - bz;
  if (dx * bestX + dz * bestZ < 0) {
    bestX = -bestX;
    bestZ = -bestZ;
  }

  return { collided: true, overlap: minOverlap, normalX: bestX, normalZ: bestZ };
}

/** Exact circle vs oriented rectangle test */
export function testObbCircle(
  ax: number,
  az: number,
  aHeading: number,
  aWidth: number,
  aLength: number,
  cx: number,
  cz: number,
  radius: number,
): SatResult {
  const sin = Math.sin(aHeading);
  const cos = Math.cos(aHeading);
  const dx = cx - ax;
  const dz = cz - az;
  // Transform circle center into A's local space (fwd=+Z, right=-X)
  const localZ = dx * sin + dz * cos;
  const localX = dx * -cos + dz * sin;

  const hw = aWidth * 0.5;
  const hl = aLength * 0.5;
  const clampedX = Math.max(-hw, Math.min(hw, localX));
  const clampedZ = Math.max(-hl, Math.min(hl, localZ));

  const diffX = localX - clampedX;
  const diffZ = localZ - clampedZ;
  const distSq = diffX * diffX + diffZ * diffZ;

  if (distSq >= radius * radius) {
    return { collided: false, overlap: 0, normalX: 0, normalZ: 0 };
  }

  let lnx = 0;
  let lnz = 0;
  let overlap = 0;

  if (distSq > 1e-6) {
    const dist = Math.sqrt(distSq);
    overlap = radius - dist;
    // Normal pushes A away from circle
    lnx = -diffX / dist;
    lnz = -diffZ / dist;
  } else {
    // Circle center is inside OBB
    const penX = hw - Math.abs(localX) + radius;
    const penZ = hl - Math.abs(localZ) + radius;
    if (penX < penZ) {
      overlap = penX;
      lnx = localX >= 0 ? -1 : 1;
    } else {
      overlap = penZ;
      lnz = localZ >= 0 ? -1 : 1;
    }
  }

  // Transform normal back to world space
  const normalX = lnz * sin + lnx * -cos;
  const normalZ = lnz * cos + lnx * sin;
  return { collided: true, overlap, normalX, normalZ };
}

/** Gear ratio speed caps for realistic acceleration & engine sound */
const GEAR_MAX_SPEED_FRAC = [0.22, 0.4, 0.6, 0.82, 1.0];

export function stepCarPhysics(
  car: CarState,
  input: DriveInput,
  spec: VehicleSpec,
  dt: number,
  transmission: TransmissionMode = 'auto',
  upgrades?: VehicleUpgradeLevels,
): void {
  const safeDt = Math.min(Math.max(dt, 0), 0.05);
  if (safeDt <= 0) return;

  const stats = getEffectiveStats(spec, upgrades);
  const prevSpeed = car.speed;

  // Steering input smoothing
  const targetSteer = Math.max(-1, Math.min(1, input.steer)) * stats.maxSteerAngle;
  // Slightly reduce max steer at higher speeds for realistic highway feel
  const speedRatio = Math.min(1, Math.abs(car.speed) / stats.maxSpeed);
  const speedLimitedTarget = targetSteer * (1 - speedRatio * 0.42);
  const maxDelta = stats.steerSpeed * safeDt;
  const steerDiff = speedLimitedTarget - car.steerAngle;
  if (Math.abs(steerDiff) <= maxDelta) {
    car.steerAngle = speedLimitedTarget;
  } else {
    car.steerAngle += Math.sign(steerDiff) * maxDelta;
  }

  // Smoothness metric (penalizes rapid jerky steering reversals while moving)
  const steerJerk = Math.abs(input.steer - car.lastSteerInput);
  car.lastSteerInput = input.steer;
  if (Math.abs(car.speed) > 1.2 && steerJerk > 0.75) {
    car.steeringSmoothness = Math.max(25, car.steeringSmoothness - steerJerk * 1.4);
  }

  // Manual/auto gear logic
  if (transmission === 'manual') {
    if (input.shiftUp && car.gear < 5) car.gear += 1;
    if (input.shiftDown && car.gear > -1) car.gear -= 1;
  } else {
    if (input.reverseGear) {
      car.gear = -1;
    } else if (car.gear === -1 && input.throttle > 0.05 && car.speed >= -0.25) {
      car.gear = 1;
    } else if (car.gear <= 0 && input.throttle > 0.05) {
      car.gear = 1;
    } else if (car.gear >= 1) {
      const frac = Math.max(0, car.speed) / stats.maxSpeed;
      let targetGear = 1;
      for (let i = 0; i < GEAR_MAX_SPEED_FRAC.length - 1; i++) {
        if (frac > GEAR_MAX_SPEED_FRAC[i] * 0.92) targetGear = i + 2;
      }
      car.gear = targetGear;
    }
  }

  // Longitudinal acceleration, braking, reverse, handbrake
  let accel = 0;
  car.braking = false;
  car.reversing = car.gear === -1;
  car.handbraking = input.handbrake;
  car.throttle = input.throttle;

  const isAuto = transmission === 'auto';

  if (isAuto) {
    if (input.reverseGear) {
      // Dedicated Reverse gear mode (R)
      if (input.throttle > 0.01) {
        if (car.speed > 0.3) {
          accel = -stats.brakeForce * input.throttle;
          car.braking = true;
        } else {
          accel = -stats.acceleration * 0.72 * input.throttle;
        }
      }
      if (input.brake > 0.01) {
        car.braking = true;
        if (Math.abs(car.speed) > 0.05) {
          accel -= Math.sign(car.speed) * stats.brakeForce * input.brake;
        }
      }
    } else {
      // Drive mode (D): W/Up accelerates forward, S/Down brakes then reverses
      if (input.throttle > 0.01) {
        if (car.speed < -0.25) {
          accel = stats.brakeForce * input.throttle;
          car.braking = true;
        } else {
          accel = stats.acceleration * input.throttle;
        }
      }
      if (input.brake > 0.01) {
        if (car.speed > 0.35) {
          accel = -stats.brakeForce * input.brake;
          car.braking = true;
        } else {
          // Seamless reverse when holding S/Down while stopped
          car.gear = -1;
          car.reversing = true;
          accel = -stats.acceleration * 0.65 * input.brake;
        }
      }
    }
  } else {
    // Manual transmission
    if (car.gear === -1) {
      if (input.throttle > 0.01) accel = -stats.acceleration * 0.7 * input.throttle;
    } else if (car.gear >= 1) {
      const gearMax = stats.maxSpeed * GEAR_MAX_SPEED_FRAC[car.gear - 1];
      if (input.throttle > 0.01 && car.speed < gearMax) {
        const torqueScale = 1.15 - (car.gear - 1) * 0.12;
        accel = stats.acceleration * torqueScale * input.throttle;
      }
    }
    if (input.brake > 0.01) {
      car.braking = true;
      if (Math.abs(car.speed) > 0.05) {
        accel -= Math.sign(car.speed) * stats.brakeForce * input.brake;
      }
    }
  }

  // Handbrake overrides with strong deceleration
  if (input.handbrake) {
    car.braking = true;
    if (Math.abs(car.speed) > 0.05) {
      accel -= Math.sign(car.speed) * stats.brakeForce * 1.18;
    } else {
      car.speed = 0;
    }
  }

  // Rolling resistance + aerodynamic drag
  const rollingDrag = 1.85;
  const aeroDrag = 0.025 * car.speed * Math.abs(car.speed);
  if (input.throttle < 0.01 && input.brake < 0.01 && !input.handbrake) {
    if (Math.abs(car.speed) < rollingDrag * safeDt) {
      car.speed = 0;
    } else {
      accel -= Math.sign(car.speed) * rollingDrag;
    }
  } else {
    accel -= rollingDrag * Math.sign(car.speed) * 0.25;
  }
  accel -= aeroDrag;

  car.speed += accel * safeDt;

  // Clamp deadband when braking near zero so car stops cleanly
  if ((input.handbrake || (car.braking && input.throttle < 0.05)) && Math.abs(car.speed) < 0.18 && Math.sign(car.speed) !== Math.sign(prevSpeed)) {
    car.speed = 0;
  }

  // Clamp top speeds
  car.speed = Math.max(-stats.maxReverseSpeed, Math.min(stats.maxSpeed, car.speed));

  // Realistic bicycle / Ackermann steering kinematics
  const angularVel =
    (car.speed / spec.wheelbase) *
    Math.tan(car.steerAngle) *
    (input.handbrake ? 1.25 : 1.0);
  car.heading = normalizeAngle(car.heading + angularVel * safeDt);

  const fwdX = Math.sin(car.heading);
  const fwdZ = Math.cos(car.heading);
  car.vx = fwdX * car.speed;
  car.vz = fwdZ * car.speed;

  car.x += car.vx * safeDt;
  car.z += car.vz * safeDt;

  // Wheel spin (radians)
  car.wheelSpin += (car.speed / spec.wheelRadius) * safeDt;

  // Engine RPM normalization (0.12 idle .. 1.0 redline)
  if (car.gear === -1) {
    const revFrac = Math.min(1, Math.abs(car.speed) / stats.maxReverseSpeed);
    car.rpm = 0.14 + revFrac * 0.72 + input.throttle * 0.08;
  } else if (car.gear === 0) {
    car.rpm = 0.12 + input.throttle * 0.65;
  } else {
    const gearMin = car.gear === 1 ? 0 : stats.maxSpeed * GEAR_MAX_SPEED_FRAC[car.gear - 2] * 0.7;
    const gearMax = stats.maxSpeed * GEAR_MAX_SPEED_FRAC[car.gear - 1];
    const ratio = Math.max(0, Math.min(1, (Math.abs(car.speed) - gearMin) / Math.max(1, gearMax - gearMin)));
    car.rpm = 0.14 + ratio * 0.78 + input.throttle * 0.08;
  }
  car.rpm = Math.min(1, Math.max(0.1, car.rpm));

  // Second-order suspension body pitch (dive on brake, squat on accel) & roll (cornering)
  const longAccel = (car.speed - prevSpeed) / safeDt;
  const latAccel = car.speed * angularVel;
  const targetPitch = Math.max(-0.045, Math.min(0.045, -longAccel * 0.0036));
  const targetRoll = Math.max(-0.055, Math.min(0.055, latAccel * 0.0065));

  const k = spec.suspensionStiffness;
  const c = spec.suspensionDamping;
  car.pitchVel += ((targetPitch - car.pitch) * k - car.pitchVel * c) * safeDt;
  car.pitch += car.pitchVel * safeDt;
  car.rollVel += ((targetRoll - car.roll) * k - car.rollVel * c) * safeDt;
  car.roll += car.rollVel * safeDt;

  // Vertical bounce settling
  car.bounceVel += (-car.bounce * (k * 1.4) - car.bounceVel * (c * 1.2)) * safeDt;
  car.bounce += car.bounceVel * safeDt;
}

export function resolveCarCollisions(
  car: CarState,
  spec: VehicleSpec,
  level: LevelDef,
): CollisionEvent[] {
  const events: CollisionEvent[] = [];
  const halfArenaW = level.arenaWidth * 0.5;
  const halfArenaL = level.arenaLength * 0.5;

  // Check obstacles
  for (const obs of level.obstacles) {
    // Broadphase skip
    const dx = car.x - obs.x;
    const dz = car.z - obs.z;
    const maxDist = spec.length + Math.max(obs.width, obs.length, (obs.radius ?? 0) * 2) + 0.5;
    if (dx * dx + dz * dz > maxDist * maxDist) continue;

    let res: SatResult;
    if (obs.radius && obs.radius > 0) {
      res = testObbCircle(
        car.x,
        car.z,
        car.heading,
        spec.width,
        spec.length,
        obs.x,
        obs.z,
        obs.radius,
      );
    } else {
      res = testObbObb(
        car.x,
        car.z,
        car.heading,
        spec.width,
        spec.length,
        obs.x,
        obs.z,
        obs.rotation,
        obs.width,
        obs.length,
      );
    }

    if (res.collided) {
      car.x += res.normalX * (res.overlap + 0.01);
      car.z += res.normalZ * (res.overlap + 0.01);

      const impactSpeed = Math.abs(car.vx * res.normalX + car.vz * res.normalZ);
      // Bounce / deflect velocity along forward axis
      const fwdX = Math.sin(car.heading);
      const fwdZ = Math.cos(car.heading);
      const dotFwd = fwdX * res.normalX + fwdZ * res.normalZ;
      if (dotFwd * car.speed < 0) {
        car.speed = -car.speed * 0.25;
      } else {
        car.speed *= 0.5;
      }
      car.vx = fwdX * car.speed;
      car.vz = fwdZ * car.speed;

      // Suspension jolt on impact
      if (impactSpeed > 0.4) {
        car.bounceVel -= Math.min(1.2, impactSpeed * 0.16);
        car.damage = Math.min(100, car.damage + Math.max(2, impactSpeed * 3.8));
        car.steeringSmoothness = Math.max(15, car.steeringSmoothness - Math.min(12, impactSpeed * 2));
        events.push({
          obstacleId: obs.id,
          obstacleType: obs.type,
          impactSpeed,
          normalX: res.normalX,
          normalZ: res.normalZ,
          contactX: car.x - res.normalX * (spec.width * 0.4),
          contactZ: car.z - res.normalZ * (spec.width * 0.4),
        });
      }
    }
  }

  // Keep car inside arena perimeter walls
  const corners = getCarCorners(car.x, car.z, car.heading, spec.width, spec.length);
  let pushX = 0;
  let pushZ = 0;
  for (const c of corners) {
    if (c.x < -halfArenaW + 0.6) pushX = Math.max(pushX, -halfArenaW + 0.6 - c.x);
    if (c.x > halfArenaW - 0.6) pushX = Math.min(pushX, halfArenaW - 0.6 - c.x);
    if (c.z < -halfArenaL + 0.6) pushZ = Math.max(pushZ, -halfArenaL + 0.6 - c.z);
    if (c.z > halfArenaL - 0.6) pushZ = Math.min(pushZ, halfArenaL - 0.6 - c.z);
  }
  if (pushX !== 0 || pushZ !== 0) {
    car.x += pushX;
    car.z += pushZ;
    const impactSpeed = Math.abs(car.speed);
    if (impactSpeed > 0.8) {
      car.speed *= -0.2;
      car.damage = Math.min(100, car.damage + Math.max(2, impactSpeed * 2.5));
      events.push({
        obstacleId: 'arena_wall',
        obstacleType: 'wall',
        impactSpeed,
        normalX: Math.sign(pushX),
        normalZ: Math.sign(pushZ),
        contactX: car.x,
        contactZ: car.z,
      });
    } else {
      car.speed = 0;
    }
  }

  return events;
}

export function evaluateParking(
  car: CarState,
  spec: VehicleSpec,
  zone: ParkingZoneDef,
  currentHoldProgress: number,
  dt: number,
  isFreeDrive = false,
): ParkingStatus {
  const dx = car.x - zone.x;
  const dz = car.z - zone.z;
  const dist = Math.hypot(dx, dz);

  if (isFreeDrive) {
    return {
      inside: false,
      positionError: dist,
      angleErrorDeg: 0,
      alignmentScore: 0,
      speedOk: Math.abs(car.speed) < 0.7,
      wrongDirection: false,
      distanceToZone: dist,
      progress: 0,
      completed: false,
    };
  }

  // Transform car center into zone's local space
  const sin = Math.sin(zone.heading);
  const cos = Math.cos(zone.heading);
  const localZ = dx * sin + dz * cos;
  const localX = dx * -cos + dz * sin;

  const angleDiffFwd = Math.abs(normalizeAngle(car.heading - zone.heading));
  const angleDiffRev = Math.abs(normalizeAngle(car.heading - (zone.heading + Math.PI)));
  const useRev = Boolean(zone.allowReverseHeading) && angleDiffRev < angleDiffFwd;
  const angleDiff = useRev ? angleDiffRev : angleDiffFwd;
  const angleErrorDeg = (angleDiff * 180) / Math.PI;
  const wrongDirection = !zone.allowReverseHeading && angleErrorDeg > 95;

  // Check center containment with generous margins scaled by vehicle size
  const marginX = Math.max(0.32, (zone.width - spec.width) * 0.55 + 0.12);
  const marginZ = Math.max(0.38, (zone.length - spec.length) * 0.55 + 0.18);
  const inside = Math.abs(localX) <= marginX && Math.abs(localZ) <= marginZ;

  // Compute alignment score 0..100
  const posNorm = Math.max(0, 1 - Math.hypot(localX / Math.max(0.5, marginX), localZ / Math.max(0.5, marginZ)) * 0.7);
  const angNorm = Math.max(0, 1 - angleErrorDeg / 28);
  const alignmentScore = inside
    ? Math.round(Math.max(0, Math.min(100, (posNorm * 0.55 + angNorm * 0.45) * 100)))
    : Math.round(Math.max(0, 100 - dist * 12) * 0.4);

  const angleOk = angleErrorDeg <= 14;
  const speedOk = Math.abs(car.speed) < 0.75;
  const ready = inside && angleOk && speedOk;

  const HOLD_DURATION = 0.65;
  let progress = currentHoldProgress;
  if (ready) {
    progress = Math.min(1, progress + dt / HOLD_DURATION);
  } else {
    progress = Math.max(0, progress - dt * 1.8);
  }

  return {
    inside,
    positionError: Math.hypot(localX, localZ),
    angleErrorDeg,
    alignmentScore,
    speedOk,
    wrongDirection,
    distanceToZone: dist,
    progress,
    completed: progress >= 1,
  };
}

export function calculateScore(
  level: LevelDef,
  timeTaken: number,
  collisions: number,
  alignment: number,
  smoothness: number,
  passed: boolean,
): ScoringResult {
  if (!passed) {
    return {
      passed: false,
      stars: 0,
      timeTaken,
      collisions,
      accuracy: Math.max(0, Math.round(alignment)),
      alignment: Math.max(0, Math.round(alignment)),
      smoothness: Math.max(0, Math.round(smoothness)),
      coinsEarned: Math.max(10, Math.round(level.coinReward * 0.1)),
      reason: 'time_up',
    };
  }

  const timeFactor = timeTaken <= level.parTime ? 1 : Math.max(0.4, 1 - (timeTaken - level.parTime) / Math.max(20, level.timeLimit - level.parTime));
  const collisionPenalty = Math.min(60, collisions * 20);
  const accuracy = Math.max(25, Math.min(100, Math.round(alignment * 0.65 + (100 - collisionPenalty) * 0.35)));

  let stars: 1 | 2 | 3 = 1;
  if (collisions === 0 && timeTaken <= level.parTime * 1.15 && alignment >= 68) {
    stars = 3;
  } else if (collisions <= 1 && timeTaken <= level.timeLimit * 0.85) {
    stars = 2;
  }

  const starMultiplier = stars === 3 ? 1.5 : stars === 2 ? 1.15 : 0.85;
  const coinsEarned = Math.round(level.coinReward * starMultiplier * (0.75 + timeFactor * 0.25));

  return {
    passed: true,
    stars,
    timeTaken,
    collisions,
    accuracy,
    alignment: Math.max(0, Math.min(100, Math.round(alignment))),
    smoothness: Math.max(0, Math.min(100, Math.round(smoothness))),
    coinsEarned,
    reason: 'parked',
  };
}
