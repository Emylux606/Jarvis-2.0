import type { GroundingSource } from '../types/jarvis';

export interface HealthResponse {
  ok: boolean;
  configured: boolean;
  capabilities: {
    chat: boolean;
    searchGrounding: boolean;
    tts: boolean;
  };
}

export interface ChatResponse {
  text: string;
  sources: GroundingSource[];
  mode: 'standard' | 'research';
}

export interface TtsResponse {
  audioBase64: string;
  mimeType: string;
}

export async function fetchJarvisHealth(): Promise<HealthResponse> {
  const res = await fetch('/api/jarvis/health');
  if (!res.ok) {
    throw new Error('Health check failed');
  }
  return res.json() as Promise<HealthResponse>;
}

export async function sendJarvisPrompt(params: {
  prompt: string;
  researchMode: boolean;
  history: Array<{ role: 'user' | 'assistant'; text: string }>;
  signal?: AbortSignal;
  onDelta?: (deltaText: string) => void;
}): Promise<ChatResponse> {
  const res = await fetch('/api/jarvis/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      prompt: params.prompt,
      researchMode: params.researchMode,
      history: params.history,
    }),
    signal: params.signal,
  });

  const contentType = res.headers.get('content-type') || '';

  // Handle non-streaming JSON errors (e.g., 400/503 before SSE starts)
  if (!res.ok || !contentType.includes('text/event-stream') || !res.body) {
    const data = (await res.json().catch(() => ({}))) as {
      error?: string;
      text?: string;
      sources?: GroundingSource[];
      mode?: 'standard' | 'research';
    };

    if (!res.ok || !data.text) {
      throw new Error(data.error || `Request failed (${res.status})`);
    }

    params.onDelta?.(data.text);
    return {
      text: data.text,
      sources: Array.isArray(data.sources) ? data.sources : [],
      mode: data.mode === 'research' ? 'research' : 'standard',
    };
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let fullText = '';
  let sources: GroundingSource[] = [];
  let mode: 'standard' | 'research' = params.researchMode ? 'research' : 'standard';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line.startsWith('data:')) continue;
      const jsonStr = line.slice(5).trim();
      if (!jsonStr) continue;

      let event: {
        type?: string;
        text?: string;
        sources?: GroundingSource[];
        mode?: 'standard' | 'research';
        error?: string;
      };
      try {
        event = JSON.parse(jsonStr);
      } catch {
        continue;
      }

      if (event.type === 'delta' && event.text) {
        fullText += event.text;
        params.onDelta?.(event.text);
      } else if (event.type === 'done') {
        if (Array.isArray(event.sources)) sources = event.sources;
        if (event.mode === 'research' || event.mode === 'standard') mode = event.mode;
      } else if (event.type === 'error') {
        throw new Error(event.error || 'Intelligence service error.');
      }
    }
  }

  if (!fullText.trim()) {
    throw new Error('Empty response received from the intelligence service.');
  }

  return {
    text: fullText.trim(),
    sources,
    mode,
  };
}

export async function synthesizeJarvisSpeech(
  text: string,
  signal?: AbortSignal,
): Promise<TtsResponse> {
  const res = await fetch('/api/jarvis/tts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text }),
    signal,
  });

  const data = (await res.json().catch(() => ({}))) as {
    error?: string;
    audioBase64?: string;
    mimeType?: string;
  };

  if (!res.ok || !data.audioBase64) {
    throw new Error(data.error || `Speech synthesis failed (${res.status})`);
  }

  return {
    audioBase64: data.audioBase64,
    mimeType: data.mimeType || 'audio/wav',
  };
}
