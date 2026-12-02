import React, { useState } from 'react';
import { SkyAtmosphereConfig } from '../../types/bryce';
import { SKY_PRESETS } from '../../data/presets';
import { Check, Cloud, Sparkles, X } from 'lucide-react';

interface SkyLabModalProps {
  initialSky: SkyAtmosphereConfig;
  onApply: (updated: SkyAtmosphereConfig) => void;
  onClose: () => void;
}

export const SkyLabModal: React.FC<SkyLabModalProps> = ({
  initialSky,
  onApply,
  onClose,
}) => {
  const [draft, setDraft] = useState<SkyAtmosphereConfig>({ ...initialSky });

  const patch = (p: Partial<SkyAtmosphereConfig>) => setDraft((prev) => ({ ...prev, ...p }));

  const handleSunPad = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    patch({
      sunAzimuth: Math.round(nx * 360),
      sunAltitude: Math.round((1 - ny) * 85 - 2),
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div className="bryce-lab-window w-full max-w-[1060px] max-h-[90vh] rounded-xl flex flex-col overflow-hidden">
        <div className="px-5 py-3 border-b border-[#727c89] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Cloud className="w-5 h-5 text-[#1f6d94]" />
            <h2 className="font-display font-bold text-base text-[#151a21]">
              Sky & Fog Lab — Volumetrische Atmosphäre (18 BSK-Presets)
            </h2>
          </div>
          <button type="button" onClick={onClose} className="bryce-btn p-1.5 rounded">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 grid grid-cols-1 md:grid-cols-3 gap-3 p-4 overflow-y-auto text-xs">
          {/* Left: 18 BSK Sky Presets */}
          <div className="bryce-lab-column rounded-lg p-3 space-y-2">
            <h3 className="font-display font-semibold text-xs border-b border-[#8892a0] pb-1">
              18 Sky Presets (BSK)
            </h3>
            <div className="grid grid-cols-1 gap-1 max-h-[390px] overflow-y-auto pr-1">
              {SKY_PRESETS.map((preset) => (
                <button
                  key={preset.presetId}
                  type="button"
                  onClick={() => setDraft({ ...preset })}
                  className={`w-full text-left px-2.5 py-1.5 rounded flex items-center justify-between text-[11px] ${
                    draft.presetId === preset.presetId ? 'bryce-btn-active' : 'bryce-btn'
                  }`}
                >
                  <span className="truncate">{preset.name}</span>
                  <span
                    className="w-8 h-3.5 rounded-sm border border-black/30 shrink-0 ml-2"
                    style={{
                      background: `linear-gradient(180deg, ${preset.zenithColor}, ${preset.horizonColor})`,
                    }}
                  />
                </button>
              ))}
            </div>
          </div>

          {/* Middle: Interactive Sun Dome Pad & Atmosphere Colors */}
          <div className="bryce-lab-column rounded-lg p-3 space-y-3">
            <h3 className="font-display font-semibold text-xs border-b border-[#8892a0] pb-1">
              Sonnenstand & Himmels-Spektrum
            </h3>

            {/* Interactive Sun Positioning Horizon Preview */}
            <div
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                handleSunPad(e);
              }}
              onPointerMove={(e) => {
                if (e.buttons === 1) handleSunPad(e);
              }}
              className="w-full h-44 rounded-lg border border-[#4e5968] relative overflow-hidden cursor-crosshair touch-none"
              style={{
                background: `linear-gradient(180deg, ${draft.zenithColor} 0%, ${draft.horizonColor} 72%, ${draft.groundColor} 100%)`,
              }}
            >
              {/* Sun disc */}
              <div
                style={{
                  left: `${(draft.sunAzimuth / 360) * 100}%`,
                  top: `${Math.max(5, Math.min(92, (1 - (draft.sunAltitude + 2) / 87) * 100))}%`,
                  backgroundColor: draft.sunColor,
                  boxShadow: `0 0 24px 8px ${draft.sunColor}`,
                }}
                className="w-5 h-5 rounded-full -translate-x-1/2 -translate-y-1/2 absolute pointer-events-none"
              />
              <div className="absolute bottom-1.5 left-2 right-2 flex justify-between text-[10px] font-mono-tabular text-white/90 bg-black/40 px-2 py-0.5 rounded">
                <span>Azimuth {Math.round(draft.sunAzimuth)}°</span>
                <span>Altitude {Math.round(draft.sunAltitude)}°</span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <label className="flex items-center justify-between gap-2 bg-[#d5dbe3] px-2 py-1 rounded border border-[#8e98a6]">
                <span>Zenit</span>
                <input
                  type="color"
                  value={draft.zenithColor}
                  onChange={(e) => patch({ zenithColor: e.target.value })}
                  className="w-7 h-5 cursor-pointer"
                />
              </label>
              <label className="flex items-center justify-between gap-2 bg-[#d5dbe3] px-2 py-1 rounded border border-[#8e98a6]">
                <span>Horizont</span>
                <input
                  type="color"
                  value={draft.horizonColor}
                  onChange={(e) => patch({ horizonColor: e.target.value })}
                  className="w-7 h-5 cursor-pointer"
                />
              </label>
              <label className="flex items-center justify-between gap-2 bg-[#d5dbe3] px-2 py-1 rounded border border-[#8e98a6]">
                <span>Sonne</span>
                <input
                  type="color"
                  value={draft.sunColor}
                  onChange={(e) => patch({ sunColor: e.target.value })}
                  className="w-7 h-5 cursor-pointer"
                />
              </label>
              <label className="flex items-center justify-between gap-2 bg-[#d5dbe3] px-2 py-1 rounded border border-[#8e98a6]">
                <span>Nebel</span>
                <input
                  type="color"
                  value={draft.fogColor}
                  onChange={(e) => patch({ fogColor: e.target.value })}
                  className="w-7 h-5 cursor-pointer"
                />
              </label>
            </div>

            <button
              type="button"
              onClick={() => patch({ hyperspaceMode: !draft.hyperspaceMode })}
              className={`w-full py-2 rounded font-display font-semibold text-xs flex items-center justify-center gap-1.5 ${
                draft.hyperspaceMode ? 'bryce-btn-active' : 'bryce-btn'
              }`}
            >
              <Sparkles className="w-4 h-4" />
              90s Hyperspace-Nebula & Aurora: {draft.hyperspaceMode ? 'Aktiv' : 'Aus'}
            </button>
          </div>

          {/* Right: Haze, Fog, Volumetric Clouds & Stars */}
          <div className="bryce-lab-column rounded-lg p-3 space-y-2.5">
            <h3 className="font-display font-semibold text-xs border-b border-[#8892a0] pb-1">
              Dunst, Nebel, Wolken & Sterne
            </h3>

            {(
              [
                { label: 'Atmosphären-Dunst (Haze)', key: 'haze', min: 0, max: 100 },
                { label: 'Nebel-Dichte (Fog)', key: 'fogDensity', min: 0, max: 100 },
                { label: 'Wolkendecke (Coverage)', key: 'cloudCoverage', min: 0, max: 100 },
                { label: 'Wolken-Höhe', key: 'cloudAltitude', min: 15, max: 90 },
                { label: 'Wolken-Kontrast', key: 'cloudContrast', min: 0, max: 100 },
                { label: 'Wolken-Driftgeschwindigkeit', key: 'cloudSpeed', min: 0, max: 100 },
                { label: 'Sternenfeld-Intensität', key: 'starIntensity', min: 0, max: 100 },
              ] as const
            ).map((s) => (
              <label key={s.key} className="block space-y-1">
                <div className="flex justify-between">
                  <span>{s.label}</span>
                  <span className="font-mono-tabular">{Math.round(draft[s.key])}%</span>
                </div>
                <input
                  type="range"
                  min={s.min}
                  max={s.max}
                  value={draft[s.key]}
                  onChange={(e) => patch({ [s.key]: Number(e.target.value) } as Partial<SkyAtmosphereConfig>)}
                  className="bryce-slider w-full"
                />
              </label>
            ))}
          </div>
        </div>

        <div className="px-5 py-2.5 border-t border-[#727c89] flex items-center justify-between">
          <span className="text-[11px] text-[#3a4452]">
            Ziehe die Sonne im Himmelsfeld direkt an die gewünschte Position (Rayleigh- & Mie-Streuung).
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
