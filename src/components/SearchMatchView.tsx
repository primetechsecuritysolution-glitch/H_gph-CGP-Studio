import React, { useMemo, useRef, useState } from "react";
import {
  Search,
  Image as ImageIcon,
  Music,
  X,
  Plus,
  Trash2,
  ArrowUpRight,
  AlertTriangle,
  Sliders,
  Layers,
  Check,
} from "lucide-react";
import {
  MATRIX_PRESETS,
  formatProtocolSummaryForEmbedding,
  parseProtocolAuditJson,
  runCGPSolverPipeline,
  type CGPSolveResult,
  type ParsedProtocolConfig,
} from "../lib/cgpEngine";
import type { TranslationStrings } from "../i18n/translations";
import type { DecryptedVaultRecord } from "./VaultView";

interface AttachedMedia {
  fileName: string;
  mimeType: string;
  base64Data: string;
  previewUrl: string;
  kind: "image" | "audio";
}

interface CustomCorpusItem {
  id: string;
  title: string;
  text: string;
  media: AttachedMedia | null;
}

interface CandidateItem {
  id: string;
  title: string;
  category: "preset" | "vault" | "custom";
  subtitle: string;
  embedText: string;
  media: AttachedMedia | null;
  presetConfig?: ParsedProtocolConfig;
}

interface MatchResponseItem {
  id: string;
  similarity: number;
  rank: number;
}

interface RankedMatchResult {
  candidate: CandidateItem;
  similarity: number;
  rank: number;
}

interface SearchMatchViewProps {
  t: TranslationStrings;
  activeConfig: ParsedProtocolConfig;
  activeSolveResult: CGPSolveResult;
  decryptedRecords: DecryptedVaultRecord[];
  isVaultLocked: boolean;
  onApplyProtocolConfig: (config: ParsedProtocolConfig) => void;
}

const MAX_FILE_BYTES = 7 * 1024 * 1024;
const ALLOWED_IMAGE_MIMES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
]);
const ALLOWED_AUDIO_MIMES = new Set([
  "audio/mpeg",
  "audio/mp3",
  "audio/wav",
  "audio/ogg",
  "audio/webm",
  "audio/mp4",
  "audio/aac",
]);

function readFileAsMedia(
  file: File,
  kind: "image" | "audio"
): Promise<AttachedMedia> {
  return new Promise((resolve, reject) => {
    if (file.size > MAX_FILE_BYTES) {
      reject(new Error("File size must be 7 MB or smaller."));
      return;
    }
    const mimeType = (
      file.type || (kind === "image" ? "image/png" : "audio/mpeg")
    ).toLowerCase();
    const allowed =
      kind === "image" ? ALLOWED_IMAGE_MIMES : ALLOWED_AUDIO_MIMES;
    if (!allowed.has(mimeType)) {
      reject(new Error(`Unsupported ${kind} format: ${mimeType}`));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      const commaIdx = result.indexOf(",");
      if (commaIdx === -1) {
        reject(new Error("Unable to read file payload."));
        return;
      }
      const base64Data = result.slice(commaIdx + 1);
      resolve({
        fileName: file.name,
        mimeType,
        base64Data,
        previewUrl: result,
        kind,
      });
    };
    reader.onerror = () => reject(new Error("Failed to read selected file."));
    reader.readAsDataURL(file);
  });
}

