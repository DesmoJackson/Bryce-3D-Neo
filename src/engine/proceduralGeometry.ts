import * as THREE from 'three';
import {
  DisplayMode,
  SceneObject,
  TerrainConfig,
  TreeConfig,
} from '../types/bryce';
import { getTreePreset } from '../data/presets';
import { buildThreeMaterial, createBryceWaterMaterial } from './proceduralTextures';

function seededRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

// Bilinear height lookup on normalized coordinates u,v in [0..1]
export function sampleHeightmap(terrain: TerrainConfig, u: number, v: number): number {
  const res = terrain.resolution;
  const clampedU = Math.max(0, Math.min(0.9999, u));
  const clampedV = Math.max(0, Math.min(0.9999, v));
  const fx = clampedU * (res - 1);
  const fz = clampedV * (res - 1);
  const x0 = Math.floor(fx);
  const z0 = Math.floor(fz);
  const x1 = Math.min(res - 1, x0 + 1);
  const z1 = Math.min(res - 1, z0 + 1);
  const tx = fx - x0;
  const tz = fz - z0;

  const h00 = terrain.heightmap[z0 * res + x0] ?? 0;
  const h10 = terrain.heightmap[z0 * res + x1] ?? 0;
  const h01 = terrain.heightmap[z1 * res + x0] ?? 0;
  const h11 = terrain.heightmap[z1 * res + x1] ?? 0;

  const hx0 = h00 + (h10 - h00) * tx;
  const hx1 = h01 + (h11 - h01) * tx;
  return (hx0 + (hx1 - hx0) * tz) * terrain.heightScale;
}

