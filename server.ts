import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

const hasApiKey = Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 0);

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

interface GroundingSource {
  title?: string;
  url: string;
}

interface PriorTurn {
  role: 'user' | 'assistant';
  text: string;
}

function isSafeHttpUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

function extractCitations(steps: unknown): GroundingSource[] {
  const seen = new Set<string>();
  const sources: GroundingSource[] = [];
  if (!Array.isArray(steps)) return sources;

  for (const step of steps) {
    if (!step || typeof step !== 'object') continue;
    const s = step as { type?: string; content?: unknown[] };
    if (s.type !== 'model_output' || !Array.isArray(s.content)) continue;
    for (const block of s.content) {
      if (!block || typeof block !== 'object') continue;
      const b = block as { type?: string; annotations?: unknown[] };
      if (b.type !== 'text' || !Array.isArray(b.annotations)) continue;
      for (const ann of b.annotations) {
        if (!ann || typeof ann !== 'object') continue;
        const a = ann as { type?: string; url?: string; title?: string };
        if (a.type === 'url_citation' && typeof a.url === 'string' && isSafeHttpUrl(a.url) && !seen.has(a.url)) {
          seen.add(a.url);
          sources.push({
            url: a.url,
            title: typeof a.title === 'string' ? a.title : undefined,
          });
        }
      }
    }
  }
  return sources;
}

function mapGeminiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (/API_KEY_INVALID|PERMISSION_DENIED|401|403/i.test(raw)) {
    return {
      status: 403,
      message: 'API key rejected or missing. Configure GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  if (/RESOURCE_EXHAUSTED|429|quota/i.test(raw)) {
    return {
      status: 429,
      message: 'Rate limit or quota reached for the Gemini API key. Retry shortly.',
    };
  }
  if (/NOT_FOUND|404/i.test(raw)) {
    return {
      status: 404,
      message: 'Requested Gemini model endpoint was not found.',
    };
  }
  return {
    status: 502,
    message: 'Intelligence service is currently unreachable.',
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/jarvis/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      configured: hasApiKey,
      capabilities: {
        chat: hasApiKey,
        searchGrounding: hasApiKey,
        tts: hasApiKey,
      },
    });
  });

  app.post('/api/jarvis/chat', async (req: Request, res: Response) => {
    if (!hasApiKey) {
      res.status(503).json({
        error: 'GEMINI_API_KEY is not configured. Add it in Settings > Secrets to enable live responses.',
      });
      return;
    }

    const body = req.body as {
      prompt?: unknown;
      researchMode?: unknown;
      history?: unknown;
    };

    const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
    if (!prompt || prompt.length > 4000) {
      res.status(400).json({ error: 'Please provide a message between 1 and 4,000 characters.' });
      return;
    }

    const researchMode = Boolean(body.researchMode);
    const history: PriorTurn[] = Array.isArray(body.history)
      ? body.history
          .filter(
            (item): item is PriorTurn =>
              Boolean(item) &&
              typeof item === 'object' &&
              ((item as PriorTurn).role === 'user' || (item as PriorTurn).role === 'assistant') &&
              typeof (item as PriorTurn).text === 'string' &&
              (item as PriorTurn).text.trim().length > 0,
          )
          .slice(-6)
      : [];

    const systemInstruction = researchMode
      ? 'You are JARVIS, a concise, calm, analytical command facility intelligence. Use grounded search results to answer accurately with crisp factual prose. Keep responses concise (2-5 short sentences unless asked for detail).'
      : 'You are JARVIS, a calm, precise, articulate AI command facility intelligence. Answer immediately in clear plain prose (1-3 concise sentences unless asked for more detail). Avoid markdown clutter, code comments, or invented telemetry.';

    const inputText =
      history.length > 0
        ? [
            'Recent conversation context:',
            ...history.map((turn) => `${turn.role === 'user' ? 'User' : 'JARVIS'}: ${turn.text.slice(0, 500)}`),
            `User: ${prompt}`,
          ].join('\n')
        : prompt;

    // Stream response via Server-Sent Events for instant time-to-first-word
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    const sendEvent = (payload: Record<string, unknown>) => {
      if (!res.writableEnded) {
        res.write(`data: ${JSON.stringify(payload)}\n\n`);
      }
    };

    let clientClosed = false;
    req.on('close', () => {
      clientClosed = true;
    });

    const sourceByUrl = new Map<string, GroundingSource>();
    const collectSources = (steps: unknown) => {
      for (const s of extractCitations(steps)) {
        if (!sourceByUrl.has(s.url)) sourceByUrl.set(s.url, s);
      }
    };

    let fullText = '';

    try {
      const stream = await ai.interactions.create({
        model: 'gemini-helium',
        input: inputText,
        system_instruction: systemInstruction,
        ...(researchMode ? { tools: [{ type: 'google_search' as const }] } : {}),
        generation_config: {
          thinking_level: researchMode ? 'low' : 'minimal',
        },
        stream: true,
        store: false,
      });

      for await (const event of stream) {
        if (clientClosed) break;

        if (event.event_type === 'step.delta' && event.delta.type === 'text' && event.delta.text) {
          fullText += event.delta.text;
          sendEvent({ type: 'delta', text: event.delta.text });
        } else if (event.event_type === 'interaction.completed') {
          const completed = event as { interaction?: { steps?: unknown } };
          collectSources(completed.interaction?.steps);
        } else if (event.event_type === 'step.stop') {
          const stopped = event as { step?: unknown };
          if (stopped.step) collectSources([stopped.step]);
        }
      }

      if (!clientClosed) {
        if (!fullText.trim()) {
          sendEvent({
            type: 'error',
            error: 'Empty response received from the intelligence service.',
          });
        } else {
          sendEvent({
            type: 'done',
            sources: Array.from(sourceByUrl.values()),
            mode: researchMode ? 'research' : 'standard',
          });
        }
      }
    } catch (err) {
      if (!clientClosed) {
        const mapped = mapGeminiError(err);
        sendEvent({ type: 'error', error: mapped.message });
      }
    } finally {
      if (!res.writableEnded) {
        res.end();
      }
    }
  });

  app.post('/api/jarvis/tts', async (req: Request, res: Response) => {
    if (!hasApiKey) {
      res.status(503).json({
        error: 'GEMINI_API_KEY is not configured for voice synthesis.',
      });
      return;
    }

    const body = req.body as { text?: unknown };
    const text = typeof body.text === 'string' ? body.text.trim() : '';
    if (!text) {
      res.status(400).json({ error: 'Text is required for speech synthesis.' });
      return;
    }

    const clipped = text.slice(0, 900);

    try {
      const interaction = await audioAi.interactions.create({
        model: 'gemini-3.8-flash-lite-tts',
        input: [
          {
            type: 'text',
            text: clipped,
            annotations: [
              {
                type: 'speech_metadata',
                style: 'Calm, composed, resonant British-neutral AI assistant voice',
              },
            ],
          },
        ],
        response_format: { type: 'audio' },
        generation_config: {
          speech_config: [
            {
              language: 'en-US',
              voice: 'Charon',
            },
          ],
        },
        store: false,
      });

      const audio = interaction.output_audio;
      if (!audio?.data) {
        res.status(502).json({ error: 'No audio data returned by speech synthesis.' });
        return;
      }

      res.json({
        audioBase64: audio.data,
        mimeType: audio.mime_type || 'audio/wav',
      });
    } catch (err) {
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`JARVIS 2.0 server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
