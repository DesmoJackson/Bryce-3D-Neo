import * as THREE from 'three';
import { DisplayMode, MaterialConfig, SkyAtmosphereConfig } from '../types/bryce';

const textureCache = new Map<string, { map: THREE.CanvasTexture; bump: THREE.CanvasTexture }>();

function hash(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return n - Math.floor(n);
}

function noise2D(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash(ix, iy);
  const b = hash(ix + 1, iy);
  const c = hash(ix, iy + 1);
  const d = hash(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbm2D(x: number, y: number, octaves: number): number {
  let v = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    v += amp * noise2D(x * freq, y * freq);
    freq *= 2.02;
    amp *= 0.5;
  }
  return v;
}

function parseHex(hex: string): [number, number, number] {
  const c = new THREE.Color(hex);
  return [Math.round(c.r * 255), Math.round(c.g * 255), Math.round(c.b * 255)];
}

export function getProceduralMaterialMaps(
  mat: MaterialConfig,
  maxAnisotropy = 4
): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const key = `${mat.pattern}|${mat.color}|${mat.secondaryColor}|${mat.noiseScale.toFixed(1)}|${mat.noiseOctaves}`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const size = 256;
  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const aCtx = albedoCanvas.getContext('2d')!;
  const aImg = aCtx.createImageData(size, size);

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;
  const bImg = bCtx.createImageData(size, size);

  const [r1, g1, b1] = parseHex(mat.color);
  const [r2, g2, b2] = parseHex(mat.secondaryColor);
  const scale = Math.max(1.2, mat.noiseScale);
  const octaves = Math.max(2, Math.min(6, Math.round(mat.noiseOctaves)));

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x / size) * scale;
      const v = (y / size) * scale;
      const idx = (y * size + x) * 4;
      let t = fbm2D(u, v, octaves);
      let bumpVal = t;

      if (mat.pattern === 'ice') {
        const crack = Math.abs(fbm2D(u * 2.1, v * 2.1, 4) * 2 - 1);
        t = Math.min(1, t * 0.65 + (1 - crack) * 0.45);
        bumpVal = crack;
      } else if (mat.pattern === 'sandstone') {
        const strata = Math.sin(v * 7.5 + fbm2D(u * 1.4, v * 1.4, 3) * 2.8) * 0.5 + 0.5;
        t = strata * 0.72 + t * 0.28;
        bumpVal = strata;
      } else if (mat.pattern === 'marble') {
        const vein = Math.abs(Math.sin((u + v * 0.7 + fbm2D(u * 1.8, v * 1.8, 4) * 3.4) * 3.2));
        t = Math.pow(vein, 0.55);
        bumpVal = 1 - t;
      } else if (mat.pattern === 'lava') {
        const fissure = Math.abs(fbm2D(u * 1.8, v * 1.8, 4) * 2 - 1);
        t = fissure < 0.14 ? 1.0 - fissure * 5 : 0.12 * t;
        bumpVal = fissure;
      } else if (mat.pattern === 'plasma') {
        const swirl = Math.sin(u * 3.5 + Math.cos(v * 3.5 + t * 5.0)) * 0.5 + 0.5;
        t = swirl * 0.65 + t * 0.35;
        bumpVal = swirl;
      } else if (mat.pattern === 'alien_grid') {
        const gx = Math.abs(((x % 32) / 32) - 0.5) * 2;
        const gy = Math.abs(((y % 32) / 32) - 0.5) * 2;
        const line = gx > 0.86 || gy > 0.86 ? 1 : 0;
        t = line > 0 ? 0.95 : t * 0.28;
        bumpVal = line > 0 ? 0.9 : 0.25;
      } else if (mat.pattern === 'chrome' || mat.pattern === 'gold') {
        const brush = fbm2D(u * 0.5, v * 6.5, 3);
        t = brush * 0.35 + 0.15;
        bumpVal = brush;
      } else if (mat.pattern === 'water') {
        const wave = Math.sin(u * 4 + v * 2 + t * 3) * 0.5 + 0.5;
        t = wave * 0.55 + t * 0.45;
        bumpVal = wave;
      }

      aImg.data[idx] = Math.round(r1 * (1 - t) + r2 * t);
      aImg.data[idx + 1] = Math.round(g1 * (1 - t) + g2 * t);
      aImg.data[idx + 2] = Math.round(b1 * (1 - t) + b2 * t);
      aImg.data[idx + 3] = 255;

      const bByte = Math.max(0, Math.min(255, Math.round(bumpVal * 255)));
      bImg.data[idx] = bByte;
      bImg.data[idx + 1] = bByte;
      bImg.data[idx + 2] = bByte;
      bImg.data[idx + 3] = 255;
    }
  }

  aCtx.putImageData(aImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);

  const map = new THREE.CanvasTexture(albedoCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = maxAnisotropy;
  map.needsUpdate = true;

  const bump = new THREE.CanvasTexture(bumpCanvas);
  bump.colorSpace = THREE.NoColorSpace;
  bump.wrapS = THREE.RepeatWrapping;
  bump.wrapT = THREE.RepeatWrapping;
  bump.anisotropy = maxAnisotropy;
  bump.needsUpdate = true;

  const entry = { map, bump };
  textureCache.set(key, entry);
  return entry;
}

