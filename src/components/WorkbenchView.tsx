import React, { useRef, useState } from "react";
import {
  Play,
  Globe,
  Zap,
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Languages,
  RefreshCw,
  HardDrive,
  Download,
  Upload,
} from "lucide-react";
import {
  MATRIX_PRESETS,
  parseProtocolAuditJson,
  type CGPSolveResult,
  type ParsedProtocolConfig,
} from "../lib/cgpEngine";
import type { TranslationStrings } from "../i18n/translations";
import { TrajectoryChart } from "./TrajectoryChart";
import {
  CitationLogSidebar,
  type CitationLogEntry,
} from "./CitationLogSidebar";

export type RouteMode = "live_grounded" | "live_fast" | "offline_fallback";

export interface ExecutionOutput {
  id: string;
  text: string;
  routeTaken: "live" | "fallback";
  modelUsed: string;
  sources: Array<{ title: string; uri: string }>;
  provenanceSha256: string;
  timestamp: string;
  translatedText?: string;
}

interface WorkbenchViewProps {
  t: TranslationStrings;
  dimension: number;
  theta0: number[];
  W: number[][];
  H: number[][];
  bias: number[];
  prompt: string;
  routeMode: RouteMode;
  solveResult: CGPSolveResult;
  isExecuting: boolean;
  isTranslating: boolean;
  executionError: string | null;
  lastOutput: ExecutionOutput | null;
  citationLog: CitationLogEntry[];
  onSelectPreset: (presetId: string) => void;
  onChangeDimension: (dim: number) => void;
  onUpdateMatrix: (
    target: "H" | "W",
    row: number,
    col: number,
    value: number
  ) => void;
  onUpdateVector: (
    target: "theta0" | "bias",
    idx: number,
    value: number
  ) => void;
  onChangePrompt: (val: string) => void;
  onChangeRouteMode: (mode: RouteMode) => void;
  onExecute: (overrideMode?: RouteMode) => void;
  onTranslateOutput: () => void;
  onApplyProtocolConfig: (config: ParsedProtocolConfig) => void;
}

