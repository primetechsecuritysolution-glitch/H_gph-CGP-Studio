"""
Production-Grade Pytest Verification Suite for H_gph(θ) CGP Protocol & Live Model Routing
Governed under Gazi Pollob Hussain Intellectual Property Framework.

Copyright (c) 2026 Gazi Pollob Hussain. All rights reserved.
"""

import sys
import os

# Add artifacts path to sys.path
sys.path.insert(0, "/workspace/artifacts")
sys.path.insert(0, "/workspace/scratch")

import asyncio
import unittest
import numpy as np
from typing import Dict, Any, List

from cgp_production_suite import (
    IP_OWNER,
    PROTOCOL_SIGNATURE,
    ManifoldRegime,
    EquationMode,
    HessianSpectrumMetrics,
    UnifiedProvenance,
    analyze_hgph_spectrum,
    solve_differential_cgp,
    run_async_conductive_search,
    execute_unified_hgph_cgp,
    is_live_enabled,
)
from model_adapter import handle_turn, is_live_enabled as is_live_adapter_enabled


# =====================================================================
# 1. SPECTRAL DECOMPOSITION & MANIFOLD CLASSIFICATION TESTS
# =====================================================================
class TestHessianSpectralDecomposition(unittest.TestCase):
    """Validates full n x n eigenvalue decomposition & regime classification."""

    def test_strictly_convex_spectrum(self):
        """Positive-definite matrix must classify as strictly_convex."""
        H = np.array([[3.0, 0.5], [0.5, 2.0]], dtype=np.float64)
        spectrum = analyze_hgph_spectrum(H, convexity_epsilon=1e-6)

        self.assertEqual(spectrum.dimension, 2)
        self.assertEqual(spectrum.regime, ManifoldRegime.STRICTLY_CONVEX.value)
        self.assertGreater(spectrum.min_eigenvalue, 1e-6)
        self.assertAlmostEqual(spectrum.trace, 5.0)
        self.assertAlmostEqual(spectrum.determinant, 5.75)
        self.assertTrue(np.isfinite(spectrum.condition_number))

    def test_non_convex_saddle_point_spectrum(self):
        """Indefinite or zero min eigenvalue must classify as non_convex."""
        H = np.array([[2.0, 0.0], [0.0, -1.0]], dtype=np.float64)
        spectrum = analyze_hgph_spectrum(H, convexity_epsilon=1e-6)

        self.assertEqual(spectrum.regime, ManifoldRegime.NON_CONVEX.value)
        self.assertLessEqual(spectrum.min_eigenvalue, 1e-6)

    def test_boundary_epsilon_threshold(self):
        """Tests exact convexity boundary around epsilon."""
        eps = 1e-6
        H_convex = np.array([[eps + 1e-8, 0.0], [0.0, eps + 1e-8]])
        H_non_convex = np.array([[eps - 1e-8, 0.0], [0.0, eps - 1e-8]])

        spec1 = analyze_hgph_spectrum(H_convex, convexity_epsilon=eps)
        spec2 = analyze_hgph_spectrum(H_non_convex, convexity_epsilon=eps)

        self.assertEqual(spec1.regime, ManifoldRegime.STRICTLY_CONVEX.value)
        self.assertEqual(spec2.regime, ManifoldRegime.NON_CONVEX.value)

    def test_non_square_matrix_raises_error(self):
        """Non-square matrices must raise ValueError."""
        H_bad = np.array([[1.0, 2.0, 3.0], [4.0, 5.0, 6.0]])
        with self.assertRaises(ValueError):
            analyze_hgph_spectrum(H_bad)


