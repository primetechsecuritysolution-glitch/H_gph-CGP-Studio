import { GoogleGenAI, ThinkingLevel } from "@google/genai";
import {
  ALLOWED_EMBEDDING_MEDIA_MIMES,
  MAX_BASE64_LENGTH,
} from "../config/constants.ts";
import { isSafeHttpUrl } from "./provenance.ts";

export interface GroundingSource {
  title: string;
  uri: string;
}

export interface EmbeddableMediaInput {
  mimeType: string;
  data: string;
}

export type EmbeddingPart =
  | { text: string }
  | { inlineData: { mimeType: string; data: string } };

export type RouteMode = "live_grounded" | "live_fast" | "offline_fallback";

export interface ParsedCandidate {
  id: string;
  parts: EmbeddingPart[];
}

export interface MatchScoreResult {
  id: string;
  similarity: number;
  rank: number;
}

export function getGenAIClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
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
}

export function extractGeminiError(err: unknown): {
  status: number;
  code: string;
  message: string;
} {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes("403") || msg.includes("PERMISSION_DENIED")) {
    return {
      status: 403,
      code: "PERMISSION_DENIED",
      message:
        "Gemini API permission denied. Please verify your API key in Settings > Secrets.",
    };
  }
  if (msg.includes("API_KEY_INVALID") || msg.includes("API key not valid")) {
    return {
      status: 400,
      code: "API_KEY_INVALID",
      message:
        "Invalid Gemini API key. Please check your configuration in Settings > Secrets.",
    };
  }
  if (msg.includes("404") || msg.includes("NOT_FOUND")) {
    return {
      status: 404,
      code: "MODEL_NOT_FOUND",
      message: msg || "Requested Gemini model was not found.",
    };
  }
  if (msg.includes("429") || msg.includes("RESOURCE_EXHAUSTED")) {
    return {
      status: 429,
      code: "RESOURCE_EXHAUSTED",
      message:
        "Gemini API rate limit or quota reached. Please wait a moment or check quota in Settings > Secrets.",
    };
  }
  return {
    status: 502,
    code: "UPSTREAM_GEMINI_ERROR",
    message: msg || "Unable to complete live Gemini request.",
  };
}

export function parseMediaInput(raw: unknown): EmbeddableMediaInput | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const mimeType =
    typeof obj.mimeType === "string" ? obj.mimeType.trim().toLowerCase() : "";
  const data =
    typeof obj.data === "string" ? obj.data.replace(/\s+/g, "") : "";
  if (!mimeType || !data) return null;
  if (!ALLOWED_EMBEDDING_MEDIA_MIMES.has(mimeType)) {
    throw new Error(`Unsupported media MIME type: ${mimeType}`);
  }
  if (data.length > MAX_BASE64_LENGTH) {
    throw new Error("Attached media exceeds maximum 7.5 MB payload size.");
  }
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(data)) {
    throw new Error("Attached media payload is not valid Base64.");
  }
  return { mimeType, data };
}

export function buildContentParts(
  text: string | undefined,
  media: EmbeddableMediaInput | null
): EmbeddingPart[] {
  const parts: EmbeddingPart[] = [];
  if (typeof text === "string" && text.trim().length > 0) {
    parts.push({ text: text.trim().slice(0, 10_000) });
  }
  if (media) {
    parts.push({
      inlineData: {
        mimeType: media.mimeType,
        data: media.data,
      },
    });
  }
  return parts;
}

export function cosineSimilarity(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length);
  if (len === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < len; i++) {
    const va = a[i];
    const vb = b[i];
    dot += va * vb;
    normA += va * va;
    normB += vb * vb;
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom > 1e-12 ? dot / denom : 0;
}

