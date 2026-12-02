import React, { useEffect, useRef, useState } from 'react';
import { TerrainConfig } from '../../types/bryce';
import {
  TERRAIN_PRESETS,
  TREE_PRESETS,
  applyTerrainErosion,
  createTerrainFromPreset,
  generateHeightmap,
} from '../../data/presets';
import { Check, Droplets, Mountain, Paintbrush, RefreshCw, Trees, X } from 'lucide-react';

interface TerrainLabModalProps {
  terrainName: string;
  initialTerrain: TerrainConfig;
  onApply: (updated: TerrainConfig) => void;
  onClose: () => void;
}

type BrushMode = 'raise' | 'lower' | 'smooth' | 'plateau';

export const TerrainLabModal: React.FC<TerrainLabModalProps> = ({
  terrainName,
  initialTerrain,
  onApply,
  onClose,
}) => {
  const [draft, setDraft] = useState<TerrainConfig>(() => ({
    ...initialTerrain,
    heightmap: [...initialTerrain.heightmap],
    ecosystem: { ...initialTerrain.ecosystem },
  }));

  const [brushMode, setBrushMode] = useState<BrushMode>('raise');
  const [brushRadius, setBrushRadius] = useState(5);
  const [brushStrength, setBrushStrength] = useState(0.14);
  const paintingRef = useRef(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Render heightmap to 2D grayscale/hypsometric canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const res = draft.resolution;
    const img = ctx.createImageData(res, res);
    for (let i = 0; i < draft.heightmap.length; i++) {
      const v = Math.max(0, Math.min(1, draft.heightmap[i]));
      const idx = i * 4;
      // Classic Bryce glowing elevation ramp (deep navy -> emerald -> silver -> white peak)
      if (v < 0.25) {
        const t = v / 0.25;
        img.data[idx] = Math.round(14 + t * 24);
        img.data[idx + 1] = Math.round(28 + t * 88);
        img.data[idx + 2] = Math.round(48 + t * 72);
      } else if (v < 0.72) {
        const t = (v - 0.25) / 0.47;
        img.data[idx] = Math.round(38 + t * 145);
        img.data[idx + 1] = Math.round(116 + t * 92);
        img.data[idx + 2] = Math.round(120 + t * 80);
      } else {
        const t = (v - 0.72) / 0.28;
        img.data[idx] = Math.round(183 + t * 72);
        img.data[idx + 1] = Math.round(208 + t * 47);
        img.data[idx + 2] = Math.round(200 + t * 55);
      }
      img.data[idx + 3] = 255;
    }

    const tmp = document.createElement('canvas');
    tmp.width = res;
    tmp.height = res;
    tmp.getContext('2d')!.putImageData(img, 0, 0);

    ctx.imageSmoothingEnabled = true;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(tmp, 0, 0, canvas.width, canvas.height);

    // Draw tile grid overlay when using 25-tile (5x5) or 12-tile (4x3) terrain
    if (draft.tilesX > 1 || draft.tilesZ > 1) {
      ctx.strokeStyle = 'rgba(127, 240, 196, 0.55)';
      ctx.lineWidth = 1;
      for (let x = 1; x < draft.tilesX; x++) {
        const px = (x / draft.tilesX) * canvas.width;
        ctx.beginPath();
        ctx.moveTo(px, 0);
        ctx.lineTo(px, canvas.height);
        ctx.stroke();
      }
      for (let z = 1; z < draft.tilesZ; z++) {
        const py = (z / draft.tilesZ) * canvas.height;
        ctx.beginPath();
        ctx.moveTo(0, py);
        ctx.lineTo(canvas.width, py);
        ctx.stroke();
      }
    }
  }, [draft.heightmap, draft.resolution, draft.tilesX, draft.tilesZ]);

  const paintAt = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const gx = Math.floor(((e.clientX - rect.left) / rect.width) * draft.resolution);
    const gz = Math.floor(((e.clientY - rect.top) / rect.height) * draft.resolution);

    setDraft((prev) => {
      const nextMap = [...prev.heightmap];
      const res = prev.resolution;
      const r = brushRadius;
      const centerVal = nextMap[Math.max(0, Math.min(res - 1, gz)) * res + Math.max(0, Math.min(res - 1, gx))] ?? 0.5;

      for (let dz = -r; dz <= r; dz++) {
        for (let dx = -r; dx <= r; dx++) {
          const x = gx + dx;
          const z = gz + dz;
          if (x < 0 || x >= res || z < 0 || z >= res) continue;
          const d = Math.sqrt(dx * dx + dz * dz);
          if (d > r) continue;
          const falloff = Math.cos((d / r) * (Math.PI / 2));
          const idx = z * res + x;
          const cur = nextMap[idx];

          if (brushMode === 'raise') {
            nextMap[idx] = Math.min(1, cur + brushStrength * falloff);
          } else if (brushMode === 'lower') {
            nextMap[idx] = Math.max(0, cur - brushStrength * falloff);
          } else if (brushMode === 'plateau') {
            nextMap[idx] = cur + (centerVal - cur) * brushStrength * 1.4 * falloff;
          } else if (brushMode === 'smooth') {
            const avg =
              ((nextMap[idx - 1] ?? cur) +
                (nextMap[idx + 1] ?? cur) +
                (nextMap[idx - res] ?? cur) +
                (nextMap[idx + res] ?? cur) +
                cur) /
              5;
            nextMap[idx] = cur + (avg - cur) * Math.min(1, brushStrength * 3 * falloff);
          }
        }
      }
      return { ...prev, heightmap: nextMap };
    });
  };

  const regenerateFractal = (patch: Partial<TerrainConfig>) => {
    setDraft((prev) => {
      const merged = { ...prev, ...patch };
      return {
        ...merged,
        heightmap: generateHeightmap(
          merged.resolution,
          merged.seed,
          merged.fractalType,
          merged.roughness,
          merged.erosionPasses,
          merged.terraceSteps,
          merged.mixedBlend
        ),
      };
    });
  };

  const handleErodeStep = () => {
    setDraft((prev) => ({
      ...prev,
      erosionPasses: prev.erosionPasses + 2,
      heightmap: applyTerrainErosion(prev.heightmap, prev.resolution, 2),
    }));
  };

  const handleInvert = () => {
    setDraft((prev) => ({
      ...prev,
      heightmap: prev.heightmap.map((v) => 1 - v),
    }));
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div className="bryce-lab-window w-full max-w-[1040px] max-h-[90vh] rounded-xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-3 border-b border-[#727c89] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Mountain className="w-5 h-5 text-[#0e6b48]" />
            <h2 className="font-display font-bold text-base text-[#151a21]">
              Terrain Lab — {terrainName}
            </h2>
            <span className="text-xs text-[#455060]">
              {draft.tilesX}×{draft.tilesZ} {draft.tilesX * draft.tilesZ > 1 ? `(${draft.tilesX * draft.tilesZ} Kacheln)` : 'Einzel-Terrain'}
            </span>
          </div>
          <button type="button" onClick={onClose} className="bryce-btn p-1.5 rounded">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 3-Column Lab Body */}
        <div className="flex-1 grid grid-cols-1 md:grid-cols-3 gap-3 p-4 overflow-y-auto text-xs">
          {/* Left Column: 6 Terrain Presets & Fractal Generator */}
          <div className="bryce-lab-column rounded-lg p-3 space-y-3">
            <h3 className="font-display font-semibold text-xs text-[#192029] border-b border-[#8892a0] pb-1">
              6 Bryce Terrain-Presets
            </h3>
            <div className="space-y-1">
              {TERRAIN_PRESETS.map((tp) => (
                <button
                  key={tp.id}
                  type="button"
                  onClick={() => {
                    const next = createTerrainFromPreset(tp.id);
                    setDraft({ ...next, ecosystem: { ...draft.ecosystem } });
                  }}
                  className={`w-full text-left px-2.5 py-1.5 rounded flex items-center justify-between text-[11px] ${
                    draft.presetId === tp.id ? 'bryce-btn-active' : 'bryce-btn'
                  }`}
                >
                  <span className="truncate font-medium">{tp.name}</span>
                  <span className="text-[10px] opacity-80 ml-2 shrink-0">{tp.badge}</span>
                </button>
              ))}
            </div>

            <div className="pt-2 border-t border-[#8892a0] space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold">Fraktal-Typ</span>
                <select
                  value={draft.fractalType}
                  onChange={(e) =>
                    regenerateFractal({ fractalType: e.target.value as TerrainConfig['fractalType'] })
                  }
                  className="bg-white border border-[#7d8794] rounded px-2 py-0.5 text-[11px]"
                >
                  <option value="glacier">Gletscher-Grate</option>
                  <option value="ridged">Ridged Multifractal</option>
                  <option value="volcano">Vulkan-Caldera</option>
                  <option value="canyon">Canyon-Schlucht</option>
                  <option value="crystal">Hyperspace-Kristall</option>
                  <option value="fbm">Klassisches fBm</option>
                </select>
              </div>

              <label className="block space-y-1">
                <div className="flex justify-between">
                  <span>Gipfelhöhe</span>
                  <span className="font-mono-tabular">{draft.heightScale} m</span>
                </div>
                <input
                  type="range"
                  min={4}
                  max={30}
                  step={0.5}
                  value={draft.heightScale}
                  onChange={(e) => setDraft((p) => ({ ...p, heightScale: Number(e.target.value) }))}
                  className="bryce-slider w-full"
                />
              </label>

              <label className="block space-y-1">
                <div className="flex justify-between">
                  <span>Fraktal-Detail (Rauheit)</span>
                  <span className="font-mono-tabular">{Math.round(draft.roughness * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0.25}
                  max={0.75}
                  step={0.02}
                  value={draft.roughness}
                  onChange={(e) => regenerateFractal({ roughness: Number(e.target.value) })}
                  className="bryce-slider w-full"
                />
              </label>

              <label className="block space-y-1">
                <div className="flex justify-between">
                  <span>Real-World Mixed Blend</span>
                  <span className="font-mono-tabular">{Math.round(draft.mixedBlend * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={draft.mixedBlend}
                  onChange={(e) => regenerateFractal({ mixedBlend: Number(e.target.value) })}
                  className="bryce-slider w-full"
                />
              </label>

              <label className="block space-y-1">
                <div className="flex justify-between">
                  <span>Terrassenstufen</span>
                  <span className="font-mono-tabular">{draft.terraceSteps === 0 ? 'Aus' : draft.terraceSteps}</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={14}
                  step={1}
                  value={draft.terraceSteps}
                  onChange={(e) => regenerateFractal({ terraceSteps: Number(e.target.value) })}
                  className="bryce-slider w-full"
                />
              </label>

              <div className="grid grid-cols-3 gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={handleErodeStep}
                  className="bryce-btn py-1.5 px-2 rounded text-[11px] font-semibold flex items-center justify-center gap-1"
                >
                  <Droplets className="w-3.5 h-3.5 text-[#146e9c]" /> Erodieren
                </button>
                <button
                  type="button"
                  onClick={() => regenerateFractal({ seed: Math.floor(Math.random() * 9000) })}
                  className="bryce-btn py-1.5 px-2 rounded text-[11px] font-semibold flex items-center justify-center gap-1"
                >
                  <RefreshCw className="w-3.5 h-3.5 text-[#0f6b48]" /> Zufall
                </button>
                <button
                  type="button"
                  onClick={handleInvert}
                  className="bryce-btn py-1.5 px-2 rounded text-[11px] font-semibold"
                >
                  Invertieren
                </button>
              </div>
            </div>
          </div>

          {/* Middle Column: Interactive 2D Heightmap Brush Painter */}
          <div className="bryce-lab-column rounded-lg p-3 flex flex-col items-center gap-3">
            <div className="w-full flex items-center justify-between border-b border-[#8892a0] pb-1">
              <h3 className="font-display font-semibold text-xs flex items-center gap-1.5">
                <Paintbrush className="w-3.5 h-3.5 text-[#0e6b48]" /> Heightmap Pinsel-Editor
              </h3>
              <span className="text-[10px] font-mono-tabular text-[#3e4856]">
                {draft.resolution}×{draft.resolution} Grid
              </span>
            </div>

            <div className="bryce-recess p-1.5 rounded-lg">
              <canvas
                ref={canvasRef}
                width={260}
                height={260}
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  paintingRef.current = true;
                  paintAt(e);
                }}
                onPointerMove={(e) => {
                  if (paintingRef.current) paintAt(e);
                }}
                onPointerUp={() => {
                  paintingRef.current = false;
                }}
                className="w-[250px] h-[250px] rounded cursor-crosshair touch-none"
              />
            </div>

            <div className="grid grid-cols-4 gap-1 w-full">
              {(
                [
                  { id: 'raise', label: 'Heben' },
                  { id: 'lower', label: 'Senken' },
                  { id: 'smooth', label: 'Glätten' },
                  { id: 'plateau', label: 'Plateau' },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setBrushMode(m.id)}
                  className={`py-1 rounded text-[11px] font-semibold ${
                    brushMode === m.id ? 'bryce-btn-active' : 'bryce-btn'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <div className="w-full space-y-2">
              <label className="block space-y-1">
                <div className="flex justify-between">
                  <span>Pinselgröße</span>
                  <span className="font-mono-tabular">{brushRadius} px</span>
                </div>
                <input
                  type="range"
                  min={2}
                  max={14}
                  value={brushRadius}
                  onChange={(e) => setBrushRadius(Number(e.target.value))}
                  className="bryce-slider w-full"
                />
              </label>
              <label className="block space-y-1">
                <div className="flex justify-between">
                  <span>Pinselstärke</span>
                  <span className="font-mono-tabular">{Math.round(brushStrength * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0.04}
                  max={0.35}
                  step={0.02}
                  value={brushStrength}
                  onChange={(e) => setBrushStrength(Number(e.target.value))}
                  className="bryce-slider w-full"
                />
              </label>
            </div>
          </div>

          {/* Right Column: Ecosystem Seeding (6 Tree Presets OBP + Rocks) */}
          <div className="bryce-lab-column rounded-lg p-3 space-y-3">
            <div className="flex items-center justify-between border-b border-[#8892a0] pb-1">
              <h3 className="font-display font-semibold text-xs flex items-center gap-1.5">
                <Trees className="w-3.5 h-3.5 text-[#0e6b48]" /> Ökosystem-Seeding (OBP)
              </h3>
              <label className="flex items-center gap-1.5 cursor-pointer font-semibold text-[11px]">
                <input
                  type="checkbox"
                  checked={draft.ecosystem.enabled}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      ecosystem: { ...p.ecosystem, enabled: e.target.checked },
                    }))
                  }
                  className="accent-[#1a9467]"
                />
                Aktiv
              </label>
            </div>

            <div className="space-y-1">
              <span className="text-[11px] font-semibold text-[#3a4554]">6 Baum-Presets (OBP)</span>
              {TREE_PRESETS.map((tree) => (
                <button
                  key={tree.presetId}
                  type="button"
                  onClick={() =>
                    setDraft((p) => ({
                      ...p,
                      ecosystem: { ...p.ecosystem, enabled: true, treePresetId: tree.presetId },
                    }))
                  }
                  className={`w-full text-left px-2.5 py-1.5 rounded flex items-center justify-between text-[11px] ${
                    draft.ecosystem.treePresetId === tree.presetId ? 'bryce-btn-active' : 'bryce-btn'
                  }`}
                >
                  <span>{tree.name}</span>
                  <span
                    className="w-3 h-3 rounded-full border border-black/30 shrink-0"
                    style={{ backgroundColor: tree.foliageColor }}
                  />
                </button>
              ))}
            </div>

            <div className="space-y-2 pt-2 border-t border-[#8892a0]">
              <label className="block space-y-1">
                <div className="flex justify-between">
                  <span>Baumdichte (Instanced)</span>
                  <span className="font-mono-tabular">{draft.ecosystem.treeCount}</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={120}
                  value={draft.ecosystem.treeCount}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      ecosystem: { ...p.ecosystem, enabled: true, treeCount: Number(e.target.value) },
                    }))
                  }
                  className="bryce-slider w-full"
                />
              </label>

              <label className="block space-y-1">
                <div className="flex justify-between">
                  <span>Felsendichte</span>
                  <span className="font-mono-tabular">{draft.ecosystem.rockCount}</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={80}
                  value={draft.ecosystem.rockCount}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      ecosystem: { ...p.ecosystem, enabled: true, rockCount: Number(e.target.value) },
                    }))
                  }
                  className="bryce-slider w-full"
                />
              </label>

              <label className="block space-y-1">
                <div className="flex justify-between">
                  <span>Baumgrenze (Min – Max)</span>
                  <span className="font-mono-tabular">
                    {Math.round(draft.ecosystem.minHeight * 100)}% – {Math.round(draft.ecosystem.maxHeight * 100)}%
                  </span>
                </div>
                <div className="flex gap-2">
                  <input
                    type="range"
                    min={0.05}
                    max={0.55}
                    step={0.02}
                    value={draft.ecosystem.minHeight}
                    onChange={(e) =>
                      setDraft((p) => ({
                        ...p,
                        ecosystem: { ...p.ecosystem, minHeight: Number(e.target.value) },
                      }))
                    }
                    className="bryce-slider w-1/2"
                  />
                  <input
                    type="range"
                    min={0.3}
                    max={0.95}
                    step={0.02}
                    value={draft.ecosystem.maxHeight}
                    onChange={(e) =>
                      setDraft((p) => ({
                        ...p,
                        ecosystem: { ...p.ecosystem, maxHeight: Number(e.target.value) },
                      }))
                    }
                    className="bryce-slider w-1/2"
                  />
                </div>
              </label>
            </div>
          </div>
        </div>

        {/* Footer Confirm / Cancel */}
        <div className="px-5 py-2.5 border-t border-[#727c89] flex items-center justify-between">
          <span className="text-[11px] text-[#3a4452]">
            Male direkt im Höhenfeld oder wähle ein Kachel-Preset — Änderungen werden beim Übernehmen live in 3D gerendert.
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="bryce-btn px-4 py-1.5 rounded font-semibold text-xs flex items-center gap-1"
            >
              <X className="w-4 h-4" /> Abbrechen
            </button>
            <button
              type="button"
              onClick={() => onApply(draft)}
              className="bryce-jade-pill px-5 py-1.5 rounded font-semibold text-xs text-white flex items-center gap-1"
            >
              <Check className="w-4 h-4" /> Übernehmen
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