// Build single or grouped tiled terrain (5x5 = 25 tiles, 4x3 = 12 tiles, or 1x1)
function buildTerrainGroup(
  obj: SceneObject,
  displayMode: DisplayMode,
  isSoftwareGl: boolean,
  maxAnisotropy: number
): THREE.Group {
  const group = new THREE.Group();
  const terrain = obj.terrain;
  if (!terrain) return group;

  const res = terrain.resolution;
  const tilesX = Math.max(1, terrain.tilesX || 1);
  const tilesZ = Math.max(1, terrain.tilesZ || 1);
  const totalWidth = Math.max(8, obj.scale[0]);
  const totalDepth = Math.max(8, obj.scale[2]);
  const tileW = totalWidth / tilesX;
  const tileD = totalDepth / tilesZ;
  const segsPerTile = tilesX > 1 ? 24 : res - 1;

  const baseColor = new THREE.Color(obj.material.color);
  const secColor = new THREE.Color(obj.material.secondaryColor);
  const peakColor = new THREE.Color('#f4f9fc');
  const tmpColor = new THREE.Color();

  const material = buildThreeMaterial(obj.material, displayMode, isSoftwareGl, maxAnisotropy, true);

  for (let tz = 0; tz < tilesZ; tz++) {
    for (let tx = 0; tx < tilesX; tx++) {
      const geo = new THREE.PlaneGeometry(tileW, tileD, segsPerTile, segsPerTile);
      geo.rotateX(-Math.PI / 2);

      const posAttr = geo.attributes.position as THREE.BufferAttribute;
      const colors = new Float32Array(posAttr.count * 3);

      for (let i = 0; i < posAttr.count; i++) {
        const lx = posAttr.getX(i);
        const lz = posAttr.getZ(i);
        const u = (tx + (lx / tileW + 0.5)) / tilesX;
        const v = (tz + (lz / tileD + 0.5)) / tilesZ;
        const height = sampleHeightmap(terrain, u, v);
        posAttr.setY(i, height);

        const normH = Math.max(0, Math.min(1, height / Math.max(terrain.heightScale, 0.1)));
        if (normH > 0.72) {
          tmpColor.copy(baseColor).lerp(peakColor, (normH - 0.72) / 0.28);
        } else if (normH < 0.24) {
          tmpColor.copy(secColor).lerp(baseColor, normH / 0.24);
        } else {
          tmpColor.copy(baseColor).lerp(secColor, 0.25 * (1 - normH));
        }
        colors[i * 3] = tmpColor.r;
        colors[i * 3 + 1] = tmpColor.g;
        colors[i * 3 + 2] = tmpColor.b;
      }

      geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      geo.computeVertexNormals();

      const tileMesh = new THREE.Mesh(geo, material);
      tileMesh.position.set(
        (tx - (tilesX - 1) / 2) * tileW,
        0,
        (tz - (tilesZ - 1) / 2) * tileD
      );
      tileMesh.castShadow = !isSoftwareGl;
      tileMesh.receiveShadow = true;
      tileMesh.userData.objectId = obj.id;
      group.add(tileMesh);
    }
  }

  // Ecosystem Seeding (InstancedMesh trees & rocks seated flush on terrain height)
  if (terrain.ecosystem?.enabled && displayMode !== 'bbox') {
    const eco = terrain.ecosystem;
    const rng = seededRand(eco.seed || 42);
    const treePreset = getTreePreset(eco.treePresetId);

    const treeCount = Math.min(120, Math.max(0, Math.round(eco.treeCount)));
    if (treeCount > 0) {
      const trunkGeo = new THREE.CylinderGeometry(0.08, 0.16, 1.0, 6);
      trunkGeo.translate(0, 0.5, 0);
      const canopyGeo =
        treePreset.style === 'crystal_tree'
          ? new THREE.OctahedronGeometry(0.65, 0)
          : treePreset.style === 'ancient_oak'
            ? new THREE.DodecahedronGeometry(0.75, 1)
            : new THREE.ConeGeometry(0.62, 1.75, 7);
      canopyGeo.translate(0, treePreset.style === 'ancient_oak' ? 1.35 : 1.45, 0);

      const trunkMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(treePreset.trunkColor),
        roughness: 0.9,
        metalness: 0.05,
        wireframe: displayMode === 'wireframe',
      });
      const canopyMat = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(treePreset.foliageColor),
        roughness: treePreset.style === 'crystal_tree' ? 0.18 : 0.78,
        metalness: treePreset.style === 'crystal_tree' ? 0.65 : 0.02,
        iridescence: treePreset.style === 'crystal_tree' ? 0.85 : 0,
        wireframe: displayMode === 'wireframe',
      });

      const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
      const canopyInst = new THREE.InstancedMesh(canopyGeo, canopyMat, treeCount);
      const dummy = new THREE.Object3D();
      const tint = new THREE.Color();
      let placed = 0;

      for (let attempt = 0; attempt < treeCount * 6 && placed < treeCount; attempt++) {
        const u = 0.06 + rng() * 0.88;
        const v = 0.06 + rng() * 0.88;
        const h = sampleHeightmap(terrain, u, v);
        const relH = h / Math.max(terrain.heightScale, 0.1);
        if (relH < eco.minHeight || relH > eco.maxHeight) continue;

        const wx = (u - 0.5) * totalWidth;
        const wz = (v - 0.5) * totalDepth;
        const s = 0.65 + rng() * 0.85;
        dummy.position.set(wx, h - 0.05, wz);
        dummy.rotation.set(0, rng() * Math.PI * 2, 0);
        dummy.scale.set(s, s * (0.85 + rng() * 0.35), s);
        dummy.updateMatrix();
        trunkInst.setMatrixAt(placed, dummy.matrix);
        canopyInst.setMatrixAt(placed, dummy.matrix);

        tint.set(treePreset.foliageColor).offsetHSL((rng() - 0.5) * 0.04, 0, (rng() - 0.5) * 0.08);
        canopyInst.setColorAt(placed, tint);
        placed++;
      }

      trunkInst.count = placed;
      canopyInst.count = placed;
      trunkInst.instanceMatrix.needsUpdate = true;
      canopyInst.instanceMatrix.needsUpdate = true;
      if (canopyInst.instanceColor) canopyInst.instanceColor.needsUpdate = true;
      trunkInst.computeBoundingSphere();
      canopyInst.computeBoundingSphere();
      trunkInst.castShadow = !isSoftwareGl;
      canopyInst.castShadow = !isSoftwareGl;
      trunkInst.userData.objectId = obj.id;
      canopyInst.userData.objectId = obj.id;
      group.add(trunkInst, canopyInst);
    }

    const rockCount = Math.min(80, Math.max(0, Math.round(eco.rockCount)));
    if (rockCount > 0) {
      const rockGeo = new THREE.DodecahedronGeometry(0.48, 1);
      const rockMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color('#6a727a'),
        roughness: 0.88,
        metalness: 0.08,
        flatShading: true,
        wireframe: displayMode === 'wireframe',
      });
      const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
      const dummy = new THREE.Object3D();
      const tint = new THREE.Color();
      let placed = 0;

      for (let attempt = 0; attempt < rockCount * 5 && placed < rockCount; attempt++) {
        const u = 0.05 + rng() * 0.9;
        const v = 0.05 + rng() * 0.9;
        const h = sampleHeightmap(terrain, u, v);
        const relH = h / Math.max(terrain.heightScale, 0.1);
        if (relH < 0.08) continue;

        const wx = (u - 0.5) * totalWidth;
        const wz = (v - 0.5) * totalDepth;
        const sx = 0.5 + rng() * 1.1;
        const sy = 0.35 + rng() * 0.7;
        const sz = 0.5 + rng() * 1.1;
        dummy.position.set(wx, h + sy * 0.15, wz);
        dummy.rotation.set(rng() * 3, rng() * 3, rng() * 3);
        dummy.scale.set(sx, sy, sz);
        dummy.updateMatrix();
        rockInst.setMatrixAt(placed, dummy.matrix);
        tint.set('#6a727a').offsetHSL(0, 0, (rng() - 0.5) * 0.14);
        rockInst.setColorAt(placed, tint);
        placed++;
      }
      rockInst.count = placed;
      rockInst.instanceMatrix.needsUpdate = true;
      if (rockInst.instanceColor) rockInst.instanceColor.needsUpdate = true;
      rockInst.computeBoundingSphere();
      rockInst.userData.objectId = obj.id;
      group.add(rockInst);
    }
  }

  return group;
}

