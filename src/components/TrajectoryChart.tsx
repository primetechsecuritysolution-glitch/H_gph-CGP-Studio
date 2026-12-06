import React, { useState } from "react";
import type { TrajectoryPoint } from "../lib/cgpEngine";

interface TrajectoryChartProps {
  trajectory: TrajectoryPoint[];
  eigenvalues: number[];
  trajectoryTitle: string;
  eigenTitle: string;
  compactLayout?: boolean;
}

const LINE_COLORS = ["#60A5FA", "#34D399", "#FBBF24", "#C084FC"];

export const TrajectoryChart: React.FC<TrajectoryChartProps> = ({
  trajectory,
  eigenvalues,
  trajectoryTitle,
  eigenTitle,
  compactLayout = false,
}) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  if (!trajectory.length) return null;

  const width = 640;
  const height = 240;
  const padLeft = 48;
  const padRight = 20;
  const padTop = 20;
  const padBottom = 34;

  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const dims = trajectory[0].state.length;
  let minVal = Number.POSITIVE_INFINITY;
  let maxVal = Number.NEGATIVE_INFINITY;

  for (const pt of trajectory) {
    for (const v of pt.state) {
      if (!Number.isFinite(v)) continue;
      if (v < minVal) minVal = v;
      if (v > maxVal) maxVal = v;
    }
  }

  if (!Number.isFinite(minVal) || !Number.isFinite(maxVal)) {
    minVal = -1;
    maxVal = 1;
  }

  const span = Math.max(maxVal - minVal, 0.2);
  const yMin = minVal - span * 0.12;
  const yMax = maxVal + span * 0.12;

  const mapX = (t: number) => padLeft + t * plotW;
  const mapY = (v: number) => {
    const safeV = Number.isFinite(v) ? v : 0;
    return padTop + plotH - ((safeV - yMin) / (yMax - yMin)) * plotH;
  };

  const gridTicks = 4;
  const yTicks = Array.from({ length: gridTicks + 1 }, (_, i) => {
    const val = yMin + ((yMax - yMin) * i) / gridTicks;
    return { val, y: mapY(val) };
  });

  const activePoint =
    hoverIdx !== null && trajectory[hoverIdx]
      ? trajectory[hoverIdx]
      : trajectory[trajectory.length - 1];

  const maxAbsEig = Math.max(...eigenvalues.map((e) => Math.abs(e)), 1);

  return (
    <div
      className={
        compactLayout
          ? "grid grid-cols-1 gap-5"
          : "grid grid-cols-1 xl:grid-cols-3 gap-6"
      }
    >
      {/* Trajectory ODE Plot */}
      <div
        className={`${
          compactLayout ? "" : "xl:col-span-2"
        } bg-[#111827] border border-slate-800/80 rounded-xl p-5`}
      >
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <h3 className="text-sm font-semibold text-slate-100">
            {trajectoryTitle}
          </h3>
          <div className="flex items-center gap-4 text-xs font-mono tabular-nums text-slate-400">
            <span>t = {activePoint.t.toFixed(2)}</span>
            {activePoint.state.map((val, idx) => (
              <span key={idx} className="inline-flex items-center gap-1.5">
                <span
                  className="w-2.5 h-0.5 inline-block"
                  style={{ backgroundColor: LINE_COLORS[idx % LINE_COLORS.length] }}
                />
                <span>
                  θ{idx + 1}: {val.toFixed(3)}
                </span>
              </span>
            ))}
          </div>
        </div>

        <div className="w-full overflow-hidden">
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="w-full h-auto select-none"
            role="img"
            aria-label={trajectoryTitle}
            onMouseLeave={() => setHoverIdx(null)}
          >
            {/* Horizontal grid lines */}
            {yTicks.map((tick, i) => (
              <g key={i}>
                <line
                  x1={padLeft}
                  y1={tick.y}
                  x2={width - padRight}
                  y2={tick.y}
                  stroke="#1E293B"
                  strokeWidth="1"
                />
                <text
                  x={padLeft - 8}
                  y={tick.y + 4}
                  textAnchor="end"
                  className="fill-slate-500 text-[10px] font-mono tabular-nums"
                >
                  {tick.val.toFixed(2)}
                </text>
              </g>
            ))}

            {/* Zero reference line if visible */}
            {yMin < 0 && yMax > 0 && (
              <line
                x1={padLeft}
                y1={mapY(0)}
                x2={width - padRight}
                y2={mapY(0)}
                stroke="#334155"
                strokeDasharray="4 4"
                strokeWidth="1"
              />
            )}

            {/* X axis time labels */}
            {[0, 0.25, 0.5, 0.75, 1].map((tVal) => (
              <text
                key={tVal}
                x={mapX(tVal)}
                y={height - 10}
                textAnchor="middle"
                className="fill-slate-500 text-[10px] font-mono tabular-nums"
              >
                t={tVal.toFixed(2)}
              </text>
            ))}

            {/* Dimension trajectory curves */}
            {Array.from({ length: dims }, (_, dimIdx) => {
              const d = trajectory
                .map((pt, i) => {
                  const x = mapX(pt.t);
                  const y = mapY(pt.state[dimIdx]);
                  return `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
                })
                .join(" ");

              return (
                <path
                  key={dimIdx}
                  d={d}
                  fill="none"
                  stroke={LINE_COLORS[dimIdx % LINE_COLORS.length]}
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              );
            })}

            {/* Hover vertical guide */}
            <line
              x1={mapX(activePoint.t)}
              y1={padTop}
              x2={mapX(activePoint.t)}
              y2={padTop + plotH}
              stroke="#475569"
              strokeWidth="1"
              strokeDasharray="2 2"
            />

            {/* Active state dots */}
            {activePoint.state.map((val, dimIdx) => (
              <circle
                key={dimIdx}
                cx={mapX(activePoint.t)}
                cy={mapY(val)}
                r="3.5"
                fill={LINE_COLORS[dimIdx % LINE_COLORS.length]}
                stroke="#0B0F17"
                strokeWidth="1.5"
              />
            ))}

            {/* Invisible hover capture strips */}
            {trajectory.map((pt, idx) => {
              const stripW = plotW / trajectory.length;
              return (
                <rect
                  key={idx}
                  x={mapX(pt.t) - stripW / 2}
                  y={padTop}
                  width={Math.max(stripW, 8)}
                  height={plotH}
                  fill="transparent"
                  onMouseEnter={() => setHoverIdx(idx)}
                />
              );
            })}
          </svg>
        </div>
      </div>

      {/* Eigenvalue Spectrum Bars */}
      <div className="bg-[#111827] border border-slate-800/80 rounded-xl p-5 flex flex-col justify-between">
        <div>
          <h3 className="text-sm font-semibold text-slate-100 mb-4">
            {eigenTitle}
          </h3>
          <div className="space-y-3.5">
            {eigenvalues.map((eig, idx) => {
              const pct = Math.min((Math.abs(eig) / maxAbsEig) * 100, 100);
              const isPositive = eig > 1e-6;
              return (
                <div key={idx} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-mono tabular-nums">
                    <span className="text-slate-400">λ_{idx + 1}</span>
                    <span
                      className={
                        isPositive ? "text-emerald-400" : "text-amber-400"
                      }
                    >
                      {eig >= 0 ? "+" : ""}
                      {eig.toFixed(4)}
                    </span>
                  </div>
                  <div className="h-2 w-full bg-slate-900 rounded-sm overflow-hidden border border-slate-800/70">
                    <div
                      className={`h-full transition-all duration-200 ${
                        isPositive ? "bg-emerald-500/80" : "bg-amber-500/80"
                      }`}
                      style={{ width: `${Math.max(pct, 4)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="mt-6 pt-4 border-t border-slate-800/80 flex items-center justify-between text-xs text-slate-400 font-mono tabular-nums">
          <span>t ∈ [0.00, 1.00]</span>
          <span>RK4 · N=40</span>
        </div>
      </div>
    </div>
  );
};
