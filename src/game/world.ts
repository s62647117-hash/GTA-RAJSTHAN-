import * as THREE from 'three';
import { createChhatriDome } from './models';
import { ProceduralTextures } from './textures';
import { MissionDef, VehicleType } from './types';

export interface AabbCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  maxY: number;
}

export interface RampCollider {
  cx: number;
  cz: number;
  halfW: number;
  halfL: number;
  yaw: number;
  height: number;
}

export interface BreakableCrate {
  id: number;
  mesh: THREE.Mesh;
  x: number;
  z: number;
  broken: boolean;
  respawnTimer: number;
}

export interface CollectibleItem {
  id: string;
  mesh: THREE.Group;
  x: number;
  y: number;
  z: number;
  collected: boolean;
}

export interface VehicleSpawn {
  type: VehicleType;
  x: number;
  z: number;
  yaw: number;
}

export interface LandmarkPoint {
  id: string;
  name: string;
  x: number;
  z: number;
}

export interface WorldData {
  colliders: AabbCollider[];
  ramps: RampCollider[];
  crates: BreakableCrate[];
  collectibles: CollectibleItem[];
  vehicleSpawns: VehicleSpawn[];
  missions: MissionDef[];
  sprayPos: { x: number; z: number };
  fuelPos: { x: number; z: number };
  patrikaPos: { x: number; z: number };
  chaiSpots: Array<{ x: number; z: number }>;
  landmarks: LandmarkPoint[];
  nightLights: THREE.PointLight[];
  lanternMeshes: THREE.Mesh[];
  waterMesh: THREE.Mesh;
  skyMaterial: THREE.ShaderMaterial;
  waterUniforms: { uTime: { value: number } };
}

export const WORLD_BOUND = 172;

export function groundHeightAt(x: number, z: number): number {
  if (x >= -142 && x <= -84 && z >= -142 && z <= -84) {
    return 5.5;
  }
  if (x < -64 && x > -84 && z >= -97 && z <= -85) {
    const t = (-64 - x) / 20;
    return t * 5.5;
  }

  const dxLake = x - 110;
  const dzLake = z - 110;
  if (Math.hypot(dxLake, dzLake) < 28) {
    return -1.1;
  }

  const edge = Math.max(Math.abs(x), Math.abs(z));
  if (edge > 158) {
    const t = (edge - 158) / 45;
    return (
      t * t * 14 +
      Math.sin(x * 0.045) * Math.cos(z * 0.045) * 3.2 * Math.min(1, t * 2)
    );
  }

  const onRoad =
    Math.abs(x) < 10 ||
    Math.abs(x - 70) < 10 ||
    Math.abs(x + 70) < 10 ||
    Math.abs(x - 125) < 9 ||
    Math.abs(x + 125) < 9 ||
    Math.abs(z) < 10 ||
    Math.abs(z - 70) < 10 ||
    Math.abs(z + 70) < 10 ||
    Math.abs(z - 125) < 9 ||
    Math.abs(z + 125) < 9;

  if (!onRoad && ((x < -82 && z > 82) || (x > 82 && z < -82))) {
    return Math.max(0, Math.sin(x * 0.07) * Math.cos(z * 0.07) * 1.4);
  }

  return 0;
}

export function getDistrictAt(x: number, z: number): string {
  if (Math.hypot(x - 0, z - 86) < 28) return 'Patrika Gate · Jawahar Circle, Jaipur';
  if (x < -76 && z < -76) return 'Nahargarh Ridge Fort · Jaipur';
  if (x > 74 && z > 74) return 'Jal Mahal · Man Sagar Lake, Jaipur';
  if (x < -74 && z > 74) return 'Thar Desert Outskirts · Jaipur';
  if (x > 74 && z < -74) return 'C-Scheme Havelis · Jaipur';
  if (Math.abs(x) < 58 && Math.abs(z) < 58) return 'Hawa Mahal & Johari Bazaar, Jaipur';
  return 'MI Road · Jaipur Pink City';
}

function createSkyDome(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uSunDir: { value: new THREE.Vector3(0.65, 0.45, 0.45).normalize() },
      uZenithColor: { value: new THREE.Color(0x28558c) },
      uHorizonColor: { value: new THREE.Color(0xf4a261) },
      uNightMix: { value: 0.0 },
    },
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(worldPos.xyz);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uZenithColor;
      uniform vec3 uHorizonColor;
      uniform float uNightMix;
      varying vec3 vWorldDir;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      void main() {
        vec3 dir = normalize(vWorldDir);
        float h = clamp(dir.y, 0.0, 1.0);
        vec3 col = mix(uHorizonColor, uZenithColor, pow(h, 0.55));

        float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
        vec3 sunHalo = mix(vec3(1.0, 0.72, 0.35), vec3(0.65, 0.72, 1.0), uNightMix);
        col += sunHalo * pow(sunDot, 10.0) * (0.45 - 0.25 * uNightMix);
        col += vec3(1.0, 0.96, 0.86) * smoothstep(0.9982, 0.9994, sunDot) * (1.2 - 0.5 * uNightMix);

        if (dir.y > 0.04) {
          vec2 cloudUv = dir.xz / (dir.y + 0.28) * 1.4 + vec2(uTime * 0.008, uTime * 0.003);
          float c = noise(cloudUv * 2.2) * 0.6 + noise(cloudUv * 4.8) * 0.4;
          float cloudMask = smoothstep(0.56, 0.85, c) * smoothstep(0.04, 0.22, dir.y);
          vec3 cloudCol = mix(vec3(1.0, 0.92, 0.84), vec3(0.22, 0.22, 0.38), uNightMix);
          col = mix(col, cloudCol, cloudMask * 0.45);
        }

        if (uNightMix > 0.05 && dir.y > 0.08) {
          vec2 starUv = floor(dir.xz / (dir.y + 0.4) * 180.0);
          float st = hash(starUv);
          if (st > 0.992) {
            float twinkle = 0.65 + 0.35 * sin(uTime * 3.0 + st * 40.0);
            col += vec3(0.95, 0.95, 1.0) * uNightMix * twinkle * smoothstep(0.08, 0.35, dir.y);
          }
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

function createPalmTree(x: number, y: number, z: number, scale: number, seed: number): THREE.Group {
  const tree = new THREE.Group();
  tree.position.set(x, y, z);
  tree.rotation.y = seed * 1.7;
  tree.scale.setScalar(scale);

  const barkMat = new THREE.MeshStandardMaterial({ color: 0x6b4b32, roughness: 0.94, metalness: 0.02 });
  const frondMat = new THREE.MeshStandardMaterial({
    color: 0x357a3f,
    roughness: 0.72,
    metalness: 0.04,
    side: THREE.DoubleSide,
  });

  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.25, 2.2, 0.1),
    new THREE.Vector3(0.55, 4.6, 0.2),
    new THREE.Vector3(0.35, 6.8, 0.05),
  ]);
  const trunk = new THREE.Mesh(new THREE.TubeGeometry(curve, 10, 0.26, 8, false), barkMat);
  trunk.castShadow = true;
  tree.add(trunk);

  const frondGeo = new THREE.ConeGeometry(0.45, 3.2, 4);
  frondGeo.scale(1.0, 1.0, 0.18);
  frondGeo.translate(0, 1.6, 0);
  frondGeo.rotateX(Math.PI / 2.2);

  for (let i = 0; i < 9; i++) {
    const frond = new THREE.Mesh(frondGeo, frondMat);
    frond.position.set(0.35, 6.7, 0.05);
    frond.rotation.y = (i * Math.PI * 2) / 9 + (seed % 1);
    frond.rotation.x = 0.25 + (i % 3) * 0.15;
    frond.castShadow = true;
    tree.add(frond);
  }

  return tree;
}

