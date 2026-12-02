import React, { useRef, useState } from 'react';
import {
  CameraState,
  CameraViewMode,
  NanoPreviewOptions,
  RenderResolution,
} from '../types/bryce';
import { FOV_PEARLS, RENDER_RESOLUTIONS } from '../data/presets';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  RotateCcw,
  RotateCw,
  Box,
  Play,
} from 'lucide-react';

interface LeftCameraColumnProps {
  nanoFrameUrl: string | null;
  nanoOptions: NanoPreviewOptions;
  cameraState: CameraState;
  canUndoCamera: boolean;
  canRedoCamera: boolean;
  selectedResolution: RenderResolution;
  isRendering: boolean;
  renderProgress: number;
  onTriggerRender: () => void;
  onSelectResolution: (res: RenderResolution) => void;
  onToggleNanoOption: (key: keyof NanoPreviewOptions) => void;
  onCameraUndo: () => void;
  onCameraRedo: () => void;
  onCycleViewMode: () => void;
  onPanCamera: (dx: number, dy: number, dz: number) => void;
  onOrbitCamera: (dAzimuthDeg: number, dPolarDeg: number) => void;
  onSelectFovPearl: (pearlIndex: number) => void;
  onHoverHint: (hint: string | null) => void;
}

const VIEW_LABELS: Record<CameraViewMode, string> = {
  perspective: 'Perspective',
  director: "Director's",
  top: 'Top View',
  front: 'Front View',
  right: 'Right View',
  left: 'Left View',
};

