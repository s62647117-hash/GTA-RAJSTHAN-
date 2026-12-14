import * as THREE from 'three';
import { ProceduralTextures } from './textures';
import { VehicleType } from './types';

function addContactShadow(group: THREE.Group, tex: THREE.Texture, sx: number, sz: number) {
  const geo = new THREE.PlaneGeometry(sx, sz);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    opacity: 0.56,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = 0.035;
  group.add(mesh);
}

function createRealisticWheel(radius: number, width: number, rimColor = 0xd6d3d1): THREE.Group {
  const wheel = new THREE.Group();
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x171514, roughness: 0.88, metalness: 0.06 });
  const rimMat = new THREE.MeshStandardMaterial({ color: rimColor, roughness: 0.2, metalness: 0.9 });
  const hubMat = new THREE.MeshStandardMaterial({ color: 0x292524, roughness: 0.35, metalness: 0.8 });

  // Outer rubber tire with rounded shoulder
  const tire = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, width, 24), tireMat);
  tire.rotation.z = Math.PI / 2;
  tire.castShadow = true;
  wheel.add(tire);

  const sidewall = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.78, radius * 0.19, 10, 24), tireMat);
  sidewall.rotation.y = Math.PI / 2;
  wheel.add(sidewall);

  // Alloy dish & spokes
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.6, radius * 0.6, width + 0.02, 18), rimMat);
  rim.rotation.z = Math.PI / 2;
  wheel.add(rim);

  for (let i = 0; i < 5; i++) {
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(width + 0.05, radius * 0.96, 0.055), rimMat);
    spoke.rotation.x = (i * Math.PI) / 5;
    wheel.add(spoke);
  }

  const centerCap = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.22, radius * 0.22, width + 0.07, 12), hubMat);
  centerCap.rotation.z = Math.PI / 2;
  wheel.add(centerCap);

  return wheel;
}

function createExtrudedCarBody(
  points: Array<[number, number]>,
  width: number,
  bevelSize = 0.08
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) {
    shape.lineTo(points[i][0], points[i][1]);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: width - bevelSize * 2,
    bevelEnabled: true,
    bevelThickness: bevelSize,
    bevelSize,
    bevelSegments: 3,
    curveSegments: 8,
  });
  // Extrude is in XY with depth along +Z.
  // Rotate so profile X -> +Z (forward), profile Y -> +Y (up), extrusion width -> centered on X!
  geo.translate(0, 0, -(width - bevelSize * 2) / 2);
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

export interface CharacterRig {
  group: THREE.Group;
  leftArm: THREE.Object3D;
  rightArm: THREE.Object3D;
  leftLeg: THREE.Object3D;
  rightLeg: THREE.Object3D;
  head: THREE.Object3D;
}

