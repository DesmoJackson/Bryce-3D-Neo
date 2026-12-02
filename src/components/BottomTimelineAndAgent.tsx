import React, { useState } from 'react';
import { AgentActionLog, SceneObject } from '../types/bryce';
import {
  ChevronLeft,
  ChevronRight,
  Code2,
  Eye,
  KeyRound,
  Mic,
  MicOff,
  Pause,
  Play,
  Repeat,
  Send,
  SkipBack,
  SkipForward,
  Terminal,
} from 'lucide-react';

interface BottomTimelineAndAgentProps {
  sceneName: string;
  hoverHint: string | null;
  objects: SceneObject[];
  selectedId: string | null;
  timelineTime: number;
  isPlaying: boolean;
  isLooping: boolean;
  keyframeTimes: number[];
  liveStatus: 'disconnected' | 'connecting' | 'listening' | 'thinking' | 'error';
  liveError: string | null;
  micLevel: number;
  visionEnabled: boolean;
  lastTranscript: string;
  agentBusy: boolean;
  actionLogs: AgentActionLog[];
  scriptCount: number;
  onSelectObject: (id: string) => void;
  onSetTimelineTime: (t: number) => void;
  onTogglePlay: () => void;
  onToggleLoop: () => void;
  onAddKeyframe: () => void;
  onToggleLiveVoice: () => void;
  onToggleVision: () => void;
  onOpenCodeLab: () => void;
  onSubmitTextCommand: (text: string) => void;
}

function formatTimecode(sec: number): string {
  const clamped = Math.max(0, sec);
  const mins = Math.floor(clamped / 60);
  const secs = Math.floor(clamped % 60);
  const frames = Math.floor((clamped % 1) * 24);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `00:${pad(mins)}:${pad(secs)}.${pad(frames)}`;
}

