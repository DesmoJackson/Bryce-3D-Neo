import * as THREE from 'three';
import { DisplayMode, ProceduralScript } from '../types/bryce';
import { getMaterialPreset } from '../data/presets';
import { buildThreeMaterial } from './proceduralTextures';

export interface ScriptStudioApi {
  getState: () => Record<string, unknown>;
  setSkyPreset: (presetId: string) => void;
  updateSky: (patch: Record<string, unknown>) => void;
  setCamera: (pos: [number, number, number], target?: [number, number, number], fov?: number) => void;
  setDisplayMode: (mode: DisplayMode) => void;
  openLab: (lab: 'none' | 'terrain' | 'light' | 'material' | 'sky' | 'code') => void;
  setZenMode: (zen: boolean) => void;
  setShowGrid: (show: boolean) => void;
  triggerRender: (resolutionId?: string) => void;
  remember: (note: string) => void;
}

export interface CompiledScriptRuntime {
  id: string;
  group: THREE.Group;
  updateCallbacks: Array<(time: number, dt: number) => void>;
  error: string | null;
  logs: string[];
}

export interface Vec4 {
  x: number;
  y: number;
  z: number;
  w: number;
}

// 4D Rotation & Stereographic Projection for Hypercubes / Tesseracts / 4D Fractals
function rotate4D(v: Vec4, xy: number, xz: number, xw: number, yz: number, yw: number, zw: number): Vec4 {
  let { x, y, z, w } = v;
  let t1: number, t2: number;

  if (xy) {
    t1 = x * Math.cos(xy) - y * Math.sin(xy);
    t2 = x * Math.sin(xy) + y * Math.cos(xy);
    x = t1;
    y = t2;
  }
  if (xz) {
    t1 = x * Math.cos(xz) - z * Math.sin(xz);
    t2 = x * Math.sin(xz) + z * Math.cos(xz);
    x = t1;
    z = t2;
  }
  if (xw) {
    t1 = x * Math.cos(xw) - w * Math.sin(xw);
    t2 = x * Math.sin(xw) + w * Math.cos(xw);
    x = t1;
    w = t2;
  }
  if (yz) {
    t1 = y * Math.cos(yz) - z * Math.sin(yz);
    t2 = y * Math.sin(yz) + z * Math.cos(yz);
    y = t1;
    z = t2;
  }
  if (yw) {
    t1 = y * Math.cos(yw) - w * Math.sin(yw);
    t2 = y * Math.sin(yw) + w * Math.cos(yw);
    y = t1;
    w = t2;
  }
  if (zw) {
    t1 = z * Math.cos(zw) - w * Math.sin(zw);
    t2 = z * Math.sin(zw) + w * Math.cos(zw);
    z = t1;
    w = t2;
  }
  return { x, y, z, w };
}

function project4DTo3D(v: Vec4, distance = 2.8, scale = 3.0): THREE.Vector3 {
  const denom = Math.max(0.35, distance - v.w);
  const wFactor = distance / denom;
  return new THREE.Vector3(v.x * wFactor * scale, v.y * wFactor * scale, v.z * wFactor * scale);
}

