import {
  CameraState,
  LightConfig,
  MaterialConfig,
  RenderResolution,
  SceneObject,
  SkyAtmosphereConfig,
  TerrainConfig,
  TreeConfig,
} from '../types/bryce';

// Deterministic procedural 2D noise for heightmaps
function hash2D(x: number, y: number, seed: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

function smoothNoise(x: number, y: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2D(ix, iy, seed);
  const b = hash2D(ix + 1, iy, seed);
  const c = hash2D(ix, iy + 1, seed);
  const d = hash2D(ix + 1, iy + 1, seed);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbm(x: number, y: number, seed: number, octaves: number, roughness: number): number {
  let value = 0;
  let amplitude = 0.5;
  let frequency = 1.0;
  let maxVal = 0;
  for (let i = 0; i < octaves; i++) {
    value += amplitude * smoothNoise(x * frequency, y * frequency, seed + i * 19.3);
    maxVal += amplitude;
    frequency *= 2.04;
    amplitude *= roughness;
  }
  return value / Math.max(maxVal, 0.0001);
}

export function generateHeightmap(
  resolution: number,
  seed: number,
  fractalType: TerrainConfig['fractalType'],
  roughness: number,
  erosionPasses: number,
  terraceSteps: number,
  mixedBlend = 0
): number[] {
  const data = new Array<number>(resolution * resolution).fill(0);
  const half = (resolution - 1) / 2;

  for (let z = 0; z < resolution; z++) {
    for (let x = 0; x < resolution; x++) {
      const nx = (x - half) / half;
      const nz = (z - half) / half;
      const dist = Math.sqrt(nx * nx + nz * nz);
      const u = (x / resolution) * 3.8;
      const v = (z / resolution) * 3.8;

      let h = fbm(u, v, seed, 6, Math.max(0.25, Math.min(0.75, roughness)));

      if (fractalType === 'glacier') {
        const ridge = 1 - Math.abs(fbm(u * 1.15, v * 1.15, seed + 11, 5, 0.56) * 2 - 1);
        const falloff = Math.max(0, 1 - Math.pow(dist * 0.92, 2.2));
        h = (h * 0.35 + Math.pow(ridge, 1.8) * 0.85) * falloff;
      } else if (fractalType === 'ridged') {
        const r1 = 1 - Math.abs(fbm(u * 1.2, v * 1.2, seed + 5, 6, roughness) * 2 - 1);
        const r2 = 1 - Math.abs(fbm(u * 2.4, v * 2.4, seed + 23, 4, roughness) * 2 - 1);
        const edge = Math.max(0, 1 - Math.pow(dist * 0.95, 3.0));
        h = (Math.pow(r1, 2.1) * 0.72 + Math.pow(r2, 2.0) * 0.28) * edge;
      } else if (fractalType === 'volcano') {
        const cone = Math.max(0, 1 - dist * 1.05);
        const crater = dist < 0.26 ? (0.26 - dist) * 2.1 : 0;
        h = Math.max(0, cone * 0.92 + h * 0.28 - crater);
      } else if (fractalType === 'canyon') {
        const river = Math.abs(nx + Math.sin(nz * 3.2 + seed) * 0.28);
        const gorge = Math.min(1, Math.pow(river * 2.2, 1.4));
        const plateau = Math.min(0.88, h * 0.45 + 0.48);
        const rim = Math.max(0, 1 - Math.pow(dist * 0.98, 4));
        h = plateau * gorge * rim;
      } else if (fractalType === 'crystal') {
        const faceted = Math.abs(Math.sin(u * 2.8 + seed) * Math.cos(v * 2.8 - seed));
        const ridge = 1 - Math.abs(fbm(u * 1.4, v * 1.4, seed + 31, 5, 0.58) * 2 - 1);
        const falloff = Math.max(0, 1 - Math.pow(dist * 0.95, 2.4));
        h = (faceted * 0.42 + Math.pow(ridge, 2.2) * 0.72) * falloff;
      } else {
        const edge = Math.max(0, 1 - Math.pow(dist * 0.96, 2.6));
        h = h * edge;
      }

      if (mixedBlend > 0) {
        const realWorldMap =
          Math.pow(1 - Math.abs(fbm(u * 0.85 + 4.2, v * 0.85 - 1.7, seed + 99, 5, 0.52) * 2 - 1), 1.6) *
          Math.max(0, 1 - dist * 0.85);
        h = h * (1 - mixedBlend) + realWorldMap * mixedBlend;
      }

      if (terraceSteps > 1) {
        h = Math.round(h * terraceSteps) / terraceSteps;
      }

      data[z * resolution + x] = Math.max(0, Math.min(1, h));
    }
  }

  return applyTerrainErosion(data, resolution, erosionPasses);
}

export function applyTerrainErosion(heightmap: number[], resolution: number, passes: number): number[] {
  let current = [...heightmap];
  const talus = 0.035;
  for (let p = 0; p < passes; p++) {
    const next = [...current];
    for (let z = 1; z < resolution - 1; z++) {
      for (let x = 1; x < resolution - 1; x++) {
        const idx = z * resolution + x;
        const h = current[idx];
        const neighbors = [
          idx - 1,
          idx + 1,
          idx - resolution,
          idx + resolution,
        ];
        let maxDiff = 0;
        let lowestIdx = idx;
        for (const nIdx of neighbors) {
          const diff = h - current[nIdx];
          if (diff > maxDiff) {
            maxDiff = diff;
            lowestIdx = nIdx;
          }
        }
        if (maxDiff > talus) {
          const transfer = (maxDiff - talus) * 0.36;
          next[idx] = Math.max(0, next[idx] - transfer);
          next[lowestIdx] = Math.min(1, next[lowestIdx] + transfer * 0.82);
        }
      }
    }
    current = next;
  }
  return current;
}

// 12 Material Presets (MAT)
export const MATERIAL_PRESETS: MaterialConfig[] = [
  {
    presetId: 'mat_glacial_ice',
    name: 'MAT 01 · Arktisches Gletschereis',
    color: '#d8eef7',
    secondaryColor: '#69a7c7',
    roughness: 0.28,
    metalness: 0.08,
    clearcoat: 0.65,
    transmission: 0.14,
    ior: 1.31,
    iridescence: 0.18,
    emissiveColor: '#1a3a4c',
    emissiveIntensity: 0.06,
    noiseScale: 4.5,
    noiseOctaves: 5,
    bumpStrength: 0.55,
    pattern: 'ice',
  },
  {
    presetId: 'mat_liquid_chrome',
    name: 'MAT 02 · Flüssiges Quecksilber-Chrom',
    color: '#e5ecf2',
    secondaryColor: '#9aa8b8',
    roughness: 0.06,
    metalness: 0.98,
    clearcoat: 1.0,
    transmission: 0,
    ior: 2.2,
    iridescence: 0.22,
    emissiveColor: '#000000',
    emissiveIntensity: 0,
    noiseScale: 2.2,
    noiseOctaves: 3,
    bumpStrength: 0.05,
    pattern: 'chrome',
  },
  {
    presetId: 'mat_hyperspace_plasma',
    name: 'MAT 03 · 90s Hyperspace-Plasma',
    color: '#6b4df2',
    secondaryColor: '#19d8c4',
    roughness: 0.14,
    metalness: 0.82,
    clearcoat: 0.95,
    transmission: 0,
    ior: 1.8,
    iridescence: 1.0,
    emissiveColor: '#4f35c4',
    emissiveIntensity: 0.55,
    noiseScale: 6.5,
    noiseOctaves: 6,
    bumpStrength: 0.4,
    pattern: 'plasma',
  },
  {
    presetId: 'mat_basalt_lava',
    name: 'MAT 04 · Vulkan-Basalt & Magma',
    color: '#2c292b',
    secondaryColor: '#e85d1a',
    roughness: 0.78,
    metalness: 0.15,
    clearcoat: 0.1,
    transmission: 0,
    ior: 1.5,
    iridescence: 0,
    emissiveColor: '#d9480f',
    emissiveIntensity: 0.42,
    noiseScale: 5.2,
    noiseOctaves: 5,
    bumpStrength: 0.85,
    pattern: 'lava',
  },
  {
    presetId: 'mat_sandstone_canyon',
    name: 'MAT 05 · Roter Canyon-Sandstein',
    color: '#b86842',
    secondaryColor: '#d6a477',
    roughness: 0.86,
    metalness: 0.02,
    clearcoat: 0,
    transmission: 0,
    ior: 1.45,
    iridescence: 0,
    emissiveColor: '#000000',
    emissiveIntensity: 0,
    noiseScale: 7.0,
    noiseOctaves: 5,
    bumpStrength: 0.72,
    pattern: 'sandstone',
  },
  {
    presetId: 'mat_optical_crystal',
    name: 'MAT 06 · Optisches Kristallglas (IOR 1.55)',
    color: '#dcf7ff',
    secondaryColor: '#76d3eb',
    roughness: 0.04,
    metalness: 0.05,
    clearcoat: 1.0,
    transmission: 0.88,
    ior: 1.55,
    iridescence: 0.52,
    emissiveColor: '#123e4d',
    emissiveIntensity: 0.08,
    noiseScale: 3.0,
    noiseOctaves: 3,
    bumpStrength: 0.08,
    pattern: 'glass',
  },
  {
    presetId: 'mat_deep_ocean',
    name: 'MAT 07 · Tiefsee-Ozeanwasser',
    color: '#1b5d7a',
    secondaryColor: '#48a4be',
    roughness: 0.12,
    metalness: 0.18,
    clearcoat: 0.92,
    transmission: 0.25,
    ior: 1.33,
    iridescence: 0.14,
    emissiveColor: '#062030',
    emissiveIntensity: 0.08,
    noiseScale: 8.5,
    noiseOctaves: 4,
    bumpStrength: 0.35,
    pattern: 'water',
  },
  {
    presetId: 'mat_brushed_gold',
    name: 'MAT 08 · Gebürstetes Tempel-Gold',
    color: '#e0b354',
    secondaryColor: '#9e6f1e',
    roughness: 0.22,
    metalness: 0.96,
    clearcoat: 0.45,
    transmission: 0,
    ior: 2.1,
    iridescence: 0.12,
    emissiveColor: '#291a03',
    emissiveIntensity: 0.04,
    noiseScale: 4.0,
    noiseOctaves: 3,
    bumpStrength: 0.18,
    pattern: 'gold',
  },
  {
    presetId: 'mat_moss_granite',
    name: 'MAT 09 · Alpiner Moos-Granit',
    color: '#5a635e',
    secondaryColor: '#4a7048',
    roughness: 0.88,
    metalness: 0.04,
    clearcoat: 0,
    transmission: 0,
    ior: 1.5,
    iridescence: 0,
    emissiveColor: '#000000',
    emissiveIntensity: 0,
    noiseScale: 6.2,
    noiseOctaves: 6,
    bumpStrength: 0.78,
    pattern: 'moss_granite',
  },
  {
    presetId: 'mat_obsidian_mirror',
    name: 'MAT 10 · Obsidian-Spiegelglas',
    color: '#181c24',
    secondaryColor: '#374459',
    roughness: 0.09,
    metalness: 0.78,
    clearcoat: 1.0,
    transmission: 0,
    ior: 1.75,
    iridescence: 0.45,
    emissiveColor: '#0e1726',
    emissiveIntensity: 0.12,
    noiseScale: 3.4,
    noiseOctaves: 4,
    bumpStrength: 0.14,
    pattern: 'obsidian',
  },
  {
    presetId: 'mat_bio_marble',
    name: 'MAT 11 · Carrara Bio-Marmor',
    color: '#e9e6de',
    secondaryColor: '#6d7c86',
    roughness: 0.26,
    metalness: 0.04,
    clearcoat: 0.55,
    transmission: 0,
    ior: 1.48,
    iridescence: 0.05,
    emissiveColor: '#000000',
    emissiveIntensity: 0,
    noiseScale: 5.5,
    noiseOctaves: 5,
    bumpStrength: 0.24,
    pattern: 'marble',
  },
  {
    presetId: 'mat_alien_grid',
    name: 'MAT 12 · Alien-Quanten-Gitter',
    color: '#1b2b38',
    secondaryColor: '#25d396',
    roughness: 0.2,
    metalness: 0.88,
    clearcoat: 0.8,
    transmission: 0,
    ior: 1.9,
    iridescence: 0.75,
    emissiveColor: '#189c6d',
    emissiveIntensity: 0.48,
    noiseScale: 9.0,
    noiseOctaves: 3,
    bumpStrength: 0.45,
    pattern: 'alien_grid',
  },
];

// 18 Sky Presets (BSK)
export const SKY_PRESETS: SkyAtmosphereConfig[] = [
  {
    presetId: 'bsk_arctic_noon',
    name: 'BSK 01 · Arktisches Mittagsklar',
    sunAzimuth: 42,
    sunAltitude: 36,
    zenithColor: '#1f5ea8',
    horizonColor: '#9ec8e8',
    groundColor: '#294860',
    sunColor: '#fff6e3',
    haze: 22,
    fogDensity: 18,
    fogColor: '#a9cde6',
    cloudCoverage: 34,
    cloudAltitude: 42,
    cloudContrast: 48,
    cloudSpeed: 14,
    starIntensity: 0,
    hyperspaceMode: false,
  },
  {
    presetId: 'bsk_golden_sunset',
    name: 'BSK 02 · Goldener Sonnenuntergang',
    sunAzimuth: 215,
    sunAltitude: 9,
    zenithColor: '#203364',
    horizonColor: '#f29552',
    groundColor: '#3b2421',
    sunColor: '#ffbe76',
    haze: 48,
    fogDensity: 28,
    fogColor: '#e08e5a',
    cloudCoverage: 52,
    cloudAltitude: 36,
    cloudContrast: 62,
    cloudSpeed: 18,
    starIntensity: 10,
    hyperspaceMode: false,
  },
  {
    presetId: 'bsk_hyperspace_violet',
    name: 'BSK 03 · 90s Hyperspace-Violett',
    sunAzimuth: 180,
    sunAltitude: 16,
    zenithColor: '#0c0824',
    horizonColor: '#6929b8',
    groundColor: '#110c2b',
    sunColor: '#75f5e5',
    haze: 55,
    fogDensity: 34,
    fogColor: '#371b66',
    cloudCoverage: 64,
    cloudAltitude: 32,
    cloudContrast: 82,
    cloudSpeed: 32,
    starIntensity: 85,
    hyperspaceMode: true,
  },
  {
    presetId: 'bsk_moonlit_mist',
    name: 'BSK 04 · Mondnacht-Nebel',
    sunAzimuth: 310,
    sunAltitude: 24,
    zenithColor: '#070f1f',
    horizonColor: '#26415e',
    groundColor: '#0c1622',
    sunColor: '#b8dcff',
    haze: 44,
    fogDensity: 46,
    fogColor: '#1b314a',
    cloudCoverage: 40,
    cloudAltitude: 38,
    cloudContrast: 45,
    cloudSpeed: 10,
    starIntensity: 92,
    hyperspaceMode: false,
  },
  {
    presetId: 'bsk_emerald_alien',
    name: 'BSK 05 · Smaragd-Alien-Atmosphäre',
    sunAzimuth: 128,
    sunAltitude: 28,
    zenithColor: '#082924',
    horizonColor: '#38b590',
    groundColor: '#0d261e',
    sunColor: '#a8ffdf',
    haze: 58,
    fogDensity: 38,
    fogColor: '#257862',
    cloudCoverage: 60,
    cloudAltitude: 34,
    cloudContrast: 68,
    cloudSpeed: 24,
    starIntensity: 35,
    hyperspaceMode: true,
  },
  {
    presetId: 'bsk_storm_front',
    name: 'BSK 06 · Dramatische Sturmfront',
    sunAzimuth: 85,
    sunAltitude: 14,
    zenithColor: '#1c232d',
    horizonColor: '#6a7887',
    groundColor: '#1f252b',
    sunColor: '#dce6f0',
    haze: 62,
    fogDensity: 52,
    fogColor: '#566270',
    cloudCoverage: 86,
    cloudAltitude: 26,
    cloudContrast: 85,
    cloudSpeed: 48,
    starIntensity: 0,
    hyperspaceMode: false,
  },
  {
    presetId: 'bsk_morning_haze',
    name: 'BSK 07 · Silberner Morgendunst',
    sunAzimuth: 68,
    sunAltitude: 18,
    zenithColor: '#4c7fb0',
    horizonColor: '#dce7ef',
    groundColor: '#4d5d6b',
    sunColor: '#fff0d6',
    haze: 54,
    fogDensity: 42,
    fogColor: '#cbd8e3',
    cloudCoverage: 30,
    cloudAltitude: 46,
    cloudContrast: 32,
    cloudSpeed: 12,
    starIntensity: 0,
    hyperspaceMode: false,
  },
  {
    presetId: 'bsk_desert_heat',
    name: 'BSK 08 · Wüstenhitze & Ocker',
    sunAzimuth: 155,
    sunAltitude: 52,
    zenithColor: '#2d68a6',
    horizonColor: '#ebd0a2',
    groundColor: '#8c613b',
    sunColor: '#fff1c9',
    haze: 46,
    fogDensity: 24,
    fogColor: '#dec194',
    cloudCoverage: 14,
    cloudAltitude: 58,
    cloudContrast: 28,
    cloudSpeed: 8,
    starIntensity: 0,
    hyperspaceMode: false,
  },
  {
    presetId: 'bsk_polar_aurora',
    name: 'BSK 09 · Arktisches Polarlicht',
    sunAzimuth: 350,
    sunAltitude: 6,
    zenithColor: '#051524',
    horizonColor: '#1fa884',
    groundColor: '#081b26',
    sunColor: '#78f5c7',
    haze: 38,
    fogDensity: 30,
    fogColor: '#144d4a',
    cloudCoverage: 45,
    cloudAltitude: 44,
    cloudContrast: 74,
    cloudSpeed: 26,
    starIntensity: 96,
    hyperspaceMode: true,
  },
  {
    presetId: 'bsk_crimson_sun',
    name: 'BSK 10 · Karmesin-Sonne (Mars)',
    sunAzimuth: 245,
    sunAltitude: 12,
    zenithColor: '#2b0d14',
    horizonColor: '#c9412e',
    groundColor: '#3d1712',
    sunColor: '#ff7b54',
    haze: 64,
    fogDensity: 40,
    fogColor: '#9c3629',
    cloudCoverage: 42,
    cloudAltitude: 35,
    cloudContrast: 65,
    cloudSpeed: 22,
    starIntensity: 18,
    hyperspaceMode: false,
  },
  {
    presetId: 'bsk_deep_twilight',
    name: 'BSK 11 · Blaue Tiefsee-Dämmerung',
    sunAzimuth: 280,
    sunAltitude: 5,
    zenithColor: '#0d1a38',
    horizonColor: '#3a66a3',
    groundColor: '#101f36',
    sunColor: '#a6c8ff',
    haze: 42,
    fogDensity: 35,
    fogColor: '#2a4c7d',
    cloudCoverage: 48,
    cloudAltitude: 40,
    cloudContrast: 54,
    cloudSpeed: 16,
    starIntensity: 55,
    hyperspaceMode: false,
  },
  {
    presetId: 'bsk_volcanic_ash',
    name: 'BSK 12 · Vulkan-Aschewolken',
    sunAzimuth: 195,
    sunAltitude: 20,
    zenithColor: '#1f1918',
    horizonColor: '#8c4b2b',
    groundColor: '#211612',
    sunColor: '#ff9659',
    haze: 72,
    fogDensity: 58,
    fogColor: '#5c3726',
    cloudCoverage: 82,
    cloudAltitude: 28,
    cloudContrast: 78,
    cloudSpeed: 34,
    starIntensity: 0,
    hyperspaceMode: false,
  },
  {
    presetId: 'bsk_crystal_zenith',
    name: 'BSK 13 · Kristall-Zenit',
    sunAzimuth: 112,
    sunAltitude: 64,
    zenithColor: '#1572b8',
    horizonColor: '#c2f0fc',
    groundColor: '#3b6a80',
    sunColor: '#ffffff',
    haze: 15,
    fogDensity: 12,
    fogColor: '#b8e4f2',
    cloudCoverage: 22,
    cloudAltitude: 54,
    cloudContrast: 38,
    cloudSpeed: 10,
    starIntensity: 0,
    hyperspaceMode: false,
  },
  {
    presetId: 'bsk_cyberspace_99',
    name: 'BSK 14 · Cyberspace 1999',
    sunAzimuth: 180,
    sunAltitude: 10,
    zenithColor: '#060c1c',
    horizonColor: '#138ab8',
    groundColor: '#081124',
    sunColor: '#ffe066',
    haze: 40,
    fogDensity: 28,
    fogColor: '#104c75',
    cloudCoverage: 50,
    cloudAltitude: 36,
    cloudContrast: 88,
    cloudSpeed: 30,
    starIntensity: 90,
    hyperspaceMode: true,
  },
  {
    presetId: 'bsk_alpenglow',
    name: 'BSK 15 · Rosé-Alpenglühen',
    sunAzimuth: 262,
    sunAltitude: 8,
    zenithColor: '#2a3d6e',
    horizonColor: '#e698a8',
    groundColor: '#3b2e3d',
    sunColor: '#ffc9c9',
    haze: 36,
    fogDensity: 26,
    fogColor: '#cf8c9e',
    cloudCoverage: 44,
    cloudAltitude: 42,
    cloudContrast: 50,
    cloudSpeed: 14,
    starIntensity: 15,
    hyperspaceMode: false,
  },
  {
    presetId: 'bsk_silver_overcast',
    name: 'BSK 16 · Silberne Wolkendecke',
    sunAzimuth: 90,
    sunAltitude: 45,
    zenithColor: '#768494',
    horizonColor: '#d0d7df',
    groundColor: '#4c555e',
    sunColor: '#edf2f7',
    haze: 50,
    fogDensity: 36,
    fogColor: '#c3ccd6',
    cloudCoverage: 92,
    cloudAltitude: 34,
    cloudContrast: 36,
    cloudSpeed: 18,
    starIntensity: 0,
    hyperspaceMode: false,
  },
  {
    presetId: 'bsk_solar_eclipse',
    name: 'BSK 17 · Totale Sonnenfinsternis',
    sunAzimuth: 180,
    sunAltitude: 32,
    zenithColor: '#04060d',
    horizonColor: '#4c3024',
    groundColor: '#0b0c12',
    sunColor: '#ffb347',
    haze: 30,
    fogDensity: 24,
    fogColor: '#241a1a',
    cloudCoverage: 28,
    cloudAltitude: 44,
    cloudContrast: 72,
    cloudSpeed: 12,
    starIntensity: 100,
    hyperspaceMode: true,
  },
  {
    presetId: 'bsk_transcendent_horizon',
    name: 'BSK 18 · Transzendentaler Horizont',
    sunAzimuth: 200,
    sunAltitude: 14,
    zenithColor: '#121840',
    horizonColor: '#34d3b4',
    groundColor: '#191436',
    sunColor: '#ffdd88',
    haze: 48,
    fogDensity: 30,
    fogColor: '#2e6e8a',
    cloudCoverage: 58,
    cloudAltitude: 38,
    cloudContrast: 76,
    cloudSpeed: 22,
    starIntensity: 78,
    hyperspaceMode: true,
  },
];

// 6 Tree Presets (OBP)
export const TREE_PRESETS: Array<TreeConfig & { name: string }> = [
  {
    presetId: 'obp_arctic_pine',
    name: 'OBP 01 · Arktische Kiefer',
    branches: 6,
    foliageDensity: 0.78,
    trunkColor: '#4a3a2d',
    foliageColor: '#2e5744',
    style: 'arctic_pine',
  },
  {
    presetId: 'obp_alpine_spruce',
    name: 'OBP 02 · Berg-Fichte',
    branches: 8,
    foliageDensity: 0.9,
    trunkColor: '#423023',
    foliageColor: '#1f4a33',
    style: 'alpine_spruce',
  },
  {
    presetId: 'obp_desert_cypress',
    name: 'OBP 03 · Wüsten-Zypresse',
    branches: 5,
    foliageDensity: 0.62,
    trunkColor: '#69533e',
    foliageColor: '#4e6b40',
    style: 'desert_cypress',
  },
  {
    presetId: 'obp_oasis_palm',
    name: 'OBP 04 · Oasen-Palme',
    branches: 7,
    foliageDensity: 0.72,
    trunkColor: '#7a5c3e',
    foliageColor: '#3d7d3a',
    style: 'oasis_palm',
  },
  {
    presetId: 'obp_crystal_tree',
    name: 'OBP 05 · Hyperspace-Kristallbaum',
    branches: 6,
    foliageDensity: 0.84,
    trunkColor: '#3b4a69',
    foliageColor: '#42e0c4',
    style: 'crystal_tree',
  },
  {
    presetId: 'obp_ancient_oak',
    name: 'OBP 06 · Urwald-Eiche',
    branches: 9,
    foliageDensity: 0.95,
    trunkColor: '#4d3726',
    foliageColor: '#2f612c',
    style: 'ancient_oak',
  },
];

// 6 Terrain Presets (1x 25-Tile, 1x 12-Tile, 4x Individual)
export interface TerrainPresetMeta {
  id: string;
  name: string;
  badge: string;
  tilesX: number;
  tilesZ: number;
  fractalType: TerrainConfig['fractalType'];
  heightScale: number;
  roughness: number;
  erosionPasses: number;
  terraceSteps: number;
  defaultMaterialId: string;
  seed: number;
}

export const TERRAIN_PRESETS: TerrainPresetMeta[] = [
  {
    id: 'ter_tiled_25',
    name: '25er Kachel-Gebirge (5×5 Gruppiert)',
    badge: '25 Tiled',
    tilesX: 5,
    tilesZ: 5,
    fractalType: 'ridged',
    heightScale: 16,
    roughness: 0.58,
    erosionPasses: 3,
    terraceSteps: 0,
    defaultMaterialId: 'mat_moss_granite',
    seed: 104,
  },
  {
    id: 'ter_tiled_12',
    name: '12er Kachel-Archipel (4×3 Gruppiert)',
    badge: '12 Tiled',
    tilesX: 4,
    tilesZ: 3,
    fractalType: 'glacier',
    heightScale: 13,
    roughness: 0.54,
    erosionPasses: 2,
    terraceSteps: 0,
    defaultMaterialId: 'mat_glacial_ice',
    seed: 209,
  },
  {
    id: 'ter_glacier_peak',
    name: 'Arktischer Eisberg-Gipfel',
    badge: 'Einzel-Terrain',
    tilesX: 1,
    tilesZ: 1,
    fractalType: 'glacier',
    heightScale: 14,
    roughness: 0.56,
    erosionPasses: 2,
    terraceSteps: 0,
    defaultMaterialId: 'mat_glacial_ice',
    seed: 42,
  },
  {
    id: 'ter_volcano_caldera',
    name: 'Vulkan-Caldera & Krater',
    badge: 'Einzel-Terrain',
    tilesX: 1,
    tilesZ: 1,
    fractalType: 'volcano',
    heightScale: 15,
    roughness: 0.52,
    erosionPasses: 4,
    terraceSteps: 0,
    defaultMaterialId: 'mat_basalt_lava',
    seed: 77,
  },
  {
    id: 'ter_red_canyon',
    name: 'Erodierte Canyon-Schlucht',
    badge: 'Einzel-Terrain',
    tilesX: 1,
    tilesZ: 1,
    fractalType: 'canyon',
    heightScale: 11,
    roughness: 0.48,
    erosionPasses: 5,
    terraceSteps: 7,
    defaultMaterialId: 'mat_sandstone_canyon',
    seed: 133,
  },
  {
    id: 'ter_hyperspace_crystal',
    name: 'Hyperspace-Kristallgrat',
    badge: 'Einzel-Terrain',
    tilesX: 1,
    tilesZ: 1,
    fractalType: 'crystal',
    heightScale: 17,
    roughness: 0.62,
    erosionPasses: 1,
    terraceSteps: 0,
    defaultMaterialId: 'mat_hyperspace_plasma',
    seed: 303,
  },
];

export const RENDER_RESOLUTIONS: RenderResolution[] = [
  { id: 'bryce_classic', label: '1067 × 800 (Bryce Classic)', width: 1067, height: 800 },
  { id: 'full_hd', label: '1920 × 1080 (Full HD)', width: 1920, height: 1080 },
  { id: 'qhd', label: '2560 × 1440 (QHD)', width: 2560, height: 1440 },
  { id: 'uhd_4k', label: '3840 × 2160 (4K UHD)', width: 3840, height: 2160 },
];

export const FOV_PEARLS = [
  { label: '20 mm Weitwinkel', fov: 78 },
  { label: '28 mm Landschaft', fov: 62 },
  { label: '50 mm Standard', fov: 46 },
  { label: '85 mm Porträt', fov: 32 },
  { label: '135 mm Tele', fov: 20 },
];

export function createDefaultLightConfig(type: LightConfig['lightType'] = 'distant'): LightConfig {
  return {
    lightType: type,
    radialOrSpot: 'radial',
    skyInteraction: 65,
    azimuth: 42,
    altitude: 38,
    edgeSoftness: 18,
    clusterQuality: 16,
    clusterBias: 0,
    clusterRandomness: 12,
    clusterDistant: false,
    domeMode: 'inward',
    selfShadow: false,
    fillDistribution: 100,
    visibleMode: type === 'distant' ? 'none' : 'surface',
    flareMode: 'procedural',
    infiniteLight: type === 'distant' || type === 'parallel',
    castShadows: type === 'distant' || type === 'spotlight' || type === 'parallel',
    shadowAmbience: 12,
    shadowIntensity: 100,
    shadowSoftness: 24,
    diffuse: type === 'distant' ? 85 : 65,
    specular: type === 'distant' ? 70 : 50,
    colorMode: 'uniform',
    color: '#fff6e8',
    gradientColorEnd: '#8ec5ff',
    gradientRange: 51.2,
    gradientOffset: 0,
    trueAmbience: true,
    trueAmbienceIntensity: 78,
    useGel: false,
    gelMode: 'procedural',
    falloff: type === 'distant' ? 'none' : 'squared',
    falloffRange: 45,
    influenceMode: 'all',
    influenceIds: [],
  };
}

export function createTerrainFromPreset(presetId: string): TerrainConfig {
  const meta = TERRAIN_PRESETS.find((t) => t.id === presetId) ?? TERRAIN_PRESETS[2];
  const resolution = 64;
  return {
    presetId: meta.id,
    resolution,
    seed: meta.seed,
    heightScale: meta.heightScale,
    roughness: meta.roughness,
    erosionPasses: meta.erosionPasses,
    terraceSteps: meta.terraceSteps,
    fractalType: meta.fractalType,
    tilesX: meta.tilesX,
    tilesZ: meta.tilesZ,
    mixedBlend: 0,
    heightmap: generateHeightmap(
      resolution,
      meta.seed,
      meta.fractalType,
      meta.roughness,
      meta.erosionPasses,
      meta.terraceSteps,
      0
    ),
    ecosystem: {
      enabled: false,
      treePresetId: 'obp_arctic_pine',
      treeCount: 36,
      rockCount: 22,
      minHeight: 0.14,
      maxHeight: 0.62,
      seed: meta.seed + 7,
    },
  };
}

export function getMaterialPreset(presetId: string): MaterialConfig {
  const found = MATERIAL_PRESETS.find((m) => m.presetId === presetId) ?? MATERIAL_PRESETS[0];
  return { ...found };
}

export function getSkyPreset(presetId: string): SkyAtmosphereConfig {
  const found = SKY_PRESETS.find((s) => s.presetId === presetId) ?? SKY_PRESETS[0];
  return { ...found };
}

export function getTreePreset(presetId: string): TreeConfig {
  const found = TREE_PRESETS.find((t) => t.presetId === presetId) ?? TREE_PRESETS[0];
  return {
    presetId: found.presetId,
    branches: found.branches,
    foliageDensity: found.foliageDensity,
    trunkColor: found.trunkColor,
    foliageColor: found.foliageColor,
    style: found.style,
  };
}

export const INITIAL_CAMERA: CameraState = {
  position: [0, 8.5, 36],
  target: [0, 4.5, -2],
  fov: 46,
  viewMode: 'perspective',
  pearlIndex: 2,
};

export function createWorldTemplate(
  theme: 'arctic_iceberg' | 'hyperspace_cover' | 'sunset_archipelago' | 'emerald_valley' | 'alien_monolith'
): { objects: SceneObject[]; sky: SkyAtmosphereConfig; camera: CameraState; sceneName: string } {
  if (theme === 'hyperspace_cover') {
    const terrain = createTerrainFromPreset('ter_hyperspace_crystal');
    return {
      sceneName: 'Hyperspace Temple 99',
      sky: getSkyPreset('bsk_hyperspace_violet'),
      camera: { position: [0, 7.2, 30], target: [0, 6.2, -4], fov: 62, viewMode: 'perspective', pearlIndex: 1 },
      objects: [
        {
          id: 'water_hyper',
          name: 'Spiegel-Ozean',
          kind: 'water_plane',
          position: [0, 0, 0],
          rotation: [0, 0, 0],
          scale: [1, 1, 1],
          visible: true,
          booleanRole: 'neutral',
          material: getMaterialPreset('mat_obsidian_mirror'),
        },
        {
          id: 'terrain_hyper',
          name: 'Hyperspace-Kristallgrat',
          kind: 'terrain',
          position: [0, -0.4, -10],
          rotation: [0, 18, 0],
          scale: [38, 1, 32],
          visible: true,
          booleanRole: 'neutral',
          material: getMaterialPreset('mat_hyperspace_plasma'),
          terrain,
        },
        {
          id: 'portal_ring_1',
          name: 'Quanten-Torus I',
          kind: 'hyperspace_portal',
          position: [0, 8.5, -2],
          rotation: [0, 0, 0],
          scale: [5.5, 5.5, 5.5],
          visible: true,
          booleanRole: 'positive',
          material: getMaterialPreset('mat_liquid_chrome'),
        },
        {
          id: 'chrome_orb',
          name: 'Quecksilber-Sphäre',
          kind: 'sphere',
          position: [0, 8.5, -2],
          rotation: [0, 0, 0],
          scale: [2.4, 2.4, 2.4],
          visible: true,
          booleanRole: 'positive',
          material: getMaterialPreset('mat_optical_crystal'),
        },
        {
          id: 'light_hyper_key',
          name: 'Hyperspace-Sonne',
          kind: 'light',
          position: [14, 22, 16],
          rotation: [0, 0, 0],
          scale: [1, 1, 1],
          visible: true,
          booleanRole: 'neutral',
          material: getMaterialPreset('mat_brushed_gold'),
          light: {
            ...createDefaultLightConfig('distant'),
            azimuth: 180,
            altitude: 24,
            color: '#9cf5ff',
            diffuse: 92,
            specular: 95,
          },
        },
        {
          id: 'light_hyper_accent',
          name: 'Violett-Spot',
          kind: 'light',
          position: [-12, 12, 10],
          rotation: [0, 0, 0],
          scale: [1, 1, 1],
          visible: true,
          booleanRole: 'neutral',
          material: getMaterialPreset('mat_hyperspace_plasma'),
          light: {
            ...createDefaultLightConfig('spotlight'),
            color: '#c46bff',
            diffuse: 80,
            visibleMode: 'flare',
          },
        },
      ],
    };
  }

  if (theme === 'sunset_archipelago') {
    const terrain = createTerrainFromPreset('ter_tiled_12');
    terrain.ecosystem = {
      enabled: true,
      treePresetId: 'obp_oasis_palm',
      treeCount: 42,
      rockCount: 24,
      minHeight: 0.12,
      maxHeight: 0.45,
      seed: 88,
    };
    return {
      sceneName: 'Archipelago Sunset 12x',
      sky: getSkyPreset('bsk_golden_sunset'),
      camera: { position: [-14, 11, 42], target: [0, 3.5, -6], fov: 46, viewMode: 'perspective', pearlIndex: 2 },
      objects: [
        {
          id: 'water_sunset',
          name: 'Goldener Ozean',
          kind: 'water_plane',
          position: [0, 0, 0],
          rotation: [0, 0, 0],
          scale: [1, 1, 1],
          visible: true,
          booleanRole: 'neutral',
          material: getMaterialPreset('mat_deep_ocean'),
        },
        {
          id: 'clouds_sunset',
          name: 'Abendwolken-Ebene',
          kind: 'cloud_plane',
          position: [0, 34, 0],
          rotation: [0, 0, 0],
          scale: [1, 1, 1],
          visible: true,
          booleanRole: 'neutral',
          material: getMaterialPreset('mat_bio_marble'),
        },
        {
          id: 'terrain_archipelago',
          name: '12er Kachel-Archipel',
          kind: 'tiled_terrain',
          position: [0, -0.8, -10],
          rotation: [0, 0, 0],
          scale: [58, 1, 44],
          visible: true,
          booleanRole: 'neutral',
          material: getMaterialPreset('mat_sandstone_canyon'),
          terrain,
        },
        {
          id: 'light_sunset_sun',
          name: 'Abendsonne (Distant)',
          kind: 'light',
          position: [-26, 12, -20],
          rotation: [0, 0, 0],
          scale: [1, 1, 1],
          visible: true,
          booleanRole: 'neutral',
          material: getMaterialPreset('mat_brushed_gold'),
          light: {
            ...createDefaultLightConfig('distant'),
            azimuth: 215,
            altitude: 14,
            color: '#ffbe76',
            diffuse: 95,
          },
        },
      ],
    };
  }

  if (theme === 'emerald_valley') {
    const terrain = createTerrainFromPreset('ter_tiled_25');
    terrain.ecosystem = {
      enabled: true,
      treePresetId: 'obp_alpine_spruce',
      treeCount: 72,
      rockCount: 34,
      minHeight: 0.16,
      maxHeight: 0.56,
      seed: 109,
    };
    return {
      sceneName: 'Alpine Valley 25x',
      sky: getSkyPreset('bsk_morning_haze'),
      camera: { position: [12, 14, 44], target: [0, 5, -6], fov: 46, viewMode: 'perspective', pearlIndex: 2 },
      objects: [
        {
          id: 'water_valley',
          name: 'Bergsee-Ebene',
          kind: 'water_plane',
          position: [0, 0.8, 0],
          rotation: [0, 0, 0],
          scale: [1, 1, 1],
          visible: true,
          booleanRole: 'neutral',
          material: getMaterialPreset('mat_deep_ocean'),
        },
        {
          id: 'terrain_25',
          name: '25er Kachel-Gebirge',
          kind: 'tiled_terrain',
          position: [0, -0.5, -8],
          rotation: [0, 0, 0],
          scale: [68, 1, 68],
          visible: true,
          booleanRole: 'neutral',
          material: getMaterialPreset('mat_moss_granite'),
          terrain,
        },
        {
          id: 'light_valley_sun',
          name: 'Morgensonne',
          kind: 'light',
          position: [24, 28, 16],
          rotation: [0, 0, 0],
          scale: [1, 1, 1],
          visible: true,
          booleanRole: 'neutral',
          material: getMaterialPreset('mat_brushed_gold'),
          light: {
            ...createDefaultLightConfig('distant'),
            azimuth: 68,
            altitude: 34,
            color: '#fff1d9',
          },
        },
      ],
    };
  }

  if (theme === 'alien_monolith') {
    const terrain = createTerrainFromPreset('ter_volcano_caldera');
    terrain.ecosystem = {
      enabled: true,
      treePresetId: 'obp_crystal_tree',
      treeCount: 24,
      rockCount: 28,
      minHeight: 0.14,
      maxHeight: 0.55,
      seed: 512,
    };
    return {
      sceneName: 'Alien Monolith Caldera',
      sky: getSkyPreset('bsk_emerald_alien'),
      camera: { position: [-8, 10, 34], target: [0, 6, -4], fov: 62, viewMode: 'perspective', pearlIndex: 1 },
      objects: [
        {
          id: 'water_alien',
          name: 'Quecksilber-See',
          kind: 'water_plane',
          position: [0, 0, 0],
          rotation: [0, 0, 0],
          scale: [1, 1, 1],
          visible: true,
          booleanRole: 'neutral',
          material: getMaterialPreset('mat_obsidian_mirror'),
        },
        {
          id: 'terrain_caldera',
          name: 'Vulkan-Caldera',
          kind: 'terrain',
          position: [0, -0.4, -8],
          rotation: [0, 0, 0],
          scale: [42, 1, 42],
          visible: true,
          booleanRole: 'neutral',
          material: getMaterialPreset('mat_basalt_lava'),
          terrain,
        },
        {
          id: 'monolith_lattice',
          name: 'Symmetrical Lattice',
          kind: 'lattice',
          position: [0, 7.5, -5],
          rotation: [0, 32, 0],
          scale: [3.2, 6.5, 3.2],
          visible: true,
          booleanRole: 'positive',
          material: getMaterialPreset('mat_alien_grid'),
        },
        {
          id: 'light_alien_sun',
          name: 'Smaragd-Sonne',
          kind: 'light',
          position: [18, 22, 14],
          rotation: [0, 0, 0],
          scale: [1, 1, 1],
          visible: true,
          booleanRole: 'neutral',
          material: getMaterialPreset('mat_alien_grid'),
          light: {
            ...createDefaultLightConfig('distant'),
            azimuth: 128,
            altitude: 28,
            color: '#a8ffdf',
          },
        },
      ],
    };
  }

  // Default: Homage to Bryce 7 Pro Screenshot 1 ("Ice scene5")
  const glacierTerrain = createTerrainFromPreset('ter_glacier_peak');
  return {
    sceneName: 'Ice scene5',
    sky: getSkyPreset('bsk_arctic_noon'),
    camera: { ...INITIAL_CAMERA },
    objects: [
      {
        id: 'water_arctic',
        name: 'Unendliche Wasserebene',
        kind: 'water_plane',
        position: [0, 0, 0],
        rotation: [0, 0, 0],
        scale: [1, 1, 1],
        visible: true,
        booleanRole: 'neutral',
        material: getMaterialPreset('mat_deep_ocean'),
      },
      {
        id: 'clouds_arctic',
        name: 'Wolkenebene',
        kind: 'cloud_plane',
        position: [0, 38, 0],
        rotation: [0, 0, 0],
        scale: [1, 1, 1],
        visible: true,
        booleanRole: 'neutral',
        material: getMaterialPreset('mat_bio_marble'),
      },
      {
        id: 'terrain_iceberg_main',
        name: 'Eisberg-Terrain',
        kind: 'terrain',
        position: [0, -0.6, -6],
        rotation: [0, -14, 0],
        scale: [42, 1, 34],
        visible: true,
        booleanRole: 'neutral',
        material: getMaterialPreset('mat_glacial_ice'),
        terrain: glacierTerrain,
      },
      {
        id: 'light_main_sun',
        name: 'Sonnenlicht (Distant)',
        kind: 'light',
        position: [26, 28, 24],
        rotation: [0, 0, 0],
        scale: [1, 1, 1],
        visible: true,
        booleanRole: 'neutral',
        material: getMaterialPreset('mat_brushed_gold'),
        light: createDefaultLightConfig('distant'),
      },
    ],
  };
}
