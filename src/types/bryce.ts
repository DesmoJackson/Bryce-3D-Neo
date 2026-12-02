export type TopShelfMode = 'create' | 'edit' | 'sky';

export type ActiveLab = 'none' | 'terrain' | 'light' | 'material' | 'sky' | 'code';

export type DisplayMode = 'textured' | 'smooth' | 'wireframe' | 'bbox';

export type CameraViewMode = 'perspective' | 'director' | 'top' | 'front' | 'right' | 'left';

export type CoordinateSpace = 'world' | 'local';

export type BooleanRole = 'neutral' | 'positive' | 'negative' | 'intersect';

export type ObjectKind =
  | 'terrain'
  | 'tiled_terrain'
  | 'water_plane'
  | 'cloud_plane'
  | 'tree'
  | 'rock'
  | 'lattice'
  | 'torus'
  | 'sphere'
  | 'cylinder'
  | 'box'
  | 'cone'
  | 'pyramid'
  | 'disc'
  | 'hyperspace_portal'
  | 'light';

export type LightType =
  | 'distant'
  | 'spotlight'
  | 'parallel'
  | 'cluster'
  | 'dome'
  | 'fill3d';

export type TexturePattern =
  | 'ice'
  | 'chrome'
  | 'plasma'
  | 'lava'
  | 'sandstone'
  | 'glass'
  | 'water'
  | 'gold'
  | 'moss_granite'
  | 'obsidian'
  | 'marble'
  | 'alien_grid';

export interface MaterialConfig {
  presetId: string;
  name: string;
  color: string;
  secondaryColor: string;
  roughness: number;
  metalness: number;
  clearcoat: number;
  transmission: number;
  ior: number;
  iridescence: number;
  emissiveColor: string;
  emissiveIntensity: number;
  noiseScale: number;
  noiseOctaves: number;
  bumpStrength: number;
  pattern: TexturePattern;
}

export interface EcosystemConfig {
  enabled: boolean;
  treePresetId: string;
  treeCount: number;
  rockCount: number;
  minHeight: number;
  maxHeight: number;
  seed: number;
}

export interface TerrainConfig {
  presetId: string;
  resolution: number;
  seed: number;
  heightScale: number;
  roughness: number;
  erosionPasses: number;
  terraceSteps: number;
  fractalType: 'fbm' | 'ridged' | 'canyon' | 'volcano' | 'glacier' | 'crystal';
  tilesX: number;
  tilesZ: number;
  mixedBlend: number;
  heightmap: number[];
  ecosystem: EcosystemConfig;
}

export interface LightConfig {
  lightType: LightType;
  radialOrSpot: 'radial' | 'spot';
  skyInteraction: number;
  azimuth: number;
  altitude: number;
  edgeSoftness: number;
  clusterQuality: number;
  clusterBias: number;
  clusterRandomness: number;
  clusterDistant: boolean;
  domeMode: 'outward' | 'inward';
  selfShadow: boolean;
  fillDistribution: number;
  visibleMode: 'none' | 'surface' | 'volume' | 'flare';
  flareMode: 'image' | 'procedural';
  infiniteLight: boolean;
  castShadows: boolean;
  shadowAmbience: number;
  shadowIntensity: number;
  shadowSoftness: number;
  diffuse: number;
  specular: number;
  colorMode: 'uniform' | 'gradient';
  color: string;
  gradientColorEnd: string;
  gradientRange: number;
  gradientOffset: number;
  trueAmbience: boolean;
  trueAmbienceIntensity: number;
  useGel: boolean;
  gelMode: 'image' | 'procedural';
  falloff: 'none' | 'linear' | 'squared' | 'ranged';
  falloffRange: number;
  influenceMode: 'all' | 'exclude' | 'include';
  influenceIds: string[];
}

export interface TreeConfig {
  presetId: string;
  branches: number;
  foliageDensity: number;
  trunkColor: string;
  foliageColor: string;
  style: 'arctic_pine' | 'alpine_spruce' | 'desert_cypress' | 'oasis_palm' | 'crystal_tree' | 'ancient_oak';
}

export interface SceneObject {
  id: string;
  name: string;
  kind: ObjectKind;
  position: [number, number, number];
  rotation: [number, number, number];
  scale: [number, number, number];
  visible: boolean;
  booleanRole: BooleanRole;
  material: MaterialConfig;
  terrain?: TerrainConfig;
  light?: LightConfig;
  tree?: TreeConfig;
  seed?: number;
}

export interface ProceduralScript {
  id: string;
  name: string;
  description: string;
  code: string;
  enabled: boolean;
  version: number;
  createdBy: 'agent' | 'user';
  updatedAt: string;
  lastError: string | null;
  consoleOutput: string[];
  params: Record<string, number | string | boolean>;
}

export interface MemoryNote {
  id: string;
  timestamp: string;
  author: 'agent' | 'user';
  category: 'creation' | 'architecture' | 'modification' | 'note';
  content: string;
  relatedIds?: string[];
}

export interface SkyAtmosphereConfig {
  presetId: string;
  name: string;
  sunAzimuth: number;
  sunAltitude: number;
  zenithColor: string;
  horizonColor: string;
  groundColor: string;
  sunColor: string;
  haze: number;
  fogDensity: number;
  fogColor: string;
  cloudCoverage: number;
  cloudAltitude: number;
  cloudContrast: number;
  cloudSpeed: number;
  starIntensity: number;
  hyperspaceMode: boolean;
}

export interface CameraState {
  position: [number, number, number];
  target: [number, number, number];
  fov: number;
  viewMode: CameraViewMode;
  pearlIndex: number;
}

export interface TimelineKeyframe {
  time: number;
  camera: CameraState;
  sunAzimuth: number;
  sunAltitude: number;
  objectTransforms: Record<
    string,
    { position: [number, number, number]; rotation: [number, number, number]; scale: [number, number, number] }
  >;
}

export interface NanoPreviewOptions {
  wireframe: boolean;
  shaded: boolean;
  skyOnly: boolean;
  textures: boolean;
  lighting: boolean;
  fog: boolean;
  highQuality: boolean;
}

export interface RenderResolution {
  id: string;
  label: string;
  width: number;
  height: number;
}

export interface AgentActionLog {
  id: string;
  timestamp: string;
  source: 'voice' | 'text' | 'user';
  summary: string;
  toolName?: string;
}

export interface ToolCallPayload {
  id?: string;
  name: string;
  args: Record<string, unknown>;
}
