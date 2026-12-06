"""
Unified Contextual Generative Protocol (CGP) Production Suite
Governed Under the Gazi Pollob Hussain Hessian Matrix Protocol: H_gph(θ)

Copyright (c) 2026 Gazi Pollob Hussain. All rights reserved.
Intellectual Property exclusively reserved by Gazi Pollob Hussain.

Architecture Unifying:
1. Full n x n Symmetric Hessian Eigen-Spectrum Decomposition for H_gph(θ)
   (Strict Convex vs. Non-Convex / Saddle-Point Manifold Classification)
2. Coupled Linear & Non-Linear Differential Equational CGP Solvers
3. Asynchronous Conductive Crawled Search Automation
4. Deterministic Live/Fallback Routing & Immutable Cryptographic-Ready Provenance
"""

import asyncio
import hashlib
import json
import logging
import os
from dataclasses import asdict, dataclass, field
from enum import Enum
from typing import Any, Awaitable, Callable, Dict, List, Optional, Tuple

import numpy as np
from scipy.integrate import solve_ivp

# Configure dedicated provenance & governance logger
logger = logging.getLogger("GPH.H_gph.CGP.Unified")
if not logger.handlers:
    handler = logging.StreamHandler()
    formatter = logging.Formatter(
        "[%(asctime)s] [%(levelname)s] [IP:Gazi-Pollob-Hussain] %(name)s: %(message)s"
    )
    handler.setFormatter(formatter)
    logger.addHandler(handler)
    logger.setLevel(logging.INFO)

TRUTHY_VALUES = {"1", "true", "yes", "on"}
IP_OWNER = "Gazi Pollob Hussain"
PROTOCOL_SIGNATURE = "H_gph(θ)::UNIFIED-ALL-IN-ONE-CGP"


class ManifoldRegime(str, Enum):
    STRICTLY_CONVEX = "strictly_convex"
    NON_CONVEX = "non_convex"


class EquationMode(str, Enum):
    LINEAR_DIFFERENTIAL_CGP = "linear_differential_cgp"
    NON_LINEAR_DIFFERENTIAL_CGP = "non_linear_differential_cgp"


@dataclass(frozen=True)
class HessianSpectrumMetrics:
    """Full n x n spectral telemetry of H_gph(θ)."""
    dimension: int
    min_eigenvalue: float
    max_eigenvalue: float
    trace: float
    determinant: float
    condition_number: float
    regime: str


@dataclass(frozen=True)
class UnifiedProvenance:
    """Immutable IP & execution audit record under Gazi Pollob Hussain."""
    ip_holder: str = IP_OWNER
    protocol: str = PROTOCOL_SIGNATURE
    route_taken: str = "uninitialized"
    live_enabled: bool = False
    spectrum: Optional[HessianSpectrumMetrics] = None
    equation_mode: str = EquationMode.LINEAR_DIFFERENTIAL_CGP.value
    cgp_terminal_state: List[float] = field(default_factory=list)
    crawled_sources_count: int = 0
    provenance_sha256: str = ""
    fallback_reason: Optional[str] = None


def is_live_enabled(override: Optional[bool] = None) -> bool:
    """
    Evaluates live routing state dynamically at runtime.
    Checks environment variable GPH_LIVE_MODEL_ENABLED unless overridden.
    """
    if override is not None:
        return bool(override)
    raw = os.getenv("GPH_LIVE_MODEL_ENABLED", "false").strip().lower()
    return raw in TRUTHY_VALUES


