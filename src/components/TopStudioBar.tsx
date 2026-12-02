import React, { useState } from 'react';
import {
  ActiveLab,
  BooleanRole,
  LightType,
  ObjectKind,
  SceneObject,
  SkyAtmosphereConfig,
  TopShelfMode,
} from '../types/bryce';
import { SKY_PRESETS, TERRAIN_PRESETS } from '../data/presets';
import {
  Cloud,
  Code2,
  Copy,
  Layers,
  Mountain,
  Palette,
  Sparkles,
  Sun,
  Trash2,
  Trees,
  Volume2,
  VolumeX,
  Waves,
} from 'lucide-react';

interface TopStudioBarProps {
  sceneName: string;
  shelfMode: TopShelfMode;
  selectedObject: SceneObject | null;
  sky: SkyAtmosphereConfig;
  scriptCount: number;
  soundEnabled: boolean;
  onSetShelfMode: (mode: TopShelfMode) => void;
  onCreateObject: (kind: ObjectKind, opts?: { lightType?: LightType; terrainPresetId?: string }) => void;
  onUpdateObject: (id: string, patch: Partial<SceneObject>) => void;
  onDuplicateSelected: () => void;
  onDeleteSelected: () => void;
  onUpdateSky: (patch: Partial<SkyAtmosphereConfig>) => void;
  onSelectSkyPreset: (presetId: string) => void;
  onOpenLab: (lab: ActiveLab) => void;
  onLoadWorld: (theme: 'arctic_iceberg' | 'hyperspace_cover' | 'sunset_archipelago' | 'emerald_valley' | 'alien_monolith') => void;
  onClearScene: () => void;
  onTriggerRender: () => void;
  onToggleSound: () => void;
  onToggleZen: () => void;
  onHoverHint: (hint: string | null) => void;
}

interface PaletteItem {
  id: string;
  label: string;
  kind: ObjectKind;
  lightType?: LightType;
  terrainPresetId?: string;
  svg: React.ReactNode;
}

