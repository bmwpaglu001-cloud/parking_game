import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateScore,
  createInitialCarState,
  evaluateParking,
  getEffectiveStats,
  resolveCarCollisions,
  stepCarPhysics,
  testObbCircle,
  testObbObb,
} from './physics';
import { ALL_LEVELS } from './levels';
import { VEHICLE_SPECS } from './vehicles';

test('car accelerates forward along +Z when heading = 0', () => {
  const spec = VEHICLE_SPECS.hatchback;
  const car = createInitialCarState(0, 0, 0);
  for (let i = 0; i < 40; i++) {
    stepCarPhysics(car, { throttle: 1, brake: 0, steer: 0, handbrake: false }, spec, 0.02, 'auto');
  }
  assert.ok(car.speed > 4, `Expected speed > 4, got ${car.speed}`);
  assert.ok(car.z > 1.5, `Expected z > 1.5, got ${car.z}`);
  assert.ok(Math.abs(car.x) < 0.01, `Expected x near 0, got ${car.x}`);
});

test('steering left increases heading and curves car toward +X', () => {
  const spec = VEHICLE_SPECS.sedan;
  const car = createInitialCarState(0, 0, 0);
  for (let i = 0; i < 60; i++) {
    stepCarPhysics(car, { throttle: 1, brake: 0, steer: 1, handbrake: false }, spec, 0.02, 'auto');
  }
  assert.ok(car.heading > 0.2, `Expected positive heading when steering left, got ${car.heading}`);
  assert.ok(car.x > 0.5, `Expected positive X curve, got ${car.x}`);
});

test('reverse gear moves car backward smoothly', () => {
  const spec = VEHICLE_SPECS.suv;
  const car = createInitialCarState(0, 10, 0);
  for (let i = 0; i < 40; i++) {
    stepCarPhysics(
      car,
      { throttle: 1, brake: 0, steer: 0, handbrake: false, reverseGear: true },
      spec,
      0.02,
      'auto',
    );
  }
  assert.equal(car.gear, -1);
  assert.equal(car.reversing, true);
  assert.ok(car.speed < -2, `Expected negative speed in reverse, got ${car.speed}`);
  assert.ok(car.z < 9.5, `Expected z < 9.5, got ${car.z}`);
});

test('handbrake stops a moving vehicle cleanly', () => {
  const spec = VEHICLE_SPECS.sports;
  const car = createInitialCarState(0, 0, 0);
  car.speed = 10;
  for (let i = 0; i < 60; i++) {
    stepCarPhysics(car, { throttle: 0, brake: 0, steer: 0, handbrake: true }, spec, 0.02, 'auto');
  }
  assert.equal(car.speed, 0);
});

test('upgrades improve effective vehicle stats', () => {
  const base = getEffectiveStats(VEHICLE_SPECS.hatchback);
  const upgraded = getEffectiveStats(VEHICLE_SPECS.hatchback, { engine: 3, brakes: 3, handling: 3 });
  assert.ok(upgraded.maxSpeed > base.maxSpeed);
  assert.ok(upgraded.acceleration > base.acceleration);
  assert.ok(upgraded.brakeForce > base.brakeForce);
  assert.ok(upgraded.steerSpeed > base.steerSpeed);
});

test('OBB-OBB and OBB-Circle collision detection catch overlaps accurately', () => {
  const hitBox = testObbObb(0, 0, 0, 1.8, 4.2, 0.5, 3.0, 0, 1.8, 4.2);
  assert.equal(hitBox.collided, true);
  assert.ok(hitBox.overlap > 0);

  const missBox = testObbObb(0, 0, 0, 1.8, 4.2, 5, 0, 0, 1.8, 4.2);
  assert.equal(missBox.collided, false);

  const hitCircle = testObbCircle(0, 0, 0, 1.8, 4.2, 0.8, 2.0, 0.3);
  assert.equal(hitCircle.collided, true);

  const missCircle = testObbCircle(0, 0, 0, 1.8, 4.2, 3.0, 3.0, 0.3);
  assert.equal(missCircle.collided, false);
});

test('all 56 missions have collision-free spawns and clear parking zones', () => {
  assert.equal(ALL_LEVELS.length, 56);
  const largestSpec = VEHICLE_SPECS.luxury;

  for (const level of ALL_LEVELS) {
    // Spawn must not collide with any obstacle
    const spawnCar = createInitialCarState(level.spawn.x, level.spawn.z, level.spawn.heading);
    const spawnHits = resolveCarCollisions(spawnCar, largestSpec, level);
    assert.equal(
      spawnHits.length,
      0,
      `Level ${level.id} (${level.title}) spawn collides with obstacle(s): ${spawnHits.map((h) => h.obstacleId).join(', ')}`,
    );

    // Parking zone center must fit the vehicle without overlapping obstacles
    const parkedCar = createInitialCarState(
      level.parkingZone.x,
      level.parkingZone.z,
      level.parkingZone.heading,
    );
    const parkHits = resolveCarCollisions(parkedCar, VEHICLE_SPECS.hatchback, level);
    assert.equal(
      parkHits.length,
      0,
      `Level ${level.id} (${level.title}) parking zone overlaps obstacle(s): ${parkHits.map((h) => h.obstacleId).join(', ')}`,
    );
  }
});

test('parking evaluation completes when aligned and stopped for hold duration', () => {
  const spec = VEHICLE_SPECS.hatchback;
  const zone = {
    x: 0,
    z: 12,
    width: 3.2,
    length: 6.0,
    heading: 0,
    allowReverseHeading: false,
    hint: 'forward' as const,
  };
  const car = createInitialCarState(0, 12, 0.04);
  car.speed = 0;

  let progress = 0;
  let status = evaluateParking(car, spec, zone, progress, 0.05, false);
  assert.equal(status.inside, true);
  assert.ok(status.alignmentScore > 80);

  for (let i = 0; i < 20; i++) {
    status = evaluateParking(car, spec, zone, progress, 0.05, false);
    progress = status.progress;
  }
  assert.equal(status.completed, true);
});

test('scoring awards 3 stars for clean fast park and fewer stars on collisions', () => {
  const level = ALL_LEVELS[0];
  const threeStar = calculateScore(level, level.parTime * 0.8, 0, 96, 94, true);
  assert.equal(threeStar.stars, 3);
  assert.ok(threeStar.coinsEarned >= level.coinReward);

  const oneStar = calculateScore(level, level.timeLimit * 0.95, 3, 72, 60, true);
  assert.equal(oneStar.stars, 1);

  const fail = calculateScore(level, level.timeLimit, 2, 10, 50, false);
  assert.equal(fail.stars, 0);
  assert.equal(fail.passed, false);
});