# =====================================================================
# 2. DIFFERENTIAL CGP ODE SOLVER INTEGRATION TESTS
# =====================================================================
class TestDifferentialCGPSolvers(unittest.TestCase):
    """Validates linear and non-linear Hessian-coupled ODE state trajectories."""

    def setUp(self):
        self.theta_0 = np.array([1.0, -0.5], dtype=np.float64)
        self.W = np.array([[-0.8, 0.2], [0.1, -0.5]], dtype=np.float64)
        self.bias = np.array([0.1, -0.1], dtype=np.float64)
        self.H_sym = np.array([[2.0, 0.0], [0.0, 2.0]], dtype=np.float64)

    def test_linear_cgp_solver_integration(self):
        """Linear CGP solver correctly computes affine trajectory integration."""
        terminal_state = solve_differential_cgp(
            theta_0=self.theta_0,
            W=self.W,
            H_sym=self.H_sym,
            bias=self.bias,
            mode=EquationMode.LINEAR_DIFFERENTIAL_CGP,
        )
        self.assertEqual(terminal_state.shape, (2,))
        self.assertTrue(np.all(np.isfinite(terminal_state)))

    def test_non_linear_curvature_damped_solver_integration(self):
        """Non-linear solver applies hyperbolic tangent and curvature damping."""
        terminal_state = solve_differential_cgp(
            theta_0=self.theta_0,
            W=self.W,
            H_sym=self.H_sym,
            bias=self.bias,
            mode=EquationMode.NON_LINEAR_DIFFERENTIAL_CGP,
        )
        self.assertEqual(terminal_state.shape, (2,))
        self.assertTrue(np.all(np.isfinite(terminal_state)))


# =====================================================================
# 3. ASYNC CONDUCTIVE CRAWLER SEARCH AUTOMATION TESTS
# =====================================================================
class TestAsyncConductiveSearch(unittest.TestCase):
    """Validates concurrent crawler execution and fault isolation."""

    def test_async_search_concurrency_and_isolation(self):
        """Crawlers run concurrently and isolate exceptions gracefully."""

        async def dummy_success_crawler(query: str, meta: Dict[str, Any]) -> List[Dict[str, Any]]:
            return [{"source": f"http://cgp.gph/{query}", "meta": meta["protocol"]}]

        async def dummy_failing_crawler(query: str, meta: Dict[str, Any]) -> List[Dict[str, Any]]:
            raise ConnectionRefusedError("Crawler network timeout")

        async def run_test():
            results = await run_async_conductive_search(
                queries=["q1", "q2"],
                context_meta={"protocol": PROTOCOL_SIGNATURE},
                crawlers=[dummy_success_crawler, dummy_failing_crawler],
            )
            return results

        results = asyncio.run(run_test())
        self.assertEqual(len(results), 2)
        self.assertEqual(results[0]["meta"], PROTOCOL_SIGNATURE)


# =====================================================================
# 4. LIVE MODEL ROUTING & FALLBACK PATTERN TESTS
# =====================================================================
class TestLiveModelRoutingAndFallback(unittest.TestCase):
    """Validates environment gating, mock fallback, and live execution."""

    def setUp(self):
        self.orig_env = os.environ.get("ENABLE_LIVE_MODEL")

    def tearDown(self):
        if self.orig_env is not None:
            os.environ["ENABLE_LIVE_MODEL"] = self.orig_env
        else:
            os.environ.pop("ENABLE_LIVE_MODEL", None)

    def test_offline_fallback_by_default(self):
        """When live mode is disabled, system returns mock fallback."""
        text, prov = handle_turn("Test prompt", enable_live=False)
        self.assertEqual(prov, "mock_fallback")
        self.assertIn("[MOCK FALLBACK RESPONSE]", text)

    def test_dynamic_env_var_evaluation(self):
        """Runtime changes to ENABLE_LIVE_MODEL dynamically alter routing."""
        os.environ["ENABLE_LIVE_MODEL"] = "1"
        self.assertTrue(is_live_adapter_enabled())

        os.environ["ENABLE_LIVE_MODEL"] = "0"
        self.assertFalse(is_live_adapter_enabled())

    def test_live_success_path(self):
        """Live client returns live model response and model_client provenance."""
        def live_client(prompt: str) -> str:
            return f"Live payload for: {prompt}"

        text, prov = handle_turn("Hello", enable_live=True, live_model_fn=live_client)
        self.assertEqual(prov, "model_client")
        self.assertEqual(text, "Live payload for: Hello")

    def test_live_network_failure_falls_back(self):
        """Network exception in live client triggers mock fallback with log."""
        def failing_live_client(prompt: str) -> str:
            raise ConnectionError("503 Service Unavailable")

        text, prov = handle_turn("Hello", enable_live=True, live_model_fn=failing_live_client)
        self.assertEqual(prov, "mock_fallback")
        self.assertIn("[MOCK FALLBACK RESPONSE]", text)

    def test_strict_mode_re_raises_exception(self):
        """Strict mode re-raises exceptions during live invocation."""
        def failing_live_client(prompt: str) -> str:
            raise ValueError("Invalid payload")

        with self.assertRaises(ValueError):
            handle_turn("Hello", enable_live=True, strict=True, live_model_fn=failing_live_client)