export const BottomTimelineAndAgent: React.FC<BottomTimelineAndAgentProps> = ({
  sceneName,
  hoverHint,
  objects,
  selectedId,
  timelineTime,
  isPlaying,
  isLooping,
  keyframeTimes,
  liveStatus,
  liveError,
  micLevel,
  visionEnabled,
  lastTranscript,
  agentBusy,
  actionLogs,
  scriptCount,
  onSelectObject,
  onSetTimelineTime,
  onTogglePlay,
  onToggleLoop,
  onAddKeyframe,
  onToggleLiveVoice,
  onToggleVision,
  onOpenCodeLab,
  onSubmitTextCommand,
}) => {
  const [commandText, setCommandText] = useState('');
  const [showLogPopover, setShowLogPopover] = useState(false);

  const selectedObj = objects.find((o) => o.id === selectedId) ?? null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = commandText.trim();
    if (!trimmed || agentBusy) return;
    onSubmitTextCommand(trimmed);
    setCommandText('');
  };

  const liveActive = liveStatus === 'listening' || liveStatus === 'thinking' || liveStatus === 'connecting';

  const statusText = hoverHint
    ? hoverHint
    : selectedObj
      ? `${selectedObj.name} · X ${selectedObj.position[0].toFixed(1)} Y ${selectedObj.position[1].toFixed(1)} Z ${selectedObj.position[2].toFixed(1)}`
      : `${sceneName} · ${objects.length} Objekte`;

  return (
    <footer className="w-full shrink-0 z-30 select-none flex flex-col">
      {/* Row 1: Real-Time AI Co-Pilot Cockpit (Voice Live + Text Command) */}
      <div className="bg-[#1b222b] border-t border-[#4b5563] px-3 py-1.5 flex items-center gap-2.5 text-xs text-[#eef2f6] relative">
        {/* Live Voice Toggle */}
        <button
          type="button"
          onClick={onToggleLiveVoice}
          className={`px-3 py-1.5 rounded-full font-display font-semibold text-xs flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
            liveActive
              ? 'bryce-jade-pill text-white'
              : 'bg-[#2c3542] hover:bg-[#374252] border border-[#566273] text-[#eef2f6]'
          }`}
        >
          {liveActive ? <Mic className="w-3.5 h-3.5" /> : <MicOff className="w-3.5 h-3.5 text-[#9fb0c4]" />}
          {liveStatus === 'connecting'
            ? 'Verbinde...'
            : liveStatus === 'thinking'
              ? 'Agent arbeitet'
              : liveStatus === 'listening'
                ? 'Live-Agent aktiv'
                : 'Live-Agent starten'}
        </button>

        {/* Subtle audio level meter when live */}
        {liveActive && (
          <div
            className="w-14 h-2.5 rounded-full bg-[#11161d] border border-[#3a4554] overflow-hidden shrink-0"
            title="Mikrofonpegel"
          >
            <div
              className="h-full bg-[#34c78e] transition-all duration-75"
              style={{ width: `${Math.min(100, Math.max(8, Math.round(micLevel * 100)))}%` }}
            />
          </div>
        )}

        {/* Viewport Vision Sync toggle */}
        <button
          type="button"
          onClick={onToggleVision}
          title="Wenn aktiv, sieht der Live-Sprachagent zusätzlich den aktuellen 3D-Viewport"
          className={`px-2 py-1 rounded text-[11px] flex items-center gap-1 whitespace-nowrap shrink-0 border ${
            visionEnabled
              ? 'bg-[#123d2d] border-[#27a173] text-[#7ff0c4]'
              : 'bg-[#252d38] border-[#445061] text-[#a5b2c2]'
          }`}
        >
          <Eye className="w-3.5 h-3.5" />
          <span className="hidden md:inline">Viewport-Sicht</span>
        </button>

        {/* Text Command Bar (routes directly into active Live Voice session when connected!) */}
        <form onSubmit={handleSubmit} className="flex-1 flex items-center gap-1.5 min-w-[200px]">
          <input
            type="text"
            value={commandText}
            onChange={(e) => setCommandText(e.target.value)}
            placeholder={
              liveStatus === 'listening' || liveStatus === 'thinking'
                ? 'Direkt in die Live-Sitzung senden: z. B. „Codiere einen rotierenden 4D-Fraktal-Hypercube“'
                : 'Sprach- oder Code-Befehl: z. B. „Programmiere einen 4D-Hypercube über dem Eisberg und öffne das Code Lab“'
            }
            className="w-full px-3 py-1.5 rounded bg-[#11161d] border border-[#445061] focus:border-[#34c78e] focus:outline-none text-xs text-[#eef2f6] placeholder:text-[#7e8c9e]"
          />
          <button
            type="submit"
            disabled={agentBusy || !commandText.trim()}
            className="bryce-jade-pill px-3 py-1.5 rounded text-xs font-semibold text-white flex items-center gap-1 whitespace-nowrap shrink-0 disabled:opacity-45"
          >
            <Send className="w-3.5 h-3.5" />
            {agentBusy ? 'Führt aus...' : liveStatus === 'listening' ? 'An Live senden' : 'Ausführen'}
          </button>
        </form>

        {/* Quick Code Lab & Memory Shortcut */}
        <button
          type="button"
          onClick={onOpenCodeLab}
          title="Virtuelle 3D-Programmierumgebung & Agenten-Gedächtnis öffnen"
          className="px-2 py-1 rounded bg-[#252d38] hover:bg-[#313b4a] border border-[#495566] text-[11px] text-[#cfd8e3] flex items-center gap-1 whitespace-nowrap shrink-0"
        >
          <Code2 className="w-3.5 h-3.5 text-[#5de0ad]" />
          <span className="hidden md:inline">Sandbox</span>
          <span className="font-mono-tabular text-[#7ff0c4]">{scriptCount}</span>
        </button>

        {/* Compact Live Transcript / Error & Action Log button */}
        <div className="hidden lg:flex items-center gap-2 max-w-[260px] shrink-0">
          {liveError ? (
            <span className="text-[11px] text-[#ff9a85] truncate" title={liveError}>
              {liveError}
            </span>
          ) : (
            <span className="text-[11px] text-[#b4c2d1] truncate" title={lastTranscript}>
              {lastTranscript || 'Bereit für Echtzeit-Kollaboration'}
            </span>
          )}
        </div>

        <div className="relative shrink-0">
          <button
            type="button"
            onClick={() => setShowLogPopover((v) => !v)}
            title="Agenten-Protokoll anzeigen"
            className="px-2 py-1 rounded bg-[#252d38] hover:bg-[#313b4a] border border-[#495566] text-[11px] text-[#cfd8e3] flex items-center gap-1 whitespace-nowrap"
          >
            <Terminal className="w-3.5 h-3.5 text-[#5de0ad]" />
            <span className="font-mono-tabular">{actionLogs.length}</span>
          </button>

          {showLogPopover && (
            <div className="absolute right-0 bottom-full mb-2 w-80 max-h-64 overflow-y-auto bryce-recess rounded-md shadow-2xl p-2.5 z-50 space-y-1.5">
              <div className="flex items-center justify-between pb-1 border-b border-[#3a4452]">
                <span className="font-display font-semibold text-xs text-[#7ff0c4]">
                  Gemeinsames Aktivitäts-Protokoll
                </span>
                <button
                  type="button"
                  onClick={() => setShowLogPopover(false)}
                  className="text-[11px] text-[#9fb0c4] hover:text-white"
                >
                  Schließen
                </button>
              </div>
              {actionLogs.length === 0 ? (
                <p className="text-[11px] text-[#8d9bab]">Noch keine Agenten-Aktionen ausgeführt.</p>
              ) : (
                actionLogs.slice(0, 15).map((log) => (
                  <div key={log.id} className="text-[11px] border-b border-[#2b3440] pb-1 last:border-none">
                    <div className="flex items-center justify-between text-[10px] text-[#8ea0b5]">
                      <span>{log.source === 'voice' ? 'Sprach-Agent' : log.source === 'text' ? 'Text-Agent' : 'Operator'}</span>
                      <span className="font-mono-tabular">{log.timestamp}</span>
                    </div>
                    <p className="text-[#e6edf5] leading-snug">{log.summary}</p>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>

      {/* Row 2: Classic Bryce 7 Pro Status, Timeline, Object Quick-Shelf & VCR Transport */}
      <div className="bryce-chrome h-9 px-3 flex items-center justify-between gap-3 text-[11px]">
        {/* Left: Status & Timecode */}
        <div className="flex items-center gap-2 min-w-[210px] max-w-[300px] shrink-0">
          <span className="font-mono-tabular text-[11px] font-semibold text-[#0d573b] bg-[#e6edf2] border border-[#8e98a6] px-1.5 py-0.5 rounded shrink-0">
            {formatTimecode(timelineTime)}
          </span>
          <span className="truncate font-medium text-[#1b222c]" title={statusText}>
            {statusText}
          </span>
        </div>

        {/* Center-Left: Timeline Scrubber with Keyframe markers */}
        <div className="flex items-center gap-2 flex-1 max-w-[290px]">
          <button
            type="button"
            onClick={onAddKeyframe}
            title="Animations-Keyframe an aktueller Zeit setzen"
            className="bryce-btn px-1.5 py-1 rounded flex items-center gap-1 text-[10px] font-semibold shrink-0"
          >
            <KeyRound className="w-3 h-3 text-[#b8670a]" />
            Key
          </button>
          <div className="relative flex-1 flex items-center">
            <input
              type="range"
              min={0}
              max={10}
              step={0.05}
              value={timelineTime}
              onChange={(e) => onSetTimelineTime(Number(e.target.value))}
              className="bryce-slider w-full"
            />
            {keyframeTimes.map((kt) => (
              <span
                key={kt}
                style={{ left: `${(kt / 10) * 100}%` }}
                className="pointer-events-none absolute top-3.5 -translate-x-1/2 w-1.5 h-1.5 rotate-45 bg-[#e67e22]"
              />
            ))}
          </div>
        </div>

        {/* Center-Right: Object Quick-Shelf */}
        <div className="hidden xl:flex items-center gap-1 max-w-[340px] overflow-x-auto py-0.5">
          {objects.map((obj) => (
            <button
              key={obj.id}
              type="button"
              onClick={() => onSelectObject(obj.id)}
              className={`px-2 py-0.5 rounded text-[10px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                selectedId === obj.id
                  ? 'bryce-btn-active'
                  : 'bg-[#e1e6ec] hover:bg-[#cdd5df] border border-[#8a94a3] text-[#1c232d]'
              }`}
            >
              {obj.name}
            </button>
          ))}
        </div>

        {/* Right: VCR Animation Transport */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => onSetTimelineTime(0)}
            title="Zum Anfang (00:00:00.00)"
            className="bryce-btn p-1 rounded"
          >
            <SkipBack className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onSetTimelineTime(Math.max(0, timelineTime - 0.25))}
            title="Einen Schritt zurück"
            className="bryce-btn p-1 rounded"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onTogglePlay}
            title={isPlaying ? 'Pause' : 'Animation abspielen'}
            className={`px-2 py-1 rounded flex items-center gap-1 ${
              isPlaying ? 'bryce-btn-active' : 'bryce-btn'
            }`}
          >
            {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={() => onSetTimelineTime(Math.min(10, timelineTime + 0.25))}
            title="Einen Schritt vor"
            className="bryce-btn p-1 rounded"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onSetTimelineTime(10)}
            title="Zum Ende"
            className="bryce-btn p-1 rounded"
          >
            <SkipForward className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onToggleLoop}
            title="Schleife (Loop)"
            className={`p-1 rounded ${isLooping ? 'bryce-btn-active' : 'bryce-btn'}`}
          >
            <Repeat className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </footer>
  );
};
