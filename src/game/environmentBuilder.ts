import * as THREE from 'three';
import type { LevelDef, LightingPreset, ObstacleDef } from './types';
import type { ProceduralTextureSet } from './textures';
import { VEHICLE_SPECS } from './vehicles';
import { buildCarModel } from './carBuilder';

export interface BuiltEnvironment {
  group: THREE.Group;
  parkingZoneFrameMat: THREE.MeshStandardMaterial;
  parkingZoneFillMat: THREE.MeshBasicMaterial;
  parkingBeacons: THREE.Mesh[];
  arrowGroup: THREE.Group;
  applyLighting: (preset: LightingPreset) => void;
  dispose: () => void;
}

export function buildEnvironment(
  level: LevelDef,
  textures: ProceduralTextureSet,
  isSoftwareGl: boolean,
): BuiltEnvironment {
  const group = new THREE.Group();
  const disposables: { dispose: () => void }[] = [];
  const childDisposers: (() => void)[] = [];

  const isIndoor = level.theme === 'underground' || level.theme === 'multi_level';
  const w = level.arenaWidth;
  const l = level.arenaLength;

  // 1. Extended Ground Surround (prevents floating world edge in outdoor themes)
  const surroundGeo = new THREE.PlaneGeometry(340, 340);
  const surroundMat = new THREE.MeshStandardMaterial({
    color: isIndoor ? 0x1a1e24 : 0x3b483d,
    roughness: 0.96,
    metalness: 0.02,
  });
  const surround = new THREE.Mesh(surroundGeo, surroundMat);
  surround.rotation.x = -Math.PI * 0.5;
  surround.position.y = -0.06;
  group.add(surround);
  disposables.push(surroundGeo, surroundMat);

  // 2. Main Playable Asphalt / Concrete Surface
  const floorGeo = new THREE.PlaneGeometry(w, l);
  const floorMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: isIndoor ? textures.concreteMap : textures.asphaltMap,
    bumpMap: isIndoor ? textures.concreteBump : textures.asphaltBump,
    bumpScale: isIndoor ? 0.018 : 0.028,
    roughnessMap: isIndoor ? undefined : textures.asphaltRough,
    roughness: isIndoor ? 0.58 : 0.88,
    metalness: isIndoor ? 0.08 : 0.04,
  });
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.rotation.x = -Math.PI * 0.5;
  floor.receiveShadow = !isSoftwareGl;
  group.add(floor);
  disposables.push(floorGeo, floorMat);

  // Crisp perimeter painted line markings
  const stripeMat = new THREE.MeshStandardMaterial({
    color: 0xe6e9ed,
    roughness: 0.72,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const yellowLineMat = new THREE.MeshStandardMaterial({
    color: 0xe5b228,
    roughness: 0.68,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  disposables.push(stripeMat, yellowLineMat);

  // Center lane dashed stripes
  const dashGeo = new THREE.PlaneGeometry(0.18, 2.2);
  for (let z = -l * 0.42; z <= l * 0.42; z += 4.6) {
    const dash = new THREE.Mesh(dashGeo, yellowLineMat);
    dash.rotation.x = -Math.PI * 0.5;
    dash.position.set(0, 0.012, z);
    group.add(dash);
  }
  disposables.push(dashGeo);

  // Side lane lines
  const sideLineGeo = new THREE.PlaneGeometry(0.16, l - 4);
  for (const sx of [-w * 0.36, w * 0.36]) {
    const sl = new THREE.Mesh(sideLineGeo, stripeMat);
    sl.rotation.x = -Math.PI * 0.5;
    sl.position.set(sx, 0.012, 0);
    group.add(sl);
  }
  disposables.push(sideLineGeo);

  // 3. Perimeter Curbs & Low Retaining Walls
  const curbMat = new THREE.MeshStandardMaterial({
    color: 0x8e96a0,
    roughness: 0.85,
    metalness: 0.05,
  });
  const wallH = isIndoor ? 4.4 : 0.75;
  const wallMat = new THREE.MeshStandardMaterial({
    color: isIndoor ? 0x626973 : 0x7b838d,
    roughness: 0.86,
    metalness: 0.04,
  });
  disposables.push(curbMat, wallMat);

  const addBoundaryWall = (bx: number, bz: number, bw: number, bl: number) => {
    const wg = new THREE.BoxGeometry(bw, wallH, bl);
    const wm = new THREE.Mesh(wg, wallMat);
    wm.position.set(bx, wallH * 0.5, bz);
    wm.receiveShadow = !isSoftwareGl;
    wm.castShadow = !isSoftwareGl;
    group.add(wm);
    disposables.push(wg);

    // Subtle yellow safety stripe band on indoor garage walls
    if (isIndoor) {
      const sg = new THREE.BoxGeometry(bw + 0.04, 0.32, bl + 0.04);
      const sm = new THREE.Mesh(sg, yellowLineMat);
      sm.position.set(bx, 1.05, bz);
      group.add(sm);
      disposables.push(sg);
    }
  };
  addBoundaryWall(0, -l * 0.5 - 0.3, w + 1.2, 0.6);
  addBoundaryWall(0, l * 0.5 + 0.3, w + 1.2, 0.6);
  addBoundaryWall(-w * 0.5 - 0.3, 0, 0.6, l);
  addBoundaryWall(w * 0.5 + 0.3, 0, 0.6, l);

  // 4. Indoor Garage Ceiling Slab & Overhead LED Strip Lights
  const ceilingLightMats: THREE.MeshStandardMaterial[] = [];
  if (isIndoor) {
    const ceilGeo = new THREE.BoxGeometry(w + 1.4, 0.45, l + 1.4);
    const ceilMat = new THREE.MeshStandardMaterial({
      color: 0x3b4048,
      roughness: 0.92,
    });
    const ceil = new THREE.Mesh(ceilGeo, ceilMat);
    ceil.position.set(0, 4.55, 0);
    group.add(ceil);
    disposables.push(ceilGeo, ceilMat);

    // Structural ceiling beams & LED tubes
    const beamGeo = new THREE.BoxGeometry(w, 0.34, 0.5);
    const ledGeo = new THREE.BoxGeometry(0.18, 0.06, 4.2);
    const ledMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      emissive: 0xe6f0ff,
      emissiveIntensity: 1.5,
      roughness: 0.2,
    });
    ceilingLightMats.push(ledMat);
    disposables.push(beamGeo, ledGeo, ledMat);

    for (let z = -l * 0.38; z <= l * 0.38; z += 9) {
      const beam = new THREE.Mesh(beamGeo, ceilMat);
      beam.position.set(0, 4.22, z);
      group.add(beam);
      for (const lx of [-w * 0.28, 0, w * 0.28]) {
        const led = new THREE.Mesh(ledGeo, ledMat);
        led.position.set(lx, 4.28, z + 2.2);
        group.add(led);
      }
    }
  }

  // 5. Outdoor Surrounding City Buildings, Street Lamps & Instanced Trees
  const facadeMats: THREE.MeshStandardMaterial[] = [];
  const lampBulbMats: THREE.MeshStandardMaterial[] = [];

  if (!isIndoor) {
    const facadeMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: level.defaultLighting === 'night' ? textures.facadeNightMap : textures.facadeDayMap,
      roughness: 0.45,
      metalness: 0.22,
    });
    facadeMats.push(facadeMat);
    const roofMat = new THREE.MeshStandardMaterial({
      color: 0x3b424c,
      roughness: 0.88,
    });
    disposables.push(facadeMat, roofMat);

    // Ring of realistic buildings around the perimeter (framed as skyline vista!)
    const buildingDefs: [number, number, number, number, number][] = [
      [-w * 0.5 - 16, 18, 18, 22, 16],
      [-w * 0.5 - 18, -8, 16, 14, 18],
      [w * 0.5 + 16, 16, 18, 26, 18],
      [w * 0.5 + 18, -10, 16, 18, 16],
      [-14, l * 0.5 + 18, 20, 28, 14],
      [14, l * 0.5 + 20, 22, 34, 14],
      [0, l * 0.5 + 32, 16, 42, 14],
      [-12, -l * 0.5 - 20, 18, 16, 14],
      [14, -l * 0.5 - 20, 18, 20, 14],
    ];
    for (const [bx, bz, bw, bh, bd] of buildingDefs) {
      const bg = new THREE.BoxGeometry(bw, bh, bd);
      const bm = new THREE.Mesh(bg, facadeMat);
      bm.position.set(bx, bh * 0.5, bz);
      group.add(bm);
      const rg = new THREE.BoxGeometry(bw + 0.6, 0.7, bd + 0.6);
      const rm = new THREE.Mesh(rg, roofMat);
      rm.position.set(bx, bh + 0.35, bz);
      group.add(rm);
      disposables.push(bg, rg);
    }

    // Perimeter Street Lamps
    const poleGeo = new THREE.CylinderGeometry(0.09, 0.12, 6.2, 10);
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x2c333d, metalness: 0.7, roughness: 0.4 });
    const armGeo = new THREE.BoxGeometry(1.4, 0.1, 0.14);
    const bulbGeo = new THREE.BoxGeometry(0.55, 0.1, 0.24);
    const bulbMat = new THREE.MeshStandardMaterial({
      color: 0xfff3d4,
      emissive: 0xffd580,
      emissiveIntensity: level.defaultLighting === 'night' || level.defaultLighting === 'dusk' ? 1.8 : 0.2,
      roughness: 0.2,
    });
    lampBulbMats.push(bulbMat);
    disposables.push(poleGeo, poleMat, armGeo, bulbGeo, bulbMat);

    for (const side of [-1, 1]) {
      for (let z = -l * 0.34; z <= l * 0.34; z += 16) {
        const lx = side * (w * 0.5 + 0.9);
        const pole = new THREE.Mesh(poleGeo, poleMat);
        pole.position.set(lx, 3.1, z);
        group.add(pole);

        const arm = new THREE.Mesh(armGeo, poleMat);
        arm.position.set(lx - side * 0.65, 6.1, z);
        group.add(arm);

        const bulb = new THREE.Mesh(bulbGeo, bulbMat);
        bulb.position.set(lx - side * 1.15, 6.0, z);
        group.add(bulb);
      }
    }

    // Multi-cluster realistic botanical trees around outdoor perimeter
    const treeCoords: [number, number][] = [];
    for (let i = -3; i <= 3; i++) {
      treeCoords.push([-w * 0.5 - 5.2, i * 10]);
      treeCoords.push([w * 0.5 + 5.2, i * 10]);
    }
    for (let i = -2; i <= 2; i++) {
      treeCoords.push([i * 11, l * 0.5 + 5.2]);
    }
    const trunkGeo = new THREE.CylinderGeometry(0.16, 0.28, 2.5, 8);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x3f2d20, roughness: 0.94 });
    const canopyGeo = new THREE.DodecahedronGeometry(1.35, 1);
    const canopyMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, metalness: 0.0 });
    const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCoords.length);
    const canopyInst = new THREE.InstancedMesh(canopyGeo, canopyMat, treeCoords.length * 3);
    const dummy = new THREE.Object3D();
    const tint = new THREE.Color();
    treeCoords.forEach(([tx, tz], i) => {
      const s = 0.85 + ((i * 37) % 30) / 100;
      dummy.position.set(tx, 1.25 * s, tz);
      dummy.scale.set(s, s, s);
      dummy.rotation.set(0, i * 1.1, 0);
      dummy.updateMatrix();
      trunkInst.setMatrixAt(i, dummy.matrix);

      // 3 overlapping foliage clusters per tree for natural irregular crown silhouette
      const offsets: [number, number, number, number][] = [
        [0, 3.45 * s, 0, 1.12 * s],
        [-0.85 * s, 2.9 * s, 0.4 * s, 0.88 * s],
        [0.8 * s, 3.0 * s, -0.35 * s, 0.84 * s],
      ];
      offsets.forEach(([ox, oy, oz, os], cIdx) => {
        const idx = i * 3 + cIdx;
        dummy.position.set(tx + ox, oy, tz + oz);
        dummy.scale.set(os * 1.05, os * 0.88, os);
        dummy.rotation.set(cIdx * 0.5, i * 0.9 + cIdx, 0);
        dummy.updateMatrix();
        canopyInst.setMatrixAt(idx, dummy.matrix);
        tint.setHSL(
          0.27 + ((i * 13 + cIdx * 7) % 6) * 0.01,
          0.36,
          0.16 + ((i * 11 + cIdx * 5) % 8) * 0.012,
        );
        canopyInst.setColorAt(idx, tint);
      });
    });
    trunkInst.computeBoundingSphere();
    canopyInst.computeBoundingSphere();
    group.add(trunkInst, canopyInst);
    disposables.push(trunkGeo, trunkMat, canopyGeo, canopyMat);
  }

  // 6. Highlighted Target Parking Zone (Crisp animated bay + beacons + directional arrow)
  const pz = level.parkingZone;
  const parkingZoneFillMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    map: textures.parkingBayMap,
    transparent: true,
    opacity: 0.88,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const parkingZoneFrameMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.1,
    roughness: 0.25,
    transparent: true,
    opacity: 0.92,
  });
  disposables.push(parkingZoneFillMat, parkingZoneFrameMat);

  const pzGroup = new THREE.Group();
  pzGroup.position.set(pz.x, 0.03, pz.z);
  pzGroup.rotation.y = pz.heading;
  group.add(pzGroup);

  // Plane rotated onto floor: local plane +Y maps to local -Z, so rotateZ(PI) flips arrow to face local +Z!
  const bayPlaneGeo = new THREE.PlaneGeometry(pz.width, pz.length);
  const bayPlane = new THREE.Mesh(bayPlaneGeo, parkingZoneFillMat);
  bayPlane.rotation.x = -Math.PI * 0.5;
  bayPlane.rotation.z = Math.PI;
  pzGroup.add(bayPlane);
  disposables.push(bayPlaneGeo);

  // Glowing corner boundary posts (low profile so they never block view)
  const parkingBeacons: THREE.Mesh[] = [];
  const beaconGeo = new THREE.CylinderGeometry(0.06, 0.08, 0.55, 10);
  const barGeo = new THREE.BoxGeometry(pz.width, 0.06, 0.1);
  const sideBarGeo = new THREE.BoxGeometry(0.1, 0.06, pz.length);
  disposables.push(beaconGeo, barGeo, sideBarGeo);

  const hw = pz.width * 0.5;
  const hl = pz.length * 0.5;
  const corners: [number, number][] = [
    [-hw, -hl],
    [hw, -hl],
    [-hw, hl],
    [hw, hl],
  ];
  for (const [cx, cz] of corners) {
    const b = new THREE.Mesh(beaconGeo, parkingZoneFrameMat);
    b.position.set(cx, 0.275, cz);
    pzGroup.add(b);
    parkingBeacons.push(b);
  }
  const frontBar = new THREE.Mesh(barGeo, parkingZoneFrameMat);
  frontBar.position.set(0, 0.03, hl);
  const rearBar = new THREE.Mesh(barGeo, parkingZoneFrameMat);
  rearBar.position.set(0, 0.03, -hl);
  const leftBar = new THREE.Mesh(sideBarGeo, parkingZoneFrameMat);
  leftBar.position.set(hw, 0.03, 0);
  const rightBar = new THREE.Mesh(sideBarGeo, parkingZoneFrameMat);
  rightBar.position.set(-hw, 0.03, 0);
  pzGroup.add(frontBar, rearBar, leftBar, rightBar);

  // Floating directional guide chevron above target zone
  const arrowGroup = new THREE.Group();
  arrowGroup.position.set(0, 2.35, 0);
  const coneArrowGeo = new THREE.ConeGeometry(0.45, 0.8, 4);
  const arrowMesh = new THREE.Mesh(coneArrowGeo, parkingZoneFrameMat);
  arrowMesh.rotation.x = Math.PI;
  arrowMesh.rotation.y = Math.PI * 0.25;
  arrowGroup.add(arrowMesh);
  pzGroup.add(arrowGroup);
  disposables.push(coneArrowGeo);

  // 7. Obstacles (Cones, Barriers, Concrete Pillars, Bollards, Parked Vehicles)
  const coneOrangeMat = new THREE.MeshStandardMaterial({ color: 0xeb5e28, roughness: 0.45 });
  const coneWhiteMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.35 });
  const rubberBaseMat = new THREE.MeshStandardMaterial({ color: 0x1a1d22, roughness: 0.9 });
  const hazardMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.hazardMap,
    roughness: 0.55,
  });
  const concreteMat = new THREE.MeshStandardMaterial({
    color: 0x7b828b,
    roughness: 0.86,
    metalness: 0.04,
  });
  const bollardMat = new THREE.MeshStandardMaterial({
    color: 0xeab308,
    metalness: 0.35,
    roughness: 0.42,
  });
  disposables.push(coneOrangeMat, coneWhiteMat, rubberBaseMat, hazardMat, concreteMat, bollardMat);

  const coneBaseGeo = new THREE.BoxGeometry(0.46, 0.06, 0.46);
  const coneBodyGeo = new THREE.ConeGeometry(0.18, 0.66, 12);
  const coneStripeGeo = new THREE.CylinderGeometry(0.085, 0.125, 0.14, 12);
  const bollardGeo = new THREE.CylinderGeometry(0.12, 0.13, 0.92, 12);
  const bollardCapGeo = new THREE.SphereGeometry(0.12, 12, 8);
  disposables.push(coneBaseGeo, coneBodyGeo, coneStripeGeo, bollardGeo, bollardCapGeo);

  const buildObstacle = (obs: ObstacleDef) => {
    if (obs.type === 'cone') {
      const cg = new THREE.Group();
      cg.position.set(obs.x, 0, obs.z);
      const base = new THREE.Mesh(coneBaseGeo, rubberBaseMat);
      base.position.y = 0.03;
      const body = new THREE.Mesh(coneBodyGeo, coneOrangeMat);
      body.position.y = 0.39;
      body.castShadow = !isSoftwareGl;
      const stripe = new THREE.Mesh(coneStripeGeo, coneWhiteMat);
      stripe.position.y = 0.44;
      cg.add(base, body, stripe);
      group.add(cg);
    } else if (obs.type === 'bollard') {
      const bg = new THREE.Group();
      bg.position.set(obs.x, 0, obs.z);
      const post = new THREE.Mesh(bollardGeo, bollardMat);
      post.position.y = 0.46;
      post.castShadow = !isSoftwareGl;
      const cap = new THREE.Mesh(bollardCapGeo, rubberBaseMat);
      cap.position.y = 0.92;
      bg.add(post, cap);
      group.add(bg);
    } else if (obs.type === 'barrier') {
      const bg = new THREE.Group();
      bg.position.set(obs.x, 0, obs.z);
      bg.rotation.y = obs.rotation;
      const bodyGeo = new THREE.BoxGeometry(obs.width, obs.height * 0.72, obs.length);
      const body = new THREE.Mesh(bodyGeo, concreteMat);
      body.position.y = obs.height * 0.36;
      body.castShadow = !isSoftwareGl;
      body.receiveShadow = !isSoftwareGl;
      const topGeo = new THREE.BoxGeometry(obs.width * 0.85, obs.height * 0.3, obs.length + 0.02);
      const top = new THREE.Mesh(topGeo, hazardMat);
      top.position.y = obs.height * 0.85;
      bg.add(body, top);
      group.add(bg);
      disposables.push(bodyGeo, topGeo);
    } else if (obs.type === 'pillar') {
      const pg = new THREE.Group();
      pg.position.set(obs.x, 0, obs.z);
      const pGeo = new THREE.BoxGeometry(obs.width, obs.height, obs.length);
      const pMesh = new THREE.Mesh(pGeo, concreteMat);
      pMesh.position.y = obs.height * 0.5;
      pMesh.castShadow = !isSoftwareGl;
      pMesh.receiveShadow = !isSoftwareGl;
      const bandGeo = new THREE.BoxGeometry(obs.width + 0.03, 0.9, obs.length + 0.03);
      const band = new THREE.Mesh(bandGeo, hazardMat);
      band.position.y = 1.05;
      pg.add(pMesh, band);
      group.add(pg);
      disposables.push(pGeo, bandGeo);
    } else if (obs.type === 'parked_car') {
      const spec = VEHICLE_SPECS[obs.vehicleKind ?? 'sedan'];
      const rig = buildCarModel(spec, textures, {
        paintColor: obs.color ?? '#7c8794',
        wheelStyle: 'standard',
        isPlayer: false,
        isSoftwareGl,
      });
      rig.root.position.set(obs.x, 0, obs.z);
      rig.root.rotation.y = obs.rotation;
      rig.headlightMat.emissiveIntensity = 0.05;
      rig.brakeLightMat.emissiveIntensity = 0.05;
      group.add(rig.root);
      childDisposers.push(() => rig.dispose());
    }
  };

  for (const obs of level.obstacles) {
    buildObstacle(obs);
  }

  const applyLighting = (preset: LightingPreset) => {
    const isDark = preset === 'night' || preset === 'dusk';
    for (const fm of facadeMats) {
      fm.map = preset === 'night' ? textures.facadeNightMap : textures.facadeDayMap;
      fm.needsUpdate = true;
    }
    for (const bm of lampBulbMats) {
      bm.emissiveIntensity = preset === 'night' ? 2.2 : preset === 'dusk' ? 1.5 : 0.15;
    }
    for (const cm of ceilingLightMats) {
      cm.emissiveIntensity = isDark ? 1.65 : 1.3;
    }
  };

  return {
    group,
    parkingZoneFrameMat,
    parkingZoneFillMat,
    parkingBeacons,
    arrowGroup,
    applyLighting,
    dispose: () => {
      for (const fn of childDisposers) fn();
      for (const d of disposables) d.dispose();
    },
  };
}
