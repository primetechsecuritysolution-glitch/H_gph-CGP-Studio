/**
 * H_gph(θ) Contextual Generative Protocol (CGP) Mathematical Engine
 * Pure TypeScript implementation of:
 * 1. Symmetrization & Full n x n Jacobi Eigen-Spectrum Decomposition
 * 2. Strictly Convex vs. Non-Convex Manifold Regime Classification
 * 3. RK4 Linear & Non-Linear Differential CGP Trajectory Solvers
 */

export type ManifoldRegime = "strictly_convex" | "non_convex";
export type EquationMode =
  | "linear_differential_cgp"
  | "non_linear_differential_cgp";

export interface HessianSpectrumMetrics {
  dimension: number;
  eigenvalues: number[];
  minEigenvalue: number;
  maxEigenvalue: number;
  trace: number;
  determinant: number;
  conditionNumber: number;
  regime: ManifoldRegime;
  symmetrizedMatrix: number[][];
}

export interface TrajectoryPoint {
  t: number;
  state: number[];
  norm: number;
}

export interface CGPSolveResult {
  spectrum: HessianSpectrumMetrics;
  equationMode: EquationMode;
  trajectory: TrajectoryPoint[];
  terminalState: number[];
}

export interface MatrixPreset {
  id: string;
  labelKey: string;
  dimension: number;
  theta0: number[];
  W: number[][];
  H: number[][];
  bias: number[];
}

export const MATRIX_PRESETS: MatrixPreset[] = [
  {
    id: "strictly_convex",
    labelKey: "presetConvex",
    dimension: 3,
    theta0: [0.65, -0.35, 0.2],
    W: [
      [-0.45, 0.15, 0.0],
      [-0.1, -0.55, 0.12],
      [0.05, -0.08, -0.4],
    ],
    H: [
      [2.2, 0.15, 0.0],
      [0.15, 3.1, 0.25],
      [0.0, 0.25, 1.65],
    ],
    bias: [0.12, 0.08, -0.05],
  },
  {
    id: "non_convex_saddle",
    labelKey: "presetSaddle",
    dimension: 3,
    theta0: [0.8, -0.45, 0.55],
    W: [
      [0.35, -0.25, 0.1],
      [0.15, 0.4, -0.2],
      [-0.1, 0.18, 0.28],
    ],
    H: [
      [-1.15, 0.45, 0.0],
      [0.45, 2.35, 0.15],
      [0.0, 0.15, -0.65],
    ],
    bias: [0.1, -0.12, 0.08],
  },
  {
    id: "ill_conditioned",
    labelKey: "presetIllConditioned",
    dimension: 3,
    theta0: [1.1, 0.4, -0.75],
    W: [
      [-0.2, 0.35, -0.1],
      [-0.3, -0.15, 0.25],
      [0.1, -0.2, -0.3],
    ],
    H: [
      [8.5, 0.2, 0.0],
      [0.2, 0.04, 0.01],
      [0.0, 0.01, 2.4],
    ],
    bias: [0.05, 0.18, -0.09],
  },
];

function symmetrizeMatrix(H: number[][]): number[][] {
  const n = H.length;
  const sym: number[][] = Array.from({ length: n }, () => Array(n).fill(0));
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      sym[i][j] = 0.5 * (H[i][j] + H[j][i]);
    }
  }
  return sym;
}

function computeDeterminant(matrix: number[][]): number {
  const n = matrix.length;
  const M = matrix.map((row) => [...row]);
  let det = 1;

  for (let col = 0; col < n; col++) {
    let pivotRow = col;
    let maxAbs = Math.abs(M[col][col]);
    for (let r = col + 1; r < n; r++) {
      if (Math.abs(M[r][col]) > maxAbs) {
        maxAbs = Math.abs(M[r][col]);
        pivotRow = r;
      }
    }
    if (maxAbs < 1e-14) {
      return 0;
    }
    if (pivotRow !== col) {
      [M[col], M[pivotRow]] = [M[pivotRow], M[col]];
      det *= -1;
    }
    const pivot = M[col][col];
    det *= pivot;
    for (let r = col + 1; r < n; r++) {
      const factor = M[r][col] / pivot;
      for (let c = col; c < n; c++) {
        M[r][c] -= factor * M[col][c];
      }
    }
  }
  return det;
}

/**
 * Computes exact eigenvalues of a real symmetric n x n matrix via cyclic Jacobi rotations.
 */