// Build a live 4D Fractal Hypercube (Tesseract) with glowing struts, vertex nodes & optional nested fractal layers
function buildHypercube4D(
  opts: {
    size?: number;
    layers?: number;
    edgeColor?: string;
    nodeColor?: string;
    coreColor?: string;
    speed?: number;
    position?: [number, number, number];
  },
  onUpdate: (fn: (time: number, dt: number) => void) => void
): THREE.Group {
  const root = new THREE.Group();
  const size = opts.size ?? 3.4;
  const layers = Math.max(1, Math.min(3, Math.round(opts.layers ?? 2)));
  const speed = opts.speed ?? 0.65;
  const edgeColor = opts.edgeColor ?? '#34e8b4';
  const nodeColor = opts.nodeColor ?? '#86f7ff';
  const coreColor = opts.coreColor ?? '#7c5cff';

  if (opts.position) {
    root.position.set(opts.position[0], opts.position[1], opts.position[2]);
  }

  // 16 vertices of unit hypercube [-1, 1]^4
  const baseVertices: Vec4[] = [];
  for (let i = 0; i < 16; i++) {
    baseVertices.push({
      x: i & 1 ? 1 : -1,
      y: i & 2 ? 1 : -1,
      z: i & 4 ? 1 : -1,
      w: i & 8 ? 1 : -1,
    });
  }

  // 32 edges (pairs differing by exactly 1 bit)
  const edges: Array<[number, number]> = [];
  for (let i = 0; i < 16; i++) {
    for (let j = i + 1; j < 16; j++) {
      const diff = i ^ j;
      if (diff && (diff & (diff - 1)) === 0) {
        edges.push([i, j]);
      }
    }
  }

  const layerControllers: Array<{
    scale: number;
    phase: number;
    lineGeo: THREE.BufferGeometry;
    nodeInst: THREE.InstancedMesh;
  }> = [];

  const dummy = new THREE.Object3D();

  for (let l = 0; l < layers; l++) {
    const layerScale = size * Math.pow(0.56, l);
    const positions = new Float32Array(edges.length * 2 * 3);
    const lineGeo = new THREE.BufferGeometry();
    lineGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    const lineMat = new THREE.LineBasicMaterial({
      color: new THREE.Color(l === 0 ? edgeColor : l === 1 ? coreColor : nodeColor),
      transparent: true,
      opacity: l === 0 ? 0.96 : 0.78,
    });
    const lines = new THREE.LineSegments(lineGeo, lineMat);
    root.add(lines);

    const nodeGeo = new THREE.OctahedronGeometry(0.18 * Math.pow(0.72, l), 0);
    const nodeMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(l === 0 ? nodeColor : coreColor),
      emissive: new THREE.Color(l === 0 ? edgeColor : coreColor),
      emissiveIntensity: 0.7,
      metalness: 0.85,
      roughness: 0.14,
      iridescence: 1.0,
    });
    const nodeInst = new THREE.InstancedMesh(nodeGeo, nodeMat, 16);
    nodeInst.frustumCulled = false;
    root.add(nodeInst);

    layerControllers.push({ scale: layerScale, phase: l * 0.9, lineGeo, nodeInst });
  }

  // Luminous chrome crystal core
  const coreMesh = new THREE.Mesh(
    new THREE.IcosahedronGeometry(size * 0.22, 1),
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(coreColor),
      emissive: new THREE.Color(coreColor),
      emissiveIntensity: 0.55,
      metalness: 0.92,
      roughness: 0.08,
      clearcoat: 1.0,
      iridescence: 1.0,
    })
  );
  root.add(coreMesh);

  const updatePositions = (time: number) => {
    coreMesh.rotation.y = time * speed * 0.9;
    coreMesh.rotation.x = time * speed * 0.55;

    for (const ctrl of layerControllers) {
      const t = time * speed + ctrl.phase;
      const projected = baseVertices.map((v) => {
        const r = rotate4D(v, t * 0.35, t * 0.25, t * 0.82, t * 0.2, t * 0.64, t * 0.48);
        return project4DTo3D(r, 2.85, ctrl.scale * 0.55);
      });

      const posAttr = ctrl.lineGeo.attributes.position as THREE.BufferAttribute;
      for (let e = 0; e < edges.length; e++) {
        const [a, b] = edges[e];
        const va = projected[a];
        const vb = projected[b];
        posAttr.setXYZ(e * 2, va.x, va.y, va.z);
        posAttr.setXYZ(e * 2 + 1, vb.x, vb.y, vb.z);
      }
      posAttr.needsUpdate = true;

      for (let i = 0; i < 16; i++) {
        dummy.position.copy(projected[i]);
        dummy.rotation.set(t + i * 0.2, t * 1.2, 0);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        ctrl.nodeInst.setMatrixAt(i, dummy.matrix);
      }
      ctrl.nodeInst.instanceMatrix.needsUpdate = true;
    }
  };

  updatePositions(0);
  onUpdate((time) => updatePositions(time));

  return root;
}