const CREATE_ITEMS: PaletteItem[] = [
  {
    id: 'water_plane',
    label: 'Water Plane',
    kind: 'water_plane',
    svg: (
      <svg viewBox="0 0 36 28" className="w-7 h-5">
        <defs>
          <linearGradient id="bw" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#6fd2f2" />
            <stop offset="100%" stopColor="#175978" />
          </linearGradient>
        </defs>
        <polygon points="3,18 18,10 33,18 18,25" fill="url(#bw)" stroke="#0f3950" strokeWidth="1" />
        <path d="M8 18 Q13 15 18 18 T28 18" fill="none" stroke="#d9f6ff" strokeWidth="1.2" />
      </svg>
    ),
  },
  {
    id: 'cloud_plane',
    label: 'Cloud Plane',
    kind: 'cloud_plane',
    svg: (
      <svg viewBox="0 0 36 28" className="w-7 h-5">
        <ellipse cx="18" cy="17" rx="13" ry="6" fill="#d9e5f0" stroke="#788ea3" strokeWidth="1" />
        <circle cx="13" cy="13" r="5" fill="#f3f8fc" />
        <circle cx="21" cy="12" r="6" fill="#ffffff" />
      </svg>
    ),
  },
  {
    id: 'terrain',
    label: 'Terrain',
    kind: 'terrain',
    terrainPresetId: 'ter_glacier_peak',
    svg: (
      <svg viewBox="0 0 36 28" className="w-7 h-5">
        <defs>
          <linearGradient id="bt" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f5fbff" />
            <stop offset="55%" stopColor="#89a8ba" />
            <stop offset="100%" stopColor="#4c6170" />
          </linearGradient>
        </defs>
        <polygon points="2,24 12,8 19,16 25,6 34,24" fill="url(#bt)" stroke="#33434f" strokeWidth="1" />
      </svg>
    ),
  },
  {
    id: 'tiled_25',
    label: '25er Tiled Terrain',
    kind: 'tiled_terrain',
    terrainPresetId: 'ter_tiled_25',
    svg: (
      <svg viewBox="0 0 36 28" className="w-7 h-5">
        <polygon points="3,22 10,12 18,16 26,9 33,22" fill="#6b8c73" stroke="#2d4233" strokeWidth="1" />
        <line x1="9" y1="22" x2="14" y2="14" stroke="#d5e8d9" strokeWidth="0.8" />
        <line x1="18" y1="22" x2="18" y2="15" stroke="#d5e8d9" strokeWidth="0.8" />
        <line x1="26" y1="22" x2="23" y2="12" stroke="#d5e8d9" strokeWidth="0.8" />
      </svg>
    ),
  },
  {
    id: 'tree',
    label: 'Tree (OBP)',
    kind: 'tree',
    svg: (
      <svg viewBox="0 0 36 28" className="w-7 h-5">
        <rect x="16" y="19" width="4" height="6" fill="#5e432d" />
        <polygon points="18,3 9,14 27,14" fill="#2c7a52" stroke="#184730" strokeWidth="0.8" />
        <polygon points="18,8 7,20 29,20" fill="#1f6340" stroke="#133d28" strokeWidth="0.8" />
      </svg>
    ),
  },
  {
    id: 'rock',
    label: 'Rock',
    kind: 'rock',
    svg: (
      <svg viewBox="0 0 36 28" className="w-7 h-5">
        <polygon points="6,23 10,11 19,7 29,12 31,23" fill="#8f97a0" stroke="#444c54" strokeWidth="1" />
        <polygon points="19,7 29,12 22,23 15,15" fill="#6d7680" />
      </svg>
    ),
  },
  {
    id: 'lattice',
    label: 'Symmetrical Lattice',
    kind: 'lattice',
    svg: (
      <svg viewBox="0 0 36 28" className="w-7 h-5">
        <polygon points="18,3 30,14 18,25 6,14" fill="#9aa8bc" stroke="#364152" strokeWidth="1" />
        <line x1="18" y1="3" x2="18" y2="25" stroke="#eef4fa" strokeWidth="1" />
        <line x1="6" y1="14" x2="30" y2="14" stroke="#424e61" strokeWidth="1" />
      </svg>
    ),
  },
  {
    id: 'hyperspace_portal',
    label: 'Hyperspace Portal',
    kind: 'hyperspace_portal',
    svg: (
      <svg viewBox="0 0 36 28" className="w-7 h-5">
        <circle cx="18" cy="14" r="10" fill="none" stroke="#6f52eb" strokeWidth="2.4" />
        <circle cx="18" cy="14" r="6" fill="none" stroke="#2ad6be" strokeWidth="1.6" />
        <circle cx="18" cy="14" r="2.2" fill="#ffffff" />
      </svg>
    ),
  },
  {
    id: 'torus',
    label: 'Torus',
    kind: 'torus',
    svg: (
      <svg viewBox="0 0 36 28" className="w-7 h-5">
        <ellipse cx="18" cy="14" rx="11" ry="7.5" fill="none" stroke="#7d8999" strokeWidth="4.2" />
        <ellipse cx="18" cy="13.2" rx="11" ry="7.2" fill="none" stroke="#e4ebf2" strokeWidth="1.4" />
      </svg>
    ),
  },
  {
    id: 'sphere',
    label: 'Sphere',
    kind: 'sphere',
    svg: (
      <svg viewBox="0 0 36 28" className="w-7 h-5">
        <defs>
          <radialGradient id="bsph" cx="35%" cy="30%">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="55%" stopColor="#b2bcc8" />
            <stop offset="100%" stopColor="#4a5564" />
          </radialGradient>
        </defs>
        <circle cx="18" cy="14" r="10" fill="url(#bsph)" stroke="#3e4754" strokeWidth="0.9" />
      </svg>
    ),
  },
  {
    id: 'cylinder',
    label: 'Cylinder',
    kind: 'cylinder',
    svg: (
      <svg viewBox="0 0 36 28" className="w-7 h-5">
        <rect x="11" y="7" width="14" height="15" fill="#9da7b5" stroke="#47505c" strokeWidth="0.9" />
        <ellipse cx="18" cy="7" rx="7" ry="3" fill="#dce3eb" stroke="#47505c" strokeWidth="0.9" />
        <ellipse cx="18" cy="22" rx="7" ry="3" fill="#7c8796" stroke="#47505c" strokeWidth="0.9" />
      </svg>
    ),
  },
  {
    id: 'box',
    label: 'Cube / Box',
    kind: 'box',
    svg: (
      <svg viewBox="0 0 36 28" className="w-7 h-5">
        <polygon points="18,4 29,9 29,20 18,25 7,20 7,9" fill="#b4beca" stroke="#434c59" strokeWidth="0.9" />
        <polygon points="18,4 29,9 18,14 7,9" fill="#e5ebf2" />
        <polygon points="18,14 29,9 29,20 18,25" fill="#8793a3" />
      </svg>
    ),
  },
  {
    id: 'cone',
    label: 'Cone',
    kind: 'cone',
    svg: (
      <svg viewBox="0 0 36 28" className="w-7 h-5">
        <polygon points="18,4 28,22 8,22" fill="#adb7c4" stroke="#454e5c" strokeWidth="0.9" />
        <ellipse cx="18" cy="22" rx="10" ry="3" fill="#7d8796" stroke="#454e5c" strokeWidth="0.8" />
      </svg>
    ),
  },
  {
    id: 'pyramid',
    label: 'Pyramid',
    kind: 'pyramid',
    svg: (
      <svg viewBox="0 0 36 28" className="w-7 h-5">
        <polygon points="18,4 29,21 18,24 7,21" fill="#c7cfd9" stroke="#454e5c" strokeWidth="0.9" />
        <polygon points="18,4 29,21 18,24" fill="#8793a3" />
      </svg>
    ),
  },
  {
    id: 'disc',
    label: 'Disc',
    kind: 'disc',
    svg: (
      <svg viewBox="0 0 36 28" className="w-7 h-5">
        <ellipse cx="18" cy="16" rx="12" ry="5.5" fill="#9ea8b5" stroke="#434d59" strokeWidth="0.9" />
        <ellipse cx="18" cy="14" rx="12" ry="5" fill="#dfe5ec" stroke="#434d59" strokeWidth="0.9" />
      </svg>
    ),
  },
  {
    id: 'light_distant',
    label: 'Distant Light',
    kind: 'light',
    lightType: 'distant',
    svg: (
      <svg viewBox="0 0 36 28" className="w-7 h-5">
        <circle cx="18" cy="14" r="5.5" fill="#ffd866" stroke="#a66f0c" strokeWidth="1" />
        <g stroke="#d99714" strokeWidth="1.4">
          <line x1="18" y1="3" x2="18" y2="7" />
          <line x1="18" y1="21" x2="18" y2="25" />
          <line x1="7" y1="14" x2="11" y2="14" />
          <line x1="25" y1="14" x2="29" y2="14" />
        </g>
      </svg>
    ),
  },
  {
    id: 'light_spot',
    label: 'Spotlight',
    kind: 'light',
    lightType: 'spotlight',
    svg: (
      <svg viewBox="0 0 36 28" className="w-7 h-5">
        <polygon points="18,5 28,23 8,23" fill="#ffe485" fillOpacity="0.65" stroke="#b3780e" strokeWidth="1" />
        <circle cx="18" cy="6" r="3" fill="#ffcf40" stroke="#855505" strokeWidth="0.8" />
      </svg>
    ),
  },
  {
    id: 'light_dome',
    label: 'Dome Light',
    kind: 'light',
    lightType: 'dome',
    svg: (
      <svg viewBox="0 0 36 28" className="w-7 h-5">
        <path d="M7 20 A11 11 0 0 1 29 20 Z" fill="#ffe694" stroke="#9e6d11" strokeWidth="1" />
        <line x1="7" y1="20" x2="29" y2="20" stroke="#9e6d11" strokeWidth="1.2" />
      </svg>
    ),
  },
  {
    id: 'light_cluster',
    label: 'Cluster Light',
    kind: 'light',
    lightType: 'cluster',
    svg: (
      <svg viewBox="0 0 36 28" className="w-7 h-5">
        <circle cx="14" cy="11" r="3.5" fill="#ffe073" stroke="#9c6a0d" strokeWidth="0.8" />
        <circle cx="22" cy="11" r="3.5" fill="#ffe073" stroke="#9c6a0d" strokeWidth="0.8" />
        <circle cx="18" cy="18" r="3.5" fill="#ffd24d" stroke="#9c6a0d" strokeWidth="0.8" />
      </svg>
    ),
  },
];

