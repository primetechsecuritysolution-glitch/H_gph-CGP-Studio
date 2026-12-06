import { Router } from "express";
import {
  AUTHOR_EMAILS,
  AUTHOR_PHONES,
  IP_OWNER,
  PROTOCOL_SIGNATURE,
  normalizeEquationMode,
  normalizeLanguageName,
} from "../config/constants.ts";
import {
  applyProvenanceHeaders,
  computeProvenanceHash,
} from "../services/provenance.ts";
import {
  buildContentParts,
  extractGeminiError,
  getGenAIClient,
  parseMediaInput,
  runCgpSynthesis,
  runMultimodalEmbeddingMatch,
  runTranslation,
} from "../services/gemini.ts";
import type {
  EmbeddableMediaInput,
  GroundingSource,
  ParsedCandidate,
} from "../services/gemini.ts";

export function createCgpRouter(): Router {
  const router = Router();

  router.get("/health", (_req, res) => {
    res.json({
      status: "healthy",
      ipHolder: IP_OWNER,
      authorEmails: AUTHOR_EMAILS,
      authorPhones: AUTHOR_PHONES,
      protocol: PROTOCOL_SIGNATURE,
      liveConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
    });
  });

  router.post("/cgp/execute", async (req, res) => {
    try {
      const body = req.body as Record<string, unknown>;
      const prompt = typeof body?.prompt === "string" ? body.prompt.trim() : "";
      const routeMode =
        body?.routeMode === "live_grounded" ||
        body?.routeMode === "live_fast" ||
        body?.routeMode === "offline_fallback"
          ? body.routeMode
          : "live_grounded";
      const languageName = normalizeLanguageName(body?.languageName);

      const spectrum =
        body?.spectrum && typeof body.spectrum === "object"
          ? (body.spectrum as Record<string, unknown>)
          : null;
      const equationMode = normalizeEquationMode(body?.equationMode);
      const thetaTerminal = Array.isArray(body?.thetaTerminal)
        ? body.thetaTerminal.filter(
            (n): n is number => typeof n === "number" && Number.isFinite(n)
          )
        : [];

      if (!prompt || prompt.length > 8000) {
        return res.status(400).json({
          error: "Prompt must be a non-empty string up to 8,000 characters.",
          code: "INVALID_PROMPT",
        });
      }

      if (!spectrum) {
        return res.status(400).json({
          error: "Valid spectral telemetry is required.",
          code: "INVALID_SPECTRUM",
        });
      }

      const regime =
        spectrum.regime === "non_convex" ? "non_convex" : "strictly_convex";

      const provenanceHash = computeProvenanceHash({
        ip_holder: IP_OWNER,
        protocol: PROTOCOL_SIGNATURE,
        equation_mode: equationMode,
        regime,
        cgp_terminal_state: thetaTerminal.map((v) => Number(v.toFixed(6))),
        route_mode: routeMode,
        timestamp: new Date().toISOString(),
      });

      if (routeMode === "offline_fallback") {
        applyProvenanceHeaders(res, provenanceHash, {
          regime,
          equationMode,
          routeTaken: "fallback",
        });

        const terminalStr = thetaTerminal.map((v) => v.toFixed(4)).join(", ");
        const fallbackSummary =
          `Offline CGP Deterministic Output (${languageName})\n\n` +
          `Manifold classification: ${regime}. Differential trajectory integrated under ${equationMode} ` +
          `converging to terminal state [${terminalStr}].\n\n` +
          `Query processed locally without external network egress: "${prompt}"`;

        return res.json({
          status: "success",
          routeTaken: "fallback",
          modelUsed: "local-cgp-deterministic",
          text: fallbackSummary,
          sources: [] as GroundingSource[],
          provenanceSha256: provenanceHash,
          ipHolder: IP_OWNER,
          protocol: PROTOCOL_SIGNATURE,
        });
      }

      const ai = getGenAIClient();
      if (!ai) {
        return res.status(503).json({
          error:
            "Gemini API key is not configured. Please check Settings > Secrets, or switch to Offline Solver mode.",
          code: "API_KEY_MISSING",
        });
      }

      const result = await runCgpSynthesis(ai, {
        prompt,
        routeMode,
        languageName,
        regime,
        equationMode,
        spectrum,
        thetaTerminal,
      });

      applyProvenanceHeaders(res, provenanceHash, {
        regime,
        equationMode,
        routeTaken: "live",
      });

      return res.json({
        status: "success",
        routeTaken: "live",
        modelUsed: result.modelUsed,
        text: result.text,
        sources: result.sources,
        searchQueries: result.searchQueries,
        provenanceSha256: provenanceHash,
        ipHolder: IP_OWNER,
        protocol: PROTOCOL_SIGNATURE,
      });
    } catch (err) {
      const mapped = extractGeminiError(err);
      return res.status(mapped.status).json({
        error: mapped.message,
        code: mapped.code,
      });
    }
  });

  router.post("/cgp/translate", async (req, res) => {
    try {
      const body = req.body as Record<string, unknown>;
      const text = typeof body?.text === "string" ? body.text.trim() : "";
      const targetLanguageName = normalizeLanguageName(
        body?.targetLanguageName
      );

      if (!text || text.length > 6000) {
        return res.status(400).json({
          error: "Text to translate must be between 1 and 6,000 characters.",
          code: "INVALID_TEXT",
        });
      }

      const ai = getGenAIClient();
      if (!ai) {
        return res.status(503).json({
          error: "Gemini API key is not configured in Settings > Secrets.",
          code: "API_KEY_MISSING",
        });
      }

      const result = await runTranslation(ai, text, targetLanguageName);

      return res.json({
        translatedText: result.translatedText,
        targetLanguageName,
        modelUsed: result.modelUsed,
      });
    } catch (err) {
      const mapped = extractGeminiError(err);
      return res.status(mapped.status).json({
        error: mapped.message,
        code: mapped.code,
      });
    }
  });

  router.post("/cgp/match", async (req, res) => {
    try {
      const body = req.body as Record<string, unknown>;
      const rawQuery =
        body?.query && typeof body.query === "object"
          ? (body.query as Record<string, unknown>)
          : null;
      const rawCandidates = Array.isArray(body?.candidates)
        ? body.candidates
        : [];

      if (!rawQuery) {
        return res.status(400).json({
          error: "A search query payload is required.",
          code: "INVALID_QUERY",
        });
      }

      const queryText =
        typeof rawQuery.text === "string" ? rawQuery.text.trim() : "";
      let queryMedia: EmbeddableMediaInput | null = null;
      try {
        queryMedia = parseMediaInput(rawQuery.media);
      } catch (mediaErr) {
        return res.status(400).json({
          error:
            mediaErr instanceof Error
              ? mediaErr.message
              : "Invalid query media.",
          code: "INVALID_MEDIA",
        });
      }

      const queryParts = buildContentParts(queryText, queryMedia);
      if (queryParts.length === 0) {
        return res.status(400).json({
          error: "Provide text, an image, or an audio clip to search.",
          code: "EMPTY_QUERY",
        });
      }

      if (rawCandidates.length === 0 || rawCandidates.length > 30) {
        return res.status(400).json({
          error: "Candidates list must contain between 1 and 30 items.",
          code: "INVALID_CANDIDATES",
        });
      }

      const parsedCandidates: ParsedCandidate[] = [];
      for (const rawItem of rawCandidates) {
        if (!rawItem || typeof rawItem !== "object") continue;
        const item = rawItem as Record<string, unknown>;
        const id =
          typeof item.id === "string" ? item.id.trim().slice(0, 128) : "";
        const text = typeof item.text === "string" ? item.text.trim() : "";
        let media: EmbeddableMediaInput | null = null;
        try {
          media = parseMediaInput(item.media);
        } catch (mediaErr) {
          return res.status(400).json({
            error:
              mediaErr instanceof Error
                ? mediaErr.message
                : "Invalid candidate media.",
            code: "INVALID_MEDIA",
          });
        }
        const parts = buildContentParts(text, media);
        if (id && parts.length > 0) {
          parsedCandidates.push({ id, parts });
        }
      }

      if (parsedCandidates.length === 0) {
        return res.status(400).json({
          error: "No valid candidate items provided for similarity matching.",
          code: "EMPTY_CANDIDATES",
        });
      }

      const ai = getGenAIClient();
      if (!ai) {
        return res.status(503).json({
          error: "Gemini API key is not configured in Settings > Secrets.",
          code: "API_KEY_MISSING",
        });
      }

      const matchResult = await runMultimodalEmbeddingMatch(
        ai,
        queryParts,
        parsedCandidates
      );

      const provenanceHash = computeProvenanceHash({
        ip_holder: IP_OWNER,
        protocol: PROTOCOL_SIGNATURE,
        model: matchResult.modelUsed,
        candidate_count: parsedCandidates.length,
        top_match_id: matchResult.matches[0]?.id ?? "",
        top_similarity: Number(
          (matchResult.matches[0]?.similarity ?? 0).toFixed(6)
        ),
        timestamp: new Date().toISOString(),
      });

      applyProvenanceHeaders(res, provenanceHash);

      return res.json({
        status: "success",
        modelUsed: matchResult.modelUsed,
        embeddingDimensions: matchResult.embeddingDimensions,
        matches: matchResult.matches,
        provenanceSha256: provenanceHash,
        ipHolder: IP_OWNER,
        protocol: PROTOCOL_SIGNATURE,
      });
    } catch (err) {
      const mapped = extractGeminiError(err);
      return res.status(mapped.status).json({
        error: mapped.message,
        code: mapped.code,
      });
    }
  });

  return router;
}