// Recursive 3D Menger Sponge fractal via InstancedMesh
function buildMengerSponge(opts?: { depth?: number; size?: number; color?: string; metalness?: number }): THREE.InstancedMesh {
  const depth = Math.max(1, Math.min(3, Math.round(opts?.depth ?? 2)));
  const size = opts?.size ?? 5.5;
  const boxes: Array<{ x: number; y: number; z: number; s: number }> = [];

  const subdivide = (cx: number, cy: number, cz: number, s: number, d: number) => {
    if (d === 0) {
      boxes.push({ x: cx, y: cy, z: cz, s });
      return;
    }
    const ns = s / 3;
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        for (let dz = -1; dz <= 1; dz++) {
          const zeros = (dx === 0 ? 1 : 0) + (dy === 0 ? 1 : 0) + (dz === 0 ? 1 : 0);
          if (zeros >= 2) continue;
          subdivide(cx + dx * ns, cy + dy * ns, cz + dz * ns, ns, d - 1);
        }
      }
    }
  };

  subdivide(0, 0, 0, size, depth);
  const geo = new THREE.BoxGeometry(1, 1, 1);
  const mat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(opts?.color ?? '#d9b566'),
    metalness: opts?.metalness ?? 0.85,
    roughness: 0.18,
    clearcoat: 0.8,
    iridescence: 0.35,
  });

  const inst = new THREE.InstancedMesh(geo, mat, boxes.length);
  const dummy = new THREE.Object3D();
  boxes.forEach((b, i) => {
    dummy.position.set(b.x, b.y, b.z);
    dummy.scale.set(b.s * 0.98, b.s * 0.98, b.s * 0.98);
    dummy.updateMatrix();
    inst.setMatrixAt(i, dummy.matrix);
  });
  inst.instanceMatrix.needsUpdate = true;
  inst.computeBoundingSphere();
  return inst;
}

// Recursive 3D Sierpinski Tetrahedron fractal
function buildSierpinski(opts?: { depth?: number; size?: number; color?: string }): THREE.InstancedMesh {
  const depth = Math.max(1, Math.min(4, Math.round(opts?.depth ?? 3)));
  const size = opts?.size ?? 6.0;
  const dirs = [
    new THREE.Vector3(0, 1, 0),
    new THREE.Vector3(-0.943, -0.333, -0.471),
    new THREE.Vector3(0.943, -0.333, -0.471),
    new THREE.Vector3(0, -0.333, 0.943),
  ];

  const nodes: Array<{ pos: THREE.Vector3; s: number }> = [];
  const rec = (center: THREE.Vector3, r: number, d: number) => {
    if (d === 0) {
      nodes.push({ pos: center, s: r });
      return;
    }
    const nr = r * 0.5;
    for (const dir of dirs) {
      rec(center.clone().addScaledVector(dir, nr), nr, d - 1);
    }
  };
  rec(new THREE.Vector3(0, 0, 0), size * 0.5, depth);

  const geo = new THREE.TetrahedronGeometry(1, 0);
  const mat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(opts?.color ?? '#34e8b4'),
    emissive: new THREE.Color('#0c4a3c'),
    emissiveIntensity: 0.35,
    metalness: 0.78,
    roughness: 0.16,
    iridescence: 0.8,
  });

  const inst = new THREE.InstancedMesh(geo, mat, nodes.length);
  const dummy = new THREE.Object3D();
  nodes.forEach((n, i) => {
    dummy.position.copy(n.pos);
    dummy.scale.setScalar(n.s);
    dummy.updateMatrix();
    inst.setMatrixAt(i, dummy.matrix);
  });
  inst.instanceMatrix.needsUpdate = true;
  inst.computeBoundingSphere();
  return inst;
}