function symmetricEigenvalues(symMatrix: number[][]): number[] {
  const n = symMatrix.length;
  if (n === 1) return [symMatrix[0][0]];

  const A = symMatrix.map((row) => [...row]);
  const maxSweeps = 80;

  for (let sweep = 0; sweep < maxSweeps; sweep++) {
    let maxOffDiag = 0;
    let p = 0;
    let q = 1;

    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const val = Math.abs(A[i][j]);
        if (val > maxOffDiag) {
          maxOffDiag = val;
          p = i;
          q = j;
        }
      }
    }

    if (maxOffDiag < 1e-12) break;

    const app = A[p][p];
    const aqq = A[q][q];
    const apq = A[p][q];

    const tau = (aqq - app) / (2 * apq);
    const t =
      tau >= 0
        ? 1 / (tau + Math.sqrt(1 + tau * tau))
        : -1 / (-tau + Math.sqrt(1 + tau * tau));
    const c = 1 / Math.sqrt(1 + t * t);
    const s = t * c;

    A[p][p] = app - t * apq;
    A[q][q] = aqq + t * apq;
    A[p][q] = 0;
    A[q][p] = 0;

    for (let k = 0; k < n; k++) {
      if (k !== p && k !== q) {
        const akp = A[k][p];
        const akq = A[k][q];
        A[k][p] = c * akp - s * akq;
        A[p][k] = A[k][p];
        A[k][q] = s * akp + c * akq;
        A[q][k] = A[k][q];
      }
    }
  }

  return Array.from({ length: n }, (_, i) => A[i][i]).sort((a, b) => a - b);
}

export function analyzeHgphSpectrum(
  hessianMatrix: number[][],
  convexityEpsilon = 1e-6
): HessianSpectrumMetrics {
  const n = hessianMatrix.length;
  if (n === 0 || hessianMatrix.some((row) => row.length !== n)) {
    throw new Error("Hessian matrix H_gph(θ) must be a square n × n matrix.");
  }

  const H_sym = symmetrizeMatrix(hessianMatrix);
  const eigenvalues = symmetricEigenvalues(H_sym);
  const minEigenvalue = eigenvalues[0];
  const maxEigenvalue = eigenvalues[eigenvalues.length - 1];

  let trace = 0;
  for (let i = 0; i < n; i++) {
    trace += H_sym[i][i];
  }

  const determinant = computeDeterminant(H_sym);
  const absEigs = eigenvalues.map((v) => Math.abs(v));
  const minAbs = Math.min(...absEigs);
  const maxAbs = Math.max(...absEigs);
  const conditionNumber = minAbs > 1e-12 ? maxAbs / minAbs : Number.POSITIVE_INFINITY;

  const regime: ManifoldRegime =
    minEigenvalue > convexityEpsilon ? "strictly_convex" : "non_convex";

  return {
    dimension: n,
    eigenvalues,
    minEigenvalue,
    maxEigenvalue,
    trace,
    determinant,
    conditionNumber,
    regime,
    symmetrizedMatrix: H_sym,
  };
}

function matVecMul(M: number[][], v: number[]): number[] {
  const n = M.length;
  const out = Array(n).fill(0);
  for (let i = 0; i < n; i++) {
    let sum = 0;
    for (let j = 0; j < n; j++) {
      sum += M[i][j] * v[j];
    }
    out[i] = sum;
  }
  return out;
}

function vecNorm(v: number[]): number {
  let sum = 0;
  for (let i = 0; i < v.length; i++) sum += v[i] * v[i];
  return Math.sqrt(sum);
}

export function solveDifferentialCGP(
  theta0: number[],
  W: number[][],
  H_sym: number[][],
  bias: number[],
  mode: EquationMode,
  steps = 40
): TrajectoryPoint[] {
  const n = theta0.length;
  const dt = 1.0 / steps;

  const rhs = (y: number[]): number[] => {
    const Wy = matVecMul(W, y);
    if (mode === "linear_differential_cgp") {
      return Wy.map((val, i) => val + bias[i]);
    }
    const normSq = y.reduce((acc, val) => acc + val * val, 0);
    const Hy = matVecMul(H_sym, y);
    return Wy.map(
      (val, i) => Math.tanh(val + bias[i]) - (0.5 * Hy[i]) / (1.0 + normSq)
    );
  };

  let y = [...theta0];
  const trajectory: TrajectoryPoint[] = [
    { t: 0, state: [...y], norm: vecNorm(y) },
  ];

  for (let step = 1; step <= steps; step++) {
    const k1 = rhs(y);
    const k2 = rhs(y.map((yi, i) => yi + 0.5 * dt * k1[i]));
    const k3 = rhs(y.map((yi, i) => yi + 0.5 * dt * k2[i]));
    const k4 = rhs(y.map((yi, i) => yi + dt * k3[i]));

    y = y.map((yi, i) => {
      const next = yi + (dt / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]);
      if (!Number.isFinite(next)) return yi;
      return Math.max(-1e6, Math.min(1e6, next));
    });

    trajectory.push({
      t: Number((step * dt).toFixed(4)),
      state: [...y],
      norm: vecNorm(y),
    });
  }

  return trajectory;
}

