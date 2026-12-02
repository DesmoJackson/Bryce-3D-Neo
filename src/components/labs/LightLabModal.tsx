import React, { useEffect, useRef, useState } from 'react';
import { LightConfig, LightType, SceneObject } from '../../types/bryce';
import { Check, Sun, X } from 'lucide-react';

interface LightLabModalProps {
  lightName: string;
  initialLight: LightConfig;
  sceneObjects: SceneObject[];
  onApply: (updated: LightConfig) => void;
  onClose: () => void;
}

export const LightLabModal: React.FC<LightLabModalProps> = ({
  lightName,
  initialLight,
  sceneObjects,
  onApply,
  onClose,
}) => {
  const [draft, setDraft] = useState<LightConfig>({ ...initialLight, influenceIds: [...initialLight.influenceIds] });
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const patch = (p: Partial<LightConfig>) => setDraft((prev) => ({ ...prev, ...p }));

  // Render live Bryce Light Lab miniature terrain illumination preview
  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const azRad = (draft.azimuth * Math.PI) / 180;
    const altRad = (Math.max(5, draft.altitude) * Math.PI) / 180;
    const lx = w * 0.5 + Math.sin(azRad) * Math.cos(altRad) * w * 0.42;
    const ly = h * 0.55 - Math.sin(altRad) * h * 0.45;

    // Sky backdrop
    const skyGrad = ctx.createLinearGradient(0, 0, 0, h);
    skyGrad.addColorStop(0, draft.trueAmbience ? '#1d2d42' : '#0f141c');
    skyGrad.addColorStop(0.55, draft.colorMode === 'gradient' ? draft.gradientColorEnd : '#3d5169');
    skyGrad.addColorStop(1, '#121821');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, w, h);

    // Light glow / beam
    const intensity = Math.min(1, (draft.diffuse + draft.specular * 0.5) / 130);
    const radial = ctx.createRadialGradient(lx, ly, 4, lx, ly, w * 0.68);
    radial.addColorStop(0, draft.color);
    radial.addColorStop(0.35, `${draft.color}88`);
    radial.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = Math.max(0.15, intensity);
    ctx.fillStyle = radial;
    ctx.fillRect(0, 0, w, h);
    ctx.globalAlpha = 1;

    // Sample terrain silhouette with dynamic shadow contrast
    const shadowDarkness = draft.castShadows ? draft.shadowIntensity / 100 : 0.25;
    const amb = draft.shadowAmbience / 100;
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let x = 0; x <= w; x += 4) {
      const t = x / w;
      const peak =
        Math.sin(t * Math.PI) * 58 +
        Math.sin(t * 11.5) * 14 +
        Math.cos(t * 23.0) * 6;
      ctx.lineTo(x, h - 22 - Math.max(0, peak));
    }
    ctx.lineTo(w, h);
    ctx.closePath();

    const terrainGrad = ctx.createLinearGradient(lx, ly, w - lx, h);
    terrainGrad.addColorStop(0, draft.color);
    terrainGrad.addColorStop(
      0.55,
      `rgb(${Math.round(75 + amb * 85)}, ${Math.round(88 + amb * 80)}, ${Math.round(104 + amb * 75)})`
    );
    terrainGrad.addColorStop(
      1,
      `rgb(${Math.round(16 + (1 - shadowDarkness) * 55)}, ${Math.round(22 + (1 - shadowDarkness) * 55)}, ${Math.round(32 + (1 - shadowDarkness) * 60)})`
    );
    ctx.fillStyle = terrainGrad;
    ctx.fill();

    // Visible Object (Surface / Volume / Flare)
    if (draft.visibleMode !== 'none') {
      ctx.beginPath();
      ctx.arc(lx, ly, draft.visibleMode === 'volume' ? 14 : 7, 0, Math.PI * 2);
      ctx.fillStyle = draft.color;
      ctx.fill();
      if (draft.visibleMode === 'flare') {
        ctx.strokeStyle = draft.color;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(lx - 26, ly);
        ctx.lineTo(lx + 26, ly);
        ctx.moveTo(lx, ly - 26);
        ctx.lineTo(lx, ly + 26);
        ctx.stroke();
      }
    }
  }, [draft]);

  const lightTypes: Array<{ id: LightType; label: string }> = [
    { id: 'distant', label: 'Distant Light' },
    { id: 'spotlight', label: 'Spotlight' },
    { id: 'parallel', label: 'Parallel Light' },
    { id: 'cluster', label: 'Cluster Light' },
    { id: 'dome', label: 'Dome Light' },
    { id: 'fill3d', label: '3D Fill Light' },
  ];

  const toggleInfluenceId = (id: string) => {
    setDraft((prev) => {
      const exists = prev.influenceIds.includes(id);
      return {
        ...prev,
        influenceIds: exists ? prev.influenceIds.filter((i) => i !== id) : [...prev.influenceIds, id],
      };
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div className="bryce-lab-window w-full max-w-[1060px] max-h-[92vh] rounded-xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-3 border-b border-[#727c89] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Sun className="w-5 h-5 text-[#c7710a]" />
            <h2 className="font-display font-bold text-base text-[#151a21]">
              Light Lab — {lightName}
            </h2>
          </div>
          <button type="button" onClick={onClose} className="bryce-btn p-1.5 rounded">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 3-Column Bryce 7 Pro Light Lab Architecture */}
        <div className="flex-1 grid grid-cols-1 md:grid-cols-3 gap-3 p-4 overflow-y-auto text-xs">
          {/* Left Column: All 6 Light Types & Geometry */}
          <div className="bryce-lab-column rounded-lg p-3 space-y-2.5">
            <h3 className="font-display font-semibold text-xs border-b border-[#8892a0] pb-1">
              Lichtart & Abstrahlgeometrie
            </h3>

            <div className="grid grid-cols-2 gap-1.5">
              {lightTypes.map((lt) => (
                <button
                  key={lt.id}
                  type="button"
                  onClick={() => patch({ lightType: lt.id })}
                  className={`px-2 py-1.5 rounded text-[11px] font-semibold text-left ${
                    draft.lightType === lt.id ? 'bryce-btn-active' : 'bryce-btn'
                  }`}
                >
                  {lt.label}
                </button>
              ))}
            </div>

            {/* Distant / Parallel controls */}
            {(draft.lightType === 'distant' || draft.lightType === 'parallel') && (
              <div className="space-y-2 pt-2 border-t border-[#8892a0]">
                <div className="flex items-center justify-between">
                  <span className="font-semibold">Modus</span>
                  <div className="flex gap-2">
                    <label className="flex items-center gap-1">
                      <input
                        type="radio"
                        checked={draft.radialOrSpot === 'radial'}
                        onChange={() => patch({ radialOrSpot: 'radial' })}
                        className="accent-[#1a9467]"
                      />
                      Radial
                    </label>
                    <label className="flex items-center gap-1">
                      <input
                        type="radio"
                        checked={draft.radialOrSpot === 'spot'}
                        onChange={() => patch({ radialOrSpot: 'spot' })}
                        className="accent-[#1a9467]"
                      />
                      Spot
                    </label>
                  </div>
                </div>

                <label className="block space-y-1">
                  <div className="flex justify-between">
                    <span>Sky Interaction</span>
                    <span className="font-mono-tabular">{draft.skyInteraction}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={draft.skyInteraction}
                    onChange={(e) => patch({ skyInteraction: Number(e.target.value) })}
                    className="bryce-slider w-full"
                  />
                </label>

                <label className="block space-y-1">
                  <div className="flex justify-between">
                    <span>Azimuth</span>
                    <span className="font-mono-tabular">{Math.round(draft.azimuth)}°</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={360}
                    value={draft.azimuth}
                    onChange={(e) => patch({ azimuth: Number(e.target.value) })}
                    className="bryce-slider w-full"
                  />
                </label>

                <label className="block space-y-1">
                  <div className="flex justify-between">
                    <span>Altitude</span>
                    <span className="font-mono-tabular">{Math.round(draft.altitude)}°</span>
                  </div>
                  <input
                    type="range"
                    min={-5}
                    max={90}
                    value={draft.altitude}
                    onChange={(e) => patch({ altitude: Number(e.target.value) })}
                    className="bryce-slider w-full"
                  />
                </label>
              </div>
            )}

            {/* Spotlight Edge Softness */}
            {draft.lightType === 'spotlight' && (
              <div className="space-y-2 pt-2 border-t border-[#8892a0]">
                <label className="block space-y-1">
                  <div className="flex justify-between">
                    <span>Edge Softness</span>
                    <span className="font-mono-tabular">{draft.edgeSoftness}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={draft.edgeSoftness}
                    onChange={(e) => patch({ edgeSoftness: Number(e.target.value) })}
                    className="bryce-slider w-full"
                  />
                </label>
              </div>
            )}

            {/* Cluster Light */}
            {draft.lightType === 'cluster' && (
              <div className="space-y-2 pt-2 border-t border-[#8892a0]">
                <label className="block space-y-1">
                  <div className="flex justify-between">
                    <span>Quality (Samples)</span>
                    <span className="font-mono-tabular">{draft.clusterQuality}</span>
                  </div>
                  <input
                    type="range"
                    min={4}
                    max={64}
                    value={draft.clusterQuality}
                    onChange={(e) => patch({ clusterQuality: Number(e.target.value) })}
                    className="bryce-slider w-full"
                  />
                </label>
                <label className="block space-y-1">
                  <div className="flex justify-between">
                    <span>Bias</span>
                    <span className="font-mono-tabular">{draft.clusterBias}</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={draft.clusterBias}
                    onChange={(e) => patch({ clusterBias: Number(e.target.value) })}
                    className="bryce-slider w-full"
                  />
                </label>
                <label className="block space-y-1">
                  <div className="flex justify-between">
                    <span>Randomness</span>
                    <span className="font-mono-tabular">{draft.clusterRandomness}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={draft.clusterRandomness}
                    onChange={(e) => patch({ clusterRandomness: Number(e.target.value) })}
                    className="bryce-slider w-full"
                  />
                </label>
                <label className="flex items-center gap-2 font-medium">
                  <input
                    type="checkbox"
                    checked={draft.clusterDistant}
                    onChange={(e) => patch({ clusterDistant: e.target.checked })}
                    className="accent-[#1a9467]"
                  />
                  Distant Cluster
                </label>
              </div>
            )}

            {/* Dome Light */}
            {draft.lightType === 'dome' && (
              <div className="space-y-2 pt-2 border-t border-[#8892a0]">
                <div className="flex gap-3">
                  <label className="flex items-center gap-1">
                    <input
                      type="radio"
                      checked={draft.domeMode === 'inward'}
                      onChange={() => patch({ domeMode: 'inward' })}
                      className="accent-[#1a9467]"
                    />
                    Inward
                  </label>
                  <label className="flex items-center gap-1">
                    <input
                      type="radio"
                      checked={draft.domeMode === 'outward'}
                      onChange={() => patch({ domeMode: 'outward' })}
                      className="accent-[#1a9467]"
                    />
                    Outward
                  </label>
                </div>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={draft.selfShadow}
                    onChange={(e) => patch({ selfShadow: e.target.checked })}
                    className="accent-[#1a9467]"
                  />
                  Self Shadow
                </label>
              </div>
            )}

            {/* 3D Fill Light */}
            {draft.lightType === 'fill3d' && (
              <div className="space-y-2 pt-2 border-t border-[#8892a0]">
                <label className="block space-y-1">
                  <div className="flex justify-between">
                    <span>Distribution</span>
                    <span className="font-mono-tabular">{draft.fillDistribution}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={draft.fillDistribution}
                    onChange={(e) => patch({ fillDistribution: Number(e.target.value) })}
                    className="bryce-slider w-full"
                  />
                </label>
              </div>
            )}
          </div>

          {/* Middle Column: Real-Time Preview, Visible Object & Shadows */}
          <div className="bryce-lab-column rounded-lg p-3 space-y-3">
            <div className="flex items-center justify-between border-b border-[#8892a0] pb-1">
              <h3 className="font-display font-semibold text-xs">Licht-Vorschau & Schatten</h3>
              {/* Classic Bryce 5-segment progress LED indicator */}
              <div className="flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-full bryce-jade-marble" />
                {[0, 1, 2, 3, 4].map((seg) => (
                  <span key={seg} className="w-2 h-1.5 rounded-[1px] bg-[#edf2f7] border border-[#6c7582]" />
                ))}
              </div>
            </div>

            <div className="bryce-recess rounded-lg p-1.5">
              <canvas ref={previewCanvasRef} width={280} height={155} className="w-full h-[148px] rounded" />
            </div>

            {/* Visible Object */}
            <div className="space-y-1.5">
              <span className="font-semibold text-[11px]">Visible Object</span>
              <div className="grid grid-cols-4 gap-1">
                {(
                  [
                    { id: 'none', label: 'Aus' },
                    { id: 'surface', label: 'Surface' },
                    { id: 'volume', label: 'Volume' },
                    { id: 'flare', label: 'Flare' },
                  ] as const
                ).map((vo) => (
                  <button
                    key={vo.id}
                    type="button"
                    onClick={() => patch({ visibleMode: vo.id })}
                    className={`py-1 rounded text-[10px] font-semibold ${
                      draft.visibleMode === vo.id ? 'bryce-btn-active' : 'bryce-btn'
                    }`}
                  >
                    {vo.label}
                  </button>
                ))}
              </div>
              {draft.visibleMode === 'flare' && (
                <div className="flex gap-3 pt-0.5 text-[11px]">
                  <label className="flex items-center gap-1">
                    <input
                      type="radio"
                      checked={draft.flareMode === 'procedural'}
                      onChange={() => patch({ flareMode: 'procedural' })}
                      className="accent-[#1a9467]"
                    />
                    Procedural
                  </label>
                  <label className="flex items-center gap-1">
                    <input
                      type="radio"
                      checked={draft.flareMode === 'image'}
                      onChange={() => patch({ flareMode: 'image' })}
                      className="accent-[#1a9467]"
                    />
                    Image
                  </label>
                </div>
              )}
            </div>

            {/* Cast Shadows & Iconic Amber Shadow Intensity */}
            <div className="space-y-2 pt-2 border-t border-[#8892a0]">
              <div className="flex items-center justify-between">
                <label className="flex items-center gap-1.5 font-semibold">
                  <input
                    type="checkbox"
                    checked={draft.castShadows}
                    onChange={(e) => patch({ castShadows: e.target.checked })}
                    className="accent-[#1a9467]"
                  />
                  Cast Shadows
                </label>
                <label className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={draft.infiniteLight}
                    onChange={(e) => patch({ infiniteLight: e.target.checked })}
                    className="accent-[#1a9467]"
                  />
                  Infinite Light
                </label>
              </div>

              <label className="block space-y-1">
                <div className="flex justify-between">
                  <span>Shadow Ambience</span>
                  <span className="font-mono-tabular">{draft.shadowAmbience}</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={draft.shadowAmbience}
                  onChange={(e) => patch({ shadowAmbience: Number(e.target.value) })}
                  className="bryce-slider w-full"
                />
              </label>

              <label className="block space-y-1">
                <div className="flex justify-between">
                  <span className="font-semibold text-[#9c4c07]">Shadow Intensity</span>
                  <span className="font-mono-tabular font-semibold text-[#9c4c07]">{draft.shadowIntensity}</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={draft.shadowIntensity}
                  onChange={(e) => patch({ shadowIntensity: Number(e.target.value) })}
                  className="bryce-slider bryce-slider-amber w-full"
                />
              </label>

              <label className="block space-y-1">
                <div className="flex justify-between">
                  <span>Shadow Softness</span>
                  <span className="font-mono-tabular">{draft.shadowSoftness}</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={draft.shadowSoftness}
                  onChange={(e) => patch({ shadowSoftness: Number(e.target.value) })}
                  className="bryce-slider w-full"
                />
              </label>
            </div>
          </div>

          {/* Right Column: Photometry, Color/Gradient, True Ambience, Gel, Falloff & Influence */}
          <div className="bryce-lab-column rounded-lg p-3 space-y-2.5">
            <h3 className="font-display font-semibold text-xs border-b border-[#8892a0] pb-1">
              Photometrie, True Ambience & Falloff
            </h3>

            <label className="block space-y-1">
              <div className="flex justify-between">
                <span>Diffuse Intensity</span>
                <span className="font-mono-tabular">{draft.diffuse}</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={draft.diffuse}
                onChange={(e) => patch({ diffuse: Number(e.target.value) })}
                className="bryce-slider w-full"
              />
            </label>

            <label className="block space-y-1">
              <div className="flex justify-between">
                <span>Specular Intensity</span>
                <span className="font-mono-tabular">{draft.specular}</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={draft.specular}
                onChange={(e) => patch({ specular: Number(e.target.value) })}
                className="bryce-slider w-full"
              />
            </label>

            {/* Uniform vs Gradient Color */}
            <div className="pt-1.5 border-t border-[#8892a0] space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-semibold">Color</span>
                <div className="flex gap-2">
                  <label className="flex items-center gap-1">
                    <input
                      type="radio"
                      checked={draft.colorMode === 'uniform'}
                      onChange={() => patch({ colorMode: 'uniform' })}
                      className="accent-[#1a9467]"
                    />
                    Uniform
                  </label>
                  <label className="flex items-center gap-1">
                    <input
                      type="radio"
                      checked={draft.colorMode === 'gradient'}
                      onChange={() => patch({ colorMode: 'gradient' })}
                      className="accent-[#1a9467]"
                    />
                    Gradient
                  </label>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={draft.color}
                  onChange={(e) => patch({ color: e.target.value })}
                  className="w-8 h-6 rounded border border-[#5f6977] cursor-pointer"
                />
                {draft.colorMode === 'gradient' && (
                  <>
                    <div
                      className="flex-1 h-5 rounded border border-[#5f6977]"
                      style={{
                        background: `linear-gradient(90deg, ${draft.color}, ${draft.gradientColorEnd})`,
                      }}
                    />
                    <input
                      type="color"
                      value={draft.gradientColorEnd}
                      onChange={(e) => patch({ gradientColorEnd: e.target.value })}
                      className="w-8 h-6 rounded border border-[#5f6977] cursor-pointer"
                    />
                  </>
                )}
              </div>
            </div>

            {/* True Ambience Optimization (GI) */}
            <div className="pt-1.5 border-t border-[#8892a0] space-y-1.5">
              <label className="flex items-center justify-between font-semibold">
                <span className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={draft.trueAmbience}
                    onChange={(e) => patch({ trueAmbience: e.target.checked })}
                    className="accent-[#1a9467]"
                  />
                  True Ambience Optimization
                </span>
                <span className="font-mono-tabular">{draft.trueAmbienceIntensity}</span>
              </label>
              <input
                type="range"
                min={0}
                max={100}
                value={draft.trueAmbienceIntensity}
                onChange={(e) => patch({ trueAmbienceIntensity: Number(e.target.value) })}
                className="bryce-slider w-full"
              />
            </div>

            {/* Use Gel + Falloff */}
            <div className="pt-1.5 border-t border-[#8892a0] flex items-center justify-between">
              <label className="flex items-center gap-1.5 font-semibold">
                <input
                  type="checkbox"
                  checked={draft.useGel}
                  onChange={(e) => patch({ useGel: e.target.checked })}
                  className="accent-[#1a9467]"
                />
                Use Gel
              </label>
              <select
                value={draft.falloff}
                onChange={(e) => patch({ falloff: e.target.value as LightConfig['falloff'] })}
                className="bg-white border border-[#7d8794] rounded px-1.5 py-0.5 text-[11px]"
              >
                <option value="none">Falloff: None</option>
                <option value="linear">Falloff: Linear</option>
                <option value="squared">Falloff: Squared (1/r²)</option>
                <option value="ranged">Falloff: Ranged</option>
              </select>
            </div>

            {/* Influence (Light Linking) */}
            <div className="pt-1.5 border-t border-[#8892a0] space-y-1">
              <div className="flex items-center justify-between">
                <span className="font-semibold">Influence</span>
                <select
                  value={draft.influenceMode}
                  onChange={(e) => patch({ influenceMode: e.target.value as LightConfig['influenceMode'] })}
                  className="bg-white border border-[#7d8794] rounded px-1.5 py-0.5 text-[11px]"
                >
                  <option value="all">Alle Objekte</option>
                  <option value="exclude">Exclude Objects</option>
                  <option value="include">Include Objects</option>
                </select>
              </div>
              {draft.influenceMode !== 'all' && (
                <div className="max-h-20 overflow-y-auto bg-[#dce1e8] border border-[#8892a0] rounded p-1 space-y-0.5">
                  {sceneObjects
                    .filter((o) => o.kind !== 'light')
                    .map((o) => (
                      <label key={o.id} className="flex items-center gap-1.5 text-[10px] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={draft.influenceIds.includes(o.id)}
                          onChange={() => toggleInfluenceId(o.id)}
                          className="accent-[#1a9467]"
                        />
                        <span className="truncate">{o.name}</span>
                      </label>
                    ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-2.5 border-t border-[#727c89] flex items-center justify-between">
          <span className="text-[11px] text-[#3a4452]">
            Bryce 7 Pro Light Lab · Photometrische Echtzeit-Beleuchtung & True Ambience GI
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