// Composite 6-10 part procedural tree (THREE.Group, grounded bottom-center pivot)
function buildCompositeTree(
  treeCfg: TreeConfig,
  displayMode: DisplayMode,
  isSoftwareGl: boolean
): THREE.Group {
  const group = new THREE.Group();
  const isWire = displayMode === 'wireframe' || displayMode === 'bbox';

  const trunkMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(treeCfg.trunkColor),
    roughness: 0.92,
    metalness: 0.04,
    wireframe: isWire,
  });

  const foliageMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(treeCfg.foliageColor),
    roughness: treeCfg.style === 'crystal_tree' ? 0.16 : 0.76,
    metalness: treeCfg.style === 'crystal_tree' ? 0.72 : 0.03,
    clearcoat: treeCfg.style === 'crystal_tree' ? 1.0 : 0.05,
    iridescence: treeCfg.style === 'crystal_tree' ? 0.9 : 0,
    wireframe: isWire,
  });

  // 1. Root flare
  const rootGeo = new THREE.CylinderGeometry(0.28, 0.48, 0.45, 8);
  rootGeo.translate(0, 0.225, 0);
  const rootMesh = new THREE.Mesh(rootGeo, trunkMat);
  rootMesh.castShadow = !isSoftwareGl;
  group.add(rootMesh);

  // 2. Primary trunk
  const trunkH = treeCfg.style === 'oasis_palm' ? 4.4 : 2.6;
  const trunkGeo = new THREE.CylinderGeometry(0.14, 0.3, trunkH, 8);
  trunkGeo.translate(0, trunkH / 2 + 0.35, 0);
  const trunkMesh = new THREE.Mesh(trunkGeo, trunkMat);
  trunkMesh.castShadow = !isSoftwareGl;
  group.add(trunkMesh);

  // 3. Multi-layered foliage / branches
  if (treeCfg.style === 'oasis_palm') {
    for (let i = 0; i < 7; i++) {
      const angle = (i / 7) * Math.PI * 2;
      const frondGeo = new THREE.ConeGeometry(0.45, 2.3, 5);
      frondGeo.scale(1, 1, 0.24);
      const frond = new THREE.Mesh(frondGeo, foliageMat);
      frond.position.set(Math.cos(angle) * 0.9, trunkH + 0.25, Math.sin(angle) * 0.9);
      frond.rotation.set(0, -angle, -1.15);
      frond.castShadow = !isSoftwareGl;
      group.add(frond);
    }
  } else if (treeCfg.style === 'ancient_oak') {
    const offsets: Array<[number, number, number, number]> = [
      [0, 3.6, 0, 1.55],
      [-1.1, 3.1, 0.5, 1.15],
      [1.1, 3.2, -0.4, 1.18],
      [0.3, 3.0, 1.05, 1.05],
      [-0.4, 3.15, -1.0, 1.08],
      [0, 4.4, 0, 1.12],
    ];
    for (const [x, y, z, r] of offsets) {
      const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 1), foliageMat);
      crown.position.set(x, y, z);
      crown.castShadow = !isSoftwareGl;
      group.add(crown);
    }
  } else if (treeCfg.style === 'crystal_tree') {
    for (let i = 0; i < 6; i++) {
      const angle = (i / 6) * Math.PI * 2;
      const shard = new THREE.Mesh(new THREE.OctahedronGeometry(0.82 - i * 0.05, 0), foliageMat);
      shard.position.set(Math.cos(angle) * 0.65, 2.5 + (i % 3) * 0.72, Math.sin(angle) * 0.65);
      shard.rotation.set(0.3 * i, angle, 0.4);
      shard.scale.set(0.75, 1.6, 0.75);
      shard.castShadow = !isSoftwareGl;
      group.add(shard);
    }
  } else {
    // Conifer tiers (arctic_pine, alpine_spruce, desert_cypress)
    const tiers = treeCfg.style === 'desert_cypress' ? 5 : 4;
    for (let t = 0; t < tiers; t++) {
      const radius = (treeCfg.style === 'desert_cypress' ? 0.95 : 1.55) * (1 - t * 0.21);
      const height = 1.65 - t * 0.16;
      const tier = new THREE.Mesh(new THREE.ConeGeometry(radius, height, 9), foliageMat);
      tier.position.set(0, 1.85 + t * 0.95, 0);
      tier.castShadow = !isSoftwareGl;
      group.add(tier);
    }
  }

  return group;
}