export function buildRajasthaniWorld(scene: THREE.Scene, tex: ProceduralTextures): WorldData {
  const colliders: AabbCollider[] = [];
  const ramps: RampCollider[] = [];
  const crates: BreakableCrate[] = [];
  const collectibles: CollectibleItem[] = [];
  const nightLights: THREE.PointLight[] = [];
  const lanternMeshes: THREE.Mesh[] = [];
  const chaiSpots: Array<{ x: number; z: number }> = [];

  // 0. Atmospheric Sky Dome
  const skyMaterial = createSkyDome();
  const skyMesh = new THREE.Mesh(new THREE.SphereGeometry(460, 32, 20), skyMaterial);
  scene.add(skyMesh);

  // 1. Sculpted Desert Terrain
  const terrainGeo = new THREE.PlaneGeometry(760, 760, 120, 120);
  terrainGeo.rotateX(-Math.PI / 2);
  const posAttr = terrainGeo.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    const vx = posAttr.getX(i);
    const vz = posAttr.getZ(i);
    let vy = 0;
    const edge = Math.max(Math.abs(vx), Math.abs(vz));
    if (edge > 158) {
      const t = Math.min(2.6, (edge - 158) / 48);
      vy = t * t * 14 + Math.sin(vx * 0.045) * Math.cos(vz * 0.045) * 3.5;
      if (edge > 230) {
        vy += Math.abs(Math.sin(vx * 0.025 + vz * 0.03)) * 18;
      }
    } else {
      const dxL = vx - 110;
      const dzL = vz - 110;
      if (Math.hypot(dxL, dzL) < 28) {
        vy = -1.2;
      }
    }
    posAttr.setY(i, vy);
  }
  terrainGeo.computeVertexNormals();
  const terrainMat = new THREE.MeshStandardMaterial({
    map: tex.desertSand,
    normalMap: tex.sandNormal,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughness: 0.92,
    metalness: 0.02,
  });
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  scene.add(terrainMesh);

  // 2. Paved Road Network
  const addRoadStrip = (cx: number, cz: number, length: number, width: number, horizontal: boolean) => {
    const geo = new THREE.PlaneGeometry(width, length);
    geo.rotateX(-Math.PI / 2);
    const rep = Math.max(1, Math.round(length / 18));
    const texClone = tex.asphalt.clone();
    texClone.needsUpdate = true;
    texClone.repeat.set(1, rep);
    const normClone = tex.asphaltNormal.clone();
    normClone.needsUpdate = true;
    normClone.repeat.set(1, rep);

    const mat = new THREE.MeshStandardMaterial({
      map: texClone,
      normalMap: normClone,
      normalScale: new THREE.Vector2(0.7, 0.7),
      roughness: 0.84,
      metalness: 0.05,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(cx, 0.035, cz);
    if (horizontal) mesh.rotation.y = Math.PI / 2;
    mesh.receiveShadow = true;
    scene.add(mesh);
  };

  for (const coord of [-125, -70, 0, 70, 125]) {
    addRoadStrip(coord, 0, 266, 13, false);
    addRoadStrip(0, coord, 266, 13, true);
  }

  const plazaRoadMat = new THREE.MeshStandardMaterial({
    color: 0x32302e,
    normalMap: tex.asphaltNormal,
    roughness: 0.86,
  });
  for (const rx of [-125, -70, 0, 70, 125]) {
    for (const rz of [-125, -70, 0, 70, 125]) {
      const patch = new THREE.Mesh(new THREE.PlaneGeometry(13.2, 13.2), plazaRoadMat);
      patch.rotation.x = -Math.PI / 2;
      patch.position.set(rx, 0.045, rz);
      patch.receiveShadow = true;
      scene.add(patch);
    }
  }

  // 3. Central Badi Chaupar Sandstone Plaza (0,0)
  const plaza = new THREE.Mesh(
    new THREE.PlaneGeometry(42, 42),
    new THREE.MeshStandardMaterial({
      map: tex.plazaTile,
      normalMap: tex.plazaNormal,
      normalScale: new THREE.Vector2(0.9, 0.9),
      roughness: 0.78,
      metalness: 0.05,
    })
  );
  plaza.rotation.x = -Math.PI / 2;
  plaza.position.set(0, 0.055, 0);
  plaza.receiveShadow = true;
  scene.add(plaza);

  const fountainGroup = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0xd67c6a,
    normalMap: tex.pinkNormal,
    roughness: 0.7,
    metalness: 0.05,
  });
  const marbleMat = new THREE.MeshStandardMaterial({ color: 0xf8f3eb, roughness: 0.3, metalness: 0.1 });
  const fBase = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.7, 0.9, 12), stoneMat);
  fBase.position.y = 0.45;
  fBase.castShadow = true;
  fBase.receiveShadow = true;
  fountainGroup.add(fBase);
  const fWater = new THREE.Mesh(
    new THREE.CylinderGeometry(3.6, 3.6, 0.12, 16),
    new THREE.MeshPhysicalMaterial({ color: 0x0284c7, roughness: 0.1, metalness: 0.2, clearcoat: 1.0 })
  );
  fWater.position.y = 0.92;
  fountainGroup.add(fWater);
  const fPillar = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.88, 3.2, 12), marbleMat);
  fPillar.position.y = 2.0;
  fPillar.castShadow = true;
  fountainGroup.add(fPillar);
  const fChhatri = createChhatriDome(1.6, 2.2, 0xd67c6a, 0xf8f3eb);
  fChhatri.position.y = 3.5;
  fountainGroup.add(fChhatri);
  scene.add(fountainGroup);
  colliders.push({ minX: -4.4, maxX: 4.4, minZ: -4.4, maxZ: 4.4, maxY: 7 });

  // 4. Hawa Mahal Inspired Pink Palace Landmark (0, -47)
  const pinkMat = new THREE.MeshStandardMaterial({
    map: tex.pinkFacade,
    normalMap: tex.pinkNormal,
    normalScale: new THREE.Vector2(1.1, 1.1),
    roughness: 0.72,
    metalness: 0.04,
  });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0xf6ebe0, roughness: 0.5, metalness: 0.08 });
  const hawaGroup = new THREE.Group();
  hawaGroup.position.set(0, 0, -47);
  const tier1 = new THREE.Mesh(new THREE.BoxGeometry(28, 7.5, 9), pinkMat);
  tier1.position.y = 3.75;
  tier1.castShadow = true;
  tier1.receiveShadow = true;
  hawaGroup.add(tier1);
  const tier2 = new THREE.Mesh(new THREE.BoxGeometry(22, 5.5, 7.5), pinkMat);
  tier2.position.y = 10.25;
  tier2.castShadow = true;
  hawaGroup.add(tier2);
  const tier3 = new THREE.Mesh(new THREE.BoxGeometry(14, 4.2, 6), pinkMat);
  tier3.position.y = 15.1;
  tier3.castShadow = true;
  hawaGroup.add(tier3);

  for (let bx = -10; bx <= 10; bx += 5) {
    const bay = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 0.88, 6.4, 8), trimMat);
    bay.position.set(bx, 4.5, 4.7);
    bay.castShadow = true;
    hawaGroup.add(bay);
    const cap = createChhatriDome(0.85, 0.9, 0xd67c6a, 0xf6ebe0);
    cap.position.set(bx, 7.6, 4.7);
    hawaGroup.add(cap);
  }
  for (const cx of [-8, 0, 8]) {
    const ch = createChhatriDome(1.6, 2.0, 0xd67c6a, 0xf6ebe0);
    ch.position.set(cx, cx === 0 ? 17.2 : 13.0, 0);
    hawaGroup.add(ch);
  }
  // Jaipur Sign on Hawa Mahal Plaza
  const hawaSign = new THREE.Mesh(
    new THREE.BoxGeometry(10.5, 2.4, 0.35),
    new THREE.MeshStandardMaterial({ map: tex.jaipurWelcomeSign, roughness: 0.4, metalness: 0.15 })
  );
  hawaSign.position.set(0, 9.2, 4.8);
  hawaGroup.add(hawaSign);
  scene.add(hawaGroup);
  colliders.push({ minX: -14.2, maxX: 14.2, minZ: -51.8, maxZ: -42.2, maxY: 20 });

  // 5. PATRIKA GATE ("Patrika / Paprika Gate" — Jawahar Circle Jaipur) at (0, 86)
  // Positioned over the South Boulevard so players can drive straight through its central rainbow arch!
  const patrikaPos = { x: 0, z: 86 };
  const patrikaGroup = new THREE.Group();
  patrikaGroup.position.set(patrikaPos.x, 0, patrikaPos.z);

  const patCreamMat = new THREE.MeshStandardMaterial({
    color: 0xf4e8d8,
    normalMap: tex.pinkNormal,
    roughness: 0.62,
    metalness: 0.05,
  });
  const patFrescoMat = new THREE.MeshStandardMaterial({
    map: tex.patrikaFresco,
    roughness: 0.55,
    metalness: 0.06,
  });
  const archColors = [0xe11d48, 0xf59e0b, 0x0284c7, 0x10b981, 0xd97706, 0x10b981, 0x0284c7, 0xf59e0b, 0xe11d48];

  // 9 Monumental Arched Bays across X = [-24 .. +24], leaving wide center road X = [-6.5 .. +6.5] completely driveable!
  const bayCenters = [-22, -16.5, -11, -5.5, 0, 5.5, 11, 16.5, 22];
  // Outer side colonnade pillars (don't block the central 13m road X in [-6.5, 6.5]!)
  const pillarXs = [-24.5, -19.2, -13.8, -8.4, 8.4, 13.8, 19.2, 24.5];
  for (let i = 0; i < pillarXs.length; i++) {
    const px = pillarXs[i];
    const colMesh = new THREE.Mesh(new THREE.BoxGeometry(2.1, 9.0, 5.4), patFrescoMat);
    colMesh.position.set(px, 4.5, 0);
    colMesh.castShadow = true;
    colMesh.receiveShadow = true;
    patrikaGroup.add(colMesh);

    colliders.push({
      minX: patrikaPos.x + px - 1.15,
      maxX: patrikaPos.x + px + 1.15,
      minZ: patrikaPos.z - 2.8,
      maxZ: patrikaPos.z + 2.8,
      maxY: 11,
    });
  }

  // Painted arched lintel spans across all 9 bays
  bayCenters.forEach((bx, idx) => {
    const spanW = idx === 4 ? 14.8 : 5.4;
    const archTrim = new THREE.Mesh(
      new THREE.BoxGeometry(spanW, 1.3, 5.2),
      new THREE.MeshStandardMaterial({ color: archColors[idx], roughness: 0.5, metalness: 0.1 })
    );
    archTrim.position.set(bx, 8.4, 0);
    patrikaGroup.add(archTrim);
  });

  // Grand Upper Gallery & Chhatri Crown
  const patCrown = new THREE.Mesh(new THREE.BoxGeometry(51.5, 3.2, 5.8), patCreamMat);
  patCrown.position.set(0, 10.6, 0);
  patCrown.castShadow = true;
  patrikaGroup.add(patCrown);

  const patPinkBand = new THREE.Mesh(new THREE.BoxGeometry(52.2, 0.8, 6.1), pinkMat);
  patPinkBand.position.set(0, 12.4, 0);
  patrikaGroup.add(patPinkBand);

  // Patrika Gate Rooftop Chhatris
  for (const cx of [-21, -11, 0, 11, 21]) {
    const isCenter = cx === 0;
    const ch = createChhatriDome(isCenter ? 2.1 : 1.4, isCenter ? 2.6 : 1.8, 0xd67c6a, 0xfaf0e2);
    ch.position.set(cx, 12.8, 0);
    patrikaGroup.add(ch);
  }

  // Patrika Gate Signboards on both North & South sides
  const patSignMat = new THREE.MeshStandardMaterial({
    map: tex.patrikaSign,
    roughness: 0.4,
    metalness: 0.12,
  });
  const patSignN = new THREE.Mesh(new THREE.BoxGeometry(13.5, 2.6, 0.3), patSignMat);
  patSignN.position.set(0, 10.6, -3.05);
  const patSignS = patSignN.clone();
  patSignS.position.set(0, 10.6, 3.05);
  patrikaGroup.add(patSignN, patSignS);

  // Circular Jawahar Circle manicured lawns flanking Patrika Gate
  const lawnMat = new THREE.MeshStandardMaterial({ color: 0x2f7d44, roughness: 0.88 });
  for (const lx of [-18, 18]) {
    const lawn = new THREE.Mesh(new THREE.CircleGeometry(7.2, 24), lawnMat);
    lawn.rotation.x = -Math.PI / 2;
    lawn.position.set(lx, 0.05, 10.5);
    patrikaGroup.add(lawn);
  }
  scene.add(patrikaGroup);

  // 6. Pink City Havelis & Bazaar Blocks + Jaipur Shop Signboards
  let signIdx = 0;
  const addBuilding = (
    cx: number,
    cz: number,
    w: number,
    h: number,
    d: number,
    style: 'pink' | 'fort' | 'haveli',
    addChhatris = true
  ) => {
    const bGroup = new THREE.Group();
    bGroup.position.set(cx, 0, cz);
    const wallMat =
      style === 'pink'
        ? pinkMat
        : style === 'fort'
          ? new THREE.MeshStandardMaterial({
              map: tex.fortStone,
              normalMap: tex.fortNormal,
              roughness: 0.84,
              metalness: 0.04,
            })
          : new THREE.MeshStandardMaterial({
              color: 0xdfb185,
              normalMap: tex.pinkNormal,
              normalScale: new THREE.Vector2(0.5, 0.5),
              roughness: 0.76,
              metalness: 0.04,
            });

    const plinth = new THREE.Mesh(new THREE.BoxGeometry(w + 0.8, 0.65, d + 0.8), trimMat);
    plinth.position.y = 0.325;
    plinth.receiveShadow = true;
    bGroup.add(plinth);

    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
    body.position.y = h / 2 + 0.3;
    body.castShadow = true;
    body.receiveShadow = true;
    bGroup.add(body);

    const cornice = new THREE.Mesh(new THREE.BoxGeometry(w + 0.9, 0.55, d + 0.9), trimMat);
    cornice.position.y = h + 0.55;
    bGroup.add(cornice);

    if (Math.abs(cx) < 60 && Math.abs(cz) < 60) {
      const signTex = tex.shopSigns[signIdx++ % tex.shopSigns.length];
      const sign = new THREE.Mesh(
        new THREE.BoxGeometry(Math.min(7.5, w * 0.55), 1.6, 0.2),
        new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.45, metalness: 0.1 })
      );
      sign.position.set(0, 3.3, cz < 0 ? d / 2 + 0.15 : -d / 2 - 0.15);
      bGroup.add(sign);
    }

    if (addChhatris) {
      const ch = createChhatriDome(1.25, 1.8, style === 'pink' ? 0xd67c6a : 0xc4935e, 0xf5ebe0);
      ch.position.set(0, h + 0.8, 0);
      bGroup.add(ch);
    }

    scene.add(bGroup);
    colliders.push({
      minX: cx - w / 2 - 0.4,
      maxX: cx + w / 2 + 0.4,
      minZ: cz - d / 2 - 0.4,
      maxZ: cz + d / 2 + 0.4,
      maxY: h + 4,
    });
  };

  const cityBlocks: Array<[number, number, number, number, number, 'pink' | 'haveli']> = [
    [-34, -36, 18, 9.5, 16, 'pink'],
    [34, -36, 18, 10.5, 16, 'pink'],
    [-36, 36, 18, 8.5, 16, 'pink'],
    [36, 36, 18, 9.0, 16, 'pink'],
    [-50, -22, 12, 8.0, 14, 'haveli'],
    [50, -22, 12, 8.5, 14, 'haveli'],
    [-50, 22, 12, 7.5, 14, 'pink'],
    [24, 50, 16, 8.0, 12, 'pink'],
    [-24, 50, 16, 8.5, 12, 'haveli'],
    [-34, -98, 22, 9.0, 18, 'pink'],
    [34, -98, 22, 10.0, 18, 'haveli'],
    [98, -34, 18, 9.5, 22, 'pink'],
    [98, 34, 18, 8.5, 22, 'haveli'],
    [-98, 34, 18, 8.0, 22, 'pink'],
    [-38, 102, 18, 7.5, 16, 'haveli'],
    [38, 102, 18, 8.5, 16, 'pink'],
  ];
  for (const [bx, bz, bw, bh, bd, st] of cityBlocks) {
    addBuilding(bx, bz, bw, bh, bd, st, true);
  }

  // 7. Tripolia & Jaipur Welcome Arched Gateways
  const addTripoliaGate = (gx: number, gz: number, rotY: number, withWelcomeSign = false) => {
    const g = new THREE.Group();
    g.position.set(gx, 0, gz);
    g.rotation.y = rotY;
    for (const px of [-7.8, 7.8]) {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(2.6, 8.5, 3.2), pinkMat);
      pillar.position.set(px, 4.25, 0);
      pillar.castShadow = true;
      g.add(pillar);
      colliders.push({
        minX: gx + (rotY === 0 ? px - 1.3 : -1.6),
        maxX: gx + (rotY === 0 ? px + 1.3 : 1.6),
        minZ: gz + (rotY === 0 ? -1.6 : px - 1.3),
        maxZ: gz + (rotY === 0 ? 1.6 : px + 1.3),
        maxY: 9,
      });
    }
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(18.2, 2.4, 3.4), pinkMat);
    lintel.position.set(0, 9.2, 0);
    lintel.castShadow = true;
    g.add(lintel);
    const trim = new THREE.Mesh(new THREE.BoxGeometry(18.8, 0.45, 3.8), trimMat);
    trim.position.set(0, 10.6, 0);
    g.add(trim);
    if (withWelcomeSign) {
      const sMat = new THREE.MeshStandardMaterial({ map: tex.jaipurWelcomeSign, roughness: 0.4 });
      const s = new THREE.Mesh(new THREE.BoxGeometry(12, 2.5, 0.3), sMat);
      s.position.set(0, 9.2, 1.85);
      const sBack = s.clone();
      sBack.position.z = -1.85;
      g.add(s, sBack);
    }
    const chL = createChhatriDome(1.1, 1.5, 0xd67c6a);
    chL.position.set(-6.5, 10.8, 0);
    const chR = createChhatriDome(1.1, 1.5, 0xd67c6a);
    chR.position.set(6.5, 10.8, 0);
    g.add(chL, chR);
    scene.add(g);
  };
  addTripoliaGate(0, -24, 0, false);
  addTripoliaGate(0, 24, 0, true);
  addTripoliaGate(-24, 0, Math.PI / 2, false);
  addTripoliaGate(24, 0, Math.PI / 2, true);

  // 8. Nahargarh / Mehrangarh Ridge Fort Citadel (NW Plateau)
  const fortMat = new THREE.MeshStandardMaterial({
    map: tex.fortStone,
    normalMap: tex.fortNormal,
    normalScale: new THREE.Vector2(1.2, 1.2),
    roughness: 0.84,
    metalness: 0.04,
  });
  const fortPlateau = new THREE.Mesh(new THREE.BoxGeometry(58, 5.5, 58), fortMat);
  fortPlateau.position.set(-113, 2.75, -113);
  fortPlateau.receiveShadow = true;
  fortPlateau.castShadow = true;
  scene.add(fortPlateau);

  const rampLen = Math.hypot(20, 5.5);
  const fortRampMesh = new THREE.Mesh(new THREE.BoxGeometry(rampLen, 0.5, 12), fortMat);
  fortRampMesh.position.set(-74, 2.55, -91);
  fortRampMesh.rotation.z = -Math.atan2(5.5, 20);
  fortRampMesh.receiveShadow = true;
  fortRampMesh.castShadow = true;
  scene.add(fortRampMesh);

  const fortWalls: Array<[number, number, number, number, number]> = [
    [-113, -140, 56, 4.5, 3],
    [-113, -86, 56, 4.5, 3],
    [-140, -113, 3, 4.5, 56],
    [-86, -122, 3, 4.5, 34],
  ];
  for (const [wx, wz, ww, wh, wd] of fortWalls) {
    const wMesh = new THREE.Mesh(new THREE.BoxGeometry(ww, wh, wd), fortMat);
    wMesh.position.set(wx, 5.5 + wh / 2, wz);
    wMesh.castShadow = true;
    scene.add(wMesh);
    colliders.push({
      minX: wx - ww / 2,
      maxX: wx + ww / 2,
      minZ: wz - wd / 2,
      maxZ: wz + wd / 2,
      maxY: 5.5 + wh,
    });
  }
  for (const [bx, bz] of [
    [-139, -139],
    [-87, -139],
    [-139, -87],
    [-87, -87],
  ]) {
    const ch = createChhatriDome(2.0, 2.8, 0xc4935e, 0xf3e5d0);
    ch.position.set(bx, 10.0, bz);
    scene.add(ch);
  }
  const fortKeep = new THREE.Mesh(new THREE.BoxGeometry(16, 7, 16), fortMat);
  fortKeep.position.set(-120, 9.0, -120);
  fortKeep.castShadow = true;
  scene.add(fortKeep);
  const keepChhatri = createChhatriDome(2.8, 3.2, 0xc4935e, 0xfaf0e2);
  keepChhatri.position.set(-120, 12.5, -120);
  scene.add(keepChhatri);
  colliders.push({ minX: -128, maxX: -112, minZ: -128, maxZ: -112, maxY: 18 });

  // 9. Jal Mahal & Man Sagar Lake (SE: 110, 110)
  const waterUniforms = { uTime: { value: 0 } };
  const waterGeo = new THREE.CircleGeometry(28, 48);
  waterGeo.rotateX(-Math.PI / 2);
  const waterMat = new THREE.MeshPhysicalMaterial({
    color: 0x0284c7,
    roughness: 0.1,
    metalness: 0.25,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    transparent: true,
    opacity: 0.88,
  });
  waterMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = waterUniforms.uTime;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         transformed.y += sin(transformed.x * 0.45 + uTime * 2.1) * 0.08 + cos(transformed.z * 0.4 + uTime * 1.7) * 0.08;`
      );
  };
  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.position.set(110, -0.22, 110);
  waterMesh.receiveShadow = true;
  scene.add(waterMesh);

  const ghatRing = new THREE.Mesh(
    new THREE.RingGeometry(27.5, 31.8, 40),
    new THREE.MeshStandardMaterial({
      color: 0xe7dcc8,
      normalMap: tex.plazaNormal,
      roughness: 0.65,
      side: THREE.DoubleSide,
    })
  );
  ghatRing.rotation.x = -Math.PI / 2;
  ghatRing.position.set(110, 0.04, 110);
  scene.add(ghatRing);

  const jalBase = new THREE.Mesh(new THREE.BoxGeometry(11, 2.2, 11), marbleMat);
  jalBase.position.set(110, 0.8, 110);
  jalBase.castShadow = true;
  scene.add(jalBase);
  const jalChhatri = createChhatriDome(3.0, 3.2, 0xf5ebe0, 0xfde68a);
  jalChhatri.position.set(110, 1.9, 110);
  scene.add(jalChhatri);
  colliders.push({ minX: 104.2, maxX: 115.8, minZ: 104.2, maxZ: 115.8, maxY: 9 });

  // 10. Chaukidar Paint & Safa Garage (54, 22) + Jaipur Fuel Pump (-46, 48)
  const sprayPos = { x: 54, z: 22 };
  const sprayGroup = new THREE.Group();
  sprayGroup.position.set(sprayPos.x, 0, sprayPos.z);
  const bayMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.48, metalness: 0.35 });
  const neonMat = new THREE.MeshStandardMaterial({
    color: 0x06b6d4,
    emissive: 0x06b6d4,
    emissiveIntensity: 1.5,
  });
  for (const sx of [-4.2, 4.2]) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.9, 4.5, 6.5), bayMat);
    p.position.set(sx, 2.25, 0);
    p.castShadow = true;
    sprayGroup.add(p);
  }
  const sRoof = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.8, 6.8), bayMat);
  sRoof.position.set(0, 4.9, 0);
  sprayGroup.add(sRoof);
  const sTrim = new THREE.Mesh(new THREE.BoxGeometry(9.8, 0.35, 7.0), neonMat);
  sTrim.position.set(0, 5.4, 0);
  sprayGroup.add(sTrim);
  const sPad = new THREE.Mesh(
    new THREE.RingGeometry(2.4, 3.0, 24),
    new THREE.MeshBasicMaterial({ color: 0x22d3ee, side: THREE.DoubleSide })
  );
  sPad.rotation.x = -Math.PI / 2;
  sPad.position.y = 0.06;
  sprayGroup.add(sPad);
  scene.add(sprayGroup);

  // Jaipur IndianOil Simulator Fuel Station (-46, 48)
  const fuelPos = { x: -46, z: 48 };
  const fuelGroup = new THREE.Group();
  fuelGroup.position.set(fuelPos.x, 0, fuelPos.z);
  const fuelCanopyMat = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.4, metalness: 0.25 });
  const fuelCanopy = new THREE.Mesh(new THREE.BoxGeometry(9.2, 0.65, 6.4), fuelCanopyMat);
  fuelCanopy.position.set(0, 4.8, 0);
  fuelCanopy.castShadow = true;
  fuelGroup.add(fuelCanopy);
  for (const fx of [-3.6, 3.6]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 4.8, 10), bayMat);
    post.position.set(fx, 2.4, 0);
    fuelGroup.add(post);
    const pump = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.8, 0.7), fuelCanopyMat);
    pump.position.set(fx, 0.9, 1.4);
    fuelGroup.add(pump);
  }
  const fuelPad = new THREE.Mesh(
    new THREE.RingGeometry(2.4, 3.0, 24),
    new THREE.MeshBasicMaterial({ color: 0xf97316, side: THREE.DoubleSide })
  );
  fuelPad.rotation.x = -Math.PI / 2;
  fuelPad.position.y = 0.06;
  fuelGroup.add(fuelPad);
  scene.add(fuelGroup);

  // 11. Heritage Cast-Iron Streetlamps
  const lampPostMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.35, metalness: 0.85 });
  const lanternBulbMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.7,
  });
  const lampCoords: Array<[number, number]> = [
    [-9, -18],
    [9, -18],
    [-9, 18],
    [9, 18],
    [-18, -9],
    [18, -9],
    [-18, 9],
    [18, 9],
    [-62, -62],
    [62, -62],
    [-62, 62],
    [62, 62],
    [-10, 74],
    [10, 74],
    [-10, 98],
    [10, 98],
  ];
  lampCoords.forEach(([lx, lz], idx) => {
    const lg = new THREE.Group();
    lg.position.set(lx, 0, lz);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.18, 5.2, 10), lampPostMat);
    pole.position.y = 2.6;
    pole.castShadow = true;
    lg.add(pole);
    const globe = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10), lanternBulbMat);
    globe.position.y = 5.35;
    lg.add(globe);
    lanternMeshes.push(globe);
    if (idx < 4) {
      const pl = new THREE.PointLight(0xf59e0b, 0.2, 24, 1.6);
      pl.position.set(lx, 5.4, lz);
      scene.add(pl);
      nightLights.push(pl);
    }
    scene.add(lg);
    colliders.push({ minX: lx - 0.3, maxX: lx + 0.3, minZ: lz - 0.3, maxZ: lz + 0.3, maxY: 6 });
  });

  // 12. Desert Stunt Ramps
  const rampMat = new THREE.MeshStandardMaterial({
    color: 0xea580c,
    normalMap: tex.fortNormal,
    roughness: 0.65,
    metalness: 0.1,
  });
  const stuntConfigs: RampCollider[] = [
    { cx: -92, cz: 92, halfW: 3.5, halfL: 6.5, yaw: 0, height: 3.4 },
    { cx: -108, cz: 112, halfW: 3.5, halfL: 6.5, yaw: Math.PI / 2, height: 3.6 },
    { cx: 92, cz: -95, halfW: 3.5, halfL: 6.0, yaw: 0, height: 3.2 },
    { cx: 0, cz: 108, halfW: 3.2, halfL: 5.5, yaw: Math.PI, height: 2.8 },
  ];
  for (const r of stuntConfigs) {
    ramps.push(r);
    const len = r.halfL * 2;
    const hyp = Math.hypot(len, r.height);
    const rMesh = new THREE.Mesh(new THREE.BoxGeometry(r.halfW * 2, 0.4, hyp), rampMat);
    rMesh.position.set(r.cx, r.height * 0.45, r.cz);
    rMesh.rotation.order = 'YXZ';
    rMesh.rotation.y = r.yaw;
    rMesh.rotation.x = -Math.atan2(r.height, len);
    rMesh.castShadow = true;
    rMesh.receiveShadow = true;
    scene.add(rMesh);
  }

  // 13. Bazaar Chai Stalls + Breakable Crates
  const stallAwningMat = new THREE.MeshStandardMaterial({
    map: tex.bandhaniStripe,
    roughness: 0.76,
  });
  const crateMat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.85, metalness: 0.05 });

  const stallSpots: Array<[number, number]> = [
    [-16, -15],
    [16, -15],
    [-16, 15],
    [16, 15],
    [-46, -6],
    [46, 6],
    [12, -56],
    [-12, 56],
  ];
  stallSpots.forEach(([sx, sz]) => {
    chaiSpots.push({ x: sx, z: sz });
    const sg = new THREE.Group();
    sg.position.set(sx, 0, sz);
    const counter = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.0, 1.8), crateMat);
    counter.position.y = 0.5;
    counter.castShadow = true;
    sg.add(counter);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.16, 2.5), stallAwningMat);
    roof.position.y = 2.6;
    roof.rotation.x = 0.15;
    sg.add(roof);
    for (const px of [-1.6, 1.6]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.6, 8), crateMat);
      pole.position.set(px, 1.3, 0.8);
      sg.add(pole);
    }
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 8), lanternBulbMat);
    bulb.position.set(0, 2.35, 0.9);
    sg.add(bulb);
    lanternMeshes.push(bulb);
    scene.add(sg);
    colliders.push({ minX: sx - 1.8, maxX: sx + 1.8, minZ: sz - 1.0, maxZ: sz + 1.0, maxY: 2.8 });
  });

  const cratePositions: Array<[number, number]> = [
    [-62, -54],
    [-58, -56],
    [-62, -62],
    [-54, -62],
    [-58, -50],
    [18, 12],
    [-18, 12],
    [18, -12],
    [-18, -12],
    [-86, 86],
    [82, 54],
    [48, -42],
  ];
  cratePositions.forEach(([cx, cz], id) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.3, 1.3), crateMat);
    const y = groundHeightAt(cx, cz) + 0.65;
    mesh.position.set(cx, y, cz);
    mesh.castShadow = true;
    scene.add(mesh);
    crates.push({ id, mesh, x: cx, z: cz, broken: false, respawnTimer: 0 });
  });

  // 14. Palm Trees & Boulders
  const treeCoords: Array<[number, number]> = [
    [-18, -18],
    [18, -18],
    [-18, 18],
    [18, 18],
    [-56, -56],
    [56, -56],
    [84, 84],
    [136, 86],
    [86, 136],
    [136, 136],
    [-92, 128],
    [-136, 98],
    [-138, 138],
    [98, -138],
    [138, -98],
    [138, -138],
    [-56, 86],
    [56, -86],
    [-86, 56],
    [86, -56],
    [-150, 20],
    [150, -20],
    [20, 150],
    [-20, -150],
  ];
  treeCoords.forEach(([tx, tz], i) => {
    const ty = groundHeightAt(tx, tz);
    const scale = 0.88 + ((i * 37) % 28) / 100;
    const palm = createPalmTree(tx, ty, tz, scale, i);
    scene.add(palm);
    colliders.push({ minX: tx - 0.55, maxX: tx + 0.55, minZ: tz - 0.55, maxZ: tz + 0.55, maxY: 7 });
  });

  const rockGeo = new THREE.DodecahedronGeometry(1.4, 1);
  const rockMat = new THREE.MeshStandardMaterial({
    color: 0xb67a4c,
    normalMap: tex.fortNormal,
    roughness: 0.9,
  });
  const rockCoords: Array<[number, number]> = [
    [-148, -42],
    [-148, 42],
    [-118, 146],
    [-82, 148],
    [146, -42],
    [146, -148],
    [84, -148],
    [148, 44],
    [-44, -148],
    [44, 148],
    [-156, -156],
    [156, 156],
    [-156, 156],
    [156, -156],
    [-100, 108],
    [104, -112],
    [-136, -62],
    [136, 62],
    [-62, 136],
    [62, -136],
    [-112, 82],
    [112, -82],
  ];
  const dummy = new THREE.Object3D();
  const rocks = new THREE.InstancedMesh(rockGeo, rockMat, rockCoords.length);
  rocks.castShadow = true;
  rocks.receiveShadow = true;
  rockCoords.forEach(([rx, rz], i) => {
    const ry = groundHeightAt(rx, rz);
    const s = 0.85 + (i % 5) * 0.2;
    dummy.position.set(rx, ry + s * 0.55, rz);
    dummy.rotation.set(i * 0.4, i * 0.9, 0);
    dummy.scale.set(s * 1.25, s * 0.82, s);
    dummy.updateMatrix();
    rocks.setMatrixAt(i, dummy.matrix);
    colliders.push({ minX: rx - 1.2 * s, maxX: rx + 1.2 * s, minZ: rz - 1.2 * s, maxZ: rz + 1.2 * s, maxY: 3 });
  });
  rocks.computeBoundingSphere();
  scene.add(rocks);

  // 15. Golden Rupee Collectibles (including Patrika Gate!)
  const rupeeLocations: Array<[string, number, number, number]> = [
    ['rupee-chowk', 0, 1.5, -14],
    ['rupee-patrika', 0, 1.5, 86],
    ['rupee-hawa', 0, 1.5, -60],
    ['rupee-fort-1', -96, 7.0, -96],
    ['rupee-fort-2', -132, 7.0, -132],
    ['rupee-lake', 92, 1.5, 92],
    ['rupee-dunes-1', -92, 4.8, 92],
    ['rupee-dunes-2', -108, 5.0, 112],
    ['rupee-haveli', 92, 4.6, -95],
    ['rupee-east', 125, 1.5, 0],
  ];
  const coinMat = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    emissive: 0xd97706,
    emissiveIntensity: 0.55,
    roughness: 0.18,
    metalness: 0.92,
  });
  for (const [id, x, y, z] of rupeeLocations) {
    const cg = new THREE.Group();
    cg.position.set(x, y, z);
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 0.16, 18), coinMat);
    disc.rotation.x = Math.PI / 2;
    cg.add(disc);
    const inner = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.08, 10, 18), coinMat);
    cg.add(inner);
    scene.add(cg);
    collectibles.push({ id, mesh: cg, x, y, z, collected: false });
  }

  // 16. Vehicle & Camel Spawns
  const vehicleSpawns: VehicleSpawn[] = [
    { type: 'auto', x: 10, z: 16, yaw: 0.2 },
    { type: 'bullet', x: -10, z: 14, yaw: -0.4 },
    { type: 'thar', x: 14, z: -18, yaw: Math.PI },
    { type: 'camel', x: -16, z: -6, yaw: 1.2 },
    { type: 'ambassador', x: 12, z: 76, yaw: 0 },
    { type: 'auto', x: -66, z: 10, yaw: 0 },
    { type: 'bullet', x: -84, z: 76, yaw: Math.PI },
    { type: 'camel', x: -106, z: 78, yaw: 0.6 },
    { type: 'thar', x: -100, z: -104, yaw: 0.8 },
    { type: 'ambassador', x: -4, z: -66, yaw: Math.PI / 2 },
    { type: 'camel', x: 86, z: 112, yaw: -1.4 },
    { type: 'auto', x: 66, z: -20, yaw: Math.PI },
  ];

  // 17. Landmarks for Jaipur GPS Fast-Drive / Teleport
  const landmarks: LandmarkPoint[] = [
    { id: 'patrika', name: 'Patrika Gate (Paprika Gate)', x: 0, z: 72 },
    { id: 'hawamahal', name: 'Hawa Mahal · Pink City', x: 0, z: -28 },
    { id: 'nahargarh', name: 'Nahargarh Ridge Fort', x: -98, z: -96 },
    { id: 'jalmahal', name: 'Jal Mahal Lake', x: 82, z: 82 },
    { id: 'fuel', name: 'Jaipur Fuel Station', x: -40, z: 48 },
    { id: 'spray', name: 'Chaukidar Repair Garage', x: 46, z: 22 },
  ];

  // 18. Missions
  const missions: MissionDef[] = [
    {
      id: 'patrika-tour',
      title: 'Patrika Gate Express',
      district: 'Jaipur Pink City',
      description: 'Drive from Johari Bazaar straight through Patrika Gate to Jal Mahal & back.',
      reward: 2500,
      type: 'delivery',
      startPos: { x: 12, z: 8 },
      timeLimit: 90,
      checkpoints: [
        { x: 0, z: 86, label: 'Patrika Gate Arch' },
        { x: 78, z: 78, label: 'Jal Mahal Ghat' },
        { x: 0, z: -64, label: 'Hawa Mahal Gate' },
        { x: 0, z: 12, label: 'Badi Chaupar Finish' },
      ],
    },
    {
      id: 'royal-heist',
      title: 'Saffron Sedan Heist',
      district: 'Jal Mahal Ghat',
      description: 'Race a heritage ride from Jal Mahal up the ramp into Nahargarh Fort!',
      reward: 4000,
      type: 'heist',
      startPos: { x: 74, z: 62 },
      timeLimit: 95,
      checkpoints: [
        { x: 0, z: 86, label: 'Patrika Gate Crossing' },
        { x: -70, z: -20, label: 'West Citadel Approach' },
        { x: -102, z: -98, label: 'Nahargarh Courtyard' },
      ],
    },
    {
      id: 'thar-stunt',
      title: 'Thar Dune Stunt Run',
      district: 'Thar Desert Dunes',
      description: 'Tear through the desert ramps and hit all 4 dune stunt beacons at speed.',
      reward: 3500,
      type: 'stunt',
      startPos: { x: -76, z: 76 },
      timeLimit: 80,
      checkpoints: [
        { x: -92, z: 102, label: 'Saffron Ramp Leap' },
        { x: -120, z: 112, label: 'Dune Ridge Jump' },
        { x: -125, z: 45, label: 'West Highway Sprint' },
        { x: -70, z: 70, label: 'Desert Finish Gate' },
      ],
    },
    {
      id: 'fort-bounty',
      title: 'Fort Gate Contraband',
      district: 'Nahargarh Approach',
      description: 'Smash the 5 rival wooden crates stacked outside the Fort Gate before time runs out!',
      reward: 3000,
      type: 'bounty',
      startPos: { x: -64, z: -48 },
      timeLimit: 65,
      checkpoints: [{ x: -58, z: -56, label: 'Smash 5 Fort Gate Crates' }],
    },
  ];

  return {
    colliders,
    ramps,
    crates,
    collectibles,
    vehicleSpawns,
    missions,
    sprayPos,
    fuelPos,
    patrikaPos,
    chaiSpots,
    landmarks,
    nightLights,
    lanternMeshes,
    waterMesh,
    skyMaterial,
    waterUniforms,
  };
}
