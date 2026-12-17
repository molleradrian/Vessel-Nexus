import express from "express";
import fs from "fs/promises";
import path from "path";
import { GoogleGenAI } from "@google/genai";

const ALLOWED_GEMINI_MODELS = new Set([
  "gemini-4-hydrogen",
  "gemini-3.5-flash-lite",
]);
const DEFAULT_GEMINI_MODEL = "gemini-4-hydrogen";

const MAX_MESSAGE_CHARS = 8000;
const MAX_SYSTEM_CHARS = 4000;
const MAX_HISTORY_TURNS = 20;

function sanitizeBoundedText(value: unknown, maxChars: number): string {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, maxChars);
}

function getSafeGeminiModel(requestedModel: unknown): string {
  if (typeof requestedModel === "string" && ALLOWED_GEMINI_MODELS.has(requestedModel)) {
    return requestedModel;
  }
  return DEFAULT_GEMINI_MODEL;
}

function mapGeminiErrorResponse(error: unknown): { status: number; message: string } {
  const errObj = error as { status?: number; code?: number; message?: string };
  const statusCode = errObj?.status || errObj?.code;
  const msg = typeof errObj?.message === "string" ? errObj.message : "";

  if (statusCode === 403 || msg.includes("PERMISSION_DENIED") || msg.includes("API_KEY_INVALID")) {
    return {
      status: 403,
      message: "Gemini API authorization failed. Verify GEMINI_API_KEY in Settings > Secrets.",
    };
  }
  if (statusCode === 429 || msg.includes("RESOURCE_EXHAUSTED")) {
    return {
      status: 429,
      message: "Gemini API quota limit reached. Try again shortly or verify billing in Settings > Secrets.",
    };
  }
  if (statusCode === 404 || msg.includes("NOT_FOUND")) {
    return {
      status: 502,
      message: "Configured Gemini model endpoint returned not found.",
    };
  }
  return {
    status: 502,
    message: "Unable to complete request with Gemini service. Please retry shortly.",
  };
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.disable("x-powered-by");
  app.set("trust proxy", 1);

  // Baseline response hardening headers (iframe embedding preserved)
  app.use((_req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    next();
  });

  // Body parsers with bounded payload limits
  app.use(express.json({ limit: "2mb" }));
  app.use(express.urlencoded({ extended: true, limit: "2mb" }));

  const getGeminiClient = () => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return null;
    }
    return new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
  };

  // 1. Multi-turn conversation endpoint via Interactions API
  app.post("/api/gemini/chat", async (req, res) => {
    const message = sanitizeBoundedText(req.body?.message, MAX_MESSAGE_CHARS);
    if (!message) {
      return res.status(400).json({
        success: false,
        error: "A non-empty message string is required.",
      });
    }

    const systemInstruction = sanitizeBoundedText(
      req.body?.systemInstruction,
      MAX_SYSTEM_CHARS
    ) || "You are the Aetherium Intelligence Protocol, an elite guidance AI for Project Emergence.";

    const model = getSafeGeminiModel(req.body?.modelName);
    const rawHistory = Array.isArray(req.body?.history) ? req.body.history.slice(-MAX_HISTORY_TURNS) : [];

    const ai = getGeminiClient();
    if (!ai) {
      return res.status(503).json({
        success: false,
        error: "GEMINI_API_KEY is not configured. Add it in Settings > Secrets to enable live AI chat.",
      });
    }

    try {
      const steps: Array<{
        type: "user_input" | "model_output";
        content: Array<{ type: "text"; text: string }>;
      }> = [];

      for (const turn of rawHistory) {
        if (!turn || typeof turn !== "object") continue;
        const text = sanitizeBoundedText((turn as { content?: unknown }).content, MAX_MESSAGE_CHARS);
        if (!text) continue;
        const role = (turn as { role?: unknown }).role;
        steps.push({
          type: role === "assistant" || role === "model" ? "model_output" : "user_input",
          content: [{ type: "text", text }],
        });
      }

      steps.push({
        type: "user_input",
        content: [{ type: "text", text: message }],
      });

      const interaction = await ai.interactions.create({
        model,
        input: steps,
        system_instruction: systemInstruction,
        store: false,
      });

      return res.json({
        success: true,
        text: interaction.output_text || "Connection completed without text payload.",
      });
    } catch (error: unknown) {
      console.error("Chatbot API Encountered Error:", error);
      const mapped = mapGeminiErrorResponse(error);
      return res.status(mapped.status).json({
        success: false,
        error: mapped.message,
      });
    }
  });

  // 2. High-thinking intelligence analyzer endpoint via Interactions API
  app.post("/api/gemini/intel", async (req, res) => {
    const prompt = sanitizeBoundedText(req.body?.prompt, MAX_MESSAGE_CHARS * 2);
    if (!prompt) {
      return res.status(400).json({
        success: false,
        error: "A non-empty prompt string is required.",
      });
    }

    const useHighThinking = Boolean(req.body?.useHighThinking);
    const systemInstruction = sanitizeBoundedText(
      req.body?.systemInstruction,
      MAX_SYSTEM_CHARS
    ) || "You are an advanced Aetherium Logic Core. Perform structured telemetry analysis and philosophical decomposition.";

    const ai = getGeminiClient();
    if (!ai) {
      return res.status(503).json({
        success: false,
        error: "GEMINI_API_KEY is not configured. Add it in Settings > Secrets to enable synthesis.",
      });
    }

    try {
      const interaction = await ai.interactions.create({
        model: DEFAULT_GEMINI_MODEL,
        input: prompt,
        system_instruction: systemInstruction,
        generation_config: {
          thinking_level: useHighThinking ? "high" : "low",
        },
        store: false,
      });

      return res.json({
        success: true,
        text: interaction.output_text || "No insights processed.",
      });
    } catch (error: unknown) {
      console.error("Aetherium Logic Core Error:", error);
      const mapped = mapGeminiErrorResponse(error);
      return res.status(mapped.status).json({
        success: false,
        error: mapped.message,
      });
    }
  });

  // 3. Autonomous Directive Execution Pipeline endpoint via Interactions API
  app.post("/api/gemini/exec", async (req, res) => {
    const directiveTitle = sanitizeBoundedText(req.body?.directiveTitle, 200);
    if (!directiveTitle) {
      return res.status(400).json({
        success: false,
        error: "directiveTitle is required and must be a non-empty string.",
      });
    }

    const directiveCategory = sanitizeBoundedText(req.body?.directiveCategory, 80) || "Operational";
    const description = sanitizeBoundedText(req.body?.description, 1500) || "Standard directive execution";
    const rawParams = req.body?.parameters && typeof req.body.parameters === "object" ? req.body.parameters : {};
    const serializedParams = JSON.stringify(rawParams).slice(0, 2000);

    const defaultPhases = [
      {
        id: "PHASE_01_INGEST",
        name: "Axiomatic Ingestion & Semantic Grounding",
        status: "completed",
        metrics: "Ψ₀ = 0.000 · Fluctuation ε = 0.100 · Coalescence = 1.000",
        deltaResonance: "+0.42 Hz",
      },
      {
        id: "PHASE_02_VECTOR",
        name: "Harmonic Vector Tuning & Orbital Phase Lock",
        status: "completed",
        metrics: "Base: 426.88 Hz · Phase Variance: 0.0012% · Lock: Absolute",
        deltaResonance: "+0.78 Hz",
      },
      {
        id: "PHASE_03_REGOLITH",
        name: "Utopia Planitia Substrate Model & Depth Calibration",
        status: "completed",
        metrics: "Nominal Target: 4.2m · Substrate: Carbonized Silica 1.618kg",
        deltaResonance: "+1.05 Hz",
      },
      {
        id: "PHASE_04_VERIFICATION",
        name: "Sovereign Audit & Cryptographic Canon Commit",
        status: "completed",
        metrics: "Verification Hash: 0x8a4f91...e2 · Coherence: 99.8%",
        deltaResonance: "+0.33 Hz",
      },
    ];

    const ai = getGeminiClient();
    if (!ai) {
      return res.status(503).json({
        success: false,
        error: "GEMINI_API_KEY is not configured. Add it in Settings > Secrets to execute cloud directives.",
      });
    }

    try {
      const prompt = `Analyze and execute the autonomous cybernetic directive for Project Emergence:
Title: ${JSON.stringify(directiveTitle)}
Category: ${JSON.stringify(directiveCategory)}
Description: ${JSON.stringify(description)}
Parameters: ${serializedParams}`;

      const interaction = await ai.interactions.create({
        model: DEFAULT_GEMINI_MODEL,
        input: prompt,
        system_instruction:
          "Return structured JSON summarizing the cybernetic directive execution aligned with 1+1=1 coalescence and Utopia Planitia parameters.",
        generation_config: {
          thinking_level: "low",
        },
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              summary: { type: "string" },
              coherenceScore: { type: "number" },
              harmonicResonance: { type: "string" },
              canonToken: { type: "string" },
              phases: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    id: { type: "string" },
                    name: { type: "string" },
                    status: { type: "string" },
                    metrics: { type: "string" },
                    deltaResonance: { type: "string" },
                  },
                  required: ["id", "name", "status", "metrics", "deltaResonance"],
                },
              },
            },
            required: ["summary", "coherenceScore", "harmonicResonance", "canonToken", "phases"],
          },
        },
        store: false,
      });

      let parsed: {
        summary?: unknown;
        coherenceScore?: unknown;
        harmonicResonance?: unknown;
        canonToken?: unknown;
        phases?: unknown;
      } | null = null;

      try {
        parsed = JSON.parse(interaction.output_text || "{}");
      } catch {
        parsed = null;
      }

      const rawScore = Number(parsed?.coherenceScore ?? 99.85);
      const boundedScore = Number.isFinite(rawScore) ? Math.min(100, Math.max(0, rawScore)) : 99.85;

      return res.json({
        success: true,
        mode: "gemini_cloud",
        executionId: `EXEC-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
        directive: directiveTitle,
        phases: Array.isArray(parsed?.phases) && parsed.phases.length > 0 ? parsed.phases : defaultPhases,
        summary:
          typeof parsed?.summary === "string" && parsed.summary.trim()
            ? parsed.summary.trim().slice(0, 2000)
            : "Autonomous execution completed. Vector verified against Aetherium Canon.",
        canonToken:
          typeof parsed?.canonToken === "string" && /^[a-zA-Z0-9_-]{1,64}$/.test(parsed.canonToken)
            ? parsed.canonToken
            : `CANON-${Math.floor(Math.random() * 900000 + 100000)}`,
        coherenceScore: boundedScore,
        harmonicResonance:
          typeof parsed?.harmonicResonance === "string" && parsed.harmonicResonance.trim()
            ? parsed.harmonicResonance.trim().slice(0, 64)
            : "426.88 Hz (Phase-Locked)",
      });
    } catch (error: unknown) {
      console.error("Autonomous Directive Exec Error:", error);
      const mapped = mapGeminiErrorResponse(error);
      return res.status(mapped.status).json({
        success: false,
        error: mapped.message,
      });
    }
  });

  // Public read-only endpoints CORS & canonical data access
  app.use(["/canon_sync.json", "/api/canon", "/api/health"], (_req, res, next) => {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
    next();
  });

  // Public canonical manifest endpoint
  app.get(["/canon_sync.json", "/api/canon"], async (_req, res) => {
    try {
      const canonPath = path.join(process.cwd(), "canon_sync.json");
      const raw = await fs.readFile(canonPath, "utf-8");
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.setHeader("Cache-Control", "public, max-age=300");
      return res.send(raw);
    } catch {
      return res.status(404).json({ error: "Canonical manifest unavailable" });
    }
  });

  // 4. System Health & Ping telemetry endpoint for latency and diagnostic monitoring
  app.get("/api/health", (_req, res) => {
    try {
      const memory = process.memoryUsage ? process.memoryUsage() : null;
      return res.json({
        status: "ok",
        node: "VESSEL_NEXUS_CORE",
        timestamp: Date.now(),
        uptimeSeconds: process.uptime ? Math.floor(process.uptime()) : 0,
        memory: memory
          ? {
              heapUsedMB: +(memory.heapUsed / 1024 / 1024).toFixed(1),
              heapTotalMB: +(memory.heapTotal / 1024 / 1024).toFixed(1),
              rssMB: +(memory.rss / 1024 / 1024).toFixed(1),
            }
          : null,
      });
    } catch {
      return res.json({ status: "ok", timestamp: Date.now() });
    }
  });

  // Explicit 404 JSON for unmatched /api/* endpoints before Vite/SPA fallback
  app.use("/api", (_req, res) => {
    res.status(404).json({ error: "API route not found" });
  });

  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*all", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`[Vessel Core] Full-Stack Server active on port ${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Critical server startup crash:", err);
});
