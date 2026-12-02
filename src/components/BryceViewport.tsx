import React, { useEffect, useImperativeHandle, useRef, forwardRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  CameraState,
  CoordinateSpace,
  DisplayMode,
  NanoPreviewOptions,
  ProceduralScript,
  SceneObject,
  SkyAtmosphereConfig,
} from '../types/bryce';
import {
  computeSunDirection,
  createBryceSkyDome,
  updateBryceSkyDome,
} from '../engine/proceduralTextures';
import { buildSceneObject3D } from '../engine/proceduralGeometry';
import {
  CompiledScriptRuntime,
  ScriptStudioApi,
  compileProceduralScript,
  disposeObject3DDeep,
} from '../engine/scriptSandbox';

export interface BryceViewportHandle {
  renderHighResPng: (width: number, height: number) => Promise<string>;
  captureLiveSnapshotJpeg: () => string | null;
  verifyScript: (script: ProceduralScript) => {
    ok: boolean;
    error: string | null;
    logs: string[];
    childCount: number;
  };
}

interface BryceViewportProps {
  objects: SceneObject[];
  scripts: ProceduralScript[];
  sky: SkyAtmosphereConfig;
  cameraState: CameraState;
  selectedId: string | null;
  displayMode: DisplayMode;
  showGrid: boolean;
  coordSpace: CoordinateSpace;
  nanoOptions: NanoPreviewOptions;
  isPlaying: boolean;
  timelineTime: number;
  studioApiRef: React.MutableRefObject<ScriptStudioApi>;
  onSelectObject: (id: string | null) => void;
  onCameraUserMove: (pos: [number, number, number], target: [number, number, number]) => void;
  onNanoPreviewFrame: (dataUrl: string) => void;
  onScriptCompileStatus: (updates: Record<string, { error: string | null; logs: string[] }>) => void;
}

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export const BryceViewport = forwardRef<BryceViewportHandle, BryceViewportProps>(function BryceViewport(
  {
    objects,
    scripts,
    sky,
    cameraState,
    selectedId,
    displayMode,
    showGrid,
    coordSpace,
    nanoOptions,
    isPlaying,
    timelineTime,
    studioApiRef,
    onSelectObject,
    onCameraUserMove,
    onNanoPreviewFrame,
    onScriptCompileStatus,
  },
  ref
) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [contextLost, setContextLost] = useState(false);

  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const skyDomeRef = useRef<THREE.Mesh | null>(null);
  const objectsGroupRef = useRef<THREE.Group | null>(null);
  const scriptsGroupRef = useRef<THREE.Group | null>(null);
  const compiledRuntimesRef = useRef<CompiledScriptRuntime[]>([]);
  const lightsGroupRef = useRef<THREE.Group | null>(null);
  const gridHelperRef = useRef<THREE.GridHelper | null>(null);
  const selectionBoxRef = useRef<THREE.BoxHelper | null>(null);
  const axesHelperRef = useRef<THREE.AxesHelper | null>(null);
  const isSoftwareGlRef = useRef<boolean>(false);
  const waterTimeUniformRef = useRef<{ value: number }>({ value: 0 });

  // Target camera state for smooth exponential damping
  const camTargetPosRef = useRef(new THREE.Vector3(...cameraState.position));
  const camTargetLookRef = useRef(new THREE.Vector3(...cameraState.target));
  const camTargetFovRef = useRef(cameraState.fov);
  const isAnimatingCamRef = useRef(false);
  const userDraggingRef = useRef(false);

  // Refs for latest callbacks and props inside animation loop
  const onSelectRef = useRef(onSelectObject);
  const onCameraUserMoveRef = useRef(onCameraUserMove);
  const onNanoPreviewFrameRef = useRef(onNanoPreviewFrame);
  const onScriptCompileStatusRef = useRef(onScriptCompileStatus);
  const skyRef = useRef(sky);
  const isPlayingRef = useRef(isPlaying);
  const timelineTimeRef = useRef(timelineTime);
  const nanoOptionsRef = useRef(nanoOptions);
  const displayModeRef = useRef(displayMode);

  onSelectRef.current = onSelectObject;
  onCameraUserMoveRef.current = onCameraUserMove;
  onNanoPreviewFrameRef.current = onNanoPreviewFrame;
  onScriptCompileStatusRef.current = onScriptCompileStatus;
  skyRef.current = sky;
  isPlayingRef.current = isPlaying;
  timelineTimeRef.current = timelineTime;
  nanoOptionsRef.current = nanoOptions;
  displayModeRef.current = displayMode;

  // Imperative methods for HD PNG export, Live Vision snapshot & immediate script verification
  useImperativeHandle(ref, () => ({
    renderHighResPng: async (width: number, height: number): Promise<string> => {
      const renderer = rendererRef.current;
      const scene = sceneRef.current;
      const camera = cameraRef.current;
      if (!renderer || !scene || !camera) {
        throw new Error('3D-Renderer ist noch nicht bereit.');
      }

      const prevSize = new THREE.Vector2();
      renderer.getSize(prevSize);
      const prevPixelRatio = renderer.getPixelRatio();
      const prevAspect = camera.aspect;

      // Hide helper gizmos during final render
      const gridWasVisible = gridHelperRef.current?.visible ?? false;
      const boxWasVisible = selectionBoxRef.current?.visible ?? false;
      const axesWasVisible = axesHelperRef.current?.visible ?? false;
      if (gridHelperRef.current) gridHelperRef.current.visible = false;
      if (selectionBoxRef.current) selectionBoxRef.current.visible = false;
      if (axesHelperRef.current) axesHelperRef.current.visible = false;

      try {
        camera.aspect = width / height;
        camera.updateProjectionMatrix();
        renderer.setPixelRatio(1);
        renderer.setSize(width, height, false);
        renderer.render(scene, camera);
        const dataUrl = renderer.domElement.toDataURL('image/png');
        return dataUrl;
      } finally {
        camera.aspect = prevAspect;
        camera.updateProjectionMatrix();
        renderer.setPixelRatio(prevPixelRatio);
        renderer.setSize(prevSize.x, prevSize.y, false);
        if (gridHelperRef.current) gridHelperRef.current.visible = gridWasVisible;
        if (selectionBoxRef.current) selectionBoxRef.current.visible = boxWasVisible;
        if (axesHelperRef.current) axesHelperRef.current.visible = axesWasVisible;
        renderer.render(scene, camera);
      }
    },
    captureLiveSnapshotJpeg: () => {
      const renderer = rendererRef.current;
      const scene = sceneRef.current;
      const camera = cameraRef.current;
      if (!renderer || !scene || !camera) return null;
      renderer.render(scene, camera);
      const small = document.createElement('canvas');
      small.width = 512;
      small.height = 320;
      const ctx = small.getContext('2d');
      if (!ctx) return null;
      ctx.drawImage(renderer.domElement, 0, 0, small.width, small.height);
      const dataUrl = small.toDataURL('image/jpeg', 0.72);
      return dataUrl.split(',')[1] ?? null;
    },
    verifyScript: (script: ProceduralScript) => {
      const scene = sceneRef.current;
      const camera = cameraRef.current;
      const renderer = rendererRef.current;
      if (!scene || !camera || !renderer) {
        return { ok: true, error: null, logs: [], childCount: 0 };
      }
      const noopStudio: ScriptStudioApi = {
        getState: () => studioApiRef.current.getState(),
        setSkyPreset: () => {},
        updateSky: () => {},
        setCamera: () => {},
        setDisplayMode: () => {},
        openLab: () => {},
        setZenMode: () => {},
        setShowGrid: () => {},
        triggerRender: () => {},
        remember: () => {},
      };
      const testRt = compileProceduralScript(script, {
        scene,
        camera,
        displayMode: displayModeRef.current,
        isSoftwareGl: isSoftwareGlRef.current,
        maxAnisotropy: renderer.capabilities.getMaxAnisotropy(),
        studio: noopStudio,
      });
      const childCount = testRt.group.children.length;
      disposeObject3DDeep(testRt.group);
      return {
        ok: !testRt.error,
        error: testRt.error,
        logs: testRt.logs,
        childCount,
      };
    },
  }));

  // 1. Mount WebGLRenderer once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();
    isSoftwareGlRef.current = isSoftwareGl;

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(skyRef.current.fogColor, 0.0045);
    sceneRef.current = scene;

    const width = container.clientWidth || 1000;
    const height = container.clientHeight || 650;
    const camera = new THREE.PerspectiveCamera(cameraState.fov, width / height, 0.2, 900);
    camera.position.set(...cameraState.position);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    rendererRef.current = renderer;

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    // Mandatory studio environment map for reflective chrome/gold/crystal
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // SkyDome
    const skyDome = createBryceSkyDome(skyRef.current);
    scene.add(skyDome);
    skyDomeRef.current = skyDome;

    // Scene groups
    const objectsGroup = new THREE.Group();
    scene.add(objectsGroup);
    objectsGroupRef.current = objectsGroup;

    const scriptsGroup = new THREE.Group();
    scriptsGroup.name = 'bryce_procedural_scripts_root';
    scene.add(scriptsGroup);
    scriptsGroupRef.current = scriptsGroup;

    const lightsGroup = new THREE.Group();
    scene.add(lightsGroup);
    lightsGroupRef.current = lightsGroup;

    // Ground grid (classic Bryce reference grid)
    const grid = new THREE.GridHelper(160, 40, 0x34c78e, 0x4d5969);
    grid.position.y = 0.04;
    const gridMat = grid.material as THREE.Material;
    gridMat.transparent = true;
    gridMat.opacity = 0.32;
    scene.add(grid);
    gridHelperRef.current = grid;

    // Axes helper for selected object
    const axes = new THREE.AxesHelper(4.5);
    axes.visible = false;
    scene.add(axes);
    axesHelperRef.current = axes;

    // OrbitControls
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(...cameraState.target);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.075;
    controls.maxDistance = 180;
    controls.minDistance = 3;
    controls.maxPolarAngle = Math.PI * 0.495;
    controls.update();
    controlsRef.current = controls;

    controls.addEventListener('start', () => {
      userDraggingRef.current = true;
      isAnimatingCamRef.current = false;
    });
    controls.addEventListener('end', () => {
      userDraggingRef.current = false;
      onCameraUserMoveRef.current(
        [
          Number(camera.position.x.toFixed(2)),
          Number(camera.position.y.toFixed(2)),
          Number(camera.position.z.toFixed(2)),
        ],
        [
          Number(controls.target.x.toFixed(2)),
          Number(controls.target.y.toFixed(2)),
          Number(controls.target.z.toFixed(2)),
        ]
      );
    });

    // Click Raycasting for 3D selection
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let pointerDownPos = { x: 0, y: 0 };

    const handlePointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };
    const handlePointerUp = (e: PointerEvent) => {
      const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      if (dist > 6) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(objectsGroup.children, true);
      const hitObj = hits.find((h) => h.object.userData?.objectId);
      if (hitObj) {
        onSelectRef.current(String(hitObj.object.userData.objectId));
      }
    };

    renderer.domElement.addEventListener('pointerdown', handlePointerDown);
    renderer.domElement.addEventListener('pointerup', handlePointerUp);

    // WebGL context loss safety
    const onLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const onRestored = () => {
      setContextLost(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', onLost);
    renderer.domElement.addEventListener('webglcontextrestored', onRestored);

    // ResizeObserver
    const resizeObserver = new ResizeObserver(() => {
      if (!container) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w > 0 && h > 0) {
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      }
    });
    resizeObserver.observe(container);

    // Offscreen tiny canvas for Nano-Preview
    const nanoCanvas = document.createElement('canvas');
    nanoCanvas.width = 160;
    nanoCanvas.height = 104;
    const nanoCtx = nanoCanvas.getContext('2d');

    const clock = new THREE.Clock();
    let frameId = 0;
    let nanoTimer = 0;
    let disposed = false;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 85);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 6);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 6);
    };

    const tick = () => {
      if (disposed) return;
      const delta = Math.min(0.1, clock.getDelta());
      const elapsed = clock.getElapsedTime();

      const animTime = isPlayingRef.current ? timelineTimeRef.current * 2.0 + elapsed * 0.4 : elapsed;
      waterTimeUniformRef.current.value = animTime;

      if (skyDomeRef.current) {
        updateBryceSkyDome(skyDomeRef.current, skyRef.current, animTime);
      }

      // Run per-frame procedural script animation callbacks safely
      for (const rt of compiledRuntimesRef.current) {
        if (rt.updateCallbacks.length === 0) continue;
        for (let i = rt.updateCallbacks.length - 1; i >= 0; i--) {
          try {
            rt.updateCallbacks[i](animTime, delta);
          } catch (err) {
            const msg = err instanceof Error ? err.message : String(err);
            rt.updateCallbacks.splice(i, 1);
            onScriptCompileStatusRef.current({
              [rt.id]: { error: `Laufzeitfehler in onUpdate: ${msg}`, logs: rt.logs },
            });
          }
        }
      }

      // Smooth exponential camera damping when controlled by Bryce Trackball / Pearls / Agent
      if (isAnimatingCamRef.current && !userDraggingRef.current) {
        const lambda = 7.5;
        camera.position.x = THREE.MathUtils.damp(camera.position.x, camTargetPosRef.current.x, lambda, delta);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, camTargetPosRef.current.y, lambda, delta);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, camTargetPosRef.current.z, lambda, delta);

        controls.target.x = THREE.MathUtils.damp(controls.target.x, camTargetLookRef.current.x, lambda, delta);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, camTargetLookRef.current.y, lambda, delta);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, camTargetLookRef.current.z, lambda, delta);

        if (Math.abs(camera.fov - camTargetFovRef.current) > 0.05) {
          camera.fov = THREE.MathUtils.damp(camera.fov, camTargetFovRef.current, lambda, delta);
          camera.updateProjectionMatrix();
        }

        const posErr = camera.position.distanceTo(camTargetPosRef.current);
        const lookErr = controls.target.distanceTo(camTargetLookRef.current);
        if (posErr < 0.04 && lookErr < 0.04 && Math.abs(camera.fov - camTargetFovRef.current) < 0.08) {
          camera.position.copy(camTargetPosRef.current);
          controls.target.copy(camTargetLookRef.current);
          camera.fov = camTargetFovRef.current;
          camera.updateProjectionMatrix();
          isAnimatingCamRef.current = false;
        }
      }

      controls.update();

      if (selectionBoxRef.current && selectionBoxRef.current.visible) {
        selectionBoxRef.current.update();
      }

      renderer.render(scene, camera);

      // Update Nano-Preview at ~2.5 FPS without impacting viewport performance
      nanoTimer += delta;
      if (nanoTimer > 0.42 && nanoCtx) {
        nanoTimer = 0;
        try {
          if (nanoOptionsRef.current.skyOnly && objectsGroupRef.current && scriptsGroupRef.current) {
            objectsGroupRef.current.visible = false;
            scriptsGroupRef.current.visible = false;
            renderer.render(scene, camera);
            nanoCtx.drawImage(renderer.domElement, 0, 0, nanoCanvas.width, nanoCanvas.height);
            objectsGroupRef.current.visible = true;
            scriptsGroupRef.current.visible = true;
            renderer.render(scene, camera);
          } else {
            nanoCtx.drawImage(renderer.domElement, 0, 0, nanoCanvas.width, nanoCanvas.height);
          }
          onNanoPreviewFrameRef.current(nanoCanvas.toDataURL('image/jpeg', 0.68));
        } catch {
          // ignore transient capture errors
        }
      }

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      renderer.domElement.removeEventListener('pointerup', handlePointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', onLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onRestored);
      for (const rt of compiledRuntimesRef.current) {
        disposeObject3DDeep(rt.group);
      }
      compiledRuntimesRef.current = [];
      controls.dispose();
      renderer.dispose();
    };
  }, []);

  // 2. Sync external cameraState updates smoothly
  useEffect(() => {
    camTargetPosRef.current.set(...cameraState.position);
    camTargetLookRef.current.set(...cameraState.target);
    camTargetFovRef.current = cameraState.fov;
    isAnimatingCamRef.current = true;
  }, [cameraState]);

  // 3. Sync Sky & Fog atmosphere
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    if (nanoOptions.fog && sky.fogDensity > 0) {
      const density = (sky.fogDensity / 100) * 0.014;
      scene.fog = new THREE.FogExp2(sky.fogColor, density);
    } else {
      scene.fog = null;
    }
    if (skyDomeRef.current) {
      updateBryceSkyDome(skyDomeRef.current, sky, waterTimeUniformRef.current.value);
    }
  }, [sky, nanoOptions.fog]);

  // 4. Sync Grid visibility
  useEffect(() => {
    if (gridHelperRef.current) {
      gridHelperRef.current.visible = showGrid;
    }
  }, [showGrid]);

  // 5. Rebuild scene objects & lights when objects/displayMode/sky change
  useEffect(() => {
    const scene = sceneRef.current;
    const objectsGroup = objectsGroupRef.current;
    const lightsGroup = lightsGroupRef.current;
    const renderer = rendererRef.current;
    if (!scene || !objectsGroup || !lightsGroup || !renderer) return;

    const isSoftwareGl = isSoftwareGlRef.current;
    const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();

    // Dispose old meshes cleanly
    while (objectsGroup.children.length > 0) {
      const child = objectsGroup.children.pop()!;
      child.traverse((node) => {
        if ((node as THREE.Mesh).isMesh) {
          const m = node as THREE.Mesh;
          m.geometry?.dispose();
          if (Array.isArray(m.material)) m.material.forEach((mm) => mm.dispose());
          else m.material?.dispose();
        }
      });
    }

    while (lightsGroup.children.length > 0) {
      lightsGroup.remove(lightsGroup.children[0]);
    }

    // Remove previous selection box
    if (selectionBoxRef.current) {
      scene.remove(selectionBoxRef.current);
      selectionBoxRef.current.dispose();
      selectionBoxRef.current = null;
    }

    // Warm/cool hemisphere atmospheric fill tied to Sky & Fog
    const hemi = new THREE.HemisphereLight(
      new THREE.Color(sky.horizonColor),
      new THREE.Color(sky.groundColor),
      nanoOptions.lighting ? 0.68 : 1.1
    );
    lightsGroup.add(hemi);

    let shadowCasters = 0;
    let hasDistantLight = false;

    for (const obj of objects) {
      const built = buildSceneObject3D(obj, displayMode, isSoftwareGl, maxAnisotropy, waterTimeUniformRef.current);
      objectsGroup.add(built);

      if (obj.kind === 'light' && obj.visible && obj.light && nanoOptions.lighting) {
        const lc = obj.light;
        const intensity = ((lc.diffuse + lc.specular * 0.4) / 100) * 2.2;
        const lightColor = new THREE.Color(lc.color);

        if (lc.lightType === 'distant' || lc.lightType === 'parallel') {
          hasDistantLight = true;
          const dir = new THREE.DirectionalLight(lightColor, intensity);
          const sunVec = computeSunDirection(lc.azimuth, lc.altitude).multiplyScalar(65);
          dir.position.copy(sunVec);
          if (!isSoftwareGl && lc.castShadows && shadowCasters < 3) {
            dir.castShadow = true;
            dir.shadow.mapSize.set(2048, 2048);
            dir.shadow.camera.left = -45;
            dir.shadow.camera.right = 45;
            dir.shadow.camera.top = 45;
            dir.shadow.camera.bottom = -45;
            dir.shadow.camera.near = 1;
            dir.shadow.camera.far = 160;
            dir.shadow.bias = -0.0005;
            dir.shadow.normalBias = 0.03;
            dir.shadow.radius = 1 + (lc.shadowSoftness / 100) * 5;
            shadowCasters++;
          }
          lightsGroup.add(dir);
        } else if (lc.lightType === 'spotlight') {
          const spot = new THREE.SpotLight(
            lightColor,
            intensity * 18,
            lc.falloff === 'none' ? 0 : lc.falloffRange * 2,
            Math.PI / 4,
            lc.edgeSoftness / 100,
            lc.falloff === 'squared' ? 2 : lc.falloff === 'linear' ? 1 : 0
          );
          spot.position.set(...obj.position);
          if (!isSoftwareGl && lc.castShadows && shadowCasters < 3) {
            spot.castShadow = true;
            shadowCasters++;
          }
          lightsGroup.add(spot);
        } else if (lc.lightType === 'dome') {
          const domeHemi = new THREE.HemisphereLight(
            lightColor,
            new THREE.Color(lc.gradientColorEnd),
            intensity * 0.8
          );
          lightsGroup.add(domeHemi);
        } else if (lc.lightType === 'fill3d') {
          const amb = new THREE.AmbientLight(lightColor, (lc.fillDistribution / 100) * 0.55);
          lightsGroup.add(amb);
        } else {
          // Cluster / Radial PointLight
          const pt = new THREE.PointLight(
            lightColor,
            intensity * 14,
            lc.falloff === 'none' ? 0 : lc.falloffRange * 2,
            lc.falloff === 'squared' ? 2 : 1
          );
          pt.position.set(...obj.position);
          lightsGroup.add(pt);
        }

        if (lc.trueAmbience) {
          const giFill = new THREE.AmbientLight(
            new THREE.Color(sky.horizonColor),
            (lc.trueAmbienceIntensity / 100) * 0.32
          );
          lightsGroup.add(giFill);
        }
      }
    }

    // Ensure sky sun always casts clean key illumination even if user deleted all lights
    if (!hasDistantLight && nanoOptions.lighting) {
      const sunKey = new THREE.DirectionalLight(new THREE.Color(sky.sunColor), 1.65);
      sunKey.position.copy(computeSunDirection(sky.sunAzimuth, sky.sunAltitude).multiplyScalar(65));
      if (!isSoftwareGl) {
        sunKey.castShadow = true;
        sunKey.shadow.mapSize.set(1024, 1024);
      }
      lightsGroup.add(sunKey);
    }

    // Highlight selected object with Bryce emerald selection cage & axes
    const selectedObj3D = selectedId ? objectsGroup.children.find((c) => c.name === selectedId) : null;
    if (selectedObj3D) {
      const selectedMeta = objects.find((o) => o.id === selectedId);
      if (selectedMeta && selectedMeta.kind !== 'water_plane' && selectedMeta.kind !== 'cloud_plane') {
        const boxHelper = new THREE.BoxHelper(selectedObj3D, 0x34c78e);
        scene.add(boxHelper);
        selectionBoxRef.current = boxHelper;
      }
      if (axesHelperRef.current) {
        axesHelperRef.current.visible = true;
        axesHelperRef.current.position.copy(selectedObj3D.position);
        if (coordSpace === 'local') {
          axesHelperRef.current.rotation.copy(selectedObj3D.rotation);
        } else {
          axesHelperRef.current.rotation.set(0, 0, 0);
        }
      }
    } else if (axesHelperRef.current) {
      axesHelperRef.current.visible = false;
    }
  }, [objects, displayMode, selectedId, coordSpace, sky, nanoOptions.lighting]);

  // 6. Compile & hot-reload procedural 3D scripts inside the virtual sandbox group
  const scriptCodeKey = scripts
    .map((s) => `${s.id}:${s.version}:${s.enabled ? 1 : 0}:${s.code.length}`)
    .join('|');

  useEffect(() => {
    const scene = sceneRef.current;
    const camera = cameraRef.current;
    const renderer = rendererRef.current;
    const scriptsGroup = scriptsGroupRef.current;
    if (!scene || !camera || !renderer || !scriptsGroup) return;

    // Dispose all previous compiled script runtimes cleanly
    for (const rt of compiledRuntimesRef.current) {
      disposeObject3DDeep(rt.group);
    }
    compiledRuntimesRef.current = [];
    while (scriptsGroup.children.length > 0) {
      scriptsGroup.remove(scriptsGroup.children[0]);
    }

    const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();
    const isSoftwareGl = isSoftwareGlRef.current;
    const statusUpdates: Record<string, { error: string | null; logs: string[] }> = {};
    let hasStatusDelta = false;

    for (const script of scripts) {
      if (!script.enabled) continue;
      const runtime = compileProceduralScript(script, {
        scene,
        camera,
        displayMode,
        isSoftwareGl,
        maxAnisotropy,
        studio: studioApiRef.current,
      });
      compiledRuntimesRef.current.push(runtime);
      scriptsGroup.add(runtime.group);

      const prevLogsJoined = (script.consoleOutput ?? []).join('\n');
      const nextLogsJoined = runtime.logs.join('\n');
      if (script.lastError !== runtime.error || prevLogsJoined !== nextLogsJoined) {
        statusUpdates[script.id] = { error: runtime.error, logs: runtime.logs };
        hasStatusDelta = true;
      }
    }

    if (hasStatusDelta) {
      onScriptCompileStatusRef.current(statusUpdates);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scriptCodeKey, displayMode]);

  return (
    <div className="relative w-full h-full bg-[#10151C] overflow-hidden">
      <div ref={mountRef} className="w-full h-full cursor-grab active:cursor-grabbing" />
      {contextLost && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#10151C]/95 text-[#EEF2F6] p-6">
          <div className="bryce-lab-window rounded-lg p-5 max-w-sm text-center">
            <p className="font-display font-semibold text-base mb-1">WebGL-Kontext unterbrochen</p>
            <p className="text-xs text-[#2b333e]">
              Der 3D-Viewport wird automatisch wiederhergestellt, sobald die GPU verfügbar ist.
            </p>
          </div>
        </div>
      )}
    </div>
  );
});