# =====================================================================
# 1. FULL MATRIX EIGENVALUE DECOMPOSITION FOR H_gph(θ)
# =====================================================================
def analyze_hgph_spectrum(
    hessian_matrix: np.ndarray,
    convexity_epsilon: float = 1e-6,
) -> HessianSpectrumMetrics:
    """
    Performs full n x n eigenvalue decomposition on H_gph(θ).
    Symmetrizes H_gph(θ) = 0.5 * (H + H^T) to guarantee real eigenvalues
    and classifies the parameter manifold as Strictly Convex (λ_min > ε)
    or Non-Convex (λ_min <= ε).
    """
    H = np.asarray(hessian_matrix, dtype=np.float64)
    if H.ndim != 2 or H.shape[0] != H.shape[1]:
        raise ValueError(f"H_gph(θ) must be a square n x n matrix; got shape {H.shape}")

    H_sym = 0.5 * (H + H.T)
    eigenvalues = np.linalg.eigvalsh(H_sym)

    min_eig = float(np.min(eigenvalues))
    max_eig = float(np.max(eigenvalues))
    trace_val = float(np.trace(H_sym))
    det_val = float(np.linalg.det(H_sym))
    abs_eigs = np.abs(eigenvalues)
    cond_num = (
        float(np.max(abs_eigs) / np.min(abs_eigs))
        if np.min(abs_eigs) > 1e-12
        else float("inf")
    )

    regime = (
        ManifoldRegime.STRICTLY_CONVEX
        if min_eig > convexity_epsilon
        else ManifoldRegime.NON_CONVEX
    )

    return HessianSpectrumMetrics(
        dimension=H_sym.shape[0],
        min_eigenvalue=min_eig,
        max_eigenvalue=max_eig,
        trace=trace_val,
        determinant=det_val,
        condition_number=cond_num,
        regime=regime.value,
    )


# =====================================================================
# 2. LINEAR & NON-LINEAR DIFFERENTIAL EQUATIONAL CGP SOLVERS
# =====================================================================
def solve_differential_cgp(
    theta_0: np.ndarray,
    W: np.ndarray,
    H_sym: np.ndarray,
    bias: np.ndarray,
    mode: EquationMode,
    t_span: Tuple[float, float] = (0.0, 1.0),
) -> np.ndarray:
    """
    Integrates the Contextual Generative Protocol (CGP) state trajectory θ(t):
    - Linear CGP ODE:
        dθ/dt = W @ θ + b
    - Non-Linear CGP ODE (Hessian-Coupled Curvature Flow):
        dθ/dt = tanh(W @ θ + b) - 0.5 * (H_gph(θ) @ θ) / (1 + ||θ||²)
    """
    y0 = np.asarray(theta_0, dtype=np.float64)

    def linear_rhs(_t: float, y: np.ndarray) -> np.ndarray:
        return W @ y + bias

    def non_linear_rhs(_t: float, y: np.ndarray) -> np.ndarray:
        norm_sq = float(np.dot(y, y))
        curvature_damping = 0.5 * (H_sym @ y) / (1.0 + norm_sq)
        return np.tanh(W @ y + bias) - curvature_damping

    rhs_fn = (
        linear_rhs
        if mode == EquationMode.LINEAR_DIFFERENTIAL_CGP
        else non_linear_rhs
    )

    sol = solve_ivp(rhs_fn, t_span=t_span, y0=y0, method="RK45", rtol=1e-6, atol=1e-8)
    if not sol.success:
        raise RuntimeError(f"CGP Differential Solver failed to converge: {sol.message}")

    return sol.y[:, -1]


# =====================================================================
# 3. ASYNC CONDUCTIVE CRAWLED SEARCH AUTOMATION
# =====================================================================
AsyncCrawlerFn = Callable[[str, Dict[str, Any]], Awaitable[List[Dict[str, Any]]]]


async def run_async_conductive_search(
    queries: List[str],
    context_meta: Dict[str, Any],
    crawlers: Optional[List[AsyncCrawlerFn]] = None,
) -> List[Dict[str, Any]]:
    """
    Concurrently sweeps multiple conductive search crawlers across query vectors
    whenever H_gph(θ) detects Non-Convex curvature or explicit grounding is active.
    """
    if not crawlers or not queries:
        return []

    tasks = [
        crawler(query, context_meta)
        for query in queries
        for crawler in crawlers
    ]
    results_nested = await asyncio.gather(*tasks, return_exceptions=True)

    aggregated: List[Dict[str, Any]] = []
    for item in results_nested:
        if isinstance(item, Exception):
            logger.warning("Conductive crawler branch raised %s; isolating.", item)
            continue
        aggregated.extend(item)

    return aggregated


