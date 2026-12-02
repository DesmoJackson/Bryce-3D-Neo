import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActiveLab,
  AgentActionLog,
  BooleanRole,
  CameraState,
  CameraViewMode,
  CoordinateSpace,
  DisplayMode,
  LightConfig,
  LightType,
  MaterialConfig,
  MemoryNote,
  NanoPreviewOptions,
  ObjectKind,
  ProceduralScript,
  RenderResolution,
  SceneObject,
  SkyAtmosphereConfig,
  TerrainConfig,
  TimelineKeyframe,
  ToolCallPayload,
  TopShelfMode,
} from './types/bryce';
import {
  FOV_PEARLS,
  INITIAL_CAMERA,
  RENDER_RESOLUTIONS,
  applyTerrainErosion,
  createDefaultLightConfig,
  createTerrainFromPreset,
  createWorldTemplate,
  generateHeightmap,
  getMaterialPreset,
  getSkyPreset,
  getTreePreset,
} from './data/presets';
import { playBryceSound } from './engine/bryceAudio';
import { ScriptStudioApi } from './engine/scriptSandbox';
import { BryceViewport, BryceViewportHandle } from './components/BryceViewport';
import { TopStudioBar } from './components/TopStudioBar';
import { LeftCameraColumn } from './components/LeftCameraColumn';
import { RightDisplayToolbar } from './components/RightDisplayToolbar';
import { BottomTimelineAndAgent } from './components/BottomTimelineAndAgent';
import { TerrainLabModal } from './components/labs/TerrainLabModal';
import { LightLabModal } from './components/labs/LightLabModal';
import { MaterialLabModal } from './components/labs/MaterialLabModal';
import { SkyLabModal } from './components/labs/SkyLabModal';
import { CodeLabModal } from './components/labs/CodeLabModal';
import { useBryceLiveAgent } from './hooks/useBryceLiveAgent';
import { Download, Minimize2, X } from 'lucide-react';

const initialWorld = createWorldTemplate('arctic_iceberg');

