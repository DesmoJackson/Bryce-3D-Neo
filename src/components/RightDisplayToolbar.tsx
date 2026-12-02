import React from 'react';
import { CoordinateSpace, DisplayMode } from '../types/bryce';
import {
  Box,
  Crosshair,
  Eraser,
  Globe,
  Grid3x3,
  Layers,
  Maximize2,
  MousePointer2,
  Scan,
  Sparkles,
} from 'lucide-react';

interface RightDisplayToolbarProps {
  displayMode: DisplayMode;
  showGrid: boolean;
  coordSpace: CoordinateSpace;
  hasSelection: boolean;
  onSetDisplayMode: (mode: DisplayMode) => void;
  onToggleGrid: () => void;
  onToggleCoordSpace: () => void;
  onFocusSelected: () => void;
  onDeselectAll: () => void;
  onToggleZen: () => void;
  onHoverHint: (hint: string | null) => void;
}

export const RightDisplayToolbar: React.FC<RightDisplayToolbarProps> = ({
  displayMode,
  showGrid,
  coordSpace,
  hasSelection,
  onSetDisplayMode,
  onToggleGrid,
  onToggleCoordSpace,
  onFocusSelected,
  onDeselectAll,
  onToggleZen,
  onHoverHint,
}) => {
  return (
    <aside className="w-[42px] shrink-0 bryce-chrome flex flex-col items-center justify-between py-2 px-1 z-20 border-l border-[#6b7480]">
      <div className="flex flex-col items-center gap-1.5">
        <button
          type="button"
          onClick={onDeselectAll}
          onMouseEnter={() => onHoverHint('Auswahl-Werkzeug aktiv')}
          onMouseLeave={() => onHoverHint(null)}
          title="Selektieren"
          className="bryce-btn-active w-8 h-8 rounded flex items-center justify-center"
        >
          <MousePointer2 className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={onDeselectAll}
          disabled={!hasSelection}
          onMouseEnter={() => onHoverHint('Auswahl aufheben')}
          onMouseLeave={() => onHoverHint(null)}
          title="Deselektieren"
          className="bryce-btn w-8 h-8 rounded flex items-center justify-center disabled:opacity-40"
        >
          <Eraser className="w-4 h-4" />
        </button>

        <div className="w-6 border-t border-[#8b94a1] my-0.5" />

        {/* Display Modes */}
        <button
          type="button"
          onClick={() => onSetDisplayMode('wireframe')}
          onMouseEnter={() => onHoverHint('Darstellung: Drahtgitter (Wireframe)')}
          onMouseLeave={() => onHoverHint(null)}
          title="Wireframe"
          className={`w-8 h-8 rounded flex items-center justify-center ${
            displayMode === 'wireframe' ? 'bryce-btn-active' : 'bryce-btn'
          }`}
        >
          <Scan className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={() => onSetDisplayMode('bbox')}
          onMouseEnter={() => onHoverHint('Darstellung: Bounding-Box')}
          onMouseLeave={() => onHoverHint(null)}
          title="Bounding Box"
          className={`w-8 h-8 rounded flex items-center justify-center ${
            displayMode === 'bbox' ? 'bryce-btn-active' : 'bryce-btn'
          }`}
        >
          <Box className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={() => onSetDisplayMode('smooth')}
          onMouseEnter={() => onHoverHint('Darstellung: Smooth Shaded')}
          onMouseLeave={() => onHoverHint(null)}
          title="Smooth Shaded"
          className={`w-8 h-8 rounded flex items-center justify-center ${
            displayMode === 'smooth' ? 'bryce-btn-active' : 'bryce-btn'
          }`}
        >
          <Layers className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={() => onSetDisplayMode('textured')}
          onMouseEnter={() => onHoverHint('Darstellung: Textured PBR Shaded')}
          onMouseLeave={() => onHoverHint(null)}
          title="Textured Shaded"
          className={`w-8 h-8 rounded flex items-center justify-center ${
            displayMode === 'textured' ? 'bryce-btn-active' : 'bryce-btn'
          }`}
        >
          <Sparkles className="w-4 h-4" />
        </button>

        <div className="w-6 border-t border-[#8b94a1] my-0.5" />

        <button
          type="button"
          onClick={onToggleGrid}
          onMouseEnter={() => onHoverHint(`Bodenraster: ${showGrid ? 'Ein' : 'Aus'}`)}
          onMouseLeave={() => onHoverHint(null)}
          title="Bodenraster umschalten"
          className={`w-8 h-8 rounded flex items-center justify-center ${
            showGrid ? 'bryce-btn-active' : 'bryce-btn'
          }`}
        >
          <Grid3x3 className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={onFocusSelected}
          onMouseEnter={() => onHoverHint('Kamera auf selektiertes Objekt fokussieren')}
          onMouseLeave={() => onHoverHint(null)}
          title="Objekt fokussieren"
          className="bryce-btn w-8 h-8 rounded flex items-center justify-center"
        >
          <Crosshair className="w-4 h-4" />
        </button>
      </div>

      {/* Bottom: World/Local Space + Zen Fullscreen */}
      <div className="flex flex-col items-center gap-1.5">
        <button
          type="button"
          onClick={onToggleCoordSpace}
          onMouseEnter={() =>
            onHoverHint(`Koordinatensystem: ${coordSpace === 'world' ? 'Welt-Raum' : 'Lokal-Raum'}`)
          }
          onMouseLeave={() => onHoverHint(null)}
          title={`Koordinatensystem (${coordSpace})`}
          className={`w-8 h-8 rounded flex items-center justify-center ${
            coordSpace === 'local' ? 'bryce-btn-active' : 'bryce-btn'
          }`}
        >
          <Globe className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={onToggleZen}
          onMouseEnter={() => onHoverHint('Vollbild / Zen-Ansicht (Taste H)')}
          onMouseLeave={() => onHoverHint(null)}
          title="Zen-Modus (H)"
          className="bryce-btn w-8 h-8 rounded flex items-center justify-center"
        >
          <Maximize2 className="w-3.5 h-3.5" />
        </button>
      </div>
    </aside>
  );
};
