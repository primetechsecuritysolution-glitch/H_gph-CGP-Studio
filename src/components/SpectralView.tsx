import React from "react";
import { CheckCircle2, AlertTriangle } from "lucide-react";
import type { CGPSolveResult } from "../lib/cgpEngine";
import type { TranslationStrings } from "../i18n/translations";
import { TrajectoryChart } from "./TrajectoryChart";

interface SpectralViewProps {
  t: TranslationStrings;
  epsilon: number;
  onChangeEpsilon: (eps: number) => void;
  solveResult: CGPSolveResult;
}

export const SpectralView: React.FC<SpectralViewProps> = ({
  t,
  epsilon,
  onChangeEpsilon,
  solveResult,
}) => {
  const { spectrum, equationMode, trajectory } = solveResult;
  const isConvex = spectrum.regime === "strictly_convex";

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-50">
            {t.spectralTitle}
          </h1>
          <p className="mt-1 text-sm text-slate-400 max-w-2xl">
            {t.spectralSubtitle}
          </p>
        </div>

        {/* Convexity Boundary Sensitivity Control */}
        <div className="bg-[#111827] border border-slate-800/80 rounded-xl px-4 py-3 flex items-center gap-4">
          <div>
            <label
              htmlFor="epsilon-slider"
              className="block text-xs text-slate-400"
            >
              {t.epsilonLabel}
            </label>
            <div className="text-sm font-mono tabular-nums text-slate-100 mt-0.5">
              ε = {epsilon.toExponential(2)}
            </div>
          </div>
          <input
            id="epsilon-slider"
            type="range"
            min={-8}
            max={1}
            step={0.25}
            value={Math.log10(Math.max(epsilon, 1e-8))}
            onChange={(e) => {
              const exp = parseFloat(e.target.value);
              onChangeEpsilon(Math.pow(10, exp));
            }}
            className="w-36 accent-indigo-500 cursor-pointer"
          />
        </div>
      </div>

      {/* Spectral Summary Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="bg-[#111827] border border-slate-800/80 rounded-xl p-5 space-y-3">
          <div className="text-xs text-slate-400">{t.symmetrizedMatrixLabel}</div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs font-mono tabular-nums">
              <tbody>
                {spectrum.symmetrizedMatrix.map((row, rIdx) => (
                  <tr key={rIdx} className="border-b border-slate-800/50 last:border-none">
                    {row.map((val, cIdx) => (
                      <td
                        key={cIdx}
                        className="py-2 px-2 text-right text-slate-200"
                      >
                        {val.toFixed(3)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-[#111827] border border-slate-800/80 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-400">Manifold Regime</span>
            <span
              className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                isConvex ? "text-emerald-400" : "text-amber-400"
              }`}
            >
              {isConvex ? (
                <CheckCircle2 className="w-4 h-4" />
              ) : (
                <AlertTriangle className="w-4 h-4" />
              )}
              <span>
                {isConvex ? t.regimeStrictlyConvex : t.regimeNonConvex}
              </span>
            </span>
          </div>

          <div className="space-y-2 text-xs font-mono tabular-nums pt-2 border-t border-slate-800/80">
            <div className="flex justify-between">
              <span className="text-slate-400">{t.minEigenvalue}</span>
              <span className="text-slate-100">
                {spectrum.minEigenvalue.toFixed(6)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">{t.maxEigenvalue}</span>
              <span className="text-slate-100">
                {spectrum.maxEigenvalue.toFixed(6)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">{t.traceLabel}</span>
              <span className="text-slate-100">{spectrum.trace.toFixed(6)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">{t.determinantLabel}</span>
              <span className="text-slate-100">
                {spectrum.determinant.toFixed(6)}
              </span>
            </div>
          </div>
        </div>

        <div className="bg-[#111827] border border-slate-800/80 rounded-xl p-5 flex flex-col justify-between">
          <div>
            <div className="text-xs text-slate-400 mb-2">Active ODE Law</div>
            <div className="text-sm font-semibold text-slate-100">
              {equationMode === "linear_differential_cgp"
                ? t.modeLinearODE
                : t.modeNonLinearODE}
            </div>
            <div className="mt-3 p-3 bg-[#0B0F17] border border-slate-800 rounded-lg font-mono text-xs text-indigo-300 overflow-x-auto">
              {equationMode === "linear_differential_cgp"
                ? "dθ/dt = Wθ + b"
                : "dθ/dt = tanh(Wθ + b) - 0.5·(H_gph·θ)/(1 + ‖θ‖²)"}
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-800/80 text-xs text-slate-400 font-mono tabular-nums">
            {isConvex
              ? "λ_min > ε → Linear integration active"
              : "λ_min ≤ ε → Curvature damping + Search Grounding"}
          </div>
        </div>
      </div>

      <TrajectoryChart
        trajectory={trajectory}
        eigenvalues={spectrum.eigenvalues}
        trajectoryTitle={t.trajectoryTitle}
        eigenTitle={t.eigenSpectrumTitle}
      />
    </div>
  );
};