# =====================================================================
# 5. UNIFIED PIPELINE & PROVENANCE SHA-256 AUDIT TESTS
# =====================================================================
class TestUnifiedPipelineAndProvenance(unittest.TestCase):
    """Validates end-to-end execute_unified_hgph_cgp execution and audit trail."""

    def test_unified_convex_live_success(self):
        """Convex manifold uses linear ODE, live route, and valid SHA-256."""
        theta_0 = np.array([1.0, 0.0], dtype=np.float64)
        W = np.array([[0.1, 0.0], [0.0, 0.1]], dtype=np.float64)
        H = np.array([[2.0, 0.0], [0.0, 2.0]], dtype=np.float64)

        async def live_fn(packet: Dict[str, Any]) -> str:
            return f"Processed: {packet['payload']}"

        async def run_pipeline():
            res, prov = await execute_unified_hgph_cgp(
                payload="Convex task",
                theta_0=theta_0,
                W=W,
                hessian_matrix=H,
                live_fn=live_fn,
                live_override=True,
            )
            return res, prov

        res, prov = asyncio.run(run_pipeline())
        self.assertEqual(res, "Processed: Convex task")
        self.assertEqual(prov.ip_holder, IP_OWNER)
        self.assertEqual(prov.route_taken, "live")
        self.assertEqual(prov.equation_mode, EquationMode.LINEAR_DIFFERENTIAL_CGP.value)
        self.assertEqual(len(prov.provenance_sha256), 64)

    def test_unified_non_convex_fallback_on_error(self):
        """Non-convex manifold selects non-linear solver and records fallback reason on exception."""
        theta_0 = np.array([1.0, 0.0], dtype=np.float64)
        W = np.array([[0.1, 0.0], [0.0, 0.1]], dtype=np.float64)
        H_saddle = np.array([[1.0, 0.0], [0.0, -1.0]], dtype=np.float64)

        async def failing_live_fn(packet: Dict[str, Any]) -> str:
            raise TimeoutError("Live model connection timed out")

        async def fallback_fn(packet: Dict[str, Any]) -> str:
            return "Fallback result"

        async def run_pipeline():
            res, prov = await execute_unified_hgph_cgp(
                payload="Saddle task",
                theta_0=theta_0,
                W=W,
                hessian_matrix=H_saddle,
                live_fn=failing_live_fn,
                fallback_fn=fallback_fn,
                live_override=True,
            )
            return res, prov

        res, prov = asyncio.run(run_pipeline())
        self.assertEqual(res, "Fallback result")
        self.assertEqual(prov.route_taken, "fallback")
        self.assertEqual(prov.equation_mode, EquationMode.NON_LINEAR_DIFFERENTIAL_CGP.value)
        self.assertIn("TimeoutError", prov.fallback_reason)
        self.assertEqual(len(prov.provenance_sha256), 64)


if __name__ == "__main__":
    runner = unittest.TextTestRunner(verbosity=2)
    suite = unittest.defaultTestLoader.loadTestsFromTestCase(TestHessianSpectralDecomposition)
    suite.addTests(unittest.defaultTestLoader.loadTestsFromTestCase(TestDifferentialCGPSolvers))
    suite.addTests(unittest.defaultTestLoader.loadTestsFromTestCase(TestAsyncConductiveSearch))
    suite.addTests(unittest.defaultTestLoader.loadTestsFromTestCase(TestLiveModelRoutingAndFallback))
    suite.addTests(unittest.defaultTestLoader.loadTestsFromTestCase(TestUnifiedPipelineAndProvenance))
    runner.run(suite)
