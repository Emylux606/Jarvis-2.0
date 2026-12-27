// server.ts
import "dotenv/config";
import express from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI } from "@google/genai";
var __filename = fileURLToPath(import.meta.url);
var __dirname = path.dirname(__filename);
var PORT = Number(process.env.PORT || 3e3);
var isProduction = process.env.NODE_ENV === "production";
var hasApiKey = Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 0);
var ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build"
    }
  }
});
var audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: "v1beta",
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build"
    }
  }
});
function isSafeHttpUrl(raw) {
  try {
    const u = new URL(raw);
    return u.protocol === "https:" || u.protocol === "http:";
  } catch {
    return false;
  }
}
function extractCitations(steps) {
  const seen = /* @__PURE__ */ new Set();
  const sources = [];
  if (!Array.isArray(steps)) return sources;
  for (const step of steps) {
    if (!step || typeof step !== "object") continue;
    const s = step;
    if (s.type !== "model_output" || !Array.isArray(s.content)) continue;
    for (const block of s.content) {
      if (!block || typeof block !== "object") continue;
      const b = block;
      if (b.type !== "text" || !Array.isArray(b.annotations)) continue;
      for (const ann of b.annotations) {
        if (!ann || typeof ann !== "object") continue;
        const a = ann;
        if (a.type === "url_citation" && typeof a.url === "string" && isSafeHttpUrl(a.url) && !seen.has(a.url)) {
          seen.add(a.url);
          sources.push({
            url: a.url,
            title: typeof a.title === "string" ? a.title : void 0
          });
        }
      }
    }
  }
  return sources;
}
function mapGeminiError(err) {
  const raw = err instanceof Error ? err.message : String(err);
  if (/API_KEY_INVALID|PERMISSION_DENIED|401|403/i.test(raw)) {
    return {
      status: 403,
      message: "API key rejected or missing. Configure GEMINI_API_KEY in Settings > Secrets."
    };
  }
  if (/RESOURCE_EXHAUSTED|429|quota/i.test(raw)) {
    return {
      status: 429,
      message: "Rate limit or quota reached for the Gemini API key. Retry shortly."
    };
  }
  if (/NOT_FOUND|404/i.test(raw)) {
    return {
      status: 404,
      message: "Requested Gemini model endpoint was not found."
    };
  }
  return {
    status: 502,
    message: "Intelligence service is currently unreachable."
  };
}
async function startServer() {
  const app = express();
  app.use(express.json({ limit: "1mb" }));
  app.get("/api/jarvis/health", (_req, res) => {
    res.json({
      ok: true,
      configured: hasApiKey,
      capabilities: {
        chat: hasApiKey,
        searchGrounding: hasApiKey,
        tts: hasApiKey
      }
    });
  });
  app.post("/api/jarvis/chat", async (req, res) => {
    if (!hasApiKey) {
      res.status(503).json({
        error: "GEMINI_API_KEY is not configured. Add it in Settings > Secrets to enable live responses."
      });
      return;
    }
    const body = req.body;
    const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
    if (!prompt || prompt.length > 4e3) {
      res.status(400).json({ error: "Please provide a message between 1 and 4,000 characters." });
      return;
    }
    const researchMode = Boolean(body.researchMode);
    const history = Array.isArray(body.history) ? body.history.filter(
      (item) => Boolean(item) && typeof item === "object" && (item.role === "user" || item.role === "assistant") && typeof item.text === "string" && item.text.trim().length > 0
    ).slice(-8) : [];
    const systemInstruction = researchMode ? "You are JARVIS, a concise, calm, analytical command facility intelligence. Use grounded search results to answer accurately with crisp factual prose. Keep responses concise (2-5 short sentences unless asked for detail)." : "You are JARVIS, a calm, precise, articulate AI command facility intelligence. Speak clearly and naturally in plain prose (2-4 concise sentences unless asked for more detail). Avoid markdown clutter, code comments, or invented telemetry.";
    const inputText = history.length > 0 ? [
      "Recent conversation context:",
      ...history.map((turn) => `${turn.role === "user" ? "User" : "JARVIS"}: ${turn.text.slice(0, 800)}`),
      `User: ${prompt}`
    ].join("\n") : prompt;
    try {
      const interaction = await ai.interactions.create({
        model: "gemini-helium",
        input: inputText,
        system_instruction: systemInstruction,
        ...researchMode ? { tools: [{ type: "google_search" }] } : {},
        generation_config: {
          thinking_level: researchMode ? "medium" : "low"
        },
        store: false
      });
      const text = (interaction.output_text ?? "").trim();
      if (!text) {
        res.status(502).json({ error: "Empty response received from the intelligence service." });
        return;
      }
      const sources = extractCitations(interaction.steps);
      res.json({
        text,
        sources,
        mode: researchMode ? "research" : "standard"
      });
    } catch (err) {
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });
  app.post("/api/jarvis/tts", async (req, res) => {
    if (!hasApiKey) {
      res.status(503).json({
        error: "GEMINI_API_KEY is not configured for voice synthesis."
      });
      return;
    }
    const body = req.body;
    const text = typeof body.text === "string" ? body.text.trim() : "";
    if (!text) {
      res.status(400).json({ error: "Text is required for speech synthesis." });
      return;
    }
    const clipped = text.slice(0, 900);
    try {
      const interaction = await audioAi.interactions.create({
        model: "gemini-3.8-flash-lite-tts",
        input: [
          {
            type: "text",
            text: clipped,
            annotations: [
              {
                type: "speech_metadata",
                style: "Calm, composed, resonant British-neutral AI assistant voice"
              }
            ]
          }
        ],
        response_format: { type: "audio" },
        generation_config: {
          speech_config: [
            {
              language: "en-US",
              voice: "Charon"
            }
          ]
        },
        store: false
      });
      const audio = interaction.output_audio;
      if (!audio?.data) {
        res.status(502).json({ error: "No audio data returned by speech synthesis." });
        return;
      }
      res.json({
        audioBase64: audio.data,
        mimeType: audio.mime_type || "audio/wav"
      });
    } catch (err) {
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });
  if (!isProduction) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get("*", (_req, res) => {
        res.sendFile(path.join(distPath, "index.html"));
      });
    }
  }
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`JARVIS 2.0 server listening on http://localhost:${PORT}`);
  });
}
startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