export const WorkbenchView: React.FC<WorkbenchViewProps> = ({
  t,
  dimension,
  theta0,
  W,
  H,
  bias,
  prompt,
  routeMode,
  solveResult,
  isExecuting,
  isTranslating,
  executionError,
  lastOutput,
  citationLog,
  onSelectPreset,
  onChangeDimension,
  onUpdateMatrix,
  onUpdateVector,
  onChangePrompt,
  onChangeRouteMode,
  onExecute,
  onTranslateOutput,
  onApplyProtocolConfig,
}) => {
  const { spectrum, equationMode, trajectory, terminalState } = solveResult;
  const isConvex = spectrum.regime === "strictly_convex";
  const [importOpen, setImportOpen] = useState(false);
  const [importText, setImportText] = useState("");
  const [importError, setImportError] = useState<string | null>(null);
  const importFileRef = useRef<HTMLInputElement>(null);

  const handleApplyImport = () => {
    setImportError(null);
    try {
      const config = parseProtocolAuditJson(importText);
      onApplyProtocolConfig(config);
      setImportOpen(false);
      setImportText("");
    } catch (err) {
      setImportError(
        err instanceof Error ? err.message : "Invalid protocol JSON."
      );
    }
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setImportText(reader.result);
        setImportError(null);
      }
    };
    reader.readAsText(file);
  };

  const handleExportProtocolData = () => {
    const auditPayload = {
      protocol: "H_gph(θ)::UNIFIED-ALL-IN-ONE-CGP",
      ipHolder: "Gazi Pollob Hussain",
      exportedAt: new Date().toISOString(),
      configuration: {
        dimension,
        theta0,
        bias,
        W,
        hessianMatrix: H,
      },
      spectralAnalysis: {
        dimension: spectrum.dimension,
        eigenvalues: spectrum.eigenvalues,
        minEigenvalue: spectrum.minEigenvalue,
        maxEigenvalue: spectrum.maxEigenvalue,
        trace: spectrum.trace,
        determinant: spectrum.determinant,
        conditionNumber: Number.isFinite(spectrum.conditionNumber)
          ? spectrum.conditionNumber
          : "Infinity",
        regime: spectrum.regime,
        symmetrizedMatrix: spectrum.symmetrizedMatrix,
      },
      solver: {
        equationMode,
        terminalState,
      },
    };

    const blob = new Blob([JSON.stringify(auditPayload, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `hgph-protocol-audit-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Header summary */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-50">
            {t.workbenchTitle}
          </h1>
          <p className="mt-1 text-sm text-slate-400 max-w-2xl">
            {t.workbenchSubtitle}
          </p>
        </div>

        {/* Presets & Dimension Bar */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 p-1 bg-[#111827] border border-slate-800 rounded-lg">
            {MATRIX_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => onSelectPreset(preset.id)}
                className="px-3 py-1.5 text-xs font-medium text-slate-300 hover:text-white hover:bg-slate-800/80 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {t[preset.labelKey as keyof TranslationStrings]}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 p-1 bg-[#111827] border border-slate-800 rounded-lg">
            <span className="px-2 text-xs text-slate-500 whitespace-nowrap">
              {t.dimensionLabel}
            </span>
            {[2, 3, 4].map((dim) => (
              <button
                key={dim}
                type="button"
                onClick={() => onChangeDimension(dim)}
                className={`px-2.5 py-1.5 text-xs font-mono tabular-nums rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  dimension === dim
                    ? "bg-indigo-600 text-white"
                    : "text-slate-400 hover:text-slate-100 hover:bg-slate-800"
                }`}
              >
                {dim}×{dim}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => {
              setImportError(null);
              setImportOpen(true);
            }}
            className="h-10 px-4 bg-[#111827] hover:bg-slate-800 border border-slate-800 text-slate-200 text-xs font-medium rounded-lg inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>{t.importProtocolData}</span>
          </button>

          <button
            type="button"
            onClick={handleExportProtocolData}
            className="h-10 px-4 bg-[#111827] hover:bg-slate-800 border border-slate-800 text-slate-200 text-xs font-medium rounded-lg inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{t.exportProtocolData}</span>
          </button>
        </div>
      </div>

      {importOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t.importProtocolTitle}
          className="bg-[#111827] border border-indigo-500/40 rounded-xl p-5 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-100">
                {t.importProtocolTitle}
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                {t.importProtocolHint}
              </p>
            </div>
            <div>
              <input
                ref={importFileRef}
                type="file"
                accept="application/json,.json"
                onChange={handleImportFile}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => importFileRef.current?.click()}
                className="h-8 px-3 bg-[#0B0F17] hover:bg-slate-800 border border-slate-800 text-xs text-slate-200 rounded-md inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>.json</span>
              </button>
            </div>
          </div>

          <textarea
            rows={6}
            value={importText}
            onChange={(e) => setImportText(e.target.value)}
            placeholder='{"configuration":{"dimension":3,"theta0":[...],"bias":[...],"W":[[...]],"hessianMatrix":[[...]]}}'
            className="w-full p-3 bg-[#0B0F17] border border-slate-800 rounded-lg text-xs font-mono text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-indigo-500 resize-y"
          />

          {importError && (
            <div className="flex items-center gap-2 text-xs text-red-400">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span>{importError}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setImportOpen(false)}
              className="h-9 px-3.5 bg-[#0B0F17] hover:bg-slate-800 border border-slate-800 text-xs text-slate-300 rounded-lg cursor-pointer"
            >
              {t.cancelAction}
            </button>
            <button
              type="button"
              disabled={!importText.trim()}
              onClick={handleApplyImport}
              className="h-9 px-4 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white text-xs font-medium rounded-lg cursor-pointer"
            >
              {t.applyImportedProtocol}
            </button>
          </div>
        </div>
      )}

      {/* Main 3-Zone Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Controls Column */}
        <div className="lg:col-span-5 xl:col-span-4 space-y-5">
          {/* Matrix Inputs */}
          <div className="bg-[#111827] border border-slate-800/80 rounded-xl p-5 space-y-5">
            <div>
              <div className="flex items-center justify-between mb-2.5">
                <label className="text-xs font-medium text-slate-300">
                  {t.matrixHessianLabel}
                </label>
                <span className="text-xs font-mono tabular-nums text-slate-500">
                  {dimension}×{dimension}
                </span>
              </div>
              <div
                className="grid gap-2"
                style={{
                  gridTemplateColumns: `repeat(${dimension}, minmax(0, 1fr))`,
                }}
              >
                {H.map((row, rIdx) =>
                  row.map((val, cIdx) => (
                    <input
                      key={`H-${rIdx}-${cIdx}`}
                      type="number"
                      step="0.05"
                      value={val}
                      aria-label={`H[${rIdx + 1},${cIdx + 1}]`}
                      onChange={(e) => {
                        const parsed = parseFloat(e.target.value);
                        onUpdateMatrix(
                          "H",
                          rIdx,
                          cIdx,
                          Number.isFinite(parsed) ? parsed : 0
                        );
                      }}
                      className="w-full h-10 px-2.5 bg-[#0B0F17] border border-slate-800 rounded-lg text-xs font-mono tabular-nums text-slate-100 text-right focus:outline-none focus:border-indigo-500 transition-colors"
                    />
                  ))
                )}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-2.5">
                <label className="text-xs font-medium text-slate-300">
                  {t.matrixWeightLabel}
                </label>
                <span className="text-xs font-mono tabular-nums text-slate-500">
                  {dimension}×{dimension}
                </span>
              </div>
              <div
                className="grid gap-2"
                style={{
                  gridTemplateColumns: `repeat(${dimension}, minmax(0, 1fr))`,
                }}
              >
                {W.map((row, rIdx) =>
                  row.map((val, cIdx) => (
                    <input
                      key={`W-${rIdx}-${cIdx}`}
                      type="number"
                      step="0.05"
                      value={val}
                      aria-label={`W[${rIdx + 1},${cIdx + 1}]`}
                      onChange={(e) => {
                        const parsed = parseFloat(e.target.value);
                        onUpdateMatrix(
                          "W",
                          rIdx,
                          cIdx,
                          Number.isFinite(parsed) ? parsed : 0
                        );
                      }}
                      className="w-full h-10 px-2.5 bg-[#0B0F17] border border-slate-800 rounded-lg text-xs font-mono tabular-nums text-slate-100 text-right focus:outline-none focus:border-indigo-500 transition-colors"
                    />
                  ))
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1 border-t border-slate-800/70">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-2">
                  {t.vectorInitialLabel}
                </label>
                <div
                  className="grid gap-1.5"
                  style={{
                    gridTemplateColumns: `repeat(${dimension}, minmax(0, 1fr))`,
                  }}
                >
                  {theta0.map((val, idx) => (
                    <input
                      key={`t0-${idx}`}
                      type="number"
                      step="0.05"
                      value={val}
                      aria-label={`theta0[${idx + 1}]`}
                      onChange={(e) => {
                        const parsed = parseFloat(e.target.value);
                        onUpdateVector(
                          "theta0",
                          idx,
                          Number.isFinite(parsed) ? parsed : 0
                        );
                      }}
                      className="w-full h-10 px-2 bg-[#0B0F17] border border-slate-800 rounded-lg text-xs font-mono tabular-nums text-slate-100 text-right focus:outline-none focus:border-indigo-500"
                    />
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-2">
                  {t.vectorBiasLabel}
                </label>
                <div
                  className="grid gap-1.5"
                  style={{
                    gridTemplateColumns: `repeat(${dimension}, minmax(0, 1fr))`,
                  }}
                >
                  {bias.map((val, idx) => (
                    <input
                      key={`bias-${idx}`}
                      type="number"
                      step="0.05"
                      value={val}
                      aria-label={`bias[${idx + 1}]`}
                      onChange={(e) => {
                        const parsed = parseFloat(e.target.value);
                        onUpdateVector(
                          "bias",
                          idx,
                          Number.isFinite(parsed) ? parsed : 0
                        );
                      }}
                      className="w-full h-10 px-2 bg-[#0B0F17] border border-slate-800 rounded-lg text-xs font-mono tabular-nums text-slate-100 text-right focus:outline-none focus:border-indigo-500"
                    />
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Query & Execution Routing */}
          <div className="bg-[#111827] border border-slate-800/80 rounded-xl p-5 space-y-4">
            <div>
              <label
                htmlFor="route-mode-select"
                className="block text-xs font-medium text-slate-300 mb-2"
              >
                {t.routeModeLabel}
              </label>
              <div className="grid grid-cols-1 gap-2">
                {(
                  [
                    {
                      id: "live_grounded",
                      label: t.routeGrounded,
                      icon: Globe,
                    },
                    {
                      id: "live_fast",
                      label: t.routeFast,
                      icon: Zap,
                    },
                    {
                      id: "offline_fallback",
                      label: t.routeOffline,
                      icon: HardDrive,
                    },
                  ] as const
                ).map((opt) => {
                  const Icon = opt.icon;
                  const active = routeMode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onChangeRouteMode(opt.id)}
                      className={`h-10 px-3.5 rounded-lg border text-left text-xs font-medium flex items-center gap-2.5 transition-colors cursor-pointer ${
                        active
                          ? "bg-indigo-600/15 border-indigo-500/70 text-indigo-200"
                          : "bg-[#0B0F17] border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700"
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="truncate">{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label
                htmlFor="cgp-query-input"
                className="block text-xs font-medium text-slate-300 mb-2"
              >
                {t.queryPayloadLabel}
              </label>
              <textarea
                id="cgp-query-input"
                rows={4}
                value={prompt}
                onChange={(e) => onChangePrompt(e.target.value)}
                placeholder={t.queryPlaceholder}
                className="w-full p-3 bg-[#0B0F17] border border-slate-800 rounded-lg text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-indigo-500 resize-y"
              />
            </div>

            <div className="flex items-center justify-between gap-3 pt-1">
              <span className="text-xs text-slate-500 inline-flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span>{t.e2eeProtectedNotice}</span>
              </span>
              <button
                type="button"
                disabled={isExecuting || !prompt.trim()}
                onClick={() => onExecute()}
                className="h-10 px-5 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-medium rounded-lg inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Play className="w-4 h-4" />
                <span>{isExecuting ? t.running : t.runProtocol}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Center Analytics & Output Column */}
        <div className="lg:col-span-7 xl:col-span-5 space-y-5">
          {/* Spectral Telemetry Strip */}
          <div className="grid grid-cols-2 gap-3.5">
            <div className="bg-[#111827] border border-slate-800/80 rounded-xl p-4">
              <div className="text-xs text-slate-400">{t.minEigenvalue}</div>
              <div
                className={`mt-1.5 text-lg font-mono font-semibold tabular-nums ${
                  isConvex ? "text-emerald-400" : "text-amber-400"
                }`}
              >
                {spectrum.minEigenvalue.toFixed(4)}
              </div>
              <div className="mt-1 flex items-center gap-1.5 text-xs text-slate-300">
                {isConvex ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                ) : (
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                )}
                <span className="truncate">
                  {isConvex ? t.regimeStrictlyConvex : t.regimeNonConvex}
                </span>
              </div>
            </div>

            <div className="bg-[#111827] border border-slate-800/80 rounded-xl p-4">
              <div className="text-xs text-slate-400">{t.maxEigenvalue}</div>
              <div className="mt-1.5 text-lg font-mono font-semibold tabular-nums text-slate-100">
                {spectrum.maxEigenvalue.toFixed(4)}
              </div>
              <div className="mt-1 text-xs text-slate-500 truncate">
                {equationMode === "linear_differential_cgp"
                  ? t.modeLinearODE
                  : t.modeNonLinearODE}
              </div>
            </div>

            <div className="bg-[#111827] border border-slate-800/80 rounded-xl p-4">
              <div className="text-xs text-slate-400">
                {t.conditionNumberLabel}
              </div>
              <div className="mt-1.5 text-lg font-mono font-semibold tabular-nums text-slate-100">
                {Number.isFinite(spectrum.conditionNumber)
                  ? spectrum.conditionNumber.toFixed(2)
                  : "∞"}
              </div>
              <div className="mt-1 text-xs font-mono tabular-nums text-slate-500">
                tr={spectrum.trace.toFixed(2)} · det=
                {spectrum.determinant.toFixed(2)}
              </div>
            </div>

            <div className="bg-[#111827] border border-slate-800/80 rounded-xl p-4">
              <div className="text-xs text-slate-400">
                {t.terminalStateLabel}
              </div>
              <div className="mt-1.5 text-sm font-mono font-semibold tabular-nums text-indigo-300 truncate">
                [{terminalState.map((v) => v.toFixed(3)).join(", ")}]
              </div>
              <div className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
                ‖θ(1)‖ ={" "}
                {Math.sqrt(
                  terminalState.reduce((acc, v) => acc + v * v, 0)
                ).toFixed(4)}
              </div>
            </div>
          </div>

          {/* Trajectory & Spectrum Charts */}
          <TrajectoryChart
            trajectory={trajectory}
            eigenvalues={spectrum.eigenvalues}
            trajectoryTitle={t.trajectoryTitle}
            eigenTitle={t.eigenSpectrumTitle}
            compactLayout
          />

          {/* Execution Output Panel */}
          <div className="bg-[#111827] border border-slate-800/80 rounded-xl p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-800/80">
              <div>
                <h2 className="text-sm font-semibold text-slate-100">
                  {t.outputTitle}
                </h2>
                {lastOutput && (
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-400 font-mono tabular-nums">
                    <span>{lastOutput.modelUsed}</span>
                    <span aria-hidden="true">·</span>
                    <span>{lastOutput.routeTaken}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {new Date(lastOutput.timestamp).toLocaleTimeString()}
                    </span>
                  </div>
                )}
              </div>

              {lastOutput && (
                <button
                  type="button"
                  disabled={isTranslating}
                  onClick={onTranslateOutput}
                  className="h-9 px-3.5 bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-slate-200 text-xs font-medium rounded-lg inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Languages className="w-3.5 h-3.5" />
                  <span>
                    {isTranslating ? t.translating : t.translateOutput}
                  </span>
                </button>
              )}
            </div>

            {/* Loading State */}
            {isExecuting && (
              <div className="py-8 space-y-3" aria-busy="true">
                <div className="h-4 w-3/4 bg-slate-800/80 rounded animate-pulse" />
                <div className="h-4 w-full bg-slate-800/80 rounded animate-pulse" />
                <div className="h-4 w-5/6 bg-slate-800/80 rounded animate-pulse" />
              </div>
            )}

            {/* Error State */}
            {!isExecuting && executionError && (
              <div className="mt-4 p-4 bg-red-950/30 border border-red-800/60 rounded-lg space-y-3">
                <div className="flex items-start gap-2.5 text-sm text-red-200">
                  <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                  <span>{executionError}</span>
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => onExecute()}
                    className="h-9 px-3.5 bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-medium rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>{t.retryAction}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onExecute("offline_fallback")}
                    className="h-9 px-3.5 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <HardDrive className="w-3.5 h-3.5" />
                    <span>{t.switchOfflineAction}</span>
                  </button>
                </div>
              </div>
            )}

            {/* Empty State */}
            {!isExecuting && !executionError && !lastOutput && (
              <div className="py-10 text-center space-y-2">
                <p className="text-sm font-medium text-slate-300">
                  {t.noOutputYet}
                </p>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  {t.noOutputHint}
                </p>
              </div>
            )}

            {/* Populated Output */}
            {!isExecuting && lastOutput && (
              <div className="mt-4 space-y-5">
                <div className="text-sm leading-relaxed text-slate-200 whitespace-pre-wrap">
                  {lastOutput.translatedText ?? lastOutput.text}
                </div>

                {lastOutput.sources.length > 0 && (
                  <div className="pt-4 border-t border-slate-800/80">
                    <h3 className="text-xs font-semibold text-slate-400 mb-2.5">
                      {t.sourcesTitle}
                    </h3>
                    <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {lastOutput.sources.map((src, idx) => {
                        let isSafeUrl = false;
                        try {
                          const parsed = new URL(src.uri);
                          isSafeUrl =
                            parsed.protocol === "https:" ||
                            parsed.protocol === "http:";
                        } catch {
                          isSafeUrl = false;
                        }
                        if (!isSafeUrl) return null;
                        return (
                          <li key={idx}>
                            <a
                              href={src.uri}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="flex items-center justify-between gap-2 px-3 py-2 bg-[#0B0F17] border border-slate-800 hover:border-indigo-500/60 rounded-lg text-xs text-slate-300 hover:text-white transition-colors"
                            >
                              <span className="truncate">{src.title}</span>
                              <ExternalLink className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                            </a>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}

                <div className="pt-3 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-slate-500">
                  <span>{t.provenanceHashLabel}</span>
                  <span className="text-slate-300 break-all">
                    {lastOutput.provenanceSha256}
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right Grounding & Citations Sidebar Log */}
        <div className="lg:col-span-12 xl:col-span-3 xl:sticky xl:top-20">
          <CitationLogSidebar
            t={t}
            entries={citationLog}
            activeExecutionId={lastOutput?.id}
          />
        </div>
      </div>
    </div>
  );
};