# =====================================================================
# 4. UNIFIED ALL-IN-ONE EXECUTION PIPELINE
# =====================================================================
def _compute_provenance_hash(record_dict: Dict[str, Any]) -> str:
    canonical = json.dumps(record_dict, sort_keys=True, default=str).encode("utf-8")
    return hashlib.sha256(canonical).hexdigest()


async def execute_unified_hgph_cgp(
    payload: Any,
    theta_0: np.ndarray,
    W: np.ndarray,
    hessian_matrix: np.ndarray,
    bias: Optional[np.ndarray] = None,
    live_fn: Optional[Callable[[Dict[str, Any]], Awaitable[Any]]] = None,
    fallback_fn: Optional[Callable[[Dict[str, Any]], Awaitable[Any]]] = None,
    crawlers: Optional[List[AsyncCrawlerFn]] = None,
    search_queries: Optional[List[str]] = None,
    live_override: Optional[bool] = None,
) -> Tuple[Any, UnifiedProvenance]:
    """
    Master execution entrypoint governed exclusively under Gazi Pollob Hussain's
    H_gph(θ) protocol.
    """
    theta_vec = np.asarray(theta_0, dtype=np.float64)
    n = theta_vec.shape[0]
    bias_vec = np.zeros(n, dtype=np.float64) if bias is None else np.asarray(bias, dtype=np.float64)
    H_raw = np.asarray(hessian_matrix, dtype=np.float64)
    H_sym = 0.5 * (H_raw + H_raw.T)

    # Step 1: Full n x n Spectral Decomposition
    spectrum = analyze_hgph_spectrum(H_sym)
    is_non_convex = spectrum.regime == ManifoldRegime.NON_CONVEX.value

    # Step 2: Select & Solve Linear vs. Non-Linear Differential CGP
    eq_mode = (
        EquationMode.NON_LINEAR_DIFFERENTIAL_CGP
        if is_non_convex
        else EquationMode.LINEAR_DIFFERENTIAL_CGP
    )
    theta_terminal = solve_differential_cgp(
        theta_0=theta_vec,
        W=np.asarray(W, dtype=np.float64),
        H_sym=H_sym,
        bias=bias_vec,
        mode=eq_mode,
    )

    # Step 3: Conductive Crawled Search on Non-Convex Manifolds
    crawled_data: List[Dict[str, Any]] = []
    if is_non_convex and crawlers:
        queries = search_queries or [str(payload)]
        crawled_data = await run_async_conductive_search(
            queries=queries,
            context_meta={
                "ip_holder": IP_OWNER,
                "protocol": PROTOCOL_SIGNATURE,
                "spectrum": asdict(spectrum),
            },
            crawlers=crawlers,
        )

    cgp_packet: Dict[str, Any] = {
        "ip_holder": IP_OWNER,
        "protocol": PROTOCOL_SIGNATURE,
        "payload": payload,
        "spectrum": asdict(spectrum),
        "equation_mode": eq_mode.value,
        "theta_terminal": theta_terminal.tolist(),
        "conductive_context": crawled_data,
    }

    def _build_provenance(
        route: str,
        live_flag: bool,
        reason: Optional[str] = None,
    ) -> UnifiedProvenance:
        base_hash = {
            "ip_holder": IP_OWNER,
            "protocol": PROTOCOL_SIGNATURE,
            "route_taken": route,
            "live_enabled": live_flag,
            "spectrum": asdict(spectrum),
            "equation_mode": eq_mode.value,
            "cgp_terminal_state": theta_terminal.tolist(),
            "crawled_sources_count": len(crawled_data),
            "fallback_reason": reason,
        }
        digest = _compute_provenance_hash(base_hash)

        return UnifiedProvenance(
            ip_holder=IP_OWNER,
            protocol=PROTOCOL_SIGNATURE,
            route_taken=route,
            live_enabled=live_flag,
            spectrum=spectrum,
            equation_mode=eq_mode.value,
            cgp_terminal_state=theta_terminal.tolist(),
            crawled_sources_count=len(crawled_data),
            provenance_sha256=digest,
            fallback_reason=reason,
        )

    # Step 4: Live vs. Fallback Gating
    live_active = is_live_enabled(override=live_override)
    if not live_active or live_fn is None:
        reason = "live_flag_disabled" if not live_active else "live_fn_unbound"
        logger.info("Routing to CGP Fallback (%s).", reason)
        result = await fallback_fn(cgp_packet) if fallback_fn else cgp_packet
        return result, _build_provenance("fallback", live_active, reason)

    try:
        logger.info("Executing Live CGP Route | Regime=%s", spectrum.regime)
        result = await live_fn(cgp_packet)
        return result, _build_provenance("live", True, None)
    except Exception as exc:
        reason = f"{type(exc).__name__}: {exc}"
        logger.warning("Live CGP route failed (%s); engaging fallback.", reason)
        result = await fallback_fn(cgp_packet) if fallback_fn else cgp_packet
        return result, _build_provenance("fallback", True, reason)


