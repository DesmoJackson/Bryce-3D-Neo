import React, { useEffect, useRef, useState } from 'react';
import { MaterialConfig, TexturePattern } from '../../types/bryce';
import { MATERIAL_PRESETS } from '../../data/presets';
import { Check, Palette, X } from 'lucide-react';

interface MaterialLabModalProps {
  objectName: string;
  initialMaterial: MaterialConfig;
  onApply: (updated: MaterialConfig) => void;
  onClose: () => void;
}

export const MaterialLabModal: React.FC<MaterialLabModalProps> = ({
  objectName,
  initialMaterial,
  onApply,
  onClose,
}) => {
  const [draft, setDraft] = useState<MaterialConfig>({ ...initialMaterial });
  const sphereCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const patch = (p: Partial<MaterialConfig>) => setDraft((prev) => ({ ...prev, ...p }));

  // Live procedural shaded material sphere preview
  useEffect(() => {
    const canvas = sphereCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const cx = w / 2;
    const cy = h / 2;
    const r = Math.min(w, h) * 0.4;

    // Checker studio backdrop (shows glass transmission)
    ctx.fillStyle = '#18202a';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#242f3d';
    for (let y = 0; y < h; y += 16) {
      for (let x = 0; x < w; x += 16) {
        if (((x + y) / 16) % 2 === 0) ctx.fillRect(x, y, 16, 16);
      }
    }

    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.clip();

    const grad = ctx.createRadialGradient(cx - r * 0.35, cy - r * 0.35, r * 0.08, cx, cy, r * 1.15);
    grad.addColorStop(0, draft.metalness > 0.6 ? '#ffffff' : draft.color);
    grad.addColorStop(0.55, draft.color);
    grad.addColorStop(1, draft.secondaryColor);
    ctx.globalAlpha = Math.max(0.28, 1 - draft.transmission * 0.65);
    ctx.fillStyle = grad;
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    ctx.globalAlpha = 1;

    // Iridescence rainbow rim
    if (draft.iridescence > 0.1) {
      const iri = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
      iri.addColorStop(0, `rgba(98, 240, 224, ${draft.iridescence * 0.42})`);
      iri.addColorStop(0.5, `rgba(145, 86, 255, ${draft.iridescence * 0.38})`);
      iri.addColorStop(1, `rgba(255, 198, 92, ${draft.iridescence * 0.35})`);
      ctx.fillStyle = iri;
      ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    }

    // Specular highlight
    const specAlpha = Math.max(0.15, (1 - draft.roughness) * 0.95);
    const specGrad = ctx.createRadialGradient(
      cx - r * 0.34,
      cy - r * 0.36,
      2,
      cx - r * 0.34,
      cy - r * 0.36,
      r * (0.25 + draft.roughness * 0.45)
    );
    specGrad.addColorStop(0, `rgba(255,255,255,${specAlpha})`);
    specGrad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = specGrad;
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);

    ctx.restore();

    // Emissive halo
    if (draft.emissiveIntensity > 0.05) {
      ctx.beginPath();
      ctx.arc(cx, cy, r + 2, 0, Math.PI * 2);
      ctx.strokeStyle = draft.emissiveColor;
      ctx.lineWidth = Math.min(6, draft.emissiveIntensity * 4);
      ctx.stroke();
    }
  }, [draft]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div className="bryce-lab-window w-full max-w-[1040px] max-h-[90vh] rounded-xl flex flex-col overflow-hidden">
        <div className="px-5 py-3 border-b border-[#727c89] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Palette className="w-5 h-5 text-[#2258a3]" />
            <h2 className="font-display font-bold text-base text-[#151a21]">
              Material Lab (Deep Texture Editor) — {objectName}
            </h2>
          </div>
          <button type="button" onClick={onClose} className="bryce-btn p-1.5 rounded">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 grid grid-cols-1 md:grid-cols-3 gap-3 p-4 overflow-y-auto text-xs">
          {/* Left: 12 MAT Presets */}
          <div className="bryce-lab-column rounded-lg p-3 space-y-2">
            <h3 className="font-display font-semibold text-xs border-b border-[#8892a0] pb-1">
              12 Bryce Material-Presets (MAT)
            </h3>
            <div className="space-y-1 max-h-[380px] overflow-y-auto pr-1">
              {MATERIAL_PRESETS.map((m) => (
                <button
                  key={m.presetId}
                  type="button"
                  onClick={() => setDraft({ ...m })}
                  className={`w-full text-left px-2.5 py-1.5 rounded flex items-center justify-between text-[11px] ${
                    draft.presetId === m.presetId ? 'bryce-btn-active' : 'bryce-btn'
                  }`}
                >
                  <span className="truncate">{m.name}</span>
                  <span
                    className="w-4 h-4 rounded-full border border-black/30 shrink-0 ml-2"
                    style={{
                      background: `linear-gradient(135deg, ${m.color}, ${m.secondaryColor})`,
                    }}
                  />
                </button>
              ))}
            </div>
          </div>

          {/* Middle: Live Material Sphere Preview + Colors & Procedural Pattern */}
          <div className="bryce-lab-column rounded-lg p-3 flex flex-col items-center gap-3">
            <h3 className="w-full font-display font-semibold text-xs border-b border-[#8892a0] pb-1">
              Echtzeit-Materialvorschau
            </h3>

            <div className="bryce-recess rounded-lg p-2">
              <canvas ref={sphereCanvasRef} width={220} height={190} className="w-[215px] h-[185px] rounded" />
            </div>

            <div className="w-full space-y-2">
              <div className="grid grid-cols-3 gap-2">
                <label className="flex flex-col gap-1">
                  <span className="text-[10px] font-semibold">Primärfarbe</span>
                  <input
                    type="color"
                    value={draft.color}
                    onChange={(e) => patch({ color: e.target.value })}
                    className="w-full h-7 rounded border border-[#5f6977] cursor-pointer"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[10px] font-semibold">Sekundärfarbe</span>
                  <input
                    type="color"
                    value={draft.secondaryColor}
                    onChange={(e) => patch({ secondaryColor: e.target.value })}
                    className="w-full h-7 rounded border border-[#5f6977] cursor-pointer"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[10px] font-semibold">Emissive Glow</span>
                  <input
                    type="color"
                    value={draft.emissiveColor}
                    onChange={(e) => patch({ emissiveColor: e.target.value })}
                    className="w-full h-7 rounded border border-[#5f6977] cursor-pointer"
                  />
                </label>
              </div>

              <div className="flex items-center justify-between pt-1">
                <span className="font-semibold">Prozedurales Muster</span>
                <select
                  value={draft.pattern}
                  onChange={(e) => patch({ pattern: e.target.value as TexturePattern })}
                  className="bg-white border border-[#7d8794] rounded px-2 py-1 text-[11px]"
                >
                  <option value="ice">Gletschereis</option>
                  <option value="chrome">Flüssig-Chrom</option>
                  <option value="plasma">Hyperspace-Plasma</option>
                  <option value="lava">Basalt & Lava</option>
                  <option value="sandstone">Sandstein-Schichten</option>
                  <option value="glass">Kristallglas</option>
                  <option value="water">Ozean-Wellen</option>
                  <option value="gold">Gebürstetes Gold</option>
                  <option value="moss_granite">Moos-Granit</option>
                  <option value="obsidian">Obsidian</option>
                  <option value="marble">Bio-Marmor</option>
                  <option value="alien_grid">Alien-Gitter</option>
                </select>
              </div>
            </div>
          </div>

          {/* Right: Optics, PBR & Deep Texture Channels */}
          <div className="bryce-lab-column rounded-lg p-3 space-y-2">
            <h3 className="font-display font-semibold text-xs border-b border-[#8892a0] pb-1">
              Optik, Brechung (IOR) & DTE-Kanäle
            </h3>

            {(
              [
                { label: 'Roughness (Matt / Spiegel)', key: 'roughness', min: 0, max: 1, step: 0.02 },
                { label: 'Metalness (Chrom / Metall)', key: 'metalness', min: 0, max: 1, step: 0.02 },
                { label: 'Clearcoat (Klarlack)', key: 'clearcoat', min: 0, max: 1, step: 0.02 },
                { label: 'Transmission (Glas-Transparenz)', key: 'transmission', min: 0, max: 0.95, step: 0.02 },
                { label: 'Index of Refraction (IOR)', key: 'ior', min: 1.0, max: 2.33, step: 0.02 },
                { label: 'Iridescence (90s Hyperspace)', key: 'iridescence', min: 0, max: 1, step: 0.02 },
                { label: 'Emissive Glow-Stärke', key: 'emissiveIntensity', min: 0, max: 1.6, step: 0.04 },
                { label: 'Noise-Frequenz (DTE)', key: 'noiseScale', min: 1.2, max: 14, step: 0.2 },
                { label: 'Bump-Relief', key: 'bumpStrength', min: 0, max: 1, step: 0.04 },
              ] as const
            ).map((item) => (
              <label key={item.key} className="block space-y-0.5">
                <div className="flex justify-between">
                  <span>{item.label}</span>
                  <span className="font-mono-tabular">{Number(draft[item.key]).toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min={item.min}
                  max={item.max}
                  step={item.step}
                  value={draft[item.key]}
                  onChange={(e) => patch({ [item.key]: Number(e.target.value) } as Partial<MaterialConfig>)}
                  className="bryce-slider w-full"
                />
              </label>
            ))}
          </div>
        </div>

        <div className="px-5 py-2.5 border-t border-[#727c89] flex items-center justify-between">
          <span className="text-[11px] text-[#3a4452]">
            Prozeduraler Deep Texture Editor · Unendliche mathematische Texturauflösung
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