export const TopStudioBar: React.FC<TopStudioBarProps> = ({
  sceneName,
  shelfMode,
  selectedObject,
  sky,
  scriptCount,
  soundEnabled,
  onSetShelfMode,
  onCreateObject,
  onUpdateObject,
  onDuplicateSelected,
  onDeleteSelected,
  onUpdateSky,
  onSelectSkyPreset,
  onOpenLab,
  onLoadWorld,
  onClearScene,
  onTriggerRender,
  onToggleSound,
  onToggleZen,
  onHoverHint,
}) => {
  const [openMenu, setOpenMenu] = useState<string | null>(null);

  const toggleMenu = (name: string) => setOpenMenu((prev) => (prev === name ? null : name));
  const closeMenu = () => setOpenMenu(null);

  return (
    <div className="w-full shrink-0 z-30 select-none" onMouseLeave={() => setOpenMenu(null)}>
      {/* Classic Bryce OS-integrated Menu Bar */}
      <div className="h-7 px-3 flex items-center justify-between bg-[#d5dbe3] border-b border-[#7a8390] text-[12px] text-[#171c23]">
        <div className="flex items-center gap-1 relative">
          <span className="font-display font-bold tracking-tight text-[#12171e] mr-3 whitespace-nowrap">
            Bryce 3D Neo
          </span>

          {/* File Menu */}
          <div className="relative">
            <button
              type="button"
              onClick={() => toggleMenu('file')}
              className={`px-2 py-0.5 rounded hover:bg-[#b8c1cd] whitespace-nowrap ${openMenu === 'file' ? 'bg-[#1f2630] text-[#7ff0c4]' : ''}`}
            >
              File
            </button>
            {openMenu === 'file' && (
              <div className="absolute left-0 top-full mt-0.5 w-60 bryce-chrome rounded shadow-xl py-1 z-50 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    onLoadWorld('arctic_iceberg');
                    closeMenu();
                  }}
                  className="w-full text-left px-3 py-1.5 hover:bg-[#1e2630] hover:text-white"
                >
                  Szene: Ice scene5 (Arktischer Eisberg)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onLoadWorld('hyperspace_cover');
                    closeMenu();
                  }}
                  className="w-full text-left px-3 py-1.5 hover:bg-[#1e2630] hover:text-white"
                >
                  Szene: Hyperspace Temple 99
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onLoadWorld('sunset_archipelago');
                    closeMenu();
                  }}
                  className="w-full text-left px-3 py-1.5 hover:bg-[#1e2630] hover:text-white"
                >
                  Szene: 12er Archipel-Sonnenuntergang
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onLoadWorld('emerald_valley');
                    closeMenu();
                  }}
                  className="w-full text-left px-3 py-1.5 hover:bg-[#1e2630] hover:text-white"
                >
                  Szene: 25er Kachel-Alpental
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onLoadWorld('alien_monolith');
                    closeMenu();
                  }}
                  className="w-full text-left px-3 py-1.5 hover:bg-[#1e2630] hover:text-white"
                >
                  Szene: Alien-Monolith Caldera
                </button>
                <div className="my-1 border-t border-[#8a93a0]" />
                <button
                  type="button"
                  onClick={() => {
                    onClearScene();
                    closeMenu();
                  }}
                  className="w-full text-left px-3 py-1.5 hover:bg-[#1e2630] hover:text-white"
                >
                  Leere Arbeitsfläche (Ground Grid)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onTriggerRender();
                    closeMenu();
                  }}
                  className="w-full text-left px-3 py-1.5 font-semibold text-[#0d5e40] hover:bg-[#1a9467] hover:text-white"
                >
                  HD-PNG Rendern & Herunterladen...
                </button>
              </div>
            )}
          </div>

          {/* Edit Menu */}
          <div className="relative">
            <button
              type="button"
              onClick={() => toggleMenu('edit')}
              className={`px-2 py-0.5 rounded hover:bg-[#b8c1cd] whitespace-nowrap ${openMenu === 'edit' ? 'bg-[#1f2630] text-[#7ff0c4]' : ''}`}
            >
              Edit
            </button>
            {openMenu === 'edit' && (
              <div className="absolute left-0 top-full mt-0.5 w-52 bryce-chrome rounded shadow-xl py-1 z-50 text-xs">
                <button
                  type="button"
                  disabled={!selectedObject}
                  onClick={() => {
                    onDuplicateSelected();
                    closeMenu();
                  }}
                  className="w-full text-left px-3 py-1.5 hover:bg-[#1e2630] hover:text-white disabled:opacity-40"
                >
                  Selektiertes Objekt duplizieren
                </button>
                <button
                  type="button"
                  disabled={!selectedObject}
                  onClick={() => {
                    onDeleteSelected();
                    closeMenu();
                  }}
                  className="w-full text-left px-3 py-1.5 hover:bg-[#a62c2c] hover:text-white disabled:opacity-40"
                >
                  Selektiertes Objekt löschen
                </button>
                <div className="my-1 border-t border-[#8a93a0]" />
                <button
                  type="button"
                  onClick={() => {
                    onToggleZen();
                    closeMenu();
                  }}
                  className="w-full text-left px-3 py-1.5 hover:bg-[#1e2630] hover:text-white"
                >
                  Vollbild / Zen-Ansicht (Taste H)
                </button>
              </div>
            )}
          </div>

          {/* Objects / Labs Menu */}
          <div className="relative">
            <button
              type="button"
              onClick={() => toggleMenu('objects')}
              className={`px-2 py-0.5 rounded hover:bg-[#b8c1cd] whitespace-nowrap ${openMenu === 'objects' ? 'bg-[#1f2630] text-[#7ff0c4]' : ''}`}
            >
              Objects
            </button>
            {openMenu === 'objects' && (
              <div className="absolute left-0 top-full mt-0.5 w-60 bryce-chrome rounded shadow-xl py-1 z-50 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    onOpenLab('terrain');
                    closeMenu();
                  }}
                  className="w-full text-left px-3 py-1.5 hover:bg-[#1e2630] hover:text-white"
                >
                  Terrain Lab (Heightmap & Erosion)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onOpenLab('light');
                    closeMenu();
                  }}
                  className="w-full text-left px-3 py-1.5 hover:bg-[#1e2630] hover:text-white"
                >
                  Light Lab (6 Lichtarten & GI)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onOpenLab('material');
                    closeMenu();
                  }}
                  className="w-full text-left px-3 py-1.5 hover:bg-[#1e2630] hover:text-white"
                >
                  Material Lab (Deep Texture Editor)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onOpenLab('sky');
                    closeMenu();
                  }}
                  className="w-full text-left px-3 py-1.5 hover:bg-[#1e2630] hover:text-white"
                >
                  Sky & Fog Lab (18 BSK-Presets)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onOpenLab('code');
                    closeMenu();
                  }}
                  className="w-full text-left px-3 py-1.5 font-semibold text-[#0d5e40] hover:bg-[#1e2630] hover:text-[#7ff0c4]"
                >
                  Code Lab (3D-Sandbox & Gedächtnis)
                </button>
                <div className="my-1 border-t border-[#8a93a0]" />
                {TERRAIN_PRESETS.map((tp) => (
                  <button
                    key={tp.id}
                    type="button"
                    onClick={() => {
                      onCreateObject(tp.tilesX > 1 ? 'tiled_terrain' : 'terrain', {
                        terrainPresetId: tp.id,
                      });
                      closeMenu();
                    }}
                    className="w-full text-left px-3 py-1 hover:bg-[#1e2630] hover:text-white flex items-center justify-between"
                  >
                    <span className="truncate">{tp.name}</span>
                    <span className="text-[10px] opacity-70 ml-2 shrink-0">{tp.badge}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Links / Labs Quick Menu */}
          <div className="relative">
            <button
              type="button"
              onClick={() => toggleMenu('links')}
              className={`px-2 py-0.5 rounded hover:bg-[#b8c1cd] whitespace-nowrap ${openMenu === 'links' ? 'bg-[#1f2630] text-[#7ff0c4]' : ''}`}
            >
              Labs
            </button>
            {openMenu === 'links' && (
              <div className="absolute left-0 top-full mt-0.5 w-52 bryce-chrome rounded shadow-xl py-1 z-50 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    onOpenLab('terrain');
                    closeMenu();
                  }}
                  className="w-full text-left px-3 py-1.5 hover:bg-[#1e2630] hover:text-white"
                >
                  Terrain Lab öffnen
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onOpenLab('light');
                    closeMenu();
                  }}
                  className="w-full text-left px-3 py-1.5 hover:bg-[#1e2630] hover:text-white"
                >
                  Light Lab öffnen
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onOpenLab('material');
                    closeMenu();
                  }}
                  className="w-full text-left px-3 py-1.5 hover:bg-[#1e2630] hover:text-white"
                >
                  Material Lab öffnen
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onOpenLab('sky');
                    closeMenu();
                  }}
                  className="w-full text-left px-3 py-1.5 hover:bg-[#1e2630] hover:text-white"
                >
                  Sky & Fog Lab öffnen
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onOpenLab('code');
                    closeMenu();
                  }}
                  className="w-full text-left px-3 py-1.5 font-semibold text-[#0d5e40] hover:bg-[#1e2630] hover:text-[#7ff0c4]"
                >
                  Code Lab & Sandbox öffnen
                </button>
              </div>
            )}
          </div>

          {/* Help */}
          <div className="relative">
            <button
              type="button"
              onClick={() => toggleMenu('help')}
              className={`px-2 py-0.5 rounded hover:bg-[#b8c1cd] whitespace-nowrap ${openMenu === 'help' ? 'bg-[#1f2630] text-[#7ff0c4]' : ''}`}
            >
              Help
            </button>
            {openMenu === 'help' && (
              <div className="absolute left-0 top-full mt-0.5 w-72 bryce-chrome rounded shadow-xl p-3 z-50 text-xs space-y-1.5">
                <p className="font-display font-semibold text-[#12171e]">Kurzbefehle & Co-Pilot</p>
                <p className="text-[#2c3440]">
                  • Maus ziehen: 3D-Szene drehen · Scrollen: Zoom · Rechtsklick: Verschieben
                </p>
                <p className="text-[#2c3440]">
                  • Taste <span className="font-mono-tabular font-semibold">H</span>: Studio-Rahmen ein-/ausblenden
                </p>
                <p className="text-[#2c3440]">
                  • Sprachagent: Unten auf „Live-Agent“ klicken und direkt sprechen oder Befehle tippen.
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Center Scene Title & Right Audio/Lab Shortcuts */}
        <div className="flex items-center gap-3">
          <span className="text-[11px] text-[#3c4552] hidden sm:inline whitespace-nowrap">
            {sceneName} · Bryce 7 Pro Studio
          </span>
          <button
            type="button"
            onClick={onToggleSound}
            title={soundEnabled ? 'Haptische Bryce-Klänge stumm schalten' : 'Haptische Bryce-Klänge aktivieren'}
            className="p-1 rounded hover:bg-[#b8c1cd] text-[#222933]"
          >
            {soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5 opacity-60" />}
          </button>
        </div>
      </div>

      {/* Mode Shelf Tabs (Create | Edit | Sky & Fog) + Lab Launch Buttons */}
      <div className="bryce-chrome px-3 pt-1 pb-1.5 flex flex-col gap-1">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-1">
            {(
              [
                { id: 'create', label: 'Create' },
                { id: 'edit', label: 'Edit' },
                { id: 'sky', label: 'Sky & Fog' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSetShelfMode(tab.id)}
                className={`px-4 py-1 text-xs font-display font-semibold rounded-t-md transition-colors whitespace-nowrap shrink-0 ${
                  shelfMode === tab.id
                    ? 'bryce-btn-active'
                    : 'bryce-btn text-[#1f2630]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Direct access to the 4 iconic Bryce Labs */}
          <div className="flex items-center gap-1.5 overflow-x-auto">
            <button
              type="button"
              onClick={() => onOpenLab('terrain')}
              className="bryce-btn px-2.5 py-1 rounded text-[11px] font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Mountain className="w-3.5 h-3.5 text-[#0f6b48]" />
              Terrain Lab
            </button>
            <button
              type="button"
              onClick={() => onOpenLab('light')}
              className="bryce-btn px-2.5 py-1 rounded text-[11px] font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Sun className="w-3.5 h-3.5 text-[#c7710a]" />
              Light Lab
            </button>
            <button
              type="button"
              onClick={() => onOpenLab('material')}
              className="bryce-btn px-2.5 py-1 rounded text-[11px] font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Palette className="w-3.5 h-3.5 text-[#2d589c]" />
              Material Lab
            </button>
            <button
              type="button"
              onClick={() => onOpenLab('sky')}
              className="bryce-btn px-2.5 py-1 rounded text-[11px] font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Cloud className="w-3.5 h-3.5 text-[#2d7294]" />
              Sky Lab
            </button>
            <button
              type="button"
              onClick={() => onOpenLab('code')}
              className="bryce-btn px-2.5 py-1 rounded text-[11px] font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Code2 className="w-3.5 h-3.5 text-[#0f6b48]" />
              Code Lab{scriptCount > 0 ? ` (${scriptCount})` : ''}
            </button>
          </div>
        </div>

        {/* Context Shelf Tray */}
        <div className="bryce-shelf-tray rounded px-2 py-1 min-h-[44px] flex items-center gap-1 overflow-x-auto">
          {shelfMode === 'create' && (
            <div className="flex items-center gap-1">
              {CREATE_ITEMS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() =>
                    onCreateObject(item.kind, {
                      lightType: item.lightType,
                      terrainPresetId: item.terrainPresetId,
                    })
                  }
                  onMouseEnter={() => onHoverHint(`Create / ${item.label}`)}
                  onMouseLeave={() => onHoverHint(null)}
                  title={item.label}
                  className="group flex flex-col items-center justify-center px-1.5 py-0.5 rounded hover:bg-[#cfd9e4] active:scale-95 transition-transform shrink-0"
                >
                  {item.svg}
                  <span className="text-[9px] font-medium text-[#2c3542] leading-tight whitespace-nowrap max-w-[58px] truncate">
                    {item.label}
                  </span>
                </button>
              ))}
            </div>
          )}

          {shelfMode === 'edit' && (
            <div className="flex items-center gap-3 w-full text-[11px] text-[#1c232d] flex-wrap">
              {selectedObject ? (
                <>
                  <div className="font-semibold text-[#0d5e40] whitespace-nowrap pr-2 border-r border-[#9aa5b3]">
                    {selectedObject.name}
                  </div>

                  {/* Position */}
                  <div className="flex items-center gap-1">
                    <span className="text-[10px] font-semibold text-[#4b5666]">Pos</span>
                    {(['X', 'Y', 'Z'] as const).map((axis, idx) => (
                      <label key={axis} className="flex items-center gap-0.5">
                        <span className="text-[10px] text-[#5c6778]">{axis}</span>
                        <input
                          type="number"
                          step="0.5"
                          value={Number(selectedObject.position[idx].toFixed(1))}
                          onChange={(e) => {
                            const next: [number, number, number] = [...selectedObject.position];
                            next[idx] = Number(e.target.value) || 0;
                            onUpdateObject(selectedObject.id, { position: next });
                          }}
                          className="w-12 px-1 py-0.5 bg-white border border-[#8e98a6] rounded text-[11px] font-mono-tabular text-[#171c23]"
                        />
                      </label>
                    ))}
                  </div>

                  {/* Rotation Y & Scale */}
                  <div className="flex items-center gap-1">
                    <span className="text-[10px] font-semibold text-[#4b5666]">Rot Y</span>
                    <input
                      type="number"
                      step="5"
                      value={Math.round(selectedObject.rotation[1])}
                      onChange={(e) => {
                        const next: [number, number, number] = [...selectedObject.rotation];
                        next[1] = Number(e.target.value) || 0;
                        onUpdateObject(selectedObject.id, { rotation: next });
                      }}
                      className="w-12 px-1 py-0.5 bg-white border border-[#8e98a6] rounded text-[11px] font-mono-tabular text-[#171c23]"
                    />
                  </div>

                  <div className="flex items-center gap-1">
                    <span className="text-[10px] font-semibold text-[#4b5666]">Scale</span>
                    <input
                      type="number"
                      step="0.5"
                      min="0.2"
                      value={Number(selectedObject.scale[0].toFixed(1))}
                      onChange={(e) => {
                        const val = Math.max(0.2, Number(e.target.value) || 1);
                        if (selectedObject.kind === 'terrain' || selectedObject.kind === 'tiled_terrain') {
                          onUpdateObject(selectedObject.id, { scale: [val, 1, val] });
                        } else {
                          onUpdateObject(selectedObject.id, { scale: [val, val, val] });
                        }
                      }}
                      className="w-12 px-1 py-0.5 bg-white border border-[#8e98a6] rounded text-[11px] font-mono-tabular text-[#171c23]"
                    />
                  </div>

                  {/* Boolean Role */}
                  <div className="flex items-center gap-1">
                    <span className="text-[10px] font-semibold text-[#4b5666]">Boolean</span>
                    <select
                      value={selectedObject.booleanRole}
                      onChange={(e) =>
                        onUpdateObject(selectedObject.id, { booleanRole: e.target.value as BooleanRole })
                      }
                      className="px-1.5 py-0.5 bg-white border border-[#8e98a6] rounded text-[11px] text-[#171c23]"
                    >
                      <option value="neutral">Neutral</option>
                      <option value="positive">Positive</option>
                      <option value="negative">Negative</option>
                      <option value="intersect">Intersect</option>
                    </select>
                  </div>

                  <div className="flex items-center gap-1 ml-auto">
                    {(selectedObject.kind === 'terrain' || selectedObject.kind === 'tiled_terrain') && (
                      <button
                        type="button"
                        onClick={() => onOpenLab('terrain')}
                        className="bryce-btn px-2 py-0.5 rounded text-[11px] font-semibold flex items-center gap-1"
                      >
                        <Mountain className="w-3 h-3" /> E · Terrain
                      </button>
                    )}
                    {selectedObject.kind === 'light' && (
                      <button
                        type="button"
                        onClick={() => onOpenLab('light')}
                        className="bryce-btn px-2 py-0.5 rounded text-[11px] font-semibold flex items-center gap-1"
                      >
                        <Sun className="w-3 h-3" /> E · Light
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onOpenLab('material')}
                      className="bryce-btn px-2 py-0.5 rounded text-[11px] font-semibold flex items-center gap-1"
                    >
                      <Layers className="w-3 h-3" /> M · Material
                    </button>
                    <button
                      type="button"
                      onClick={onDuplicateSelected}
                      title="Duplizieren"
                      className="bryce-btn p-1 rounded"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={onDeleteSelected}
                      title="Löschen"
                      className="bryce-btn p-1 rounded hover:text-[#a62c2c]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </>
              ) : (
                <span className="text-[#4a5565] text-xs">
                  Klicke auf ein 3D-Objekt im Viewport oder in der Objektablage unten, um es hier zu transformieren.
                </span>
              )}
            </div>
          )}

          {shelfMode === 'sky' && (
            <div className="flex items-center gap-3 w-full text-[11px] text-[#1c232d] overflow-x-auto">
              <select
                value={sky.presetId}
                onChange={(e) => onSelectSkyPreset(e.target.value)}
                className="px-2 py-1 bg-white border border-[#8e98a6] rounded text-[11px] font-medium text-[#171c23] max-w-[205px]"
              >
                {SKY_PRESETS.map((p) => (
                  <option key={p.presetId} value={p.presetId}>
                    {p.name}
                  </option>
                ))}
              </select>

              <label className="flex items-center gap-1.5 whitespace-nowrap">
                <span className="text-[10px] font-semibold text-[#475261]">Sonne</span>
                <input
                  type="range"
                  min={-2}
                  max={85}
                  value={sky.sunAltitude}
                  onChange={(e) => onUpdateSky({ sunAltitude: Number(e.target.value) })}
                  className="bryce-slider w-20"
                />
                <span className="font-mono-tabular text-[10px] w-7">{Math.round(sky.sunAltitude)}°</span>
              </label>

              <label className="flex items-center gap-1.5 whitespace-nowrap">
                <span className="text-[10px] font-semibold text-[#475261]">Nebel</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={sky.fogDensity}
                  onChange={(e) => onUpdateSky({ fogDensity: Number(e.target.value) })}
                  className="bryce-slider w-20"
                />
              </label>

              <label className="flex items-center gap-1.5 whitespace-nowrap">
                <span className="text-[10px] font-semibold text-[#475261]">Wolken</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={sky.cloudCoverage}
                  onChange={(e) => onUpdateSky({ cloudCoverage: Number(e.target.value) })}
                  className="bryce-slider w-20"
                />
              </label>

              <button
                type="button"
                onClick={() => onUpdateSky({ hyperspaceMode: !sky.hyperspaceMode })}
                className={`px-2.5 py-1 rounded text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap shrink-0 ${
                  sky.hyperspaceMode ? 'bryce-btn-active' : 'bryce-btn'
                }`}
              >
                <Sparkles className="w-3 h-3" /> Hyperspace
              </button>

              <button
                type="button"
                onClick={() => onOpenLab('sky')}
                className="bryce-btn px-2.5 py-1 rounded text-[11px] font-semibold ml-auto whitespace-nowrap shrink-0 flex items-center gap-1"
              >
                <Waves className="w-3 h-3" /> Sky & Fog Lab
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