export const SearchMatchView: React.FC<SearchMatchViewProps> = ({
  t,
  activeConfig,
  activeSolveResult,
  decryptedRecords,
  isVaultLocked,
  onApplyProtocolConfig,
}) => {
  const [queryText, setQueryText] = useState("");
  const [queryMedia, setQueryMedia] = useState<AttachedMedia | null>(null);
  const [includePresets, setIncludePresets] = useState(true);
  const [includeVault, setIncludeVault] = useState(true);

  const [customItems, setCustomItems] = useState<CustomCorpusItem[]>([]);
  const [refTitle, setRefTitle] = useState("");
  const [refText, setRefText] = useState("");
  const [refMedia, setRefMedia] = useState<AttachedMedia | null>(null);

  const [isMatching, setIsMatching] = useState(false);
  const [matchError, setMatchError] = useState<string | null>(null);
  const [results, setResults] = useState<RankedMatchResult[] | null>(null);
  const [lastMeta, setLastMeta] = useState<{
    modelUsed: string;
    dimensions: number;
    provenanceSha256: string;
  } | null>(null);
  const [loadedId, setLoadedId] = useState<string | null>(null);

  const queryImageInputRef = useRef<HTMLInputElement>(null);
  const queryAudioInputRef = useRef<HTMLInputElement>(null);
  const refImageInputRef = useRef<HTMLInputElement>(null);
  const refAudioInputRef = useRef<HTMLInputElement>(null);

  const parsedQueryJsonConfig = useMemo(() => {
    const trimmed = queryText.trim();
    if (!trimmed.startsWith("{")) return null;
    try {
      return parseProtocolAuditJson(trimmed);
    } catch {
      return null;
    }
  }, [queryText]);

  const candidates = useMemo<CandidateItem[]>(() => {
    const list: CandidateItem[] = [];

    if (includePresets) {
      const activeSummary = formatProtocolSummaryForEmbedding(
        "Current Active Workbench Manifold",
        activeConfig,
        activeSolveResult
      );
      list.push({
        id: "preset:active-workbench",
        title: "Active Workbench Configuration",
        category: "preset",
        subtitle: `${activeSolveResult.spectrum.regime} · λ_min=${activeSolveResult.spectrum.minEigenvalue.toFixed(4)}`,
        embedText: activeSummary,
        media: null,
        presetConfig: activeConfig,
      });

      for (const preset of MATRIX_PRESETS) {
        const cfg: ParsedProtocolConfig = {
          dimension: preset.dimension,
          theta0: preset.theta0,
          bias: preset.bias,
          W: preset.W,
          H: preset.H,
        };
        const res = runCGPSolverPipeline(
          preset.theta0,
          preset.W,
          preset.H,
          preset.bias
        );
        const label = String(
          t[preset.labelKey as keyof TranslationStrings] ?? preset.id
        );
        list.push({
          id: `preset:${preset.id}`,
          title: label,
          category: "preset",
          subtitle: `${res.spectrum.regime} · λ_min=${res.spectrum.minEigenvalue.toFixed(4)} · κ=${res.spectrum.conditionNumber.toFixed(2)}`,
          embedText: formatProtocolSummaryForEmbedding(label, cfg, res),
          media: null,
          presetConfig: cfg,
        });
      }
    }

    for (const custom of customItems) {
      list.push({
        id: `custom:${custom.id}`,
        title: custom.title,
        category: "custom",
        subtitle: custom.media
          ? `${custom.media.kind.toUpperCase()} · ${custom.media.fileName}`
          : "Text reference",
        embedText: custom.text
          ? `${custom.title}\n${custom.text}`
          : custom.title,
        media: custom.media,
      });
    }

    if (includeVault && !isVaultLocked) {
      const remainingSlots = Math.max(0, 30 - list.length);
      for (const rec of decryptedRecords.slice(0, remainingSlots)) {
        const summary = [
          `Query: ${rec.prompt}`,
          `Response: ${rec.responseText.slice(0, 1200)}`,
          `Regime: ${rec.regime}, ODE: ${rec.equationMode}, minEigenvalue: ${rec.minEigenvalue.toFixed(4)}`,
          `Terminal State: [${rec.terminalState.map((v) => v.toFixed(4)).join(", ")}]`,
        ].join("\n");
        list.push({
          id: `vault:${rec.id}`,
          title: rec.prompt,
          category: "vault",
          subtitle: `${rec.modelUsed} · λ_min=${rec.minEigenvalue.toFixed(4)} · ${new Date(rec.timestamp).toLocaleDateString()}`,
          embedText: summary,
          media: null,
        });
      }
    }

    return list.slice(0, 30);
  }, [
    includePresets,
    includeVault,
    isVaultLocked,
    activeConfig,
    activeSolveResult,
    decryptedRecords,
    customItems,
    t,
  ]);

  const handleUseActiveConfig = () => {
    setQueryText(
      formatProtocolSummaryForEmbedding(
        "Query Manifold Target",
        activeConfig,
        activeSolveResult
      )
    );
  };

  const handleAttachQueryFile = async (
    e: React.ChangeEvent<HTMLInputElement>,
    kind: "image" | "audio"
  ) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setMatchError(null);
    try {
      const media = await readFileAsMedia(file, kind);
      setQueryMedia(media);
    } catch (err) {
      setMatchError(
        err instanceof Error ? err.message : "Failed to load media file."
      );
    }
  };

  const handleAttachRefFile = async (
    e: React.ChangeEvent<HTMLInputElement>,
    kind: "image" | "audio"
  ) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setMatchError(null);
    try {
      const media = await readFileAsMedia(file, kind);
      setRefMedia(media);
      if (!refTitle.trim()) {
        setRefTitle(file.name);
      }
    } catch (err) {
      setMatchError(
        err instanceof Error ? err.message : "Failed to load reference file."
      );
    }
  };

  const handleAddCustomItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!refTitle.trim() && !refText.trim() && !refMedia) return;
    const item: CustomCorpusItem = {
      id:
        typeof crypto.randomUUID === "function"
          ? crypto.randomUUID()
          : `ref_${Date.now()}`,
      title: refTitle.trim() || refMedia?.fileName || "Reference Item",
      text: refText.trim(),
      media: refMedia,
    };
    setCustomItems((prev) => [item, ...prev].slice(0, 10));
    setRefTitle("");
    setRefText("");
    setRefMedia(null);
  };

  const handleRunMatch = async () => {
    if (!queryText.trim() && !queryMedia) return;
    if (candidates.length === 0) {
      setMatchError("Select at least one corpus source or add a reference item.");
      return;
    }

    setIsMatching(true);
    setMatchError(null);

    try {
      let normalizedQueryText = queryText.trim();
      if (parsedQueryJsonConfig) {
        const parsedSolve = runCGPSolverPipeline(
          parsedQueryJsonConfig.theta0,
          parsedQueryJsonConfig.W,
          parsedQueryJsonConfig.H,
          parsedQueryJsonConfig.bias
        );
        normalizedQueryText = `${formatProtocolSummaryForEmbedding(
          "Imported Protocol JSON Query",
          parsedQueryJsonConfig,
          parsedSolve
        )}\n\n${normalizedQueryText}`;
      }

      const res = await fetch("/api/cgp/match", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          query: {
            text: normalizedQueryText,
            media: queryMedia
              ? {
                  mimeType: queryMedia.mimeType,
                  data: queryMedia.base64Data,
                }
              : null,
          },
          candidates: candidates.map((c) => ({
            id: c.id,
            text: c.embedText,
            media: c.media
              ? {
                  mimeType: c.media.mimeType,
                  data: c.media.base64Data,
                }
              : null,
          })),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || `Request failed (${res.status})`);
      }

      const candidateMap = new Map(candidates.map((c) => [c.id, c]));
      const ranked: RankedMatchResult[] = Array.isArray(data.matches)
        ? (data.matches as MatchResponseItem[])
            .map((m) => {
              const cand = candidateMap.get(m.id);
              if (!cand) return null;
              return {
                candidate: cand,
                similarity: m.similarity,
                rank: m.rank,
              };
            })
            .filter((x): x is RankedMatchResult => x !== null)
        : [];

      setResults(ranked);
      setLastMeta({
        modelUsed: data.modelUsed ?? "gemini-embedding-2",
        dimensions: Number(data.embeddingDimensions ?? 0),
        provenanceSha256: String(data.provenanceSha256 ?? ""),
      });
    } catch (err) {
      setMatchError(
        err instanceof Error ? err.message : "Similarity matching failed."
      );
    } finally {
      setIsMatching(false);
    }
  };

  const handleLoadConfig = (id: string, config: ParsedProtocolConfig) => {
    onApplyProtocolConfig(config);
    setLoadedId(id);
    setTimeout(() => {
      setLoadedId((curr) => (curr === id ? null : curr));
    }, 2500);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-50">
          {t.searchMatchTitle}
        </h1>
        <p className="mt-1 text-sm text-slate-400 max-w-3xl">
          {t.searchMatchSubtitle}
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Multimodal Query & Corpus Configuration */}
        <div className="lg:col-span-5 space-y-5">
          {/* Query Builder */}
          <div className="bg-[#111827] border border-slate-800/80 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="semantic-query-input"
                className="text-xs font-medium text-slate-300"
              >
                {t.queryPayloadLabel}
              </label>
              <button
                type="button"
                onClick={handleUseActiveConfig}
                className="text-xs text-indigo-300 hover:text-indigo-200 inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
              >
                <Sliders className="w-3.5 h-3.5" />
                <span>{t.useActiveConfig}</span>
              </button>
            </div>

            <textarea
              id="semantic-query-input"
              rows={5}
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              placeholder={t.searchMatchPlaceholder}
              className="w-full p-3 bg-[#0B0F17] border border-slate-800 rounded-lg text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-indigo-500 resize-y font-mono"
            />

            {parsedQueryJsonConfig && (
              <div className="p-3 bg-indigo-950/30 border border-indigo-500/40 rounded-lg flex items-center justify-between gap-3">
                <div className="text-xs text-indigo-200 font-mono truncate">
                  Detected {parsedQueryJsonConfig.dimension}×
                  {parsedQueryJsonConfig.dimension} H_gph(θ) Protocol JSON
                </div>
                <button
                  type="button"
                  onClick={() =>
                    handleLoadConfig("query-json", parsedQueryJsonConfig)
                  }
                  className="h-8 px-3 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium rounded-md inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {loadedId === "query-json" ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : (
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  )}
                  <span>{t.loadIntoWorkbench}</span>
                </button>
              </div>
            )}

            {/* Multimodal Attachment Controls */}
            <div className="flex flex-wrap items-center gap-2.5">
              <input
                ref={queryImageInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                onChange={(e) => void handleAttachQueryFile(e, "image")}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => queryImageInputRef.current?.click()}
                className="h-9 px-3.5 bg-[#0B0F17] hover:bg-slate-800 border border-slate-800 text-xs font-medium text-slate-300 rounded-lg inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ImageIcon className="w-3.5 h-3.5 text-indigo-400" />
                <span>{t.attachImageLabel}</span>
              </button>

              <input
                ref={queryAudioInputRef}
                type="file"
                accept="audio/mpeg,audio/mp3,audio/wav,audio/ogg,audio/webm,audio/mp4,audio/aac"
                onChange={(e) => void handleAttachQueryFile(e, "audio")}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => queryAudioInputRef.current?.click()}
                className="h-9 px-3.5 bg-[#0B0F17] hover:bg-slate-800 border border-slate-800 text-xs font-medium text-slate-300 rounded-lg inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Music className="w-3.5 h-3.5 text-emerald-400" />
                <span>{t.attachAudioLabel}</span>
              </button>
            </div>

            {queryMedia && (
              <div className="p-3 bg-[#0B0F17] border border-slate-800 rounded-lg space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-mono text-slate-300 truncate">
                    {queryMedia.fileName} · {queryMedia.mimeType}
                  </span>
                  <button
                    type="button"
                    onClick={() => setQueryMedia(null)}
                    className="text-slate-400 hover:text-red-300 inline-flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>{t.removeMedia}</span>
                  </button>
                </div>
                {queryMedia.kind === "image" ? (
                  <img
                    src={queryMedia.previewUrl}
                    alt={queryMedia.fileName}
                    className="max-h-40 w-full object-contain rounded border border-slate-800/80 bg-black/40"
                  />
                ) : (
                  <audio
                    controls
                    src={queryMedia.previewUrl}
                    className="w-full h-9"
                  />
                )}
              </div>
            )}

            <button
              type="button"
              disabled={
                isMatching ||
                (!queryText.trim() && !queryMedia) ||
                candidates.length === 0
              }
              onClick={() => void handleRunMatch()}
              className="w-full h-10 px-4 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-medium rounded-lg inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Search className="w-4 h-4" />
              <span>{isMatching ? t.matchingRunning : t.runSimilarityMatch}</span>
            </button>
          </div>

          {/* Candidate Corpus Sources */}
          <div className="bg-[#111827] border border-slate-800/80 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
                <Layers className="w-4 h-4 text-indigo-400" />
                <span>{t.corpusSourcesTitle}</span>
              </div>
              <span className="text-xs font-mono tabular-nums text-slate-400">
                {candidates.length}
              </span>
            </div>

            <div className="space-y-2.5 text-xs">
              <label className="flex items-center justify-between gap-3 p-2.5 bg-[#0B0F17] border border-slate-800 rounded-lg cursor-pointer">
                <span className="text-slate-200">{t.includePresetsLabel}</span>
                <input
                  type="checkbox"
                  checked={includePresets}
                  onChange={(e) => setIncludePresets(e.target.checked)}
                  className="accent-indigo-500 w-4 h-4"
                />
              </label>

              <label className="flex items-center justify-between gap-3 p-2.5 bg-[#0B0F17] border border-slate-800 rounded-lg cursor-pointer">
                <span className="text-slate-200">
                  {t.includeVaultLabel}{" "}
                  <span className="font-mono text-slate-500">
                    ({isVaultLocked ? t.vaultLocked : decryptedRecords.length})
                  </span>
                </span>
                <input
                  type="checkbox"
                  checked={includeVault}
                  disabled={isVaultLocked}
                  onChange={(e) => setIncludeVault(e.target.checked)}
                  className="accent-indigo-500 w-4 h-4 disabled:opacity-40"
                />
              </label>
            </div>

            {/* Add Custom Multimodal Reference Item */}
            <form
              onSubmit={handleAddCustomItem}
              className="pt-3 border-t border-slate-800/80 space-y-2.5"
            >
              <div className="text-xs font-medium text-slate-300">
                {t.addReferenceItemTitle}
              </div>
              <input
                type="text"
                value={refTitle}
                onChange={(e) => setRefTitle(e.target.value)}
                placeholder={t.referenceTitlePlaceholder}
                className="w-full h-9 px-3 bg-[#0B0F17] border border-slate-800 rounded-lg text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
              />
              <textarea
                rows={2}
                value={refText}
                onChange={(e) => setRefText(e.target.value)}
                placeholder={t.referenceTextPlaceholder}
                className="w-full p-2.5 bg-[#0B0F17] border border-slate-800 rounded-lg text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-indigo-500 resize-y"
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <input
                    ref={refImageInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    onChange={(e) => void handleAttachRefFile(e, "image")}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => refImageInputRef.current?.click()}
                    className="h-8 px-2.5 bg-[#0B0F17] hover:bg-slate-800 border border-slate-800 text-xs text-slate-300 rounded-md inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <ImageIcon className="w-3.5 h-3.5 text-indigo-400" />
                    <span>{t.attachImageLabel}</span>
                  </button>

                  <input
                    ref={refAudioInputRef}
                    type="file"
                    accept="audio/mpeg,audio/mp3,audio/wav,audio/ogg,audio/webm,audio/mp4,audio/aac"
                    onChange={(e) => void handleAttachRefFile(e, "audio")}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => refAudioInputRef.current?.click()}
                    className="h-8 px-2.5 bg-[#0B0F17] hover:bg-slate-800 border border-slate-800 text-xs text-slate-300 rounded-md inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Music className="w-3.5 h-3.5 text-emerald-400" />
                    <span>{t.attachAudioLabel}</span>
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={!refTitle.trim() && !refText.trim() && !refMedia}
                  className="h-8 px-3 bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-xs font-medium text-slate-100 rounded-md inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{t.addReferenceButton}</span>
                </button>
              </div>

              {refMedia && (
                <div className="flex items-center justify-between text-[11px] font-mono text-slate-400 pt-1">
                  <span className="truncate">{refMedia.fileName}</span>
                  <button
                    type="button"
                    onClick={() => setRefMedia(null)}
                    className="text-red-400 hover:text-red-300 cursor-pointer"
                  >
                    {t.removeMedia}
                  </button>
                </div>
              )}
            </form>

            {customItems.length > 0 && (
              <ul className="space-y-1.5 pt-2 border-t border-slate-800/80">
                {customItems.map((item) => (
                  <li
                    key={item.id}
                    className="flex items-center justify-between gap-2 px-2.5 py-2 bg-[#0B0F17] border border-slate-800 rounded-md text-xs"
                  >
                    <span className="truncate text-slate-300">
                      {item.title}
                      {item.media ? ` (${item.media.kind})` : ""}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setCustomItems((prev) =>
                          prev.filter((c) => c.id !== item.id)
                        )
                      }
                      aria-label={`Remove ${item.title}`}
                      className="text-slate-500 hover:text-red-400 cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        {/* Right Column: Ranked Cosine Similarity Results */}
        <div className="lg:col-span-7 bg-[#111827] border border-slate-800/80 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-800/80">
            <div>
              <h2 className="text-sm font-semibold text-slate-100">
                {t.matchResultsTitle}
              </h2>
              {lastMeta && (
                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs font-mono tabular-nums text-slate-400">
                  <span>{lastMeta.modelUsed}</span>
                  <span aria-hidden="true">·</span>
                  <span>{lastMeta.dimensions}-D</span>
                  <span aria-hidden="true">·</span>
                  <span>SHA {lastMeta.provenanceSha256.slice(0, 12)}…</span>
                </div>
              )}
            </div>
          </div>

          {isMatching && (
            <div className="space-y-3 py-4" aria-busy="true">
              {[0, 1, 2].map((idx) => (
                <div
                  key={idx}
                  className="h-20 bg-[#0B0F17] border border-slate-800/80 rounded-lg animate-pulse"
                />
              ))}
            </div>
          )}

          {!isMatching && matchError && (
            <div className="p-4 bg-red-950/30 border border-red-800/60 rounded-lg flex items-start gap-2.5 text-sm text-red-200">
              <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
              <span>{matchError}</span>
            </div>
          )}

          {!isMatching && !matchError && !results && (
            <div className="py-16 text-center space-y-2">
              <p className="text-sm font-medium text-slate-300">
                {t.matchEmptyTitle}
              </p>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                {t.matchEmptyHint}
              </p>
            </div>
          )}

          {!isMatching && !matchError && results && (
            <div className="space-y-3">
              {results.map(({ candidate, similarity, rank }) => {
                const clampedPct = Math.max(
                  0,
                  Math.min(100, similarity * 100)
                );
                const isStrong = similarity >= 0.72;
                return (
                  <div
                    key={candidate.id}
                    className="p-4 bg-[#0B0F17] border border-slate-800/90 rounded-lg space-y-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2 text-xs font-mono tabular-nums text-slate-400">
                        <span className="text-slate-100 font-semibold">
                          #{rank}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{candidate.category}</span>
                        <span aria-hidden="true">·</span>
                        <span className="truncate max-w-[260px]">
                          {candidate.subtitle}
                        </span>
                      </div>

                      <div
                        className={`text-xs font-mono font-semibold tabular-nums ${
                          isStrong ? "text-emerald-400" : "text-indigo-300"
                        }`}
                      >
                        {t.cosineScoreLabel} {similarity.toFixed(4)} (
                        {clampedPct.toFixed(1)}%)
                      </div>
                    </div>

                    <div className="h-1.5 w-full bg-slate-800/80 rounded-full overflow-hidden">
                      <div
                        className={`h-full transition-all duration-300 ${
                          isStrong ? "bg-emerald-500" : "bg-indigo-500"
                        }`}
                        style={{ width: `${clampedPct}%` }}
                      />
                    </div>

                    <div className="text-sm font-medium text-slate-100">
                      {candidate.title}
                    </div>

                    {candidate.media?.kind === "image" && (
                      <img
                        src={candidate.media.previewUrl}
                        alt={candidate.title}
                        className="max-h-32 rounded border border-slate-800/80 object-contain"
                      />
                    )}
                    {candidate.media?.kind === "audio" && (
                      <audio
                        controls
                        src={candidate.media.previewUrl}
                        className="w-full h-9"
                      />
                    )}

                    <p className="text-xs text-slate-400 line-clamp-3 whitespace-pre-wrap leading-relaxed">
                      {candidate.embedText}
                    </p>

                    {candidate.presetConfig && (
                      <div className="pt-1">
                        <button
                          type="button"
                          onClick={() =>
                            handleLoadConfig(
                              candidate.id,
                              candidate.presetConfig!
                            )
                          }
                          className="h-8 px-3 bg-[#111827] hover:bg-slate-800 border border-slate-800 text-xs font-medium text-indigo-300 rounded-md inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                        >
                          {loadedId === candidate.id ? (
                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                          ) : (
                            <ArrowUpRight className="w-3.5 h-3.5" />
                          )}
                          <span>{t.loadIntoWorkbench}</span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