function uid(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 8)}`;
}

function nowStamp(): string {
  return new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

export default function App() {
  const viewportRef = useRef<BryceViewportHandle | null>(null);

  // Core Shared Scene Graph (Human Operator + Real-Time AI Agent)
  const [sceneName, setSceneName] = useState<string>(initialWorld.sceneName);
  const [objects, setObjects] = useState<SceneObject[]>(initialWorld.objects);
  const [sky, setSky] = useState<SkyAtmosphereConfig>(initialWorld.sky);
  const [selectedId, setSelectedId] = useState<string | null>('terrain_iceberg_main');

  // Camera & Undo/Redo Stack
  const [cameraState, setCameraState] = useState<CameraState>(initialWorld.camera);
  const [cameraPast, setCameraPast] = useState<CameraState[]>([]);
  const [cameraFuture, setCameraFuture] = useState<CameraState[]>([]);

  // Studio UI State
  const [shelfMode, setShelfMode] = useState<TopShelfMode>('create');
  const [activeLab, setActiveLab] = useState<ActiveLab>('none');
  const [displayMode, setDisplayMode] = useState<DisplayMode>('textured');
  const [showGrid, setShowGrid] = useState<boolean>(true);
  const [coordSpace, setCoordSpace] = useState<CoordinateSpace>('world');
  const [zenMode, setZenMode] = useState<boolean>(false);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [hoverHint, setHoverHint] = useState<string | null>(null);

  // Nano-Preview & HD PNG Render State
  const [nanoFrameUrl, setNanoFrameUrl] = useState<string | null>(null);
  const [nanoOptions, setNanoOptions] = useState<NanoPreviewOptions>({
    wireframe: false,
    shaded: true,
    skyOnly: false,
    textures: true,
    lighting: true,
    fog: true,
    highQuality: true,
  });
  const [selectedResolution, setSelectedResolution] = useState<RenderResolution>(RENDER_RESOLUTIONS[1]);
  const [isRendering, setIsRendering] = useState<boolean>(false);
  const [renderProgress, setRenderProgress] = useState<number>(0);
  const [renderedImage, setRenderedImage] = useState<{ url: string; filename: string; dims: string } | null>(null);

  // Timeline & Keyframe Animation
  const [timelineTime, setTimelineTime] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [isLooping, setIsLooping] = useState<boolean>(true);
  const [keyframes, setKeyframes] = useState<TimelineKeyframe[]>([]);

  // AI Co-Pilot, Virtual 3D Sandbox Scripts & Persistent Memory
  const [scripts, setScripts] = useState<ProceduralScript[]>([]);
  const [memoryNotes, setMemoryNotes] = useState<MemoryNote[]>([
    {
      id: 'mem_init',
      timestamp: nowStamp(),
      author: 'agent',
      category: 'architecture',
      content:
        'Startszene „Ice scene5“ (Arktischer Eisberg + Ozean + Distant Light) geladen. Virtuelle Three.js-Sandbox und Code Lab bereit.',
    },
  ]);
  const [visionEnabled, setVisionEnabled] = useState<boolean>(false);
  const [agentBusy, setAgentBusy] = useState<boolean>(false);
  const [lastTranscript, setLastTranscript] = useState<string>('');
  const [chatHistory, setChatHistory] = useState<Array<{ role: 'user' | 'model'; text: string }>>([]);
  const [actionLogs, setActionLogs] = useState<AgentActionLog[]>([]);

  // Latest state refs for real-time agent tool calls & sandbox studio API without stale closures
  const sceneNameRef = useRef(sceneName);
  const objectsRef = useRef(objects);
  const scriptsRef = useRef(scripts);
  const memoryNotesRef = useRef(memoryNotes);
  const skyRef = useRef(sky);
  const selectedIdRef = useRef(selectedId);
  const cameraRef = useRef(cameraState);
  const activeLabRef = useRef(activeLab);
  const shelfModeRef = useRef(shelfMode);
  const displayModeRef = useRef(displayMode);
  const showGridRef = useRef(showGrid);
  const coordSpaceRef = useRef(coordSpace);
  const zenModeRef = useRef(zenMode);
  const timelineTimeRef = useRef(timelineTime);
  const isPlayingRef = useRef(isPlaying);

  sceneNameRef.current = sceneName;
  objectsRef.current = objects;
  scriptsRef.current = scripts;
  memoryNotesRef.current = memoryNotes;
  skyRef.current = sky;
  selectedIdRef.current = selectedId;
  cameraRef.current = cameraState;
  activeLabRef.current = activeLab;
  shelfModeRef.current = shelfMode;
  displayModeRef.current = displayMode;
  showGridRef.current = showGrid;
  coordSpaceRef.current = coordSpace;
  zenModeRef.current = zenMode;
  timelineTimeRef.current = timelineTime;
  isPlayingRef.current = isPlaying;

  const pushLog = useCallback((source: AgentActionLog['source'], summary: string, toolName?: string) => {
    setActionLogs((prev) => [
      { id: uid('log'), timestamp: nowStamp(), source, summary, toolName },
      ...prev.slice(0, 49),
    ]);
  }, []);

  const recordMemory = useCallback(
    (
      author: MemoryNote['author'],
      category: MemoryNote['category'],
      content: string,
      relatedIds?: string[]
    ) => {
      const note: MemoryNote = {
        id: uid('mem'),
        timestamp: nowStamp(),
        author,
        category,
        content,
        relatedIds,
      };
      setMemoryNotes((prev) => [note, ...prev.slice(0, 79)]);
      return note;
    },
    []
  );

  const commitCamera = useCallback((next: CameraState) => {
    setCameraPast((p) => [...p.slice(-18), cameraRef.current]);
    setCameraFuture([]);
    setCameraState(next);
  }, []);

  // Keyboard shortcut 'H' for Zen / Cinema mode
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }
      if (e.key.toLowerCase() === 'h') {
        setZenMode((z) => !z);
      } else if (e.key === 'Escape' && activeLab !== 'none') {
        setActiveLab('none');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeLab]);

  // Animation playback loop with keyframe camera/sun interpolation
  useEffect(() => {
    if (!isPlaying) return;
    let raf = 0;
    let last = performance.now();

    const step = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      setTimelineTime((prev) => {
        const next = prev + dt;
        if (next >= 10) {
          if (isLooping) return 0;
          setIsPlaying(false);
          return 10;
        }
        return next;
      });
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [isPlaying, isLooping]);

  // Apply interpolated keyframes when scrubbing/playing
  useEffect(() => {
    if (keyframes.length < 2) return;
    const sorted = [...keyframes].sort((a, b) => a.time - b.time);
    let prevKf = sorted[0];
    let nextKf = sorted[sorted.length - 1];
    for (let i = 0; i < sorted.length - 1; i++) {
      if (timelineTime >= sorted[i].time && timelineTime <= sorted[i + 1].time) {
        prevKf = sorted[i];
        nextKf = sorted[i + 1];
        break;
      }
    }
    const span = Math.max(0.0001, nextKf.time - prevKf.time);
    const t = Math.max(0, Math.min(1, (timelineTime - prevKf.time) / span));
    const lerp = (a: number, b: number) => a + (b - a) * t;

    setCameraState({
      ...prevKf.camera,
      position: [
        lerp(prevKf.camera.position[0], nextKf.camera.position[0]),
        lerp(prevKf.camera.position[1], nextKf.camera.position[1]),
        lerp(prevKf.camera.position[2], nextKf.camera.position[2]),
      ],
      target: [
        lerp(prevKf.camera.target[0], nextKf.camera.target[0]),
        lerp(prevKf.camera.target[1], nextKf.camera.target[1]),
        lerp(prevKf.camera.target[2], nextKf.camera.target[2]),
      ],
      fov: lerp(prevKf.camera.fov, nextKf.camera.fov),
    });
    setSky((s) => ({
      ...s,
      sunAzimuth: lerp(prevKf.sunAzimuth, nextKf.sunAzimuth),
      sunAltitude: lerp(prevKf.sunAltitude, nextKf.sunAltitude),
    }));
  }, [timelineTime, keyframes]);

  // Create new object helper
  const handleCreateObject = useCallback(
    (
      kind: ObjectKind,
      opts?: {
        name?: string;
        x?: number;
        y?: number;
        z?: number;
        scale?: number;
        materialPresetId?: string;
        terrainPresetId?: string;
        treePresetId?: string;
        lightType?: LightType;
        booleanRole?: BooleanRole;
      }
    ): SceneObject => {
      playBryceSound('click', soundEnabled);
      const id = uid(kind);
      const offsetX = opts?.x ?? Number(((Math.random() - 0.5) * 14).toFixed(1));
      const offsetZ = opts?.z ?? Number(((Math.random() - 0.5) * 12 - 2).toFixed(1));

      let defaultY = opts?.y ?? 2.2;
      let defaultScale: [number, number, number] = [opts?.scale ?? 2.2, opts?.scale ?? 2.2, opts?.scale ?? 2.2];
      let defaultMat = getMaterialPreset(opts?.materialPresetId ?? 'mat_liquid_chrome');
      let terrain: TerrainConfig | undefined;
      let light: LightConfig | undefined;
      let tree = undefined;
      let label = opts?.name ?? kind;

      if (kind === 'water_plane') {
        defaultY = opts?.y ?? 0;
        defaultScale = [1, 1, 1];
        defaultMat = getMaterialPreset(opts?.materialPresetId ?? 'mat_deep_ocean');
        label = opts?.name ?? 'Wasserebene';
      } else if (kind === 'cloud_plane') {
        defaultY = opts?.y ?? 36;
        defaultScale = [1, 1, 1];
        defaultMat = getMaterialPreset(opts?.materialPresetId ?? 'mat_bio_marble');
        label = opts?.name ?? 'Wolkenebene';
      } else if (kind === 'terrain' || kind === 'tiled_terrain') {
        const tPreset = opts?.terrainPresetId ?? (kind === 'tiled_terrain' ? 'ter_tiled_25' : 'ter_glacier_peak');
        terrain = createTerrainFromPreset(tPreset);
        const span = terrain.tilesX > 1 ? 58 : 38;
        defaultY = opts?.y ?? -0.5;
        defaultScale = [opts?.scale ? opts.scale * 12 : span, 1, opts?.scale ? opts.scale * 12 : span];
        defaultMat = getMaterialPreset(
          opts?.materialPresetId ??
            (tPreset === 'ter_volcano_caldera'
              ? 'mat_basalt_lava'
              : tPreset === 'ter_red_canyon'
                ? 'mat_sandstone_canyon'
                : tPreset === 'ter_hyperspace_crystal'
                  ? 'mat_hyperspace_plasma'
                  : tPreset === 'ter_tiled_25'
                    ? 'mat_moss_granite'
                    : 'mat_glacial_ice')
        );
        label =
          opts?.name ??
          (terrain.tilesX * terrain.tilesZ > 1
            ? `${terrain.tilesX * terrain.tilesZ}er Kachel-Terrain`
            : 'Fraktal-Terrain');
      } else if (kind === 'tree') {
        tree = getTreePreset(opts?.treePresetId ?? 'obp_arctic_pine');
        defaultY = opts?.y ?? 0;
        defaultScale = [opts?.scale ?? 1.6, opts?.scale ?? 1.6, opts?.scale ?? 1.6];
        defaultMat = getMaterialPreset('mat_moss_granite');
        label = opts?.name ?? 'Baum (OBP)';
      } else if (kind === 'rock') {
        defaultY = opts?.y ?? 0;
        defaultScale = [opts?.scale ?? 1.8, opts?.scale ?? 1.5, opts?.scale ?? 1.8];
        defaultMat = getMaterialPreset(opts?.materialPresetId ?? 'mat_moss_granite');
        label = opts?.name ?? 'Prozeduraler Felsen';
      } else if (kind === 'lattice') {
        defaultY = opts?.y ?? 2.5;
        defaultScale = [opts?.scale ?? 2.4, opts?.scale ?? 2.8, opts?.scale ?? 2.4];
        defaultMat = getMaterialPreset(opts?.materialPresetId ?? 'mat_alien_grid');
        label = opts?.name ?? 'Symmetrical Lattice';
      } else if (kind === 'hyperspace_portal') {
        defaultY = opts?.y ?? 8.0;
        defaultScale = [opts?.scale ?? 4.8, opts?.scale ?? 4.8, opts?.scale ?? 4.8];
        defaultMat = getMaterialPreset(opts?.materialPresetId ?? 'mat_hyperspace_plasma');
        label = opts?.name ?? 'Hyperspace-Portal';
      } else if (kind === 'light') {
        const lt = opts?.lightType ?? 'spotlight';
        light = createDefaultLightConfig(lt);
        defaultY = opts?.y ?? 14;
        defaultScale = [1, 1, 1];
        defaultMat = getMaterialPreset('mat_brushed_gold');
        label = opts?.name ?? `Licht (${lt})`;
      } else if (kind === 'sphere') {
        defaultY = opts?.y ?? 5.5;
        defaultMat = getMaterialPreset(opts?.materialPresetId ?? 'mat_liquid_chrome');
        label = opts?.name ?? 'Chrom-Sphäre';
      } else {
        label = opts?.name ?? kind.charAt(0).toUpperCase() + kind.slice(1);
      }

      const newObj: SceneObject = {
        id,
        name: label,
        kind,
        position: [kind === 'water_plane' || kind === 'cloud_plane' ? 0 : offsetX, defaultY, kind === 'water_plane' || kind === 'cloud_plane' ? 0 : offsetZ],
        rotation: [0, 0, 0],
        scale: defaultScale,
        visible: true,
        booleanRole: opts?.booleanRole ?? 'neutral',
        material: defaultMat,
        terrain,
        light,
        tree,
        seed: Math.floor(Math.random() * 1000),
      };

      setObjects((prev) => [...prev, newObj]);
      setSelectedId(id);
      return newObj;
    },
    [soundEnabled]
  );

  // HD PNG Render Pipeline
  const handleTriggerRender = useCallback(
    async (overrideResId?: string) => {
      if (isRendering || !viewportRef.current) return;
      const res =
        (overrideResId && RENDER_RESOLUTIONS.find((r) => r.id === overrideResId)) || selectedResolution;

      setIsRendering(true);
      setRenderProgress(12);
      playBryceSound('pearl', soundEnabled);

      // Authentic progressive Bryce scanline render visual feedback
      const stepTimer = window.setInterval(() => {
        setRenderProgress((p) => (p < 88 ? p + 18 : p));
      }, 95);

      try {
        await new Promise((r) => setTimeout(r, 420));
        const dataUrl = await viewportRef.current.renderHighResPng(res.width, res.height);
        window.clearInterval(stepTimer);
        setRenderProgress(100);

        const safeName = sceneName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
        const filename = `bryce3d-neo-${safeName}-${res.width}x${res.height}.png`;
        setRenderedImage({ url: dataUrl, filename, dims: `${res.width} × ${res.height} PNG` });

        // Trigger direct browser PNG download
        const a = document.createElement('a');
        a.href = dataUrl;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);

        playBryceSound('render_done', soundEnabled);
        pushLog('user', `HD-PNG Render exportiert (${res.width}×${res.height})`);
      } catch (err) {
        window.clearInterval(stepTimer);
        setLastTranscript(err instanceof Error ? err.message : 'Render fehlgeschlagen.');
      } finally {
        setTimeout(() => {
          setIsRendering(false);
          setRenderProgress(0);
        }, 320);
      }
    },
    [isRendering, pushLog, sceneName, selectedResolution, soundEnabled]
  );

  // Camera controls
  const handleCycleViewMode = useCallback(() => {
    playBryceSound('pearl', soundEnabled);
    const order: CameraViewMode[] = ['perspective', 'director', 'top', 'front', 'right', 'left'];
    const cur = cameraRef.current;
    const nextMode = order[(order.indexOf(cur.viewMode) + 1) % order.length];
    let pos: [number, number, number] = [0, 8.5, 36];
    const target: [number, number, number] = [0, 4, -4];

    if (nextMode === 'director') pos = [24, 18, 32];
    else if (nextMode === 'top') pos = [0, 62, 0.1];
    else if (nextMode === 'front') pos = [0, 8, 44];
    else if (nextMode === 'right') pos = [44, 9, -4];
    else if (nextMode === 'left') pos = [-44, 9, -4];

    commitCamera({ ...cur, viewMode: nextMode, position: pos, target });
  }, [commitCamera, soundEnabled]);

  const handlePanCamera = useCallback(
    (dx: number, dy: number, dz: number) => {
      playBryceSound('click', soundEnabled);
      const cur = cameraRef.current;
      commitCamera({
        ...cur,
        position: [cur.position[0] + dx, Math.max(1.2, cur.position[1] + dy), cur.position[2] + dz],
        target: [cur.target[0] + dx, Math.max(-2, cur.target[1] + dy * 0.65), cur.target[2] + dz],
      });
    },
    [commitCamera, soundEnabled]
  );

  const handleOrbitCamera = useCallback((dAzimuthDeg: number, dPolarDeg: number) => {
    setCameraState((cur) => {
      const rx = cur.position[0] - cur.target[0];
      const ry = cur.position[1] - cur.target[1];
      const rz = cur.position[2] - cur.target[2];
      const radius = Math.max(4, Math.sqrt(rx * rx + ry * ry + rz * rz));
      let theta = Math.atan2(rx, rz) - (dAzimuthDeg * Math.PI) / 180;
      let phi = Math.acos(Math.max(-1, Math.min(1, ry / radius))) + (dPolarDeg * Math.PI) / 180;
      phi = Math.max(0.14, Math.min(Math.PI * 0.48, phi));
      const nx = cur.target[0] + radius * Math.sin(phi) * Math.sin(theta);
      const ny = cur.target[1] + radius * Math.cos(phi);
      const nz = cur.target[2] + radius * Math.sin(phi) * Math.cos(theta);
      return {
        ...cur,
        position: [Number(nx.toFixed(2)), Math.max(1.2, Number(ny.toFixed(2))), Number(nz.toFixed(2))],
      };
    });
  }, []);

  const handleSelectFovPearl = useCallback(
    (pearlIndex: number) => {
      playBryceSound('pearl', soundEnabled);
      const clamped = Math.max(0, Math.min(FOV_PEARLS.length - 1, pearlIndex));
      commitCamera({
        ...cameraRef.current,
        pearlIndex: clamped,
        fov: FOV_PEARLS[clamped].fov,
      });
    },
    [commitCamera, soundEnabled]
  );

  const handleFocusObject = useCallback(
    (targetId?: string | null) => {
      const id = targetId ?? selectedIdRef.current;
      const obj = objectsRef.current.find((o) => o.id === id);
      if (!obj) {
        commitCamera({ ...INITIAL_CAMERA });
        return;
      }
      playBryceSound('pearl', soundEnabled);
      const dist = obj.kind === 'terrain' || obj.kind === 'tiled_terrain' ? 36 : 14;
      commitCamera({
        ...cameraRef.current,
        target: [obj.position[0], obj.position[1] + 3, obj.position[2]],
        position: [obj.position[0], obj.position[1] + dist * 0.34, obj.position[2] + dist],
      });
    },
    [commitCamera, soundEnabled]
  );

  // Build complete structured workspace snapshot for inspect_workspace & Code Lab Memory Inspector
  const buildWorkspaceSnapshot = useCallback((includeScriptCode = true) => {
    return {
      sceneName: sceneNameRef.current,
      ui: {
        activeLab: activeLabRef.current,
        shelfMode: shelfModeRef.current,
        displayMode: displayModeRef.current,
        showGrid: showGridRef.current,
        coordSpace: coordSpaceRef.current,
        zenMode: zenModeRef.current,
        timelineTime: Number(timelineTimeRef.current.toFixed(2)),
        isPlaying: isPlayingRef.current,
        selectedObjectId: selectedIdRef.current,
      },
      camera: cameraRef.current,
      sky: {
        presetId: skyRef.current.presetId,
        name: skyRef.current.name,
        sunAzimuth: Math.round(skyRef.current.sunAzimuth),
        sunAltitude: Math.round(skyRef.current.sunAltitude),
        haze: skyRef.current.haze,
        fogDensity: skyRef.current.fogDensity,
        cloudCoverage: skyRef.current.cloudCoverage,
        starIntensity: skyRef.current.starIntensity,
        hyperspaceMode: skyRef.current.hyperspaceMode,
      },
      objects: objectsRef.current.map((o) => ({
        id: o.id,
        name: o.name,
        kind: o.kind,
        visible: o.visible,
        position: o.position,
        rotation: o.rotation,
        scale: o.scale,
        materialPreset: o.material.presetId,
        terrain: o.terrain
          ? {
              presetId: o.terrain.presetId,
              heightScale: o.terrain.heightScale,
              erosionPasses: o.terrain.erosionPasses,
              tiles: `${o.terrain.tilesX}x${o.terrain.tilesZ}`,
              ecosystem: o.terrain.ecosystem,
            }
          : undefined,
        light: o.light
          ? {
              lightType: o.light.lightType,
              azimuth: o.light.azimuth,
              altitude: o.light.altitude,
              diffuse: o.light.diffuse,
              color: o.light.color,
            }
          : undefined,
      })),
      scripts: scriptsRef.current.map((sc) => ({
        id: sc.id,
        name: sc.name,
        description: sc.description,
        enabled: sc.enabled,
        version: sc.version,
        createdBy: sc.createdBy,
        updatedAt: sc.updatedAt,
        lastError: sc.lastError,
        consoleOutput: sc.consoleOutput,
        ...(includeScriptCode ? { code: sc.code } : {}),
      })),
      memory: memoryNotesRef.current.slice(0, 25),
    };
  }, []);

  // Build concise real-time scene summary for Gemini Live init & Text Agent
  const getSceneSummary = useCallback(() => {
    const snap = buildWorkspaceSnapshot(true);
    const objs = snap.objects
      .map(
        (o) =>
          `- [${o.id}] "${o.name}" (${o.kind}) pos=(${o.position.map((v) => v.toFixed(1)).join(',')}) mat=${o.materialPreset}`
      )
      .join('\n');
    const scList = snap.scripts
      .map(
        (sc) =>
          `- [${sc.id}] "${sc.name}" v${sc.version} (${sc.enabled ? 'aktiv' : 'pausiert'}${sc.lastError ? `, FEHLER: ${sc.lastError}` : ''}) — ${sc.description}`
      )
      .join('\n');
    const memList = snap.memory
      .slice(0, 8)
      .map((m) => `- [${m.timestamp}] (${m.category}) ${m.content}`)
      .join('\n');

    return `Szene: ${snap.sceneName} | Lab: ${snap.ui.activeLab} | Display: ${snap.ui.displayMode} | Grid: ${snap.ui.showGrid}
