import React, { useEffect, useState } from 'react';
import { MemoryNote, ProceduralScript } from '../../types/bryce';
import { STARTER_SCRIPT_TEMPLATES } from '../../engine/scriptSandbox';
import {
  BookOpen,
  Code2,
  Eye,
  EyeOff,
  Play,
  Plus,
  Sparkles,
  Terminal,
  Trash2,
  X,
} from 'lucide-react';

interface CodeLabModalProps {
  scripts: ProceduralScript[];
  memoryNotes: MemoryNote[];
  workspaceSnapshotJson: string;
  onSaveScript: (script: {
    id?: string;
    name: string;
    description: string;
    code: string;
    enabled?: boolean;
  }) => { ok: boolean; error: string | null; scriptId: string };
  onToggleScript: (id: string) => void;
  onDeleteScript: (id: string) => void;
  onAddMemoryNote: (content: string) => void;
  onClose: () => void;
}

export const CodeLabModal: React.FC<CodeLabModalProps> = ({
  scripts,
  memoryNotes,
  workspaceSnapshotJson,
  onSaveScript,
  onToggleScript,
  onDeleteScript,
  onAddMemoryNote,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<'sandbox' | 'memory'>('sandbox');
  const [selectedId, setSelectedId] = useState<string | null>(scripts[0]?.id ?? null);

  const selectedScript = scripts.find((s) => s.id === selectedId) ?? null;

  const [draftName, setDraftName] = useState<string>(selectedScript?.name ?? 'Neues 3D-Skript');
  const [draftDesc, setDraftDesc] = useState<string>(
    selectedScript?.description ?? 'Algorithmisches Three.js-Objekt in der virtuellen Bryce-Sandbox'
  );
  const [draftCode, setDraftCode] = useState<string>(
    selectedScript?.code ?? STARTER_SCRIPT_TEMPLATES[0].code
  );
  const [statusFeedback, setStatusFeedback] = useState<{ ok: boolean; message: string } | null>(null);
  const [newNoteText, setNewNoteText] = useState('');

  // Sync draft when user picks another script or when the Live Agent creates/updates a script
  useEffect(() => {
    if (selectedScript) {
      setDraftName(selectedScript.name);
      setDraftDesc(selectedScript.description);
      setDraftCode(selectedScript.code);
    }
  }, [selectedScript?.id, selectedScript?.version]);

  // If scripts change and selectedId no longer exists, select latest
  useEffect(() => {
    if (selectedId && !scripts.some((s) => s.id === selectedId)) {
      setSelectedId(scripts[0]?.id ?? null);
    } else if (!selectedId && scripts.length > 0) {
      setSelectedId(scripts[0].id);
    }
  }, [scripts, selectedId]);

  const handleRunSave = () => {
    const res = onSaveScript({
      id: selectedScript?.id,
      name: draftName.trim() || 'Prozedurales Skript',
      description: draftDesc.trim(),
      code: draftCode,
      enabled: selectedScript?.enabled ?? true,
    });
    setSelectedId(res.scriptId);
    setStatusFeedback(
      res.ok
        ? { ok: true, message: 'Erfolgreich kompiliert & live im 3D-Viewport geladen.' }
        : { ok: false, message: res.error ?? 'Kompilierfehler.' }
    );
  };

  const handleInsertTemplate = (tpl: (typeof STARTER_SCRIPT_TEMPLATES)[number]) => {
    const res = onSaveScript({
      name: tpl.name,
      description: tpl.description,
      code: tpl.code,
      enabled: true,
    });
    setSelectedId(res.scriptId);
    setDraftName(tpl.name);
    setDraftDesc(tpl.description);
    setDraftCode(tpl.code);
    setStatusFeedback(
      res.ok
        ? { ok: true, message: `Vorlage „${tpl.name}“ live ausgeführt.` }
        : { ok: false, message: res.error ?? 'Fehler beim Laden der Vorlage.' }
    );
  };

  const handleCreateBlank = () => {
    setSelectedId(null);
    setDraftName('Eigene 3D-Struktur');
    setDraftDesc('Benutzerdefiniertes Three.js-Skript');
    setDraftCode(`// Erzeuge beliebige 3D-Geometrien mit THREE, group, helpers & onUpdate
const mesh = new THREE.Mesh(
  new THREE.TorusKnotGeometry(2.8, 0.72, 128, 24),
  helpers.createMaterial('mat_liquid_chrome')
);
mesh.position.set(0, 8.5, 0);
group.add(mesh);

onUpdate((time) => {
  mesh.rotation.y = time * 0.55;
  mesh.rotation.x = Math.sin(time * 0.4) * 0.4;
});
log('TorusKnot kompiliert.');`);
    setStatusFeedback(null);
  };

  const handleNoteSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newNoteText.trim();
    if (!trimmed) return;
    onAddMemoryNote(trimmed);
    setNewNoteText('');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
      <div className="bryce-lab-window rounded-lg w-full max-w-6xl h-[86vh] flex flex-col overflow-hidden text-[#151b23]">
        {/* Bryce Metallic Header */}
        <div className="px-4 py-2.5 flex items-center justify-between border-b border-[#6f7885] bg-gradient-to-b from-[#d8dfe8] to-[#b6c0cc]">
          <div className="flex items-center gap-3">
            <Code2 className="w-5 h-5 text-[#0f6b48]" />
            <div>
              <h2 className="font-display font-bold text-sm tracking-tight text-[#12171e]">
                Bryce Code Lab — Virtuelle 3D-Programmierumgebung & Agenten-Gedächtnis
              </h2>
              <p className="text-[11px] text-[#3a4452]">
                Live Three.js-Sandbox: Der Sprachagent und der Operator teilen denselben ausführbaren 3D-Code.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('sandbox')}
              className={`px-3 py-1 rounded text-xs font-display font-semibold flex items-center gap-1.5 ${
                activeTab === 'sandbox' ? 'bryce-btn-active' : 'bryce-btn'
              }`}
            >
              <Terminal className="w-3.5 h-3.5" />
              3D-Code-Sandbox ({scripts.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('memory')}
              className={`px-3 py-1 rounded text-xs font-display font-semibold flex items-center gap-1.5 ${
                activeTab === 'memory' ? 'bryce-btn-active' : 'bryce-btn'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" />
              Gedächtnis & Live-Zustand ({memoryNotes.length})
            </button>
            <button
              type="button"
              onClick={onClose}
              title="Code Lab schließen (Esc)"
              className="bryce-btn p-1.5 rounded ml-2"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        {activeTab === 'sandbox' ? (
          <div className="flex-1 flex min-h-0">
            {/* Left Sidebar: Active Scripts & Fractal Starters */}
            <aside className="w-72 shrink-0 border-r border-[#7c8694] bg-[#c8d0da] p-3 flex flex-col gap-3 overflow-y-auto">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-display font-bold uppercase tracking-wider text-[#2f3845]">
                  Aktive Skripte
                </span>
                <button
                  type="button"
                  onClick={handleCreateBlank}
                  className="bryce-btn px-2 py-1 rounded text-[11px] font-semibold flex items-center gap-1"
                >
                  <Plus className="w-3 h-3" /> Neu
                </button>
              </div>

              {scripts.length === 0 ? (
                <div className="p-2.5 rounded bg-[#dae1ea] border border-[#9aa5b3] text-[11px] text-[#3a4452] leading-relaxed">
                  Noch keine prozeduralen Skripte geladen. Starte den Live-Agenten und sage z. B. „Programmiere einen
                  rotierenden 4D-Fraktal-Hypercube“ oder wähle unten eine Vorlage.
                </div>
              ) : (
                <div className="space-y-1.5">
                  {scripts.map((sc) => (
                    <div
                      key={sc.id}
                      onClick={() => setSelectedId(sc.id)}
                      className={`p-2 rounded border cursor-pointer transition-colors ${
                        selectedId === sc.id
                          ? 'bg-[#1c2530] text-[#eef2f6] border-[#29a374]'
                          : 'bg-[#e3e9f0] hover:bg-[#edf2f7] text-[#171d26] border-[#96a1b0]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-semibold truncate">{sc.name}</span>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onToggleScript(sc.id);
                            }}
                            title={sc.enabled ? 'Pausieren' : 'Aktivieren'}
                            className="p-0.5 rounded hover:bg-black/15"
                          >
                            {sc.enabled ? (
                              <Eye className="w-3.5 h-3.5 text-[#34c78e]" />
                            ) : (
                              <EyeOff className="w-3.5 h-3.5 opacity-55" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onDeleteScript(sc.id);
                            }}
                            title="Skript löschen"
                            className="p-0.5 rounded hover:bg-black/15 hover:text-[#e05252]"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      <div className="flex items-center justify-between mt-1 text-[10px] opacity-75 font-mono-tabular">
                        <span>
                          {sc.createdBy === 'agent' ? 'Live-Agent' : 'Operator'} · v{sc.version}
                        </span>
                        <span className={sc.lastError ? 'text-[#ff8f7a] font-semibold' : 'text-[#29a374]'}>
                          {sc.lastError ? 'Fehler' : sc.enabled ? 'Aktiv' : 'Pausiert'}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Starter Fractal & 4D Templates */}
              <div className="pt-2 border-t border-[#949fad] space-y-1.5">
                <span className="text-[11px] font-display font-bold uppercase tracking-wider text-[#2f3845] flex items-center gap-1">
                  <Sparkles className="w-3.5 h-3.5 text-[#0f6b48]" />
                  Fraktal- & 4D-Vorlagen
                </span>
                {STARTER_SCRIPT_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => handleInsertTemplate(tpl)}
                    className="w-full text-left p-2 rounded bryce-btn hover:brightness-105 transition-all"
                  >
                    <div className="text-[11px] font-semibold text-[#151c26]">{tpl.name}</div>
                    <div className="text-[10px] text-[#414c5c] leading-snug mt-0.5">{tpl.description}</div>
                  </button>
                ))}
              </div>
            </aside>

            {/* Right Main Editor & Console */}
            <section className="flex-1 flex flex-col min-w-0 bg-[#141a22] text-[#eef2f6]">
              {/* Script Metadata & Actions */}
              <div className="px-4 py-2.5 bg-[#1b232e] border-b border-[#343f4f] flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={draftName}
                  onChange={(e) => setDraftName(e.target.value)}
                  placeholder="Skriptname"
                  className="px-2.5 py-1 rounded bg-[#10151c] border border-[#3e4b5e] text-xs font-semibold text-white w-56 focus:border-[#34c78e] focus:outline-none"
                />
                <input
                  type="text"
                  value={draftDesc}
                  onChange={(e) => setDraftDesc(e.target.value)}
                  placeholder="Kurzbeschreibung"
                  className="px-2.5 py-1 rounded bg-[#10151c] border border-[#3e4b5e] text-xs text-[#c7d3e0] flex-1 min-w-[180px] focus:border-[#34c78e] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleRunSave}
                  className="bryce-jade-pill px-3.5 py-1.5 rounded text-xs font-display font-semibold text-white flex items-center gap-1.5 shrink-0"
                >
                  <Play className="w-3.5 h-3.5" />
                  Ausführen & Hot-Reload
                </button>
              </div>

              {/* Sandbox API Reference Strip */}
              <div className="px-4 py-1.5 bg-[#11161d] border-b border-[#2a3340] text-[10px] font-mono-tabular text-[#8fa2b8] flex flex-wrap gap-x-3 gap-y-1">
                <span>
                  <strong className="text-[#5ce3b0]">THREE</strong> · <strong className="text-[#5ce3b0]">group</strong>{' '}
                  · <strong className="text-[#5ce3b0]">scene</strong> ·{' '}
                  <strong className="text-[#5ce3b0]">camera</strong>
                </span>
                <span>
                  <strong className="text-[#78c6ff]">helpers</strong>: createHypercube4D, createMengerSponge,
                  createSierpinski, createHyperspaceTunnel, createMaterial, rotate4D, project4DTo3D
                </span>
                <span>
                  <strong className="text-[#f5c76b]">onUpdate((t, dt) =&gt; ...)</strong> ·{' '}
                  <strong className="text-[#f5c76b]">studio.*</strong> ·{' '}
                  <strong className="text-[#f5c76b]">log(...)</strong>
                </span>
              </div>

              {/* Code Textarea */}
              <div className="flex-1 min-h-0 flex flex-col">
                <textarea
                  value={draftCode}
                  onChange={(e) => setDraftCode(e.target.value)}
                  spellCheck={false}
                  className="flex-1 w-full p-4 bg-[#0f141b] text-[#e6eff8] font-mono-tabular text-xs leading-relaxed resize-none focus:outline-none"
                />
              </div>

              {/* Console & Error Diagnostics */}
              <div className="h-32 shrink-0 border-t border-[#323d4d] bg-[#131921] px-4 py-2 overflow-y-auto font-mono-tabular text-[11px]">
                <div className="flex items-center justify-between mb-1 text-[10px] uppercase tracking-wider text-[#8fa2b8]">
                  <span>Sandbox-Konsole & Diagnose</span>
                  {selectedScript && <span>ID: {selectedScript.id}</span>}
                </div>

                {statusFeedback && (
                  <p className={statusFeedback.ok ? 'text-[#5ce3b0] mb-1' : 'text-[#ff927d] mb-1'}>
                    {statusFeedback.message}
                  </p>
                )}

                {selectedScript?.lastError && (
                  <p className="text-[#ff927d] bg-[#361a1a] border border-[#733232] rounded px-2 py-1 mb-1">
                    Fehler: {selectedScript.lastError}
                  </p>
                )}

                {selectedScript && selectedScript.consoleOutput.length > 0 ? (
                  selectedScript.consoleOutput.map((line, i) => (
                    <div key={i} className="text-[#b8c7d9]">
                      &gt; {line}
                    </div>
                  ))
                ) : (
                  <p className="text-[#69798c]">Bereit. Ausgaben von log(...) erscheinen hier.</p>
                )}
              </div>
            </section>
          </div>
        ) : (
          /* Tab 2: Persistent Agent Memory & Full Workspace Inspector */
          <div className="flex-1 flex min-h-0 bg-[#141a22] text-[#eef2f6]">
            {/* Left: Memory Notes */}
            <div className="w-1/2 border-r border-[#323d4d] flex flex-col min-h-0">
              <div className="px-4 py-2.5 bg-[#1b232e] border-b border-[#323d4d]">
                <h3 className="font-display font-semibold text-xs text-[#7ff0c4]">
                  Chronologisches Agenten-Gedächtnis
                </h3>
                <p className="text-[11px] text-[#9fb0c4]">
                  Alle erstellten Objekte, Code-Module, Änderungen und Notizen — jederzeit für den Sprachagenten abrufbar.
                </p>
              </div>
              <div className="flex-1 overflow-y-auto p-3 space-y-2">
                {memoryNotes.length === 0 ? (
                  <p className="text-xs text-[#7f90a6]">Noch keine Einträge im Gedächtnis.</p>
                ) : (
                  memoryNotes.map((note) => (
                    <div key={note.id} className="p-2.5 rounded bg-[#1b232e] border border-[#323e4f] text-xs">
                      <div className="flex items-center justify-between text-[10px] text-[#8fa2b8] mb-1 font-mono-tabular">
                        <span>
                          {note.author === 'agent' ? 'Live-Agent' : 'Operator'} · {note.category}
                        </span>
                        <span>{note.timestamp}</span>
                      </div>
                      <p className="text-[#e6edf5] leading-snug">{note.content}</p>
                    </div>
                  ))
                )}
              </div>
              <form onSubmit={handleNoteSubmit} className="p-3 bg-[#1b232e] border-t border-[#323d4d] flex gap-2">
                <input
                  type="text"
                  value={newNoteText}
                  onChange={(e) => setNewNoteText(e.target.value)}
                  placeholder="Eigene Notiz für den Live-Agenten speichern..."
                  className="flex-1 px-2.5 py-1.5 rounded bg-[#10151c] border border-[#3e4b5e] text-xs text-white focus:border-[#34c78e] focus:outline-none"
                />
                <button
                  type="submit"
                  className="bryce-jade-pill px-3 py-1.5 rounded text-xs font-semibold text-white shrink-0"
                >
                  Merken
                </button>
              </form>
            </div>

            {/* Right: Live Full State JSON */}
            <div className="w-1/2 flex flex-col min-h-0">
              <div className="px-4 py-2.5 bg-[#1b232e] border-b border-[#323d4d]">
                <h3 className="font-display font-semibold text-xs text-[#78c6ff]">
                  Live Workspace-Inspektor (inspect_workspace)
                </h3>
                <p className="text-[11px] text-[#9fb0c4]">
                  Exakt dieser strukturierte Zustand steht dem Agenten jederzeit auf Code-Ebene zur Verfügung.
                </p>
              </div>
              <pre className="flex-1 overflow-auto p-4 bg-[#0f141b] text-[#bcd0e6] font-mono-tabular text-[11px] leading-relaxed whitespace-pre-wrap">
                {workspaceSnapshotJson}
              </pre>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
