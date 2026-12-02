import { useCallback, useEffect, useRef, useState } from 'react';
import { ToolCallPayload } from '../types/bryce';

export type LiveConnectionStatus = 'disconnected' | 'connecting' | 'listening' | 'thinking' | 'error';

interface UseBryceLiveAgentOptions {
  getSceneSummary: () => string;
  captureSnapshotJpeg: () => string | null;
  visionEnabled: boolean;
  onToolCall: (call: ToolCallPayload) => Record<string, unknown> | Promise<Record<string, unknown>>;
  onTranscript: (text: string, role: 'user' | 'model') => void;
}

// Linear resampler so 44.1kHz / 48kHz hardware microphones ALWAYS stream exact 16kHz PCM to Gemini Live
function resampleFloat32(input: Float32Array, fromRate: number, toRate: number): Float32Array {
  if (!fromRate || Math.abs(fromRate - toRate) < 10) {
    return input;
  }
  const ratio = fromRate / toRate;
  const newLength = Math.max(1, Math.round(input.length / ratio));
  const result = new Float32Array(newLength);
  for (let i = 0; i < newLength; i++) {
    const pos = i * ratio;
    const idx = Math.floor(pos);
    const frac = pos - idx;
    const s0 = input[idx] ?? 0;
    const s1 = input[Math.min(idx + 1, input.length - 1)] ?? s0;
    result[i] = s0 + (s1 - s0) * frac;
  }
  return result;
}