export function runCGPSolverPipeline(
  theta0: number[],
  W: number[][],
  hessianMatrix: number[][],
  bias: number[],
  convexityEpsilon = 1e-6
): CGPSolveResult {
  const spectrum = analyzeHgphSpectrum(hessianMatrix, convexityEpsilon);
  const equationMode: EquationMode =
    spectrum.regime === "non_convex"
      ? "non_linear_differential_cgp"
      : "linear_differential_cgp";

  const trajectory = solveDifferentialCGP(
    theta0,
    W,
    spectrum.symmetrizedMatrix,
    bias,
    equationMode,
    40
  );
  const terminalState = trajectory[trajectory.length - 1].state;

  return {
    spectrum,
    equationMode,
    trajectory,
    terminalState,
  };
}

export function resizeSystemDimension(
  newDim: number,
  currentTheta: number[],
  currentW: number[][],
  currentH: number[][],
  currentBias: number[]
): {
  theta0: number[];
  W: number[][];
  H: number[][];
  bias: number[];
} {
  const theta0 = Array.from({ length: newDim }, (_, i) => currentTheta[i] ?? 0.25);
  const bias = Array.from({ length: newDim }, (_, i) => currentBias[i] ?? 0.05);
  const W = Array.from({ length: newDim }, (_, i) =>
    Array.from({ length: newDim }, (_, j) =>
      currentW[i]?.[j] !== undefined ? currentW[i][j] : i === j ? -0.35 : 0.05
    )
  );
  const H = Array.from({ length: newDim }, (_, i) =>
    Array.from({ length: newDim }, (_, j) =>
      currentH[i]?.[j] !== undefined ? currentH[i][j] : i === j ? 1.8 : 0.1
    )
  );
  return { theta0, W, H, bias };
}

export interface ParsedProtocolConfig {
  dimension: number;
  theta0: number[];
  bias: number[];
  W: number[][];
  H: number[][];
}

function isValidNumberArray(arr: unknown, expectedLen: number): arr is number[] {
  return (
    Array.isArray(arr) &&
    arr.length === expectedLen &&
    arr.every((v) => typeof v === "number" && Number.isFinite(v))
  );
}

function isValidSquareMatrix(
  mat: unknown,
  expectedDim: number
): mat is number[][] {
  return (
    Array.isArray(mat) &&
    mat.length === expectedDim &&
    mat.every((row) => isValidNumberArray(row, expectedDim))
  );
}

export function parseProtocolAuditJson(rawJson: string): ParsedProtocolConfig {
  const parsed = JSON.parse(rawJson) as Record<string, unknown>;
  const cfg =
    parsed?.configuration && typeof parsed.configuration === "object"
      ? (parsed.configuration as Record<string, unknown>)
      : parsed;

  const dim = Number(cfg?.dimension);
  if (!Number.isInteger(dim) || dim < 2 || dim > 4) {
    throw new Error("Protocol JSON dimension must be an integer between 2 and 4.");
  }

  const theta0 = cfg?.theta0;
  const bias = cfg?.bias;
  const W = cfg?.W;
  const H = cfg?.hessianMatrix ?? cfg?.H;

  if (!isValidNumberArray(theta0, dim) || !isValidNumberArray(bias, dim)) {
    throw new Error(`theta0 and bias must be numeric vectors of length ${dim}.`);
  }
  if (!isValidSquareMatrix(W, dim) || !isValidSquareMatrix(H, dim)) {
    throw new Error(`W and hessianMatrix must be ${dim}×${dim} numeric matrices.`);
  }

  return {
    dimension: dim,
    theta0: [...theta0],
    bias: [...bias],
    W: W.map((row) => [...row]),
    H: H.map((row) => [...row]),
  };
}

export function formatProtocolSummaryForEmbedding(
  label: string,
  config: ParsedProtocolConfig,
  solveResult: CGPSolveResult
): string {
  const { spectrum, equationMode, terminalState } = solveResult;
  return [
    `H_gph(θ) Contextual Generative Protocol Configuration: ${label}`,
    `Dimension: ${config.dimension}x${config.dimension}`,
    `Manifold Regime: ${spectrum.regime}, ODE Mode: ${equationMode}`,
    `Eigenvalues: [${spectrum.eigenvalues.map((v) => v.toFixed(4)).join(", ")}]`,
    `Min Eigenvalue: ${spectrum.minEigenvalue.toFixed(4)}, Max Eigenvalue: ${spectrum.maxEigenvalue.toFixed(4)}, Trace: ${spectrum.trace.toFixed(4)}, Determinant: ${spectrum.determinant.toFixed(4)}, Condition Number: ${Number.isFinite(spectrum.conditionNumber) ? spectrum.conditionNumber.toFixed(4) : "Infinity"}`,
    `Initial State theta0: [${config.theta0.map((v) => v.toFixed(3)).join(", ")}]`,
    `Bias b: [${config.bias.map((v) => v.toFixed(3)).join(", ")}]`,
    `Terminal State theta(1): [${terminalState.map((v) => v.toFixed(4)).join(", ")}]`,
  ].join("\n");
}