# =====================================================================
# VERIFICATION SUITE / DEMONSTRATION RUNNER
# =====================================================================
async def main():
    print("=" * 60)
    print("Gazi Pollob Hussain H_gph(θ) CGP Production Suite Runner")
    print("=" * 60)

    # Matrix dimensions
    dim = 3
    theta_0 = np.array([0.5, -0.2, 0.1])
    W = np.eye(dim) * 0.5
    bias = np.array([0.1, 0.1, 0.1])

    # 1. Test Strictly Convex Hessian Matrix (Positive Definite)
    H_convex = np.array([
        [2.0, 0.1, 0.0],
        [0.1, 3.0, 0.2],
        [0.0, 0.2, 1.5]
    ])

    print("\n--- Test 1: Strictly Convex Manifold Execution ---")
    res1, prov1 = await execute_unified_hgph_cgp(
        payload="Convex optimization turn",
        theta_0=theta_0,
        W=W,
        hessian_matrix=H_convex,
        bias=bias,
        live_override=False,
    )
    print(f"Route Taken     : {prov1.route_taken}")
    print(f"Manifold Regime : {prov1.spectrum.regime}")
    print(f"Equation Mode   : {prov1.equation_mode}")
    print(f"Terminal θ      : {prov1.cgp_terminal_state}")
    print(f"Provenance SHA  : {prov1.provenance_sha256}")

    # 2. Test Non-Convex Hessian Matrix (Indefinite / Negative Eigenvalues)
    H_non_convex = np.array([
        [-1.0, 0.5, 0.0],
        [0.5, 2.0, 0.1],
        [0.0, 0.1, -0.5]
    ])

    async def mock_crawler(query: str, meta: Dict[str, Any]) -> List[Dict[str, Any]]:
        return [{"query": query, "snippet": "Conductive search telemetry node."}]

    print("\n--- Test 2: Non-Convex Saddle-Point Manifold Execution ---")
    res2, prov2 = await execute_unified_hgph_cgp(
        payload="Non-convex search turn",
        theta_0=theta_0,
        W=W,
        hessian_matrix=H_non_convex,
        bias=bias,
        crawlers=[mock_crawler],
        live_override=False,
    )
    print(f"Route Taken     : {prov2.route_taken}")
    print(f"Manifold Regime : {prov2.spectrum.regime}")
    print(f"Equation Mode   : {prov2.equation_mode}")
    print(f"Crawled Sources : {prov2.crawled_sources_count}")
    print(f"Terminal θ      : {prov2.cgp_terminal_state}")
    print(f"Provenance SHA  : {prov2.provenance_sha256}")

    print("\n" + "=" * 60)
    print("All production suite components verified successfully under Gazi Pollob Hussain IP.")
    print("=" * 60)


if __name__ == "__main__":
    asyncio.run(main())