export function buildThreeMaterial(
  config: MaterialConfig,
  displayMode: DisplayMode,
  isSoftwareGl: boolean,
  maxAnisotropy: number,
  useVertexColors = false
): THREE.Material {
  if (displayMode === 'wireframe') {
    return new THREE.MeshBasicMaterial({
      color: new THREE.Color(config.color),
      wireframe: true,
    });
  }

  if (displayMode === 'bbox') {
    return new THREE.MeshBasicMaterial({
      color: 0x34c78e,
      wireframe: true,
      transparent: true,
      opacity: 0.75,
    });
  }

  const maps = displayMode === 'textured' ? getProceduralMaterialMaps(config, maxAnisotropy) : null;
  const allowTransmission = !isSoftwareGl && config.transmission > 0.05;

  const material = new THREE.MeshPhysicalMaterial({
    color: useVertexColors ? 0xffffff : new THREE.Color(config.color),
    vertexColors: useVertexColors,
    map: maps ? maps.map : null,
    bumpMap: maps ? maps.bump : null,
    bumpScale: config.bumpStrength * 0.45,
    roughness: Math.max(0.03, Math.min(1, config.roughness)),
    metalness: Math.max(0, Math.min(1, config.metalness)),
    clearcoat: config.clearcoat,
    clearcoatRoughness: Math.max(0.05, config.roughness * 0.4),
    transmission: allowTransmission ? config.transmission : 0,
    transparent: (!allowTransmission && config.transmission > 0.1) || config.pattern === 'water',
    opacity:
      !allowTransmission && config.transmission > 0.1
        ? Math.max(0.32, 1 - config.transmission * 0.62)
        : config.pattern === 'water'
          ? 0.94
          : 1,
    ior: config.ior,
    thickness: config.transmission > 0.1 ? 1.8 : 0,
    iridescence: config.iridescence,
    iridescenceIOR: 1.35,
    emissive: new THREE.Color(config.emissiveColor),
    emissiveIntensity: config.emissiveIntensity,
    envMapIntensity: 1.25,
    side: THREE.FrontSide,
  });

  return material;
}