export function createCharacterRig(
  tex: ProceduralTextures,
  variant: 'player' | 'citizen' | 'police' | 'bandit'
): CharacterRig {
  const group = new THREE.Group();
  addContactShadow(group, tex.contactShadow, 1.25, 1.25);

  const skinMat = new THREE.MeshStandardMaterial({ color: 0xb8764f, roughness: 0.62, metalness: 0.02 });
  const pantsColor =
    variant === 'player'
      ? 0x1e293b
      : variant === 'police'
        ? 0x9c8258
        : variant === 'bandit'
          ? 0x292524
          : 0xe7e5e4;
  const tunicColor =
    variant === 'player'
      ? 0xc81e48
      : variant === 'police'
        ? 0xb4996b
        : variant === 'bandit'
          ? 0x5c240a
          : 0x0f766e;

  const pantsMat = new THREE.MeshStandardMaterial({ color: pantsColor, roughness: 0.78, metalness: 0.04 });
  const tunicMat = new THREE.MeshStandardMaterial({ color: tunicColor, roughness: 0.66, metalness: 0.05 });
  const vestMat = new THREE.MeshStandardMaterial({
    color: variant === 'player' ? 0xd97706 : variant === 'police' ? 0x1e3a8a : 0xb45309,
    roughness: 0.45,
    metalness: 0.18,
  });

  // Sculpted Legs using CapsuleGeometry
  const makeLeg = (xOffset: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(xOffset, 0.88, 0);
    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.115, 0.48, 6, 12), pantsMat);
    thigh.position.y = -0.34;
    thigh.castShadow = true;
    pivot.add(thigh);
    const shoe = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.1, 0.16, 6, 10),
      new THREE.MeshStandardMaterial({ color: 0x261810, roughness: 0.35, metalness: 0.15 })
    );
    shoe.rotation.x = Math.PI / 2;
    shoe.position.set(0, -0.78, 0.06);
    pivot.add(shoe);
    group.add(pivot);
    return pivot;
  };
  const leftLeg = makeLeg(-0.16);
  const rightLeg = makeLeg(0.16);

  // Sculpted Pelvis & Torso
  const hips = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.28, 0.24, 14), pantsMat);
  hips.position.y = 0.92;
  group.add(hips);

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 0.44, 8, 16), tunicMat);
  torso.scale.set(1.06, 1.0, 0.74);
  torso.position.y = 1.28;
  torso.castShadow = true;
  group.add(torso);

  // Nehru Jacket / Tactical Vest
  const vest = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.27, 0.46, 14), vestMat);
  vest.scale.set(1.05, 1.0, 0.78);
  vest.position.y = 1.3;
  group.add(vest);

  // Brass buttons on vest
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.2, metalness: 0.9 });
  for (let b = 0; b < 3; b++) {
    const btn = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 8), brassMat);
    btn.position.set(0, 1.42 - b * 0.12, 0.22);
    group.add(btn);
  }

  // Sculpted Arms
  const makeArm = (xOffset: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(xOffset, 1.54, 0);
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.088, 0.42, 6, 12), tunicMat);
    arm.position.y = -0.24;
    arm.castShadow = true;
    pivot.add(arm);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.088, 10, 10), skinMat);
    hand.position.y = -0.54;
    pivot.add(hand);
    group.add(pivot);
    return pivot;
  };
  const leftArm = makeArm(-0.37);
  const rightArm = makeArm(0.37);

  // Neck + Sculpted Head
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.11, 0.16, 10), skinMat);
  neck.position.y = 1.68;
  group.add(neck);

  const headGroup = new THREE.Group();
  headGroup.position.y = 1.72;
  const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.21, 16, 14), skinMat);
  headMesh.scale.set(0.92, 1.08, 0.96);
  headMesh.position.y = 0.18;
  headMesh.castShadow = true;
  headGroup.add(headMesh);

  // Mustache & Aviators for Veer Rathore
  if (variant === 'player') {
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x09090b, roughness: 0.12, metalness: 0.85 });
    const leftLens = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.04, 12), frameMat);
    leftLens.rotation.x = Math.PI / 2;
    leftLens.position.set(-0.075, 0.21, 0.185);
    const rightLens = leftLens.clone();
    rightLens.position.x = 0.075;
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.02, 0.03), brassMat);
    bridge.position.set(0, 0.23, 0.195);
    headGroup.add(leftLens, rightLens, bridge);
  }

  if (variant === 'police') {
    const capMat = new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.45, metalness: 0.15 });
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.21, 0.16, 16), capMat);
    cap.position.y = 0.36;
    headGroup.add(cap);
    const visor = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.22, 0.03, 14, 1, false, -Math.PI / 3, (2 * Math.PI) / 3),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.18, metalness: 0.5 })
    );
    visor.position.set(0, 0.29, 0.08);
    headGroup.add(visor);
  } else {
    // Layered Folded Rajasthani Safa Turban
    const safaMat = new THREE.MeshStandardMaterial({
      color: variant === 'player' ? 0xf59e0b : variant === 'bandit' ? 0x991b1b : 0xdb2777,
      roughness: 0.68,
      metalness: 0.06,
    });
    for (let ring = 0; ring < 3; ring++) {
      const wrap = new THREE.Mesh(new THREE.TorusGeometry(0.19 - ring * 0.022, 0.065, 10, 20), safaMat);
      wrap.rotation.x = Math.PI / 2 + (ring - 1) * 0.14;
      wrap.position.y = 0.32 + ring * 0.055;
      wrap.castShadow = true;
      headGroup.add(wrap);
    }
    const crown = new THREE.Mesh(new THREE.SphereGeometry(0.17, 14, 10), safaMat);
    crown.position.y = 0.4;
    headGroup.add(crown);
    // Flowing cloth tail
    const tail = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.26, 4, 8), safaMat);
    tail.position.set(0.17, 0.18, -0.14);
    tail.rotation.z = -0.25;
    headGroup.add(tail);
  }
  group.add(headGroup);

  return { group, leftArm, rightArm, leftLeg, rightLeg, head: headGroup };
}

