import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import {
  GoogleGenAI,
  LiveServerMessage,
  Modality,
  ThinkingLevel,
} from '@google/genai';
import { AGENT_TOOLS, BRYCE_SYSTEM_INSTRUCTION } from './server/agentTools';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const LIVE_MODEL = 'gemini-3.8-live';
const TEXT_MODEL = 'gemini-4-hydrogen';

function createAiClient(apiVersion = 'v1beta') {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY ist auf dem Server nicht konfiguriert.');
  }
  return new GoogleGenAI({
    apiKey,
    apiVersion,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function generateWithRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      const isTransient = msg.includes('503') || msg.includes('429') || msg.includes('UNAVAILABLE');
      if (!isTransient || attempt === maxRetries) {
        throw err;
      }
      await sleep(700 * Math.pow(2, attempt));
    }
  }
  throw lastError;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '8mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      hasApiKey: Boolean(process.env.GEMINI_API_KEY),
      liveModel: LIVE_MODEL,
      textModel: TEXT_MODEL,
    });
  });

  // REST endpoint for text commands with full tool calling (gemini-4-hydrogen)
  app.post('/api/agent', async (req, res) => {
    try {
      const { prompt, sceneSummary, history } = req.body as {
        prompt?: string;
        sceneSummary?: string;
        history?: Array<{ role: 'user' | 'model'; text: string }>;
      };

      if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
        res.status(400).json({ error: 'Bitte gib einen Befehl für den Bryce-Agenten ein.' });
        return;
      }

      const ai = createAiClient();

      const contextText = sceneSummary
        ? `Vollständiger Live-Zustand der Applikation (Objekte, Skripte, Gedächtnis, UI):\n${sceneSummary}\n\nOperator-Befehl: ${prompt.trim()}`
        : prompt.trim();

      const contents = [
        ...(Array.isArray(history)
          ? history.slice(-8).map((item) => ({
              role: item.role,
              parts: [{ text: item.text }],
            }))
          : []),
        { role: 'user', parts: [{ text: contextText }] },
      ];

      const response = await generateWithRetry(() =>
        ai.models.generateContent({
          model: TEXT_MODEL,
          contents,
          config: {
            systemInstruction: BRYCE_SYSTEM_INSTRUCTION,
            tools: [{ functionDeclarations: AGENT_TOOLS }],
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          },
        })
      );

      const toolCalls = (response.functionCalls ?? []).map((fc) => ({
        id: fc.id,
        name: fc.name,
        args: (fc.args ?? {}) as Record<string, unknown>,
      }));

      let reply = response.text?.trim() ?? '';
      if (!reply && toolCalls.length > 0) {
        reply = `Ausgeführt: ${toolCalls.map((tc) => tc.name).join(', ')}.`;
      }

      res.json({
        reply,
        toolCalls,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unbekannter Fehler im Bryce-Agenten.';
      console.error('[/api/agent] Error:', message);
      res.status(500).json({ error: message });
    }
  });

  const server = http.createServer(app);

  // WebSocket bridge for Gemini Live API (gemini-3.8-live: low-latency speech + immediate code-level tool calling)
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (request, socket, head) => {
    const pathname = new URL(request.url ?? '/', `http://${request.headers.host}`).pathname;
    if (pathname === '/api/live') {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
    } else {
      socket.destroy();
    }
  });

  wss.on('connection', (clientWs: WebSocket) => {
    let liveSession: Awaited<ReturnType<GoogleGenAI['live']['connect']>> | null = null;
    let isClosing = false;
    let setupCompleteSent = false;
    let setupFallbackTimer: ReturnType<typeof setTimeout> | null = null;

    const sendSafe = (payload: Record<string, unknown>) => {
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(JSON.stringify(payload));
      }
    };

    const emitReadyOnce = () => {
      if (setupCompleteSent) return;
      setupCompleteSent = true;
      if (setupFallbackTimer) {
        clearTimeout(setupFallbackTimer);
        setupFallbackTimer = null;
      }
      sendSafe({ type: 'ready', model: LIVE_MODEL });
    };

    const connectGeminiLive = async (initialContext?: string) => {
      try {
        const ai = createAiClient('v1beta');
        const fullInstruction = initialContext
          ? `${BRYCE_SYSTEM_INSTRUCTION}\n\nAktueller vollständiger Workspace-Zustand beim Sitzungsstart:\n${initialContext}`
          : BRYCE_SYSTEM_INSTRUCTION;

        liveSession = await ai.live.connect({
          model: LIVE_MODEL,
          config: {
            responseModalities: [Modality.AUDIO],
            speechConfig: {
              voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Zephyr' } },
            },
            inputAudioTranscription: {},
            outputAudioTranscription: {},
            tools: [{ functionDeclarations: AGENT_TOOLS }],
            systemInstruction: fullInstruction,
          },
          callbacks: {
            onopen: () => {
              // Wait for message.setupComplete before telling browser we are ready so no initial turns are dropped.
              // Add a generous safety fallback in case setupComplete was consumed internally.
              setupFallbackTimer = setTimeout(() => {
                emitReadyOnce();
              }, 2500);
            },
            onmessage: (message: LiveServerMessage) => {
              if (message.setupComplete) {
                emitReadyOnce();
              }

              const content = message.serverContent;

              if (content?.inputTranscription?.text) {
                sendSafe({ type: 'input_transcript', text: content.inputTranscription.text });
              }
              if (content?.outputTranscription?.text) {
                sendSafe({ type: 'output_transcript', text: content.outputTranscription.text });
              }

              for (const part of content?.modelTurn?.parts ?? []) {
                if (part.inlineData?.data) {
                  sendSafe({ type: 'audio', data: part.inlineData.data });
                }
              }

              if (content?.interrupted) {
                sendSafe({ type: 'interrupted' });
              }

              if (content?.turnComplete) {
                sendSafe({ type: 'status', state: 'listening' });
              }

              const calls = message.toolCall?.functionCalls ?? [];
              if (calls.length > 0) {
                sendSafe({ type: 'status', state: 'thinking' });
                for (const call of calls) {
                  sendSafe({
                    type: 'tool_call',
                    call: {
                      id: call.id,
                      name: call.name,
                      args: (call.args ?? {}) as Record<string, unknown>,
                    },
                  });
                }
              }
            },
            onerror: (err) => {
              const detail =
                err?.message ||
                (err as unknown as { error?: { message?: string } })?.error?.message ||
                'Verbindungsfehler mit der Gemini Live API.';
              console.error('[Gemini Live] Error:', detail);
              sendSafe({
                type: 'error',
                message: detail,
              });
            },
            onclose: (ev) => {
              if (setupFallbackTimer) {
                clearTimeout(setupFallbackTimer);
                setupFallbackTimer = null;
              }
              if (!isClosing) {
                if (ev?.reason) {
                  sendSafe({ type: 'error', message: `Live-Sitzung beendet: ${ev.reason}` });
                }
                sendSafe({ type: 'closed' });
              }
            },
          },
        });
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Live-Sitzung konnte nicht gestartet werden.';
        console.error('[Gemini Live] Connect Error:', message);
        sendSafe({ type: 'error', message });
      }
    };

    clientWs.on('message', async (raw) => {
      try {
        const msg = JSON.parse(raw.toString()) as {
          type: string;
          data?: string;
          text?: string;
          sceneSummary?: string;
          id?: string;
          name?: string;
          result?: Record<string, unknown>;
        };

        if (msg.type === 'init') {
          await connectGeminiLive(msg.sceneSummary);
          return;
        }

        if (!liveSession) return;

        if (msg.type === 'audio' && msg.data) {
          liveSession.sendRealtimeInput({
            audio: { data: msg.data, mimeType: 'audio/pcm;rate=16000' },
          });
        } else if (msg.type === 'video' && msg.data) {
          liveSession.sendRealtimeInput({
            video: { data: msg.data, mimeType: 'image/jpeg' },
          });
        } else if (msg.type === 'text' && msg.text) {
          sendSafe({ type: 'status', state: 'thinking' });
          liveSession.sendClientContent({
            turns: [{ role: 'user', parts: [{ text: msg.text }] }],
            turnComplete: true,
          });
        } else if (msg.type === 'context_sync' && msg.text) {
          // Silently sync manual operator edits into live agent memory without interrupting speech
          liveSession.sendClientContent({
            turns: [
              {
                role: 'user',
                parts: [{ text: `[WORKSPACE-SYNC – keine Antwort nötig] ${msg.text}` }],
              },
            ],
            turnComplete: false,
          });
        } else if (msg.type === 'tool_result' && msg.id && msg.name) {
          liveSession.sendToolResponse({
            functionResponses: [
              {
                id: msg.id,
                name: msg.name,
                response: msg.result ?? { ok: true },
              },
            ],
          });
        }
      } catch (err) {
        console.error('[WS client message] Error:', err);
      }
    });

    clientWs.on('close', () => {
      isClosing = true;
      if (setupFallbackTimer) {
        clearTimeout(setupFallbackTimer);
        setupFallbackTimer = null;
      }
      try {
        liveSession?.close();
      } catch {
        // ignore close errors
      }
      liveSession = null;
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Bryce 3D Neo Studio Server läuft auf http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Server-Start fehlgeschlagen:', err);
  process.exit(1);
});