// Composite Bryce Hyperspace Portal (multi-ring 90s cover art sculpture)
function buildHyperspacePortal(
  material: THREE.Material,
  displayMode: DisplayMode,
  isSoftwareGl: boolean
): THREE.Group {
  const group = new THREE.Group();
  const accentMat = new THREE.MeshPhysicalMaterial({
    color: 0x3ef0d0,
    emissive: 0x268cff,
    emissiveIntensity: 0.75,
    metalness: 0.9,
    roughness: 0.12,
    iridescence: 1.0,
    wireframe: displayMode === 'wireframe' || displayMode === 'bbox',
  });

  const outerRing = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.11, 20, 48), material);
  outerRing.castShadow = !isSoftwareGl;
  group.add(outerRing);

  const midRing = new THREE.Mesh(new THREE.TorusGeometry(0.76, 0.065, 16, 42), accentMat);
  midRing.rotation.x = Math.PI / 4;
  group.add(midRing);

  const innerRing = new THREE.Mesh(new THREE.TorusGeometry(0.54, 0.045, 14, 36), material);
  innerRing.rotation.y = Math.PI / 3;
  group.add(innerRing);

  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const pylon = new THREE.Mesh(new THREE.OctahedronGeometry(0.12, 0), accentMat);
    pylon.position.set(Math.cos(a) * 1.18, Math.sin(a) * 1.18, 0);
    pylon.rotation.z = a;
    pylon.scale.set(0.65, 1.8, 0.65);
    group.add(pylon);
  }

  return group;
}