// Procedural Bryce SkyDome Shader (Rayleigh/Mie approximation + volumetric clouds + stars + hyperspace)
export function createBryceSkyDome(sky: SkyAtmosphereConfig): THREE.Mesh {
  const geometry = new THREE.SphereGeometry(420, 48, 32);
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uZenithColor: { value: new THREE.Color(sky.zenithColor) },
      uHorizonColor: { value: new THREE.Color(sky.horizonColor) },
      uGroundColor: { value: new THREE.Color(sky.groundColor) },
      uSunColor: { value: new THREE.Color(sky.sunColor) },
      uSunDir: { value: computeSunDirection(sky.sunAzimuth, sky.sunAltitude) },
      uHaze: { value: sky.haze / 100 },
      uCloudCoverage: { value: sky.cloudCoverage / 100 },
      uCloudContrast: { value: sky.cloudContrast / 100 },
      uStarIntensity: { value: sky.starIntensity / 100 },
      uHyperspace: { value: sky.hyperspaceMode ? 1.0 : 0.0 },
      uTime: { value: 0 },
    },
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      varying vec3 vWorldDir;
      uniform vec3 uZenithColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uGroundColor;
      uniform vec3 uSunColor;
      uniform vec3 uSunDir;
      uniform float uHaze;
      uniform float uCloudCoverage;
      uniform float uCloudContrast;
      uniform float uStarIntensity;
      uniform float uHyperspace;
      uniform float uTime;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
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

      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 5; i++) {
          v += a * noise(p);
          p *= 2.05;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 dir = normalize(vWorldDir);
        float y = dir.y;

        // Rayleigh/Mie sky gradient
        float horizonBlend = pow(1.0 - max(y, 0.0), mix(1.6, 3.6, 1.0 - uHaze));
        vec3 skyCol = mix(uZenithColor, uHorizonColor, clamp(horizonBlend, 0.0, 1.0));
        if (y < 0.0) {
          skyCol = mix(uHorizonColor, uGroundColor, clamp(-y * 3.5, 0.0, 1.0));
        }

        // Sun disc & Mie glow
        float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
        float sunHalo = pow(sunDot, mix(14.0, 4.0, uHaze)) * (0.45 + uHaze * 0.45);
        float sunDisc = smoothstep(0.9965, 0.9992, sunDot);
        skyCol += uSunColor * (sunHalo * 0.55 + sunDisc * 1.6);

        // Starfield
        if (uStarIntensity > 0.02 && y > 0.02) {
          vec2 starUv = floor(dir.xz / max(y + 0.25, 0.15) * 140.0);
          float s = hash(starUv);
          float star = smoothstep(0.994, 0.9995, s) * uStarIntensity * smoothstep(0.02, 0.25, y);
          skyCol += vec3(0.85, 0.93, 1.0) * star * 1.4;
        }

        // Hyperspace 90s Aurora / Nebula ribbons
        if (uHyperspace > 0.5 && y > -0.05) {
          vec2 hUv = dir.xz / max(abs(y) + 0.32, 0.18);
          float ribbon = sin(hUv.x * 2.4 + uTime * 0.18 + fbm(hUv * 1.4) * 3.8);
          float glow = pow(abs(ribbon), 4.0) * smoothstep(-0.05, 0.35, y);
          vec3 hyperCol = mix(vec3(0.18, 0.88, 0.82), vec3(0.68, 0.28, 0.98), fbm(hUv + uTime * 0.04));
          skyCol += hyperCol * glow * 0.42;
        }

        // Procedural volumetric sky clouds
        if (uCloudCoverage > 0.01 && y > 0.02) {
          vec2 cloudUv = dir.xz / (y + 0.16) * 1.35 + vec2(uTime * 0.018, uTime * 0.008);
          float n = fbm(cloudUv * 2.2);
          float threshold = mix(0.78, 0.24, uCloudCoverage);
          float cloudMask = smoothstep(threshold, threshold + mix(0.32, 0.12, uCloudContrast), n);
          cloudMask *= smoothstep(0.02, 0.18, y);
          vec3 cloudLit = mix(uHorizonColor * 0.85, vec3(1.0) * 0.98 + uSunColor * 0.18, 0.55 + sunDot * 0.45);
          vec3 cloudShadow = mix(uZenithColor, uHorizonColor, 0.4) * 0.65;
          vec3 cloudColor = mix(cloudShadow, cloudLit, clamp(n * 1.25, 0.0, 1.0));
          skyCol = mix(skyCol, cloudColor, cloudMask * 0.82);
        }

        gl_FragColor = vec4(skyCol, 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = '__bryce_skydome__';
  mesh.frustumCulled = false;
  return mesh;
}

export function updateBryceSkyDome(mesh: THREE.Mesh, sky: SkyAtmosphereConfig, time: number) {
  const mat = mesh.material as THREE.ShaderMaterial;
  if (!mat || !mat.uniforms) return;
  mat.uniforms.uZenithColor.value.set(sky.zenithColor);
  mat.uniforms.uHorizonColor.value.set(sky.horizonColor);
  mat.uniforms.uGroundColor.value.set(sky.groundColor);
  mat.uniforms.uSunColor.value.set(sky.sunColor);
  mat.uniforms.uSunDir.value.copy(computeSunDirection(sky.sunAzimuth, sky.sunAltitude));
  mat.uniforms.uHaze.value = sky.haze / 100;
  mat.uniforms.uCloudCoverage.value = sky.cloudCoverage / 100;
  mat.uniforms.uCloudContrast.value = sky.cloudContrast / 100;
  mat.uniforms.uStarIntensity.value = sky.starIntensity / 100;
  mat.uniforms.uHyperspace.value = sky.hyperspaceMode ? 1.0 : 0.0;
  mat.uniforms.uTime.value = time * (sky.cloudSpeed / 20);
}

export function computeSunDirection(azimuthDeg: number, altitudeDeg: number): THREE.Vector3 {
  const az = THREE.MathUtils.degToRad(azimuthDeg);
  const alt = THREE.MathUtils.degToRad(Math.max(-5, Math.min(89, altitudeDeg)));
  const y = Math.sin(alt);
  const r = Math.cos(alt);
  return new THREE.Vector3(Math.sin(az) * r, y, Math.cos(az) * r).normalize();
}

// Bryce animated infinite water plane using MeshPhysicalMaterial + onBeforeCompile ripples
export function createBryceWaterMaterial(
  config: MaterialConfig,
  displayMode: DisplayMode,
  isSoftwareGl: boolean,
  maxAnisotropy: number,
  timeUniform: { value: number }
): THREE.Material {
  if (displayMode === 'wireframe' || displayMode === 'bbox') {
    return buildThreeMaterial(config, displayMode, isSoftwareGl, maxAnisotropy);
  }

  const maps = getProceduralMaterialMaps(config, maxAnisotropy);
  maps.map.repeat.set(22, 22);
  maps.bump.repeat.set(22, 22);

  const mat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(config.color),
    map: displayMode === 'textured' ? maps.map : null,
    bumpMap: displayMode === 'textured' ? maps.bump : null,
    bumpScale: 0.32,
    roughness: Math.max(0.04, config.roughness),
    metalness: Math.max(0.18, config.metalness),
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    reflectivity: 1.0,
    iridescence: config.iridescence,
    envMapIntensity: 1.45,
  });

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uWaveTime = timeUniform;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
         uniform float uWaveTime;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         float w1 = sin(transformed.x * 0.22 + uWaveTime * 1.15) * 0.12;
         float w2 = cos(transformed.z * 0.19 - uWaveTime * 0.92) * 0.10;
         transformed.y += (w1 + w2);`
      );
  };

  return mat;
}