// Procedural 90s Hyperspace Vortex Tunnel
function buildHyperspaceTunnel(
  opts: { rings?: number; radius?: number; length?: number; colorA?: string; colorB?: string; speed?: number },
  onUpdate: (fn: (time: number, dt: number) => void) => void
): THREE.Group {
  const g = new THREE.Group();
  const rings = Math.max(6, Math.min(48, Math.round(opts.rings ?? 20)));
  const radius = opts.radius ?? 5.5;
  const length = opts.length ?? 46;
  const speed = opts.speed ?? 1.0;
  const colA = new THREE.Color(opts.colorA ?? '#2af0d2');
  const colB = new THREE.Color(opts.colorB ?? '#8246ff');

  const meshes: THREE.Mesh[] = [];
  for (let i = 0; i < rings; i++) {
    const t = i / rings;
    const c = colA.clone().lerp(colB, t);
    const mat = new THREE.MeshPhysicalMaterial({
      color: c,
      emissive: c,
      emissiveIntensity: 0.65,
      metalness: 0.88,
      roughness: 0.14,
      iridescence: 1.0,
    });
    const m = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.12, 12, 36), mat);
    m.position.z = -t * length;
    m.rotation.z = t * Math.PI * 2;
    g.add(m);
    meshes.push(m);
  }

  onUpdate((time) => {
    for (let i = 0; i < meshes.length; i++) {
      const m = meshes[i];
      const offset = ((i / rings + time * 0.12 * speed) % 1) * length;
      m.position.z = -offset;
      m.rotation.z = time * 0.6 * speed + i * 0.35;
      const pulse = 1 + Math.sin(time * 2 + i * 0.5) * 0.08;
      m.scale.set(pulse, pulse, 1);
    }
  });

  return g;
}

export function disposeObject3DDeep(root: THREE.Object3D) {
  root.traverse((node) => {
    const mesh = node as THREE.Mesh;
    if (mesh.geometry) {
      mesh.geometry.dispose();
    }
    if (mesh.material) {
      if (Array.isArray(mesh.material)) {
        mesh.material.forEach((m) => m.dispose());
      } else {
        mesh.material.dispose();
      }
    }
  });
}