export async function runCgpSynthesis(
  ai: GoogleGenAI,
  params: {
    prompt: string;
    routeMode: "live_grounded" | "live_fast";
    languageName: string;
    regime: string;
    equationMode: string;
    spectrum: Record<string, unknown>;
    thetaTerminal: number[];
  }
): Promise<{
  modelUsed: string;
  text: string;
  sources: GroundingSource[];
  searchQueries: string[];
}> {
  const safeMinEig = Number.isFinite(Number(params.spectrum.minEigenvalue))
    ? Number(params.spectrum.minEigenvalue).toFixed(4)
    : "0.0000";
  const rawCond = Number(params.spectrum.conditionNumber);
  const safeCond = Number.isFinite(rawCond) ? rawCond.toFixed(4) : "Infinity";

  const systemInstruction = [
    `You are an analytical synthesis engine operating inside the H_gph(θ) Contextual Generative Protocol dashboard.`,
    `Respond strictly in ${params.languageName}.`,
    `Current mathematical context: Manifold regime is "${params.regime}", ODE solver mode is "${params.equationMode}", `,
    `minimum eigenvalue λ_min=${safeMinEig}, condition number κ=${safeCond}, `,
    `terminal state θ(1)=[${params.thetaTerminal.map((v) => v.toFixed(4)).join(", ")}].`,
    `Provide a clear, structured, accurate answer to the user's query and briefly note how the ${params.regime} geometry relates to stability or exploration if relevant. Use plain prose and concise bullet points.`,
  ].join(" ");

  const useSearch = params.routeMode === "live_grounded";
  const modelName = useSearch ? "gemini-4-hydrogen" : "gemini-3.1-flash-lite";

  const response = await ai.models.generateContent({
    model: modelName,
    contents: params.prompt,
    config: useSearch
      ? {
          systemInstruction,
          tools: [{ googleSearch: {} }],
        }
      : {
          systemInstruction,
          thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
        },
  });

  const groundingMeta = response.candidates?.[0]?.groundingMetadata;
  const rawChunks = groundingMeta?.groundingChunks ?? [];
  const searchQueries = Array.isArray(groundingMeta?.webSearchQueries)
    ? groundingMeta.webSearchQueries.filter(
        (q): q is string => typeof q === "string" && q.trim().length > 0
      )
    : [];
  const seenUris = new Set<string>();
  const sources: GroundingSource[] = [];

  for (const chunk of rawChunks) {
    const web = chunk?.web;
    if (web && isSafeHttpUrl(web.uri) && !seenUris.has(web.uri)) {
      seenUris.add(web.uri);
      sources.push({
        title:
          typeof web.title === "string" && web.title.trim().length > 0
            ? web.title.trim()
            : new URL(web.uri).hostname,
        uri: web.uri,
      });
    }
  }

  return {
    modelUsed: modelName,
    text: response.text ?? "",
    sources,
    searchQueries,
  };
}

export async function runTranslation(
  ai: GoogleGenAI,
  text: string,
  targetLanguageName: string
): Promise<{ translatedText: string; modelUsed: string }> {
  const modelName = "gemini-3.1-flash-lite";
  const response = await ai.models.generateContent({
    model: modelName,
    contents: `Translate the following technical analysis cleanly into ${targetLanguageName}. Preserve mathematical symbols, numbers, and proper names accurately:\n\n${text}`,
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
    },
  });

  return {
    translatedText: response.text ?? text,
    modelUsed: modelName,
  };
}

export async function runMultimodalEmbeddingMatch(
  ai: GoogleGenAI,
  queryParts: EmbeddingPart[],
  candidates: ParsedCandidate[]
): Promise<{
  modelUsed: string;
  embeddingDimensions: number;
  matches: MatchScoreResult[];
}> {
  const modelName = "gemini-embedding-2";
  const allContents = [
    { parts: queryParts },
    ...candidates.map((c) => ({ parts: c.parts })),
  ];

  const vectors: number[][] = [];
  const chunkSize = 15;

  for (let start = 0; start < allContents.length; start += chunkSize) {
    const chunk = allContents.slice(start, start + chunkSize);
    const batchResponse = await ai.models.embedContent({
      model: modelName,
      contents: chunk,
    });

    const batchEmbeddings = batchResponse.embeddings ?? [];
    if (batchEmbeddings.length === chunk.length) {
      for (const emb of batchEmbeddings) {
        if (!Array.isArray(emb?.values) || emb.values.length === 0) {
          throw new Error("Embedding response contained an empty vector.");
        }
        vectors.push(emb.values);
      }
    } else {
      for (const singleContent of chunk) {
        const singleResp = await ai.models.embedContent({
          model: modelName,
          contents: singleContent,
        });
        const values = singleResp.embeddings?.[0]?.values;
        if (!Array.isArray(values) || values.length === 0) {
          throw new Error("Embedding response contained an empty vector.");
        }
        vectors.push(values);
      }
    }
  }

  const queryVector = vectors[0];
  const candidateVectors = vectors.slice(1);

  const matches: MatchScoreResult[] = candidates
    .map((candidate, idx) => ({
      id: candidate.id,
      similarity: cosineSimilarity(queryVector, candidateVectors[idx]),
    }))
    .sort((a, b) => b.similarity - a.similarity)
    .map((item, rankIdx) => ({
      ...item,
      rank: rankIdx + 1,
    }));

  return {
    modelUsed: modelName,
    embeddingDimensions: queryVector.length,
    matches,
  };
}