export interface VehicleVisual {
  group: THREE.Group;
  wheels: THREE.Object3D[];
  camelLegs?: THREE.Object3D[];
  sirenRed?: THREE.Mesh;
  sirenBlue?: THREE.Mesh;
  paintMaterials?: THREE.MeshPhysicalMaterial[];
}

export function createVehicleMesh(type: VehicleType, tex: ProceduralTextures): VehicleVisual {
  const group = new THREE.Group();
  const wheels: THREE.Object3D[] = [];

  if (type === 'camel') {
    addContactShadow(group, tex.contactShadow, 2.4, 3.8);
    const furMat = new THREE.MeshStandardMaterial({ color: 0xc68e54, roughness: 0.88, metalness: 0.02 });
    const darkFurMat = new THREE.MeshStandardMaterial({ color: 0x86562d, roughness: 0.9, metalness: 0.02 });
    const saddleMat = new THREE.MeshStandardMaterial({
      map: tex.bandhaniStripe,
      roughness: 0.72,
      metalness: 0.05,
    });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.22, metalness: 0.88 });

    // Organic sculpted barrel torso
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.56, 1.25, 8, 16), furMat);
    torso.rotation.x = Math.PI / 2;
    torso.scale.set(0.95, 1.0, 1.05);
    torso.position.set(0, 1.56, 0);
    torso.castShadow = true;
    group.add(torso);

    // Sculpted Hump
    const hump = new THREE.Mesh(new THREE.SphereGeometry(0.54, 16, 14), darkFurMat);
    hump.scale.set(0.84, 1.18, 1.16);
    hump.position.set(0, 2.08, -0.04);
    hump.castShadow = true;
    group.add(hump);

    // Embroidered Rajasthani Saddle Blanket + Pommel
    const saddle = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.64, 1.05, 16, 1, false, -0.4, Math.PI + 0.8), saddleMat);
    saddle.rotation.z = Math.PI / 2;
    saddle.rotation.y = Math.PI / 2;
    saddle.position.set(0, 1.75, -0.05);
    group.add(saddle);

    // S-Curved Camel Neck via TubeGeometry
    const neckCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 1.58, 0.82),
      new THREE.Vector3(0, 1.75, 1.32),
      new THREE.Vector3(0, 2.35, 1.48),
      new THREE.Vector3(0, 2.82, 1.58),
    ]);
    const neck = new THREE.Mesh(new THREE.TubeGeometry(neckCurve, 14, 0.22, 12, false), furMat);
    neck.castShadow = true;
    group.add(neck);

    // Brass Neck Collar
    const neckCollar = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.055, 8, 16), brassMat);
    neckCollar.position.set(0, 1.98, 1.38);
    neckCollar.rotation.x = Math.PI / 3;
    group.add(neckCollar);

    // Sculpted Head & Muzzle
    const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 12), furMat);
    cranium.position.set(0, 2.88, 1.65);
    cranium.castShadow = true;
    group.add(cranium);

    const snout = new THREE.Mesh(new THREE.CapsuleGeometry(0.15, 0.36, 6, 12), furMat);
    snout.rotation.x = Math.PI / 2 + 0.15;
    snout.position.set(0, 2.78, 1.92);
    group.add(snout);

    const bridle = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.03, 8, 14), brassMat);
    bridle.position.set(0, 2.8, 1.88);
    group.add(bridle);

    // 4 Articulated Legs
    const legOffsets: Array<[number, number]> = [
      [-0.36, 0.72],
      [0.36, 0.72],
      [-0.36, -0.72],
      [0.36, -0.72],
    ];
    const camelLegs: THREE.Object3D[] = [];
    for (const [lx, lz] of legOffsets) {
      const pivot = new THREE.Group();
      pivot.position.set(lx, 1.18, lz);
      const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.125, 0.45, 6, 10), furMat);
      upper.position.y = -0.28;
      upper.castShadow = true;
      pivot.add(upper);
      const lower = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.45, 6, 10), furMat);
      lower.position.y = -0.75;
      pivot.add(lower);
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.17, 0.12, 10), darkFurMat);
      pad.position.y = -1.08;
      pivot.add(pad);
      group.add(pivot);
      camelLegs.push(pivot);
    }

    return { group, wheels, camelLegs };
  }

  if (type === 'auto') {
    // Detailed Indian Auto-Rickshaw (Tuk-Tuk)
    addContactShadow(group, tex.contactShadow, 2.4, 3.4);
    const greenMat = new THREE.MeshPhysicalMaterial({
      color: 0x15803d,
      roughness: 0.28,
      metalness: 0.3,
      clearcoat: 0.85,
    });
    const yellowMat = new THREE.MeshPhysicalMaterial({
      color: 0xfacc15,
      roughness: 0.22,
      metalness: 0.25,
      clearcoat: 0.9,
    });
    const canopyMat = new THREE.MeshStandardMaterial({
      map: tex.bandhaniStripe,
      roughness: 0.74,
      metalness: 0.04,
    });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0xbfe6ff,
      roughness: 0.08,
      metalness: 0.25,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.6,
    });
    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe7e5e4, roughness: 0.15, metalness: 0.92 });

    // Sculpted side profile for lower body
    const autoHullGeo = createExtrudedCarBody(
      [
        [-1.18, 0.36],
        [1.26, 0.36],
        [1.36, 0.78],
        [1.12, 1.18],
        [0.45, 1.18],
        [0.45, 0.65],
        [-0.3, 0.65],
        [-0.3, 1.1],
        [-1.18, 1.1],
      ],
      1.56,
      0.06
    );
    const hull = new THREE.Mesh(autoHullGeo, greenMat);
    hull.castShadow = true;
    group.add(hull);

    // Yellow front hood shield
    const frontShield = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.68, 0.78, 16, 1, false, -Math.PI / 2, Math.PI), yellowMat);
    frontShield.position.set(0, 0.78, 0.78);
    frontShield.castShadow = true;
    group.add(frontShield);

    // Windshield
    const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.64, 0.05), glassMat);
    windshield.position.set(0, 1.48, 1.02);
    windshield.rotation.x = -0.22;
    group.add(windshield);

    // Curved Bandhani Canopy Roof
    const canopy = new THREE.Mesh(new THREE.CylinderGeometry(0.84, 0.84, 2.38, 16, 1, false, -Math.PI / 2, Math.PI), canopyMat);
    canopy.rotation.x = Math.PI / 2;
    canopy.scale.set(1.0, 1.0, 0.34);
    canopy.position.set(0, 1.88, -0.02);
    canopy.castShadow = true;
    group.add(canopy);

    for (const px of [-0.68, 0.68]) {
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.9, 8), chromeMat);
      pillar.position.set(px, 1.46, -1.05);
      group.add(pillar);
    }

    const headlight = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.14, 0.1, 14),
      new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfde047, emissiveIntensity: 1.6 })
    );
    headlight.rotation.x = Math.PI / 2;
    headlight.position.set(0, 0.8, 1.4);
    group.add(headlight);

    const wFront = createRealisticWheel(0.32, 0.2);
    wFront.position.set(0, 0.32, 1.06);
    const wRearL = createRealisticWheel(0.34, 0.24);
    wRearL.position.set(-0.78, 0.34, -0.82);
    const wRearR = createRealisticWheel(0.34, 0.24);
    wRearR.position.set(0.78, 0.34, -0.82);
    group.add(wFront, wRearL, wRearR);
    wheels.push(wFront, wRearL, wRearR);

    return { group, wheels, paintMaterials: [greenMat] };
  }

  if (type === 'bullet') {
    addContactShadow(group, tex.contactShadow, 1.5, 2.8);
    const tankMat = new THREE.MeshPhysicalMaterial({
      color: 0x991b1b,
      roughness: 0.16,
      metalness: 0.72,
      clearcoat: 1.0,
    });
    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xf5f5f4, roughness: 0.14, metalness: 0.95 });
    const leatherMat = new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.72, metalness: 0.06 });

    const engine = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.48, 12), chromeMat);
    engine.position.set(0, 0.56, 0.05);
    engine.castShadow = true;
    group.add(engine);

    // Sculpted Teardrop Tank
    const tank = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.38, 8, 14), tankMat);
    tank.rotation.x = Math.PI / 2 + 0.15;
    tank.scale.set(1.05, 1.0, 0.88);
    tank.position.set(0, 0.94, 0.24);
    tank.castShadow = true;
    group.add(tank);

    const seat = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 0.45, 6, 12), leatherMat);
    seat.rotation.x = Math.PI / 2;
    seat.scale.set(1.1, 1.0, 0.55);
    seat.position.set(0, 0.84, -0.44);
    group.add(seat);

    for (const fx of [-0.14, 0.14]) {
      const fork = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.92, 10), chromeMat);
      fork.position.set(fx, 0.78, 0.76);
      fork.rotation.x = -0.35;
      group.add(fork);
    }

    const bars = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.88, 10), chromeMat);
    bars.rotation.z = Math.PI / 2;
    bars.position.set(0, 1.18, 0.58);
    group.add(bars);

    const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.068, 1.38, 12), chromeMat);
    exhaust.rotation.x = Math.PI / 2;
    exhaust.position.set(0.26, 0.36, -0.25);
    group.add(exhaust);

    const lamp = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 14, 12),
      new THREE.MeshStandardMaterial({ color: 0xfef9c3, emissive: 0xfde047, emissiveIntensity: 1.7 })
    );
    lamp.position.set(0, 0.98, 0.9);
    group.add(lamp);

    const wF = createRealisticWheel(0.36, 0.16, 0xf5f5f4);
    wF.position.set(0, 0.36, 0.94);
    const wR = createRealisticWheel(0.36, 0.18, 0xf5f5f4);
    wR.position.set(0, 0.36, -0.82);
    group.add(wF, wR);
    wheels.push(wF, wR);

    return { group, wheels, paintMaterials: [tankMat] };
  }

  if (type === 'thar' || type === 'police') {
    const isPolice = type === 'police';
    addContactShadow(group, tex.contactShadow, 2.8, 4.7);
    const bodyMat = new THREE.MeshPhysicalMaterial({
      color: isPolice ? 0xf8fafc : 0x3b4d38,
      roughness: isPolice ? 0.2 : 0.42,
      metalness: 0.3,
      clearcoat: isPolice ? 0.92 : 0.45,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: isPolice ? 0x1e3a8a : 0x18181b,
      roughness: 0.68,
      metalness: 0.18,
    });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0x93c5fd,
      roughness: 0.08,
      metalness: 0.25,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.65,
    });

    // Beveled SUV Chassis Silhouette
    const suvGeo = createExtrudedCarBody(
      [
        [-1.95, 0.42],
        [1.98, 0.42],
        [1.98, 1.08],
        [0.85, 1.15],
        [0.62, 1.88],
        [-1.65, 1.88],
        [-1.95, 1.15],
      ],
      1.96,
      0.08
    );
    const chassis = new THREE.Mesh(suvGeo, bodyMat);
    chassis.castShadow = true;
    group.add(chassis);

    // Side Windows & Windshield
    const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.6, 0.06), glassMat);
    windshield.position.set(0, 1.5, 0.74);
    windshield.rotation.x = -0.3;
    group.add(windshield);

    const sideWin = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.52, 1.78), glassMat);
    sideWin.position.set(0, 1.5, -0.45);
    group.add(sideWin);

    // Slatted Front Grille & Heavy Off-Road Bumper
    const bumper = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.24, 0.34), trimMat);
    bumper.position.set(0, 0.52, 2.04);
    group.add(bumper);

    const spare = createRealisticWheel(0.42, 0.26, 0x78716c);
    spare.rotation.y = Math.PI / 2;
    spare.position.set(0, 1.04, -2.06);
    group.add(spare);

    const hlMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfde047, emissiveIntensity: 1.6 });
    for (const hx of [-0.66, 0.66]) {
      const hl = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.1, 14), hlMat);
      hl.rotation.x = Math.PI / 2;
      hl.position.set(hx, 0.9, 2.0);
      group.add(hl);
    }

    let sirenRed: THREE.Mesh | undefined;
    let sirenBlue: THREE.Mesh | undefined;
    if (isPolice) {
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.02, 0.2, 3.85), trimMat);
      stripe.position.set(0, 0.86, 0);
      group.add(stripe);

      sirenRed = new THREE.Mesh(
        new THREE.BoxGeometry(0.5, 0.18, 0.28),
        new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 2.2 })
      );
      sirenRed.position.set(-0.34, 1.98, 0.1);
      sirenBlue = new THREE.Mesh(
        new THREE.BoxGeometry(0.5, 0.18, 0.28),
        new THREE.MeshStandardMaterial({ color: 0x3b82f6, emissive: 0x3b82f6, emissiveIntensity: 2.2 })
      );
      sirenBlue.position.set(0.34, 1.98, 0.1);
      group.add(sirenRed, sirenBlue);
    }

    for (const [wx, wz] of [
      [-1.02, 1.3],
      [1.02, 1.3],
      [-1.02, -1.28],
      [1.02, -1.28],
    ] as Array<[number, number]>) {
      const w = createRealisticWheel(0.44, 0.3, 0xa8a29e);
      w.position.set(wx, 0.44, wz);
      group.add(w);
      wheels.push(w);
    }

    return { group, wheels, sirenRed, sirenBlue, paintMaterials: isPolice ? undefined : [bodyMat] };
  }

  // Sculpted Heritage Cream Ambassador Sedan (ExtrudeGeometry aerodynamic profile)
  addContactShadow(group, tex.contactShadow, 2.7, 4.8);
  const creamMat = new THREE.MeshPhysicalMaterial({
    color: 0xf4e8d1,
    roughness: 0.16,
    metalness: 0.25,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
  });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe5e7eb, roughness: 0.14, metalness: 0.94 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xbae6fd,
    roughness: 0.08,
    metalness: 0.25,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.62,
  });

  const sedanGeo = createExtrudedCarBody(
    [
      [-2.1, 0.38],
      [2.1, 0.38],
      [2.14, 0.84],
      [1.75, 0.98],
      [0.98, 1.02],
      [0.58, 1.56],
      [-0.92, 1.56],
      [-1.48, 1.0],
      [-2.1, 0.88],
    ],
    1.9,
    0.09
  );
  const body = new THREE.Mesh(sedanGeo, creamMat);
  body.castShadow = true;
  group.add(body);

  const winFront = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.48, 0.06), glassMat);
  winFront.position.set(0, 1.28, 0.82);
  winFront.rotation.x = -0.52;
  group.add(winFront);

  const sideWin = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.44, 1.48), glassMat);
  sideWin.position.set(0, 1.28, -0.18);
  group.add(sideWin);

  const rack = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.07, 1.25), chromeMat);
  rack.position.set(0, 1.62, -0.18);
  group.add(rack);

  const fBump = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.15, 0.2), chromeMat);
  fBump.position.set(0, 0.42, 2.15);
  const rBump = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.15, 0.2), chromeMat);
  rBump.position.set(0, 0.42, -2.15);
  group.add(fBump, rBump);

  const hlMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfde047, emissiveIntensity: 1.5 });
  for (const hx of [-0.66, 0.66]) {
    const hl = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 12), hlMat);
    hl.position.set(hx, 0.72, 2.12);
    group.add(hl);
  }

  for (const [wx, wz] of [
    [-0.96, 1.34],
    [0.96, 1.34],
    [-0.96, -1.32],
    [0.96, -1.32],
  ] as Array<[number, number]>) {
    const w = createRealisticWheel(0.38, 0.26, 0xf5f5f4);
    w.position.set(wx, 0.38, wz);
    group.add(w);
    wheels.push(w);
  }

  return { group, wheels, paintMaterials: [creamMat] };
}