// Procedural displaced rock
function buildProceduralRock(
  seed: number,
  material: THREE.Material,
  isSoftwareGl: boolean
): THREE.Group {
  const group = new THREE.Group();
  const rng = seededRand(seed);
  const geo = new THREE.IcosahedronGeometry(1.4, 2);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const disp = 0.78 + 0.34 * Math.sin(x * 2.1 + seed) * Math.cos(z * 2.4 - seed) + rng() * 0.12;
    pos.setXYZ(i, x * disp, Math.max(-0.2, y * disp * 0.78), z * disp);
  }
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.y = 0.55;
  mesh.castShadow = !isSoftwareGl;
  mesh.receiveShadow = true;
  group.add(mesh);
  return group;
}

// Procedural Symmetrical Lattice (classic Bryce double-mirrored geometry)
function buildSymmetricalLattice(material: THREE.Material, isSoftwareGl: boolean): THREE.Group {
  const group = new THREE.Group();
  const topGeo = new THREE.OctahedronGeometry(1.2, 1);
  topGeo.scale(1.0, 1.45, 1.0);
  const core = new THREE.Mesh(topGeo, material);
  core.position.y = 1.6;
  core.castShadow = !isSoftwareGl;
  group.add(core);

  const ring1 = new THREE.Mesh(new THREE.TorusGeometry(1.35, 0.14, 12, 6), material);
  ring1.rotation.x = Math.PI / 2;
  ring1.position.y = 1.6;
  group.add(ring1);

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.45, 0.45, 6), material);
  base.position.y = 0.225;
  group.add(base);
  return group;
}