export const LeftCameraColumn: React.FC<LeftCameraColumnProps> = ({
  nanoFrameUrl,
  nanoOptions,
  cameraState,
  canUndoCamera,
  canRedoCamera,
  selectedResolution,
  isRendering,
  renderProgress,
  onTriggerRender,
  onSelectResolution,
  onToggleNanoOption,
  onCameraUndo,
  onCameraRedo,
  onCycleViewMode,
  onPanCamera,
  onOrbitCamera,
  onSelectFovPearl,
  onHoverHint,
}) => {
  const [resMenuOpen, setResMenuOpen] = useState(false);
  const trackballDragRef = useRef<{ active: boolean; x: number; y: number }>({
    active: false,
    x: 0,
    y: 0,
  });

  const handleTrackballDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    trackballDragRef.current = { active: true, x: e.clientX, y: e.clientY };
  };

  const handleTrackballMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!trackballDragRef.current.active) return;
    const dx = e.clientX - trackballDragRef.current.x;
    const dy = e.clientY - trackballDragRef.current.y;
    trackballDragRef.current.x = e.clientX;
    trackballDragRef.current.y = e.clientY;
    if (Math.abs(dx) > 0 || Math.abs(dy) > 0) {
      onOrbitCamera(dx * 0.65, dy * 0.45);
    }
  };

  const handleTrackballUp = (e: React.PointerEvent<HTMLDivElement>) => {
    trackballDragRef.current.active = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const nanoButtons: Array<{ key: keyof NanoPreviewOptions; label: string; short: string }> = [
    { key: 'wireframe', label: 'Wireframe-Vorschau', short: 'W' },
    { key: 'shaded', label: 'Schattierung', short: 'S' },
    { key: 'skyOnly', label: 'Nur Himmel', short: 'H' },
    { key: 'textures', label: 'Texturen', short: 'T' },
    { key: 'lighting', label: 'Beleuchtung', short: 'L' },
    { key: 'fog', label: 'Nebel & Dunst', short: 'F' },
    { key: 'highQuality', label: 'HD-Render', short: 'Q' },
  ];

  return (
    <aside className="w-[152px] shrink-0 bryce-chrome-vertical flex flex-col items-center justify-between py-2 px-2 z-20 overflow-y-auto">
      {/* 1. Nano-Preview & Iconic Green Jade Render Pill */}
      <div className="w-full flex flex-col items-center gap-1.5">
        <div className="w-full flex items-stretch gap-1">
          {/* Vertical 7 mini selector pills */}
          <div className="flex flex-col justify-between gap-0.5 py-0.5">
            {nanoButtons.map((btn) => {
              const active = nanoOptions[btn.key];
              return (
                <button
                  key={btn.key}
                  type="button"
                  onClick={() => onToggleNanoOption(btn.key)}
                  onMouseEnter={() => onHoverHint(`Nano-Preview / ${btn.label}`)}
                  onMouseLeave={() => onHoverHint(null)}
                  title={btn.label}
                  className={`w-3.5 h-3 rounded-[2px] text-[8px] font-bold leading-none flex items-center justify-center border transition-colors ${
                    active
                      ? 'bg-[#1a9467] border-[#0a422d] text-white'
                      : 'bg-[#9da6b3] border-[#646d7a] text-[#28303b]'
                  }`}
                >
                  {btn.short}
                </button>
              );
            })}
          </div>

          {/* Nano-Preview Monitor */}
          <div className="flex-1 flex flex-col gap-1">
            <div className="bryce-recess rounded overflow-hidden w-full h-[72px] relative flex items-center justify-center">
              {nanoFrameUrl ? (
                <img
                  src={nanoFrameUrl}
                  alt="Bryce Nano-Preview"
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full bg-gradient-to-b from-[#1f5ea8] via-[#8cc0e0] to-[#1d394c]" />
              )}
              {isRendering && (
                <div
                  className="absolute inset-x-0 top-0 bg-[#34c78e]/25 border-b border-[#6ae6b4]"
                  style={{ height: `${renderProgress}%` }}
                />
              )}
            </div>

            {/* Iconic Green Jade Render Pill + Resolution Dropdown */}
            <div className="flex items-center justify-between gap-1 relative">
              <button
                type="button"
                onClick={onTriggerRender}
                disabled={isRendering}
                onMouseEnter={() =>
                  onHoverHint(`HD-PNG Rendern (${selectedResolution.width}×${selectedResolution.height})`)
                }
                onMouseLeave={() => onHoverHint(null)}
                className="bryce-jade-pill flex-1 h-7 rounded-full flex items-center justify-center gap-1 text-[10px] font-display font-semibold text-white tracking-wide disabled:opacity-60"
              >
                <Play className="w-3 h-3 fill-white" />
                {isRendering ? `${Math.round(renderProgress)}%` : 'Render'}
              </button>

              <button
                type="button"
                onClick={() => setResMenuOpen((v) => !v)}
                title="Render-Auflösung wählen"
                className="bryce-btn w-6 h-7 rounded flex items-center justify-center"
              >
                <ChevronDown className="w-3.5 h-3.5" />
              </button>

              {resMenuOpen && (
                <div className="absolute left-0 top-full mt-1 w-48 bryce-chrome rounded shadow-xl py-1 z-50 text-[11px]">
                  <div className="px-2.5 py-1 text-[10px] font-semibold text-[#475261] border-b border-[#8e98a6]">
                    PNG Render-Auflösung
                  </div>
                  {RENDER_RESOLUTIONS.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => {
                        onSelectResolution(r);
                        setResMenuOpen(false);
                      }}
                      className={`w-full text-left px-2.5 py-1.5 hover:bg-[#1e2630] hover:text-white ${
                        selectedResolution.id === r.id ? 'font-bold text-[#0e6342]' : ''
                      }`}
                    >
                      {r.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* 2. Camera Undo/Redo + Director's View Pedestal */}
      <div className="w-full flex flex-col items-center gap-2 pt-2 border-t border-[#919aa6]">
        <div className="flex items-center justify-center gap-2 w-full">
          <button
            type="button"
            disabled={!canUndoCamera}
            onClick={onCameraUndo}
            onMouseEnter={() => onHoverHint('Kamera Undo')}
            onMouseLeave={() => onHoverHint(null)}
            title="Kamera zurück"
            className="bryce-btn px-2 py-1 rounded-full disabled:opacity-35"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            disabled={!canRedoCamera}
            onClick={onCameraRedo}
            onMouseEnter={() => onHoverHint('Kamera Redo')}
            onMouseLeave={() => onHoverHint(null)}
            title="Kamera vorwärts"
            className="bryce-btn px-2 py-1 rounded-full disabled:opacity-35"
          >
            <RotateCw className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* View Pedestal Cube */}
        <button
          type="button"
          onClick={onCycleViewMode}
          onMouseEnter={() => onHoverHint(`Ansicht wechseln (${VIEW_LABELS[cameraState.viewMode]})`)}
          onMouseLeave={() => onHoverHint(null)}
          className="w-full bryce-btn rounded-md px-2 py-1.5 flex items-center justify-center gap-1.5 text-[11px] font-semibold"
        >
          <Box className="w-4 h-4 text-[#0f6b48]" />
          <span className="truncate">{VIEW_LABELS[cameraState.viewMode]}</span>
        </button>
      </div>

      {/* 3. Emerald Pan / Dolly Cross + Elevate Pedestal */}
      <div className="w-full flex items-center justify-between gap-1 pt-2 border-t border-[#919aa6]">
        {/* 4-Way Pan Cross */}
        <div className="grid grid-cols-3 grid-rows-3 gap-0.5 w-[74px] h-[74px] items-center justify-items-center">
          <div />
          <button
            type="button"
            onClick={() => onPanCamera(0, 0, -4)}
            onMouseEnter={() => onHoverHint('Kamera Dolly vorwärts')}
            onMouseLeave={() => onHoverHint(null)}
            title="Vorwärts (Dolly)"
            className="bryce-btn w-6 h-6 rounded flex items-center justify-center text-[#0e6342]"
          >
            <ChevronUp className="w-3.5 h-3.5" />
          </button>
          <div />

          <button
            type="button"
            onClick={() => onPanCamera(-4, 0, 0)}
            onMouseEnter={() => onHoverHint('Kamera nach links (Truck)')}
            onMouseLeave={() => onHoverHint(null)}
            title="Links"
            className="bryce-btn w-6 h-6 rounded flex items-center justify-center text-[#0e6342]"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
          <div className="w-4 h-4 rounded-full bryce-jade-marble" title="Pan-Zentrum" />
          <button
            type="button"
            onClick={() => onPanCamera(4, 0, 0)}
            onMouseEnter={() => onHoverHint('Kamera nach rechts (Truck)')}
            onMouseLeave={() => onHoverHint(null)}
            title="Rechts"
            className="bryce-btn w-6 h-6 rounded flex items-center justify-center text-[#0e6342]"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>

          <div />
          <button
            type="button"
            onClick={() => onPanCamera(0, 0, 4)}
            onMouseEnter={() => onHoverHint('Kamera Dolly rückwärts')}
            onMouseLeave={() => onHoverHint(null)}
            title="Rückwärts (Dolly)"
            className="bryce-btn w-6 h-6 rounded flex items-center justify-center text-[#0e6342]"
          >
            <ChevronDown className="w-3.5 h-3.5" />
          </button>
          <div />
        </div>

        {/* Vertical Elevate / Pedestal Column */}
        <div className="flex flex-col items-center justify-between h-[74px] py-0.5">
          <button
            type="button"
            onClick={() => onPanCamera(0, 3, 0)}
            onMouseEnter={() => onHoverHint('Kamera anheben (Elevate +Y)')}
            onMouseLeave={() => onHoverHint(null)}
            title="Kamera höher"
            className="bryce-btn w-7 h-6 rounded flex items-center justify-center text-[#0e6342]"
          >
            <ChevronUp className="w-3.5 h-3.5" />
          </button>
          <span className="text-[9px] font-semibold text-[#3f4957]">Elev</span>
          <button
            type="button"
            onClick={() => onPanCamera(0, -3, 0)}
            onMouseEnter={() => onHoverHint('Kamera absenken (Elevate -Y)')}
            onMouseLeave={() => onHoverHint(null)}
            title="Kamera tiefer"
            className="bryce-btn w-7 h-6 rounded flex items-center justify-center text-[#0e6342]"
          >
            <ChevronDown className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* 4. Central Pearl-White Gyroscope Trackball */}
      <div className="w-full flex flex-col items-center gap-1 pt-2 border-t border-[#919aa6]">
        <div
          onPointerDown={handleTrackballDown}
          onPointerMove={handleTrackballMove}
          onPointerUp={handleTrackballUp}
          onMouseEnter={() => onHoverHint('Gyroskop-Trackball ziehen zum Rotieren')}
          onMouseLeave={() => onHoverHint(null)}
          role="slider"
          aria-label="Bryce Kamera-Trackball"
          aria-valuenow={Math.round(cameraState.position[0])}
          tabIndex={0}
          className="bryce-trackball w-[84px] h-[84px] rounded-full relative cursor-grab active:cursor-grabbing flex items-center justify-center touch-none"
        >
          {/* Emerald crosshairs & calibration ring */}
          <div className="w-[70px] h-[70px] rounded-full border border-[#1a9467]/40 pointer-events-none" />
          <div className="absolute inset-x-3 h-[1px] bg-[#1a9467]/50 pointer-events-none" />
          <div className="absolute inset-y-3 w-[1px] bg-[#1a9467]/50 pointer-events-none" />
          <div className="w-3 h-3 rounded-full bryce-jade-marble pointer-events-none" />
        </div>
        <span className="text-[9px] font-semibold text-[#3f4957]">Trackball</span>
      </div>

      {/* 5. Iconic 5-Pearl Jade FOV / Zoom Arc */}
      <div className="w-full flex flex-col items-center gap-1 pt-2 border-t border-[#919aa6]">
        <div className="flex items-end justify-center gap-1.5 h-8">
          {FOV_PEARLS.map((pearl, idx) => {
            const sizes = ['w-3.5 h-3.5', 'w-4 h-4', 'w-5 h-5', 'w-4 h-4', 'w-3.5 h-3.5'];
            const offsets = ['mb-2', 'mb-1', 'mb-0', 'mb-1', 'mb-2'];
            const isActive = cameraState.pearlIndex === idx;
            return (
              <button
                key={pearl.label}
                type="button"
                onClick={() => onSelectFovPearl(idx)}
                onMouseEnter={() => onHoverHint(`Brennweite / ${pearl.label} (FOV ${pearl.fov}°)`)}
                onMouseLeave={() => onHoverHint(null)}
                title={pearl.label}
                className={`rounded-full bryce-jade-marble ${sizes[idx]} ${offsets[idx]} ${
                  isActive ? 'bryce-jade-marble-active' : ''
                }`}
              />
            );
          })}
        </div>
        <span className="text-[9px] font-mono-tabular font-semibold text-[#2a3340]">
          FOV {Math.round(cameraState.fov)}° · {FOV_PEARLS[cameraState.pearlIndex]?.label.split(' ')[0]}mm
        </span>
      </div>
    </aside>
  );
};