export function compileProceduralScript(
  script: ProceduralScript,
  context: {
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    displayMode: DisplayMode;
    isSoftwareGl: boolean;
    maxAnisotropy: number;
    studio: ScriptStudioApi;
  }
): CompiledScriptRuntime {
  const group = new THREE.Group();
  group.name = `script_${script.id}`;
  group.userData.scriptId = script.id;

  const updateCallbacks: Array<(time: number, dt: number) => void> = [];
  const logs: string[] = [];

  const registerUpdate = (fn: (time: number, dt: number) => void) => {
    if (typeof fn === 'function') {
      updateCallbacks.push(fn);
    }
  };

  const log = (...args: unknown[]) => {
    const line = args
      .map((a) => (typeof a === 'object' ? JSON.stringify(a) : String(a)))
      .join(' ');
    logs.push(line);
  };

  const helpers = {
    rotate4D,
    project4DTo3D,
    onUpdate: registerUpdate,
    createHypercube4D: (opts: Parameters<typeof buildHypercube4D>[0] = {}) =>
      buildHypercube4D(opts, registerUpdate),
    createMengerSponge: buildMengerSponge,
    createSierpinski: buildSierpinski,
    createHyperspaceTunnel: (opts: Parameters<typeof buildHyperspaceTunnel>[0] = {}) =>
      buildHyperspaceTunnel(opts, registerUpdate),
    createMaterial: (presetId: string) =>
      buildThreeMaterial(
        getMaterialPreset(presetId),
        context.displayMode,
        context.isSoftwareGl,
        context.maxAnisotropy
      ),
    noise2D: (x: number, y: number, seed = 1) => {
      const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
      return n - Math.floor(n);
    },
  };

  try {
    // Compile sandboxed procedural Three.js script function
    const fn = new Function(
      'THREE',
      'group',
      'scene',
      'camera',
      'helpers',
      'studio',
      'params',
      'onUpdate',
      'log',
      `"use strict";\n${script.code}`
    );

    const ret = fn(
      THREE,
      group,
      context.scene,
      context.camera,
      helpers,
      context.studio,
      { ...(script.params ?? {}) },
      registerUpdate,
      log
    );

    // If user/agent returned an Object3D or update function directly, wire it automatically!
    if (ret instanceof THREE.Object3D && ret !== group && ret.parent !== group) {
      group.add(ret);
    } else if (typeof ret === 'function') {
      registerUpdate(ret as (time: number, dt: number) => void);
    }

    // Apply wireframe/bbox override if active
    if (context.displayMode === 'wireframe' || context.displayMode === 'bbox') {
      group.traverse((child) => {
        const m = (child as THREE.Mesh).material;
        if (m && !Array.isArray(m) && 'wireframe' in m) {
          (m as THREE.MeshStandardMaterial).wireframe = true;
        }
      });
    }

    return {
      id: script.id,
      group,
      updateCallbacks,
      error: null,
      logs,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    disposeObject3DDeep(group);
    return {
      id: script.id,
      group: new THREE.Group(),
      updateCallbacks: [],
      error: message,
      logs,
    };
  }
}

// Built-in starter examples for Code Lab quick-insert
export const STARTER_SCRIPT_TEMPLATES: Array<{
  id: string;
  name: string;
  description: string;
  code: string;
}> = [
  {
    id: 'tpl_hypercube_4d',
    name: '4D Fraktal-Hypercube (Tesseract)',
    description: 'Zweischichtiger 4D-Tesseract mit stereografischer 4D→3D-Projektion und Echtzeit-Rotation.',
    code: `// 4D Fraktal-Hypercube im Bryce-Raum
const hypercube = helpers.createHypercube4D({
  size: 4.2,
  layers: 2,
  edgeColor: '#34e8b4',
  nodeColor: '#9cf7ff',
  coreColor: '#7b52ff',
  speed: 0.7,
  position: [0, 9.5, 2],
});
group.add(hypercube);

// Spiegelnder Halo-Ring um den Hypercube
const ring = new THREE.Mesh(
  new THREE.TorusGeometry(4.8, 0.08, 16, 64),
  helpers.createMaterial('mat_liquid_chrome')
);
ring.position.set(0, 9.5, 2);
group.add(ring);

onUpdate((time) => {
  ring.rotation.x = Math.PI * 0.35 + Math.sin(time * 0.5) * 0.3;
  ring.rotation.y = time * 0.45;
});
log('4D Hypercube erfolgreich kompiliert.');`,
  },
  {
    id: 'tpl_menger_sponge',
    name: 'Rekursiver Menger-Schwamm',
    description: 'Algorithmischer 3D-Fraktal-Würfel (Stufe 2) aus gebürstetem Tempel-Gold.',
    code: `const sponge = helpers.createMengerSponge({
  depth: 2,
  size: 6.2,
  color: '#e5bc5e',
  metalness: 0.9,
});
sponge.position.set(0, 9, 0);
group.add(sponge);

onUpdate((time) => {
  sponge.rotation.y = time * 0.32;
  sponge.rotation.x = Math.sin(time * 0.4) * 0.35;
});
log('Menger-Schwamm erstellt.');`,
  },
  {
    id: 'tpl_sierpinski',
    name: 'Sierpinski-Kristallpyramide',
    description: 'Rekursive Fraktal-Tetraeder-Skulptur mit irisierendem Smaragd-Glanz.',
    code: `const fractal = helpers.createSierpinski({
  depth: 3,
  size: 7.5,
  color: '#32e6b0',
});
fractal.position.set(0, 8.5, 0);
group.add(fractal);

onUpdate((time) => {
  fractal.rotation.y = time * 0.4;
  fractal.position.y = 8.5 + Math.sin(time * 1.1) * 0.6;
});`,
  },
  {
    id: 'tpl_hyperspace_tunnel',
    name: '90s Hyperspace-Wirbeltunnel',
    description: 'Endlos pulsierender 90er-Cover-Art-Lichttunnel aus 24 Ringen.',
    code: `const tunnel = helpers.createHyperspaceTunnel({
  rings: 24,
  radius: 6.5,
  length: 55,
  colorA: '#2df0d4',
  colorB: '#7a45ff',
  speed: 1.2,
});
tunnel.position.set(0, 8, 8);
group.add(tunnel);`,
  },
];