export function createChhatriDome(
  radius: number,
  height: number,
  stoneColor: number,
  domeColor = 0xf5ebe0
): THREE.Group {
  const g = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({ color: stoneColor, roughness: 0.76, metalness: 0.04 });
  const domeMat = new THREE.MeshStandardMaterial({ color: domeColor, roughness: 0.4, metalness: 0.14 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.2, metalness: 0.9 });

  const base = new THREE.Mesh(new THREE.CylinderGeometry(radius * 1.15, radius * 1.24, 0.42, 12), stoneMat);
  base.position.y = 0.21;
  g.add(base);

  for (let i = 0; i < 4; i++) {
    const ang = (i * Math.PI) / 2 + Math.PI / 4;
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.2, height, 10), stoneMat);
    pillar.position.set(Math.cos(ang) * radius * 0.78, 0.42 + height / 2, Math.sin(ang) * radius * 0.78);
    pillar.castShadow = true;
    g.add(pillar);
  }

  const eave = new THREE.Mesh(new THREE.CylinderGeometry(radius * 1.05, radius * 1.32, 0.26, 12), stoneMat);
  eave.position.y = 0.42 + height;
  g.add(eave);

  // Fluted Mughal Onion Dome via LatheGeometry
  const domePts = [
    new THREE.Vector2(0.01, 0),
    new THREE.Vector2(radius * 0.88, 0.05),
    new THREE.Vector2(radius * 1.02, radius * 0.35),
    new THREE.Vector2(radius * 0.82, radius * 0.75),
    new THREE.Vector2(radius * 0.34, radius * 1.08),
    new THREE.Vector2(0.02, radius * 1.25),
  ];
  const dome = new THREE.Mesh(new THREE.LatheGeometry(domePts, 20), domeMat);
  dome.position.y = 0.52 + height;
  dome.castShadow = true;
  g.add(dome);

  const finial = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.72, 10), goldMat);
  finial.position.y = 0.52 + height + radius * 1.25 + 0.3;
  g.add(finial);

  return g;
}