Selektiertes Objekt: ${snap.ui.selectedObjectId ?? 'keines'}
Himmel: ${snap.sky.name} (Sonne Az=${snap.sky.sunAzimuth}° Alt=${snap.sky.sunAltitude}°, Nebel=${snap.sky.fogDensity}%, Wolken=${snap.sky.cloudCoverage}%, Hyperspace=${snap.sky.hyperspaceMode})
Kamera: Ansicht=${snap.camera.viewMode}, Pos=(${snap.camera.position.map((v) => v.toFixed(1)).join(',')}), Target=(${snap.camera.target.map((v) => v.toFixed(1)).join(',')}), FOV=${Math.round(snap.camera.fov)}°
Natives 3D-Objekte (${snap.objects.length}):
${objs || '(keine)'}
Aktive Code-Sandbox-Skripte (${snap.scripts.length}):
${scList || '(noch keine)'}
Letzte Gedächtniseinträge:
${memList || '(keine)'}`;
  }, [buildWorkspaceSnapshot]);

  // Upsert & live-verify a procedural 3D script inside the virtual sandbox
  const upsertProceduralScript = useCallback(
    (input: {
      id?: string;
      name: string;
      description?: string;
      code: string;
      enabled?: boolean;
      createdBy: 'agent' | 'user';
      params?: Record<string, number | string | boolean>;
    }) => {
      const existing =
        (input.id && scriptsRef.current.find((s) => s.id === input.id)) ||
        scriptsRef.current.find((s) => s.name.toLowerCase() === input.name.trim().toLowerCase());

      const scriptId = existing?.id ?? input.id ?? uid('script');
      const nextVersion = (existing?.version ?? 0) + 1;

      const candidate: ProceduralScript = {
        id: scriptId,
        name: input.name.trim() || 'Prozedurales Skript',
        description: input.description?.trim() ?? existing?.description ?? 'Algorithmisches Three.js-Objekt',
        code: input.code,
        enabled: input.enabled ?? existing?.enabled ?? true,
        version: nextVersion,
        createdBy: input.createdBy,
        updatedAt: nowStamp(),
        lastError: null,
        consoleOutput: [],
        params: input.params ?? existing?.params ?? {},
      };

      const check = viewportRef.current?.verifyScript(candidate) ?? {
        ok: true,
        error: null,
        logs: [],
        childCount: 0,
      };

      const finalized: ProceduralScript = {
        ...candidate,
        lastError: check.error,
        consoleOutput: check.logs,
      };

      setScripts((prev) => {
        const exists = prev.some((s) => s.id === scriptId);
        return exists ? prev.map((s) => (s.id === scriptId ? finalized : s)) : [finalized, ...prev];
      });

      recordMemory(
        input.createdBy,
        existing ? 'modification' : 'creation',
        `${existing ? 'Skript aktualisiert' : 'Skript erstellt'}: „${finalized.name}“ [${scriptId}] v${nextVersion}${
          check.ok ? ` (${check.childCount} 3D-Elemente)` : ` — Fehler: ${check.error}`
        }`,
        [scriptId]
      );

      return {
        ok: check.ok,
        scriptId,
        name: finalized.name,
        version: nextVersion,
        childCount: check.childCount,
        logs: check.logs,
        error: check.error,
      };
    },
    [recordMemory]
  );

  // Studio API injected directly into sandboxed Three.js scripts so code itself can steer the entire app
  const studioApiRef = useRef<ScriptStudioApi>({
    getState: () => ({}),
    setSkyPreset: () => {},
    updateSky: () => {},
    setCamera: () => {},
    setDisplayMode: () => {},
    openLab: () => {},
    setZenMode: () => {},
    setShowGrid: () => {},
    triggerRender: () => {},
    remember: () => {},
  });

  studioApiRef.current = {
    getState: () => buildWorkspaceSnapshot(false),
    setSkyPreset: (presetId: string) => setSky(getSkyPreset(presetId)),
    updateSky: (patch: Record<string, unknown>) =>
      setSky((prev) => ({ ...prev, ...(patch as Partial<SkyAtmosphereConfig>) })),
    setCamera: (pos, target, fov) =>
      commitCamera({
        ...cameraRef.current,
        position: pos,
        target: target ?? cameraRef.current.target,
        fov: fov ?? cameraRef.current.fov,
      }),
    setDisplayMode: (mode) => setDisplayMode(mode),
    openLab: (lab) => setActiveLab(lab),
    setZenMode: (zen) => setZenMode(zen),
    setShowGrid: (show) => setShowGrid(show),
    triggerRender: (resId) => {
      void handleTriggerRender(resId);
    },
    remember: (note) => {
      recordMemory('agent', 'note', note);
    },
  };

  // Unified Agent Tool Executor (used by BOTH Live Voice API & Text Command REST endpoint!)
  const executeAgentTool = useCallback(
    (call: ToolCallPayload, source: 'voice' | 'text'): Record<string, unknown> => {
      const args = call.args ?? {};
      playBryceSound('agent_tool', soundEnabled);

      switch (call.name) {
        case 'inspect_workspace': {
          const includeCode = args.includeScriptCode !== false;
          const snap = buildWorkspaceSnapshot(includeCode);
          pushLog(source, 'Workspace & Gedächtnis vollständig inspiziert', call.name);
          return { ok: true, workspace: snap };
        }

        case 'execute_three_script': {
          const name = typeof args.name === 'string' && args.name.trim() ? args.name.trim() : 'Algorithmische 3D-Struktur';
          const code = typeof args.code === 'string' ? args.code : '';
          if (!code.trim()) {
            return { ok: false, error: 'Es wurde kein ausführbarer Three.js-Code übergeben.' };
          }
          let parsedParams: Record<string, number | string | boolean> | undefined;
          if (typeof args.paramsJson === 'string' && args.paramsJson.trim()) {
            try {
              parsedParams = JSON.parse(args.paramsJson) as Record<string, number | string | boolean>;
            } catch {
              // ignore invalid optional paramsJson
            }
          }
          const result = upsertProceduralScript({
            id: typeof args.id === 'string' ? args.id : undefined,
            name,
            description: typeof args.description === 'string' ? args.description : undefined,
            code,
            enabled: typeof args.enabled === 'boolean' ? args.enabled : true,
            createdBy: 'agent',
            params: parsedParams,
          });
          pushLog(
            source,
            result.ok
              ? `3D-Code kompiliert: ${result.name} (v${result.version})`
              : `Code-Fehler in ${result.name}: ${result.error}`,
            call.name
          );
          return result;
        }

        case 'manage_script': {
          const query = String(args.scriptId ?? '').trim().toLowerCase();
          const action = String(args.action ?? 'get');
          const match = scriptsRef.current.find(
            (s) => s.id.toLowerCase() === query || s.name.toLowerCase().includes(query)
          );
          if (!match) {
            return {
              ok: false,
              error: `Skript „${args.scriptId}“ nicht gefunden.`,
              availableScripts: scriptsRef.current.map((s) => ({ id: s.id, name: s.name })),
            };
          }
          if (action === 'get') {
            return { ok: true, script: match };
          }
          if (action === 'enable' || action === 'disable') {
            const enabled = action === 'enable';
            setScripts((prev) => prev.map((s) => (s.id === match.id ? { ...s, enabled } : s)));
            recordMemory('agent', 'modification', `Skript „${match.name}“ ${enabled ? 'aktiviert' : 'pausiert'}.`, [
              match.id,
            ]);
            pushLog(source, `Skript ${enabled ? 'aktiviert' : 'pausiert'}: ${match.name}`, call.name);
            return { ok: true, scriptId: match.id, enabled };
          }
          if (action === 'delete') {
            setScripts((prev) => prev.filter((s) => s.id !== match.id));
            recordMemory('agent', 'modification', `Skript „${match.name}“ entfernt.`, [match.id]);
            pushLog(source, `Skript gelöscht: ${match.name}`, call.name);
            return { ok: true, deletedId: match.id };
          }
          return { ok: false, error: `Unbekannte Aktion: ${action}` };
        }

        case 'control_app_runtime': {
          const changed: string[] = [];
          if (typeof args.activeLab === 'string') {
            const lab = args.activeLab as ActiveLab;
            setActiveLab(lab);
            if (lab !== 'none') playBryceSound('lab_open', soundEnabled);
            changed.push(`Lab=${lab}`);
          }
          if (typeof args.shelfMode === 'string') {
            setShelfMode(args.shelfMode as TopShelfMode);
            changed.push(`Shelf=${args.shelfMode}`);
          }
          if (typeof args.displayMode === 'string') {
            setDisplayMode(args.displayMode as DisplayMode);
            changed.push(`Display=${args.displayMode}`);
          }
          if (typeof args.showGrid === 'boolean') {
            setShowGrid(args.showGrid);
            changed.push(`Grid=${args.showGrid}`);
          }
          if (typeof args.coordSpace === 'string') {
            setCoordSpace(args.coordSpace as CoordinateSpace);
            changed.push(`Coord=${args.coordSpace}`);
          }
          if (typeof args.zenMode === 'boolean') {
            setZenMode(args.zenMode);
            changed.push(`Zen=${args.zenMode}`);
          }
          if (typeof args.soundEnabled === 'boolean') {
            setSoundEnabled(args.soundEnabled);
            changed.push(`Sound=${args.soundEnabled}`);
          }
          if (typeof args.timelinePlaying === 'boolean') {
            setIsPlaying(args.timelinePlaying);
            changed.push(`Play=${args.timelinePlaying}`);
          }
          if (typeof args.timelineTime === 'number') {
            const clamped = Math.max(0, Math.min(10, args.timelineTime));
            setTimelineTime(clamped);
            changed.push(`Time=${clamped.toFixed(2)}s`);
          }
          if (args.addKeyframe === true) {
            const transforms: TimelineKeyframe['objectTransforms'] = {};
            for (const o of objectsRef.current) {
              transforms[o.id] = { position: o.position, rotation: o.rotation, scale: o.scale };
            }
            const tVal = Number(timelineTimeRef.current.toFixed(2));
            const kf: TimelineKeyframe = {
              time: tVal,
              camera: { ...cameraRef.current },
              sunAzimuth: skyRef.current.sunAzimuth,
              sunAltitude: skyRef.current.sunAltitude,
              objectTransforms: transforms,
            };
            setKeyframes((prev) => [...prev.filter((k) => Math.abs(k.time - tVal) > 0.1), kf]);
            changed.push(`Keyframe@${tVal}s`);
          }
          if (args.clearScene === true) {
            setObjects([]);
            setSelectedId(null);
            changed.push('Szene geleert');
          }
          if (args.clearScripts === true) {
            setScripts([]);
            changed.push('Skripte geleert');
          }
          if (typeof args.sceneName === 'string' && args.sceneName.trim()) {
            setSceneName(args.sceneName.trim());
            changed.push(`Name="${args.sceneName.trim()}"`);
          }
          if (typeof args.resolutionId === 'string') {
            const res = RENDER_RESOLUTIONS.find((r) => r.id === args.resolutionId);
            if (res) {
              setSelectedResolution(res);
              changed.push(`Auflösung=${res.label}`);
            }
          }
          const summary = `App-Steuerung: ${changed.join(', ') || 'keine Änderung'}`;
          pushLog(source, summary, call.name);
          recordMemory('agent', 'modification', summary);
          return { ok: true, applied: changed };
        }

        case 'save_memory_note': {
          const content = String(args.content ?? '').trim();
          if (!content) return { ok: false, error: 'Leere Notiz.' };
          const category = (
            ['creation', 'architecture', 'modification', 'note'].includes(String(args.category))
              ? args.category
              : 'note'
          ) as MemoryNote['category'];
          const note = recordMemory('agent', category, content);
          pushLog(source, `Gedächtnis gespeichert: ${content}`, call.name);
          return { ok: true, noteId: note.id };
        }

        case 'load_complete_world': {
          const theme = String(args.theme ?? 'arctic_iceberg') as
            | 'arctic_iceberg'
            | 'hyperspace_cover'
            | 'sunset_archipelago'
            | 'emerald_valley'
            | 'alien_monolith';
          const world = createWorldTemplate(theme);
          setSceneName(world.sceneName);
          setObjects(world.objects);
          setSky(world.sky);
          commitCamera(world.camera);
          setSelectedId(world.objects.find((o) => o.kind === 'terrain' || o.kind === 'tiled_terrain')?.id ?? null);
          pushLog(source, `Welt-Vorlage geladen: ${world.sceneName}`, call.name);
          recordMemory('agent', 'creation', `Welt-Vorlage „${world.sceneName}“ (${theme}) geladen.`);
          return { ok: true, sceneName: world.sceneName, objectCount: world.objects.length };
        }

        case 'create_object': {
          const kind = String(args.kind ?? 'sphere') as ObjectKind;
          const created = handleCreateObject(kind, {
            name: typeof args.name === 'string' ? args.name : undefined,
            x: typeof args.x === 'number' ? args.x : undefined,
            y: typeof args.y === 'number' ? args.y : undefined,
            z: typeof args.z === 'number' ? args.z : undefined,
            scale: typeof args.scale === 'number' ? args.scale : undefined,
            materialPresetId: typeof args.materialPresetId === 'string' ? args.materialPresetId : undefined,
            terrainPresetId: typeof args.terrainPresetId === 'string' ? args.terrainPresetId : undefined,
            treePresetId: typeof args.treePresetId === 'string' ? args.treePresetId : undefined,
            lightType: typeof args.lightType === 'string' ? (args.lightType as LightType) : undefined,
            booleanRole: typeof args.booleanRole === 'string' ? (args.booleanRole as BooleanRole) : undefined,
          });
          pushLog(source, `Objekt erstellt: ${created.name} (${created.kind})`, call.name);
          recordMemory(
            'agent',
            'creation',
            `Objekt „${created.name}“ (${created.kind}) bei [${created.position.join(', ')}] erstellt.`,
            [created.id]
          );
          return { ok: true, objectId: created.id, name: created.name, position: created.position };
        }

        case 'sculpt_or_erode_terrain': {
          const targetId =
            typeof args.objectId === 'string'
              ? objectsRef.current.find(
                  (o) =>
                    o.id === args.objectId ||
                    o.name.toLowerCase().includes(String(args.objectId).toLowerCase())
                )?.id
              : objectsRef.current.find(
                  (o) =>
                    (o.id === selectedIdRef.current || true) &&
                    (o.kind === 'terrain' || o.kind === 'tiled_terrain')
                )?.id;

          if (!targetId) {
            const created = handleCreateObject('terrain', {
              terrainPresetId: typeof args.presetId === 'string' ? args.presetId : 'ter_glacier_peak',
            });
            pushLog(source, `Neues Terrain erstellt: ${created.name}`, call.name);
            return { ok: true, objectId: created.id };
          }

          setObjects((prev) =>
            prev.map((o) => {
              if (o.id !== targetId || !o.terrain) return o;
              let nextT: TerrainConfig =
                typeof args.presetId === 'string'
                  ? { ...createTerrainFromPreset(args.presetId), ecosystem: { ...o.terrain.ecosystem } }
                  : { ...o.terrain };

              if (typeof args.heightScale === 'number') nextT.heightScale = Math.max(3, Math.min(34, args.heightScale));
              if (typeof args.roughness === 'number') nextT.roughness = Math.max(0.25, Math.min(0.75, args.roughness));
              if (typeof args.terraceSteps === 'number') nextT.terraceSteps = Math.max(0, Math.min(16, Math.round(args.terraceSteps)));
              if (typeof args.mixedBlend === 'number') nextT.mixedBlend = Math.max(0, Math.min(1, args.mixedBlend));
              if (typeof args.seed === 'number') nextT.seed = Math.round(args.seed);

              const erosionCount = typeof args.erosionPasses === 'number' ? Math.max(0, Math.min(12, Math.round(args.erosionPasses))) : nextT.erosionPasses;
              nextT.erosionPasses = erosionCount;

              if (
                typeof args.presetId === 'string' ||
                typeof args.roughness === 'number' ||
                typeof args.terraceSteps === 'number' ||
                typeof args.mixedBlend === 'number' ||
                typeof args.seed === 'number'
              ) {
                nextT.heightmap = generateHeightmap(
                  nextT.resolution,
                  nextT.seed,
                  nextT.fractalType,
                  nextT.roughness,
                  nextT.erosionPasses,
                  nextT.terraceSteps,
                  nextT.mixedBlend
                );
              } else if (typeof args.erosionPasses === 'number') {
                nextT.heightmap = applyTerrainErosion(nextT.heightmap, nextT.resolution, Math.max(1, erosionCount));
              }

              return {
                ...o,
                kind: nextT.tilesX > 1 ? 'tiled_terrain' : 'terrain',
                scale: nextT.tilesX > 1 ? [62, 1, 62] : o.scale,
                terrain: nextT,
              };
            })
          );
          pushLog(source, `Terrain geformt & erodiert`, call.name);
          recordMemory('agent', 'modification', `Terrain [${targetId}] geformt/erodiert.`, [targetId]);
          return { ok: true, objectId: targetId };
        }

        case 'seed_ecosystem': {
          const terrainObj =
            objectsRef.current.find((o) => o.id === args.objectId && o.terrain) ??
            objectsRef.current.find((o) => o.terrain);
          if (!terrainObj) {
            return { ok: false, error: 'Kein Terrain vorhanden.' };
          }
          setObjects((prev) =>
            prev.map((o) => {
              if (o.id !== terrainObj.id || !o.terrain) return o;
              return {
                ...o,
                terrain: {
                  ...o.terrain,
                  ecosystem: {
                    ...o.terrain.ecosystem,
                    enabled: Boolean(args.enabled),
                    treePresetId:
                      typeof args.treePresetId === 'string'
                        ? args.treePresetId
                        : o.terrain.ecosystem.treePresetId,
                    treeCount:
                      typeof args.treeCount === 'number'
                        ? Math.max(0, Math.min(120, Math.round(args.treeCount)))
                        : o.terrain.ecosystem.treeCount,
                    rockCount:
                      typeof args.rockCount === 'number'
                        ? Math.max(0, Math.min(80, Math.round(args.rockCount)))
                        : o.terrain.ecosystem.rockCount,
                    minHeight:
                      typeof args.minHeight === 'number' ? args.minHeight : o.terrain.ecosystem.minHeight,
                    maxHeight:
                      typeof args.maxHeight === 'number' ? args.maxHeight : o.terrain.ecosystem.maxHeight,
                  },
                },
              };
            })
          );
          pushLog(source, `Ökosystem auf ${terrainObj.name} aktualisiert`, call.name);
          recordMemory('agent', 'modification', `Ökosystem auf „${terrainObj.name}“ angepasst.`, [terrainObj.id]);
          return { ok: true, objectId: terrainObj.id };
        }

        case 'transform_object': {
          const action = String(args.action ?? 'transform');
          const match =
            objectsRef.current.find(
              (o) =>
                o.id === args.objectId ||
                (typeof args.objectId === 'string' &&
                  o.name.toLowerCase().includes(args.objectId.toLowerCase()))
            ) ?? objectsRef.current.find((o) => o.id === selectedIdRef.current);

          if (!match) return { ok: false, error: 'Objekt nicht gefunden.' };

          if (action === 'select') {
            setSelectedId(match.id);
            pushLog(source, `Selektiert: ${match.name}`, call.name);
            return { ok: true, selectedId: match.id };
          }
          if (action === 'delete') {
            setObjects((prev) => prev.filter((o) => o.id !== match.id));
            if (selectedIdRef.current === match.id) setSelectedId(null);
            pushLog(source, `Gelöscht: ${match.name}`, call.name);
            recordMemory('agent', 'modification', `Objekt „${match.name}“ gelöscht.`, [match.id]);
            return { ok: true, deleted: match.id };
          }
          if (action === 'duplicate') {
            const copy: SceneObject = {
              ...match,
              id: uid(match.kind),
              name: `${match.name} Kopie`,
              position: [match.position[0] + 4, match.position[1], match.position[2] + 2],
            };
            setObjects((prev) => [...prev, copy]);
            setSelectedId(copy.id);
            pushLog(source, `Dupliziert: ${copy.name}`, call.name);
            return { ok: true, objectId: copy.id };
          }
          if (action === 'toggle_visibility') {
            setObjects((prev) => prev.map((o) => (o.id === match.id ? { ...o, visible: !o.visible } : o)));
            return { ok: true };
          }

          setObjects((prev) =>
            prev.map((o) => {
              if (o.id !== match.id) return o;
              return {
                ...o,
                position: [
                  typeof args.x === 'number' ? args.x : o.position[0],
                  typeof args.y === 'number' ? args.y : o.position[1],
                  typeof args.z === 'number' ? args.z : o.position[2],
                ],
                rotation: [
                  typeof args.rotX === 'number' ? args.rotX : o.rotation[0],
                  typeof args.rotY === 'number' ? args.rotY : o.rotation[1],
                  typeof args.rotZ === 'number' ? args.rotZ : o.rotation[2],
                ],
                scale: [
                  typeof args.scaleX === 'number' ? args.scaleX : o.scale[0],
                  typeof args.scaleY === 'number' ? args.scaleY : o.scale[1],
                  typeof args.scaleZ === 'number' ? args.scaleZ : o.scale[2],
                ],
              };
            })
          );
          pushLog(source, `Transformiert: ${match.name}`, call.name);
          return { ok: true, objectId: match.id };
        }

        case 'apply_material': {
          const target =
            objectsRef.current.find(
              (o) =>
                o.id === args.objectId ||
                (typeof args.objectId === 'string' &&
                  o.name.toLowerCase().includes(args.objectId.toLowerCase()))
            ) ??
            objectsRef.current.find((o) => o.id === selectedIdRef.current) ??
            objectsRef.current.find((o) => o.kind !== 'light');
          if (!target) return { ok: false, error: 'Kein Zielobjekt gefunden.' };

          setObjects((prev) =>
            prev.map((o) => {
              if (o.id !== target.id) return o;
              const base: MaterialConfig =
                typeof args.presetId === 'string' ? getMaterialPreset(args.presetId) : { ...o.material };
              if (typeof args.color === 'string') base.color = args.color;
              if (typeof args.secondaryColor === 'string') base.secondaryColor = args.secondaryColor;
              if (typeof args.roughness === 'number') base.roughness = args.roughness;
              if (typeof args.metalness === 'number') base.metalness = args.metalness;
              if (typeof args.transmission === 'number') base.transmission = args.transmission;
              if (typeof args.iridescence === 'number') base.iridescence = args.iridescence;
              if (typeof args.emissiveColor === 'string') base.emissiveColor = args.emissiveColor;
              if (typeof args.emissiveIntensity === 'number') base.emissiveIntensity = args.emissiveIntensity;
              return { ...o, material: base };
            })
          );
          pushLog(source, `Material angepasst an ${target.name}`, call.name);
          recordMemory('agent', 'modification', `Material von „${target.name}“ angepasst.`, [target.id]);
          return { ok: true, objectId: target.id };
        }

        case 'configure_light': {
          const target =
            objectsRef.current.find((o) => o.id === args.objectId && o.kind === 'light') ??
            objectsRef.current.find((o) => o.kind === 'light');
          if (!target || !target.light) {
            const newL = handleCreateObject('light', {
              lightType: (args.lightType as LightType) ?? 'distant',
            });
            pushLog(source, `Lichtquelle angelegt: ${newL.name}`, call.name);
            return { ok: true, objectId: newL.id };
          }

          setObjects((prev) =>
            prev.map((o) => {
              if (o.id !== target.id || !o.light) return o;
              const nextL: LightConfig = { ...o.light };
              if (typeof args.lightType === 'string') nextL.lightType = args.lightType as LightType;
              if (typeof args.azimuth === 'number') nextL.azimuth = args.azimuth;
              if (typeof args.altitude === 'number') nextL.altitude = args.altitude;
              if (typeof args.diffuse === 'number') nextL.diffuse = args.diffuse;
              if (typeof args.specular === 'number') nextL.specular = args.specular;
              if (typeof args.color === 'string') nextL.color = args.color;
              if (typeof args.castShadows === 'boolean') nextL.castShadows = args.castShadows;
              if (typeof args.shadowIntensity === 'number') nextL.shadowIntensity = args.shadowIntensity;
              if (typeof args.shadowSoftness === 'number') nextL.shadowSoftness = args.shadowSoftness;
              if (typeof args.trueAmbience === 'boolean') nextL.trueAmbience = args.trueAmbience;
              if (typeof args.trueAmbienceIntensity === 'number')
                nextL.trueAmbienceIntensity = args.trueAmbienceIntensity;
              if (typeof args.visibleMode === 'string')
                nextL.visibleMode = args.visibleMode as LightConfig['visibleMode'];
              return { ...o, light: nextL };
            })
          );
          pushLog(source, `Light Lab Parameter auf ${target.name} angewendet`, call.name);
          return { ok: true, objectId: target.id };
        }

        case 'configure_sky': {
          setSky((prev) => {
            const base = typeof args.presetId === 'string' ? getSkyPreset(args.presetId) : { ...prev };
            if (typeof args.sunAzimuth === 'number') base.sunAzimuth = args.sunAzimuth;
            if (typeof args.sunAltitude === 'number') base.sunAltitude = args.sunAltitude;
            if (typeof args.haze === 'number') base.haze = args.haze;
            if (typeof args.fogDensity === 'number') base.fogDensity = args.fogDensity;
            if (typeof args.cloudCoverage === 'number') base.cloudCoverage = args.cloudCoverage;
            if (typeof args.cloudAltitude === 'number') base.cloudAltitude = args.cloudAltitude;
            if (typeof args.starIntensity === 'number') base.starIntensity = args.starIntensity;
            if (typeof args.hyperspaceMode === 'boolean') base.hyperspaceMode = args.hyperspaceMode;
            return base;
          });
          pushLog(source, `Himmel & Atmosphäre aktualisiert`, call.name);
          recordMemory('agent', 'modification', `Himmel/Atmosphäre geändert (${String(args.presetId ?? 'custom')}).`);
          return { ok: true };
        }

        case 'control_camera': {
          if (args.resetCamera) {
            commitCamera({ ...INITIAL_CAMERA });
            pushLog(source, 'Kamera zurückgesetzt', call.name);
            return { ok: true };
          }
          if (typeof args.focusObjectId === 'string') {
            handleFocusObject(args.focusObjectId);
            return { ok: true };
          }
          if (
            typeof args.posX === 'number' ||
            typeof args.posY === 'number' ||
            typeof args.posZ === 'number' ||
            typeof args.targetX === 'number' ||
            typeof args.targetY === 'number' ||
            typeof args.targetZ === 'number'
          ) {
            const cur = cameraRef.current;
            commitCamera({
              ...cur,
              position: [
                typeof args.posX === 'number' ? args.posX : cur.position[0],
                typeof args.posY === 'number' ? args.posY : cur.position[1],
                typeof args.posZ === 'number' ? args.posZ : cur.position[2],
              ],
              target: [
                typeof args.targetX === 'number' ? args.targetX : cur.target[0],
                typeof args.targetY === 'number' ? args.targetY : cur.target[1],
                typeof args.targetZ === 'number' ? args.targetZ : cur.target[2],
              ],
            });
          }
          if (typeof args.pearlIndex === 'number') {
            handleSelectFovPearl(Math.round(args.pearlIndex));
          }
          if (typeof args.orbitDeltaDeg === 'number') {
            handleOrbitCamera(args.orbitDeltaDeg, 0);
          }
          if (typeof args.elevateDelta === 'number') {
            handlePanCamera(0, args.elevateDelta, 0);
          }
          if (typeof args.zoomFactor === 'number') {
            const cur = cameraRef.current;
            const zf = Math.max(0.35, Math.min(2.5, args.zoomFactor));
            commitCamera({
              ...cur,
              position: [
                cur.target[0] + (cur.position[0] - cur.target[0]) * zf,
                Math.max(1.4, cur.target[1] + (cur.position[1] - cur.target[1]) * zf),
                cur.target[2] + (cur.position[2] - cur.target[2]) * zf,
              ],
            });
          }
          if (typeof args.viewMode === 'string') {
            const vm = args.viewMode as CameraViewMode;
            const cur = cameraRef.current;
            let pos = cur.position;
            if (vm === 'top') pos = [0, 62, 0.1];
            else if (vm === 'director') pos = [24, 18, 32];
            else if (vm === 'front') pos = [0, 8, 44];
            else if (vm === 'right') pos = [44, 9, -4];
            else if (vm === 'left') pos = [-44, 9, -4];
            else if (vm === 'perspective') pos = [0, 8.5, 36];
            commitCamera({ ...cur, viewMode: vm, position: pos });
          }
          pushLog(source, 'Kamera bewegt', call.name);
          return { ok: true };
        }

        case 'open_or_close_lab': {
          const lab = String(args.lab ?? 'none') as ActiveLab;
          setActiveLab(lab);
          if (lab !== 'none') playBryceSound('lab_open', soundEnabled);
          pushLog(source, lab === 'none' ? 'Labor geschlossen' : `${lab.toUpperCase()} Lab geöffnet`, call.name);
          return { ok: true, lab };
        }

        case 'render_hd_png': {
          const resId = typeof args.resolutionId === 'string' ? args.resolutionId : undefined;
          handleTriggerRender(resId);
          pushLog(source, 'HD-PNG Render ausgelöst', call.name);
          return { ok: true };
        }

        default:
          return { ok: false, error: `Unbekanntes Werkzeug: ${call.name}` };
      }
    },
    [
      buildWorkspaceSnapshot,
      commitCamera,
      handleCreateObject,
      handleFocusObject,
      handleOrbitCamera,
      handlePanCamera,
      handleSelectFovPearl,
      handleTriggerRender,
      pushLog,
      recordMemory,
      soundEnabled,
      upsertProceduralScript,
    ]
  );

  // Live Voice Co-Pilot hook
  const liveAgent = useBryceLiveAgent({
    getSceneSummary,
    captureSnapshotJpeg: () => viewportRef.current?.captureLiveSnapshotJpeg() ?? null,
    visionEnabled,
    onToolCall: (call) => executeAgentTool(call, 'voice'),
    onTranscript: (text, role) => {
      setLastTranscript(`${role === 'user' ? 'Du: ' : 'Agent: '}${text}`);
    },
  });

  // Text Command Handler: routes directly into active Live Voice session if connected, else /api/agent (gemini-4-hydrogen)
  const handleSubmitTextCommand = useCallback(
    async (text: string) => {
      setLastTranscript(`Du: ${text}`);
      pushLog('user', text);

      if (liveAgent.status === 'listening' || liveAgent.status === 'thinking') {
        const sent = liveAgent.sendText(text);
        if (sent) {
          return;
        }
      }

      setAgentBusy(true);
      try {
        const res = await fetch('/api/agent', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            prompt: text,
            sceneSummary: getSceneSummary(),
            history: chatHistory,
          }),
        });
        const data = (await res.json()) as {
          reply?: string;
          toolCalls?: ToolCallPayload[];
          error?: string;
        };

        if (!res.ok || data.error) {
          throw new Error(data.error ?? `Serverfehler (${res.status})`);
        }

        if (Array.isArray(data.toolCalls)) {
          for (const tc of data.toolCalls) {
            executeAgentTool(tc, 'text');
          }
        }

        const reply = data.reply || 'Befehl im 3D-Viewport ausgeführt.';
        setLastTranscript(`Agent: ${reply}`);
        setChatHistory((prev) => [
          ...prev.slice(-8),
          { role: 'user', text },
          { role: 'model', text: reply },
        ]);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Agenten-Anfrage fehlgeschlagen.';
        setLastTranscript(`Fehler: ${msg}`);
      } finally {
        setAgentBusy(false);
      }
    },
    [chatHistory, executeAgentTool, getSceneSummary, liveAgent, pushLog]
  );

  // Sync runtime script compile/log updates back from BryceViewport without loops
  const handleScriptCompileStatus = useCallback(
    (updates: Record<string, { error: string | null; logs: string[] }>) => {
      setScripts((prev) =>
        prev.map((sc) => {
          const u = updates[sc.id];
          if (!u) return sc;
          return { ...sc, lastError: u.error, consoleOutput: u.logs };
        })
      );
    },
    []
  );

  // Resolve target objects for Labs
  const selectedObject = objects.find((o) => o.id === selectedId) ?? null;
  const activeTerrainObj =
    (selectedObject && selectedObject.terrain ? selectedObject : null) ??
    objects.find((o) => o.terrain) ??
    null;
  const activeLightObj =
    (selectedObject && selectedObject.light ? selectedObject : null) ??
    objects.find((o) => o.light) ??
    null;
  const activeMaterialObj =
    (selectedObject && selectedObject.kind !== 'light' ? selectedObject : null) ??
    objects.find((o) => o.kind !== 'light') ??
    null;

  const handleOpenLab = (lab: ActiveLab) => {
    playBryceSound('lab_open', soundEnabled);
    if (lab === 'terrain' && !activeTerrainObj) {
      handleCreateObject('terrain', { terrainPresetId: 'ter_glacier_peak' });
    } else if (lab === 'light' && !activeLightObj) {
      handleCreateObject('light', { lightType: 'distant' });
    }
    setActiveLab(lab);
  };

  return (
    <div className="w-screen h-screen flex flex-col bg-[#10151C] overflow-hidden relative">
      {/* Top Bryce Menu & Shelves */}
      {!zenMode && (
        <TopStudioBar
          sceneName={sceneName}
          shelfMode={shelfMode}
          selectedObject={selectedObject}
          sky={sky}
          scriptCount={scripts.length}
          soundEnabled={soundEnabled}
          onSetShelfMode={(m) => {
            playBryceSound('click', soundEnabled);
            setShelfMode(m);
          }}
          onCreateObject={(kind, opts) => {
            const obj = handleCreateObject(kind, opts);
            pushLog('user', `Erstellt: ${obj.name}`);
            recordMemory('user', 'creation', `Operator erstellte ${obj.name} (${obj.kind}).`, [obj.id]);
            liveAgent.sendContextSync(`Operator erstellte Objekt ${obj.name} [${obj.id}] (${obj.kind}).`);
          }}
          onUpdateObject={(id, patch) =>
            setObjects((prev) => prev.map((o) => (o.id === id ? { ...o, ...patch } : o)))
          }
          onDuplicateSelected={() => {
            if (!selectedObject) return;
            const copy: SceneObject = {
              ...selectedObject,
              id: uid(selectedObject.kind),
              name: `${selectedObject.name} Kopie`,
              position: [selectedObject.position[0] + 4, selectedObject.position[1], selectedObject.position[2] + 2],
            };
            setObjects((prev) => [...prev, copy]);
            setSelectedId(copy.id);
            playBryceSound('click', soundEnabled);
          }}
          onDeleteSelected={() => {
            if (!selectedObject) return;
            setObjects((prev) => prev.filter((o) => o.id !== selectedObject.id));
            setSelectedId(null);
            playBryceSound('click', soundEnabled);
          }}
          onUpdateSky={(patch) => setSky((prev) => ({ ...prev, ...patch }))}
          onSelectSkyPreset={(presetId) => {
            playBryceSound('pearl', soundEnabled);
            setSky(getSkyPreset(presetId));
          }}
          onOpenLab={handleOpenLab}
          onLoadWorld={(theme) => {
            const w = createWorldTemplate(theme);
            setSceneName(w.sceneName);
            setObjects(w.objects);
            setSky(w.sky);
            commitCamera(w.camera);
            setSelectedId(w.objects.find((o) => o.terrain)?.id ?? null);
            playBryceSound('lab_open', soundEnabled);
          }}
          onClearScene={() => {
            setSceneName('Neue Szene');
            setObjects([]);
            setSelectedId(null);
            commitCamera({ ...INITIAL_CAMERA });
            playBryceSound('click', soundEnabled);
          }}
          onTriggerRender={() => handleTriggerRender()}
          onToggleSound={() => setSoundEnabled((s) => !s)}
          onToggleZen={() => setZenMode((z) => !z)}
          onHoverHint={setHoverHint}
        />
      )}

      {/* Middle Studio Row: Left Camera Column | 3D Viewport | Right Display Toolbar */}
      <div className="flex-1 flex min-h-0 relative">
        {!zenMode && (
          <LeftCameraColumn
            nanoFrameUrl={nanoFrameUrl}
            nanoOptions={nanoOptions}
            cameraState={cameraState}
            canUndoCamera={cameraPast.length > 0}
            canRedoCamera={cameraFuture.length > 0}
            selectedResolution={selectedResolution}
            isRendering={isRendering}
            renderProgress={renderProgress}
            onTriggerRender={() => handleTriggerRender()}
            onSelectResolution={(r) => {
              playBryceSound('click', soundEnabled);
              setSelectedResolution(r);
            }}
            onToggleNanoOption={(key) => {
              playBryceSound('click', soundEnabled);
              setNanoOptions((prev) => {
                const nextVal = !prev[key];
                if (key === 'wireframe') setDisplayMode(nextVal ? 'wireframe' : 'textured');
                return { ...prev, [key]: nextVal };
              });
            }}
            onCameraUndo={() => {
              if (cameraPast.length === 0) return;
              playBryceSound('click', soundEnabled);
              const prevCam = cameraPast[cameraPast.length - 1];
              setCameraPast((p) => p.slice(0, -1));
              setCameraFuture((f) => [cameraState, ...f]);
              setCameraState(prevCam);
            }}
            onCameraRedo={() => {
              if (cameraFuture.length === 0) return;
              playBryceSound('click', soundEnabled);
              const nextCam = cameraFuture[0];
              setCameraFuture((f) => f.slice(1));
              setCameraPast((p) => [...p, cameraState]);
              setCameraState(nextCam);
            }}
            onCycleViewMode={handleCycleViewMode}
            onPanCamera={handlePanCamera}
            onOrbitCamera={handleOrbitCamera}
            onSelectFovPearl={handleSelectFovPearl}
            onHoverHint={setHoverHint}
          />
        )}

        {/* Central Unobstructed 3D Viewport */}
        <main className="flex-1 min-w-0 min-h-0 relative">
          <BryceViewport
            ref={viewportRef}
            objects={objects}
            scripts={scripts}
            sky={sky}
            cameraState={cameraState}
            selectedId={selectedId}
            displayMode={displayMode}
            showGrid={showGrid}
            coordSpace={coordSpace}
            nanoOptions={nanoOptions}
            isPlaying={isPlaying}
            timelineTime={timelineTime}
            studioApiRef={studioApiRef}
            onSelectObject={(id) => {
              setSelectedId(id);
              if (id) playBryceSound('click', soundEnabled);
            }}
            onCameraUserMove={(position, target) => {
              setCameraState((prev) => ({ ...prev, position, target }));
            }}
            onNanoPreviewFrame={setNanoFrameUrl}
            onScriptCompileStatus={handleScriptCompileStatus}
          />

          {/* Classic Bryce Progressive Render Scanline Bar */}
          {isRendering && (
            <div className="pointer-events-none absolute inset-0 z-20">
              <div
                className="w-full border-b-2 border-[#6ae6b4] bg-[#1a9467]/12 transition-all duration-100"
                style={{ height: `${renderProgress}%` }}
              />
              <div className="absolute top-3 left-1/2 -translate-x-1/2 bg-[#161c24]/90 border border-[#34c78e] px-4 py-1.5 rounded text-xs font-mono-tabular text-[#eef2f6]">
                Ray-Render {selectedResolution.width}×{selectedResolution.height} · {Math.round(renderProgress)}%
              </div>
            </div>
          )}

          {/* Render Completed Toast with instant preview & re-download */}
          {renderedImage && !isRendering && (
            <div className="absolute top-3 right-3 z-30 bryce-lab-window rounded-lg p-2.5 w-64 shadow-2xl">
              <div className="flex items-center justify-between mb-1.5">
                <span className="font-display font-semibold text-xs text-[#151b23]">
                  PNG Render bereit
                </span>
                <button
                  type="button"
                  onClick={() => setRenderedImage(null)}
                  className="bryce-btn p-0.5 rounded"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <img
                src={renderedImage.url}
                alt="Gerendertes Bryce-PNG"
                className="w-full h-28 object-cover rounded border border-[#5f6875] mb-2"
              />
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="font-mono-tabular text-[#2a3340]">{renderedImage.dims}</span>
                <a
                  href={renderedImage.url}
                  download={renderedImage.filename}
                  className="bryce-jade-pill px-2.5 py-1 rounded text-white font-semibold flex items-center gap-1"
                >
                  <Download className="w-3 h-3" /> PNG
                </a>
              </div>
            </div>
          )}

          {/* Zen Mode restore button */}
          {zenMode && (
            <button
              type="button"
              onClick={() => setZenMode(false)}
              className="absolute top-3 left-3 z-30 bryce-chrome px-3 py-1.5 rounded-md text-xs font-display font-semibold flex items-center gap-1.5 shadow-lg"
            >
              <Minimize2 className="w-3.5 h-3.5 text-[#0f6b48]" />
              Studio einblenden (H)
            </button>
          )}
        </main>

        {!zenMode && (
          <RightDisplayToolbar
            displayMode={displayMode}
            showGrid={showGrid}
            coordSpace={coordSpace}
            hasSelection={Boolean(selectedId)}
            onSetDisplayMode={(m) => {
              playBryceSound('click', soundEnabled);
              setDisplayMode(m);
            }}
            onToggleGrid={() => {
              playBryceSound('click', soundEnabled);
              setShowGrid((g) => !g);
            }}
            onToggleCoordSpace={() => {
              playBryceSound('click', soundEnabled);
              setCoordSpace((c) => (c === 'world' ? 'local' : 'world'));
            }}
            onFocusSelected={() => handleFocusObject()}
            onDeselectAll={() => setSelectedId(null)}
            onToggleZen={() => setZenMode((z) => !z)}
            onHoverHint={setHoverHint}
          />
        )}
      </div>

      {/* Bottom Timeline + Live AI Co-Pilot Cockpit */}
      {!zenMode && (
        <BottomTimelineAndAgent
          sceneName={sceneName}
          hoverHint={hoverHint}
          objects={objects}
          selectedId={selectedId}
          timelineTime={timelineTime}
          isPlaying={isPlaying}
          isLooping={isLooping}
          keyframeTimes={keyframes.map((k) => k.time)}
          liveStatus={liveAgent.status}
          liveError={liveAgent.error}
          micLevel={liveAgent.micLevel}
          visionEnabled={visionEnabled}
          lastTranscript={lastTranscript}
          agentBusy={agentBusy}
          actionLogs={actionLogs}
          scriptCount={scripts.length}
          onSelectObject={(id) => {
            playBryceSound('click', soundEnabled);
            setSelectedId(id);
          }}
          onSetTimelineTime={setTimelineTime}
          onTogglePlay={() => {
            playBryceSound('click', soundEnabled);
            setIsPlaying((p) => !p);
          }}
          onToggleLoop={() => setIsLooping((l) => !l)}
          onAddKeyframe={() => {
            playBryceSound('pearl', soundEnabled);
            const transforms: TimelineKeyframe['objectTransforms'] = {};
            for (const o of objects) {
              transforms[o.id] = { position: o.position, rotation: o.rotation, scale: o.scale };
            }
            const kf: TimelineKeyframe = {
              time: Number(timelineTime.toFixed(2)),
              camera: { ...cameraState },
              sunAzimuth: sky.sunAzimuth,
              sunAltitude: sky.sunAltitude,
              objectTransforms: transforms,
            };
            setKeyframes((prev) => [...prev.filter((k) => Math.abs(k.time - kf.time) > 0.1), kf]);
            pushLog('user', `Keyframe bei ${timelineTime.toFixed(2)}s gespeichert`);
          }}
          onToggleLiveVoice={liveAgent.toggle}
          onToggleVision={() => setVisionEnabled((v) => !v)}
          onOpenCodeLab={() => handleOpenLab('code')}
          onSubmitTextCommand={handleSubmitTextCommand}
        />
      )}

      {/* All 5 Fullscreen Interactive Bryce 7 Pro Modal Labs */}
      {activeLab === 'terrain' && activeTerrainObj && activeTerrainObj.terrain && (
        <TerrainLabModal
          terrainName={activeTerrainObj.name}
          initialTerrain={activeTerrainObj.terrain}
          onApply={(updatedTerrain) => {
            setObjects((prev) =>
              prev.map((o) =>
                o.id === activeTerrainObj.id
                  ? {
                      ...o,
                      kind: updatedTerrain.tilesX > 1 ? 'tiled_terrain' : 'terrain',
                      scale: updatedTerrain.tilesX > 1 ? [62, 1, 62] : o.scale,
                      terrain: updatedTerrain,
                    }
                  : o
              )
            );
            playBryceSound('pearl', soundEnabled);
            setActiveLab('none');
          }}
          onClose={() => setActiveLab('none')}
        />
      )}

      {activeLab === 'light' && activeLightObj && activeLightObj.light && (
        <LightLabModal
          lightName={activeLightObj.name}
          initialLight={activeLightObj.light}
          sceneObjects={objects}
          onApply={(updatedLight) => {
            setObjects((prev) =>
              prev.map((o) => (o.id === activeLightObj.id ? { ...o, light: updatedLight } : o))
            );
            playBryceSound('pearl', soundEnabled);
            setActiveLab('none');
          }}
          onClose={() => setActiveLab('none')}
        />
      )}

      {activeLab === 'material' && activeMaterialObj && (
        <MaterialLabModal
          objectName={activeMaterialObj.name}
          initialMaterial={activeMaterialObj.material}
          onApply={(updatedMat) => {
            setObjects((prev) =>
              prev.map((o) => (o.id === activeMaterialObj.id ? { ...o, material: updatedMat } : o))
            );
            playBryceSound('pearl', soundEnabled);
            setActiveLab('none');
          }}
          onClose={() => setActiveLab('none')}
        />
      )}

      {activeLab === 'sky' && (
        <SkyLabModal
          initialSky={sky}
          onApply={(updatedSky) => {
            setSky(updatedSky);
            playBryceSound('pearl', soundEnabled);
            setActiveLab('none');
          }}
          onClose={() => setActiveLab('none')}
        />
      )}

      {activeLab === 'code' && (
        <CodeLabModal
          scripts={scripts}
          memoryNotes={memoryNotes}
          workspaceSnapshotJson={JSON.stringify(buildWorkspaceSnapshot(true), null, 2)}
          onSaveScript={(draft) => {
            playBryceSound('pearl', soundEnabled);
            const res = upsertProceduralScript({ ...draft, createdBy: 'user' });
            liveAgent.sendContextSync(
              `Operator hat Skript „${res.name}“ [${res.scriptId}] v${res.version} im Code Lab ${
                res.ok ? 'erfolgreich ausgeführt' : `mit Fehler (${res.error}) gespeichert`
              }.`
            );
            return { ok: res.ok, error: res.error, scriptId: res.scriptId };
          }}
          onToggleScript={(id) => {
            playBryceSound('click', soundEnabled);
            setScripts((prev) => prev.map((s) => (s.id === id ? { ...s, enabled: !s.enabled } : s)));
          }}
          onDeleteScript={(id) => {
            playBryceSound('click', soundEnabled);
            setScripts((prev) => prev.filter((s) => s.id !== id));
          }}
          onAddMemoryNote={(content) => {
            playBryceSound('click', soundEnabled);
            recordMemory('user', 'note', content);
            liveAgent.sendContextSync(`Operator-Gedächtnisnotiz: ${content}`);
          }}
          onClose={() => setActiveLab('none')}
        />
      )}
    </div>
  );
}