function float32ToPcm16Base64(input: Float32Array): string {
  const buffer = new ArrayBuffer(input.length * 2);
  const view = new DataView(buffer);
  for (let i = 0; i < input.length; i++) {
    const s = Math.max(-1, Math.min(1, input[i]));
    view.setInt16(i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function base64Pcm16ToFloat32(base64: string): Float32Array<ArrayBuffer> {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const view = new DataView(bytes.buffer);
  const sampleCount = Math.floor(len / 2);
  const floats = new Float32Array(new ArrayBuffer(sampleCount * 4));
  for (let i = 0; i < sampleCount; i++) {
    floats[i] = view.getInt16(i * 2, true) / 32768;
  }
  return floats;
}

export function useBryceLiveAgent({
  getSceneSummary,
  captureSnapshotJpeg,
  visionEnabled,
  onToolCall,
  onTranscript,
}: UseBryceLiveAgentOptions) {
  const [status, setStatus] = useState<LiveConnectionStatus>('disconnected');
  const [error, setError] = useState<string | null>(null);
  const [micLevel, setMicLevel] = useState(0);

  const wsRef = useRef<WebSocket | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const muteGainRef = useRef<GainNode | null>(null);
  const nextStartTimeRef = useRef<number>(0);
  const activeSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const visionIntervalRef = useRef<number | null>(null);
  const isReadyRef = useRef<boolean>(false);

  // Refs to avoid stale closures inside audio/ws callbacks
  const onToolCallRef = useRef(onToolCall);
  const onTranscriptRef = useRef(onTranscript);
  const getSceneSummaryRef = useRef(getSceneSummary);
  const captureSnapshotRef = useRef(captureSnapshotJpeg);
  const visionEnabledRef = useRef(visionEnabled);

  onToolCallRef.current = onToolCall;
  onTranscriptRef.current = onTranscript;
  getSceneSummaryRef.current = getSceneSummary;
  captureSnapshotRef.current = captureSnapshotJpeg;
  visionEnabledRef.current = visionEnabled;

  const clearOutputQueue = useCallback(() => {
    activeSourcesRef.current.forEach((src) => {
      try {
        src.stop();
      } catch {
        // ignore
      }
    });
    activeSourcesRef.current.clear();
    if (outputCtxRef.current) {
      nextStartTimeRef.current = outputCtxRef.current.currentTime;
    } else {
      nextStartTimeRef.current = 0;
    }
  }, []);

  const schedulePcmPlayback = useCallback((base64Audio: string) => {
    const outCtx = outputCtxRef.current;
    if (!outCtx) return;
    if (outCtx.state === 'suspended') {
      outCtx.resume().catch(() => {});
    }

    const floats = base64Pcm16ToFloat32(base64Audio);
    if (floats.length === 0) return;

    // Gemini Live always returns 24kHz PCM16; Web Audio automatically resamples buffer(24000) to hardware rate
    const buffer = outCtx.createBuffer(1, floats.length, 24000);
    buffer.copyToChannel(floats, 0);

    const source = outCtx.createBufferSource();
    source.buffer = buffer;
    source.connect(outCtx.destination);

    const now = outCtx.currentTime;
    const startAt = Math.max(now + 0.02, nextStartTimeRef.current);
    source.start(startAt);
    nextStartTimeRef.current = startAt + buffer.duration;

    activeSourcesRef.current.add(source);
    source.onended = () => {
      activeSourcesRef.current.delete(source);
    };
  }, []);

  const disconnect = useCallback(() => {
    isReadyRef.current = false;
    if (visionIntervalRef.current !== null) {
      window.clearInterval(visionIntervalRef.current);
      visionIntervalRef.current = null;
    }
    clearOutputQueue();
    if (processorRef.current) {
      processorRef.current.disconnect();
      processorRef.current.onaudioprocess = null;
      processorRef.current = null;
    }
    if (muteGainRef.current) {
      muteGainRef.current.disconnect();
      muteGainRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (inputCtxRef.current) {
      inputCtxRef.current.close().catch(() => {});
      inputCtxRef.current = null;
    }
    if (outputCtxRef.current) {
      outputCtxRef.current.close().catch(() => {});
      outputCtxRef.current = null;
    }
    if (wsRef.current) {
      try {
        wsRef.current.close();
      } catch {
        // ignore
      }
      wsRef.current = null;
    }
    setMicLevel(0);
    setStatus('disconnected');
  }, [clearOutputQueue]);

  const sendText = useCallback((text: string): boolean => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN || !isReadyRef.current) {
      return false;
    }
    ws.send(JSON.stringify({ type: 'text', text }));
    return true;
  }, []);

  const sendContextSync = useCallback((summary: string) => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN || !isReadyRef.current) {
      return;
    }
    ws.send(JSON.stringify({ type: 'context_sync', text: summary }));
  }, []);

  const connect = useCallback(async () => {
    setError(null);
    setStatus('connecting');
    isReadyRef.current = false;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          channelCount: 1,
        },
      });
      streamRef.current = stream;

      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;

      // Create audio contexts and explicitly resume them inside the user gesture
      const inputCtx = new AudioCtx();
      const outputCtx = new AudioCtx();
      await inputCtx.resume();
      await outputCtx.resume();
      inputCtxRef.current = inputCtx;
      outputCtxRef.current = outputCtx;
      nextStartTimeRef.current = outputCtx.currentTime;

      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${proto}//${window.location.host}/api/live`);
      wsRef.current = ws;

      ws.onopen = () => {
        ws.send(
          JSON.stringify({
            type: 'init',
            sceneSummary: getSceneSummaryRef.current(),
          })
        );
      };

      ws.onmessage = async (event) => {
        try {
          const msg = JSON.parse(event.data) as {
            type: string;
            data?: string;
            text?: string;
            state?: 'thinking' | 'listening';
            message?: string;
            call?: ToolCallPayload;
          };

          if (msg.type === 'ready') {
            isReadyRef.current = true;
            setStatus('listening');

            // Start microphone pipeline resampled to exact 16000 Hz PCM16, with zero-gain sink to prevent local echo
            const source = inputCtx.createMediaStreamSource(stream);
            const processor = inputCtx.createScriptProcessor(4096, 1, 1);
            const muteGain = inputCtx.createGain();
            muteGain.gain.value = 0;

            processorRef.current = processor;
            muteGainRef.current = muteGain;

            source.connect(processor);
            processor.connect(muteGain);
            muteGain.connect(inputCtx.destination);

            const nativeRate = inputCtx.sampleRate;
            processor.onaudioprocess = (ev) => {
              if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN || !isReadyRef.current) return;
              const rawChannel = ev.inputBuffer.getChannelData(0);
              let sum = 0;
              for (let i = 0; i < rawChannel.length; i++) {
                sum += rawChannel[i] * rawChannel[i];
              }
              const rms = Math.sqrt(sum / rawChannel.length);
              setMicLevel(Math.min(1, rms * 6.5));

              const pcm16k = resampleFloat32(rawChannel, nativeRate, 16000);
              const b64 = float32ToPcm16Base64(pcm16k);
              wsRef.current.send(JSON.stringify({ type: 'audio', data: b64 }));
            };

            // Optional low-rate viewport snapshot (every 2.5s, strictly <= 1 FPS)
            visionIntervalRef.current = window.setInterval(() => {
              if (!visionEnabledRef.current || !isReadyRef.current) return;
              if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
              const jpeg = captureSnapshotRef.current();
              if (jpeg) {
                wsRef.current.send(JSON.stringify({ type: 'video', data: jpeg }));
              }
            }, 2500);
          } else if (msg.type === 'audio' && msg.data) {
            schedulePcmPlayback(msg.data);
          } else if (msg.type === 'interrupted') {
            clearOutputQueue();
          } else if (msg.type === 'input_transcript' && msg.text) {
            onTranscriptRef.current(msg.text, 'user');
          } else if (msg.type === 'output_transcript' && msg.text) {
            onTranscriptRef.current(msg.text, 'model');
          } else if (msg.type === 'status' && msg.state) {
            setStatus(msg.state);
          } else if (msg.type === 'tool_call' && msg.call) {
            setStatus('thinking');
            let result: Record<string, unknown>;
            try {
              result = await onToolCallRef.current(msg.call);
            } catch (toolErr) {
              result = {
                ok: false,
                error: toolErr instanceof Error ? toolErr.message : String(toolErr),
              };
            }
            if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN && msg.call.id) {
              wsRef.current.send(
                JSON.stringify({
                  type: 'tool_result',
                  id: msg.call.id,
                  name: msg.call.name,
                  result,
                })
              );
            }
          } else if (msg.type === 'error') {
            setError(msg.message ?? 'Verbindungsfehler zum Live-Sprachagenten.');
            setStatus('error');
          } else if (msg.type === 'closed') {
            disconnect();
          }
        } catch {
          // ignore malformed frames
        }
      };

      ws.onerror = () => {
        setError('WebSocket-Verbindung zum Live-Agenten fehlgeschlagen.');
        setStatus('error');
      };

      ws.onclose = () => {
        isReadyRef.current = false;
        setStatus((prev) => (prev === 'error' ? 'error' : 'disconnected'));
      };
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.name === 'NotAllowedError'
            ? 'Mikrofon-Zugriff verweigert. Nutze alternativ die Text-Kommandozeile.'
            : err.message
          : 'Mikrofon konnte nicht initialisiert werden.';
      setError(msg);
      setStatus('error');
      disconnect();
    }
  }, [clearOutputQueue, disconnect, schedulePcmPlayback]);

  const toggle = useCallback(() => {
    if (status === 'disconnected' || status === 'error') {
      connect();
    } else {
      disconnect();
    }
  }, [connect, disconnect, status]);

  useEffect(() => {
    return () => {
      disconnect();
    };
  }, [disconnect]);

  return {
    status,
    error,
    micLevel,
    toggle,
    disconnect,
    sendText,
    sendContextSync,
  };
}