export function buildSceneObject3D(
  obj: SceneObject,
  displayMode: DisplayMode,
  isSoftwareGl: boolean,
  maxAnisotropy: number,
  waterTimeUniform: { value: number }
): THREE.Object3D {
  const root = new THREE.Group();
  root.name = obj.id;
  root.userData.objectId = obj.id;
  root.visible = obj.visible;

  if (obj.kind === 'terrain' || obj.kind === 'tiled_terrain') {
    const terrainGroup = buildTerrainGroup(obj, displayMode, isSoftwareGl, maxAnisotropy);
    root.add(terrainGroup);
    root.position.set(obj.position[0], obj.position[1], obj.position[2]);
    root.rotation.set(
      THREE.MathUtils.degToRad(obj.rotation[0]),
      THREE.MathUtils.degToRad(obj.rotation[1]),
      THREE.MathUtils.degToRad(obj.rotation[2])
    );
    return root;
  }

  if (obj.kind === 'water_plane') {
    const geo = new THREE.PlaneGeometry(480, 480, 64, 64);
    geo.rotateX(-Math.PI / 2);
    const mat = createBryceWaterMaterial(obj.material, displayMode, isSoftwareGl, maxAnisotropy, waterTimeUniform);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    mesh.userData.objectId = obj.id;
    root.add(mesh);
    root.position.set(obj.position[0], obj.position[1], obj.position[2]);
    return root;
  }

  if (obj.kind === 'cloud_plane') {
    const geo = new THREE.PlaneGeometry(460, 460, 1, 1);
    geo.rotateX(Math.PI / 2);
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: {
        uColor: { value: new THREE.Color(obj.material.color) },
        uTime: waterTimeUniform,
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        varying vec2 vUv;
        uniform vec3 uColor;
        uniform float uTime;
        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float noise(vec2 p) {
          vec2 i = floor(p); vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
                     mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
        }
        void main() {
          vec2 uv = vUv * 8.0 + vec2(uTime * 0.03, uTime * 0.015);
          float n = noise(uv) * 0.55 + noise(uv * 2.1) * 0.3 + noise(uv * 4.3) * 0.15;
          float radial = 1.0 - smoothstep(0.18, 0.5, length(vUv - 0.5));
          float alpha = smoothstep(0.46, 0.78, n) * radial * 0.42;
          if (alpha < 0.01) discard;
          gl_FragColor = vec4(uColor, alpha);
        }
      `,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.userData.objectId = obj.id;
    root.add(mesh);
    root.position.set(obj.position[0], obj.position[1], obj.position[2]);
    return root;
  }

  if (obj.kind === 'light') {
    const lcfg = obj.light;
    const isVisibleBulb = lcfg && lcfg.visibleMode !== 'none';
    const bulbMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(lcfg?.color ?? '#fff5d6'),
      transparent: true,
      opacity: isVisibleBulb ? 0.92 : 0.45,
      wireframe: !isVisibleBulb,
    });
    const bulb = new THREE.Mesh(new THREE.OctahedronGeometry(isVisibleBulb ? 0.9 : 0.55, 1), bulbMat);
    bulb.userData.objectId = obj.id;
    root.add(bulb);

    if (lcfg?.visibleMode === 'flare' || lcfg?.visibleMode === 'volume') {
      const haloMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(lcfg.color),
        transparent: true,
        opacity: 0.22,
        depthWrite: false,
      });
      const halo = new THREE.Mesh(new THREE.SphereGeometry(2.4, 16, 16), haloMat);
      halo.userData.objectId = obj.id;
      root.add(halo);
    }

    root.position.set(obj.position[0], obj.position[1], obj.position[2]);
    return root;
  }

  const mat = buildThreeMaterial(obj.material, displayMode, isSoftwareGl, maxAnisotropy);
  if (obj.booleanRole === 'negative') {
    (mat as THREE.MeshPhysicalMaterial).transparent = true;
    (mat as THREE.MeshPhysicalMaterial).opacity = 0.36;
  }

  let content: THREE.Object3D;

  if (obj.kind === 'tree') {
    content = buildCompositeTree(obj.tree ?? getTreePreset('obp_arctic_pine'), displayMode, isSoftwareGl);
  } else if (obj.kind === 'rock') {
    content = buildProceduralRock(obj.seed ?? 19, mat, isSoftwareGl);
  } else if (obj.kind === 'lattice') {
    content = buildSymmetricalLattice(mat, isSoftwareGl);
  } else if (obj.kind === 'hyperspace_portal') {
    content = buildHyperspacePortal(mat, displayMode, isSoftwareGl);
  } else {
    let geo: THREE.BufferGeometry;
    switch (obj.kind) {
      case 'torus':
        geo = new THREE.TorusGeometry(1.4, 0.45, 24, 52);
        break;
      case 'sphere':
        geo = new THREE.SphereGeometry(1.4, 36, 28);
        break;
      case 'cylinder':
        geo = new THREE.CylinderGeometry(1.0, 1.0, 2.8, 32);
        geo.translate(0, 1.4, 0);
        break;
      case 'box':
        geo = new THREE.BoxGeometry(2.2, 2.2, 2.2);
        geo.translate(0, 1.1, 0);
        break;
      case 'cone':
        geo = new THREE.ConeGeometry(1.3, 2.8, 32);
        geo.translate(0, 1.4, 0);
        break;
      case 'pyramid':
        geo = new THREE.ConeGeometry(1.55, 2.6, 4);
        geo.rotateY(Math.PI / 4);
        geo.translate(0, 1.3, 0);
        break;
      case 'disc':
        geo = new THREE.CylinderGeometry(1.8, 1.8, 0.16, 42);
        geo.translate(0, 0.08, 0);
        break;
      default:
        geo = new THREE.SphereGeometry(1.2, 28, 24);
    }
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = !isSoftwareGl;
    mesh.receiveShadow = true;
    content = mesh;
  }

  content.traverse((child) => {
    child.userData.objectId = obj.id;
  });
  root.add(content);
  root.position.set(obj.position[0], obj.position[1], obj.position[2]);
  root.rotation.set(
    THREE.MathUtils.degToRad(obj.rotation[0]),
    THREE.MathUtils.degToRad(obj.rotation[1]),
    THREE.MathUtils.degToRad(obj.rotation[2])
  );
  root.scale.set(obj.scale[0], obj.scale[1], obj.scale[2]);

  return root;
}
