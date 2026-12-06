"""
Comprehensive Pytest / Unittest Verification Suite
Targeting Live Model Router Adapter & Contextual Generative Protocol (CGP) Engine

Copyright (c) 2026 Gazi Pollob Hussain. All rights reserved.
"""

import asyncio
import os
import sys
import unittest
import numpy as np

# Add workspace paths for module resolution
sys.path.append("/workspace/artifacts")
sys.path.append("/workspace/scratch")

import model_adapter
import cgp_router_engine as cgp


class TestLiveModelAdapter(unittest.TestCase):
    """Verifies the core Model Adapter router function and error handling."""

    def setUp(self):
        self._orig_env = os.environ.get("ENABLE_LIVE_MODEL")
        if "ENABLE_LIVE_MODEL" in os.environ:
            del os.environ["ENABLE_LIVE_MODEL"]

    def tearDown(self):
        if self._orig_env is not None:
            os.environ["ENABLE_LIVE_MODEL"] = self._orig_env
        elif "ENABLE_LIVE_MODEL" in os.environ:
            del os.environ["ENABLE_LIVE_MODEL"]

    def test_offline_mode_default_and_override(self):
        """Verify that when live is disabled, the system routes to mock_fallback."""
        res, prov = model_adapter.handle_turn("Test query")
        self.assertEqual(prov, "mock_fallback")
        self.assertIn("[MOCK FALLBACK RESPONSE]", res)

        res_override, prov_override = model_adapter.handle_turn(
            "Test query", enable_live=False
        )
        self.assertEqual(prov_override, "mock_fallback")
        self.assertIn("[MOCK FALLBACK RESPONSE]", res_override)

    def test_env_var_dynamic_evaluation(self):
        """Verify dynamic environment variable reading at runtime."""
        os.environ["ENABLE_LIVE_MODEL"] = "true"
        self.assertTrue(model_adapter.is_live_enabled())

        def mock_live_fn(prompt: str) -> str:
            return f"Live result for {prompt}"

        res, prov = model_adapter.handle_turn("Dynamic test", live_model_fn=mock_live_fn)
        self.assertEqual(prov, "model_client")
        self.assertEqual(res, "Live result for Dynamic test")

        os.environ["ENABLE_LIVE_MODEL"] = "false"
        self.assertFalse(model_adapter.is_live_enabled())
        res_off, prov_off = model_adapter.handle_turn("Dynamic test")
        self.assertEqual(prov_off, "mock_fallback")

    def test_live_success_path(self):
        """Verify successful live model client execution path."""
        def custom_live_client(p: str) -> str:
            return f"Client generated: {p}"

        res, prov = model_adapter.handle_turn(
            "Prompt text", enable_live=True, live_model_fn=custom_live_client
        )
        self.assertEqual(prov, "model_client")
        self.assertEqual(res, "Client generated: Prompt text")

    def test_live_failure_graceful_fallback(self):
        """Verify live network/service exception triggers graceful fallback."""
        def failing_live_client(p: str) -> str:
            raise ConnectionError("503 Service Unavailable / Timeout")

        res, prov = model_adapter.handle_turn(
            "Prompt text", enable_live=True, live_model_fn=failing_live_client
        )
        self.assertEqual(prov, "mock_fallback")
        self.assertIn("[MOCK FALLBACK RESPONSE]", res)

    def test_live_failure_strict_mode(self):
        """Verify strict=True re-raises exceptions rather than falling back."""
        def failing_live_client(p: str) -> str:
            raise ValueError("Invalid API Response Payload")

        with self.assertRaises(ValueError) as ctx:
            model_adapter.handle_turn(
                "Prompt text",
                enable_live=True,
                strict=True,
                live_model_fn=failing_live_client,
            )
        self.assertIn("Invalid API Response Payload", str(ctx.exception))


class TestCGPConvexityAndSpectralRouter(unittest.TestCase):
    """Verifies Hessian manifold spectrum analysis, solver routing, and ODE integration."""

    def test_strictly_convex_spectrum_classification(self):
        """Verify positive definite Hessian matrix yields strictly_convex regime."""
        H_convex = np.array([[2.0, 0.0], [0.0, 5.0]])
        metrics = cgp.analyze_hgph_spectrum(H_convex)

        self.assertEqual(metrics.regime, cgp.ManifoldRegime.STRICTLY_CONVEX.value)
        self.assertAlmostEqual(metrics.min_eigenvalue, 2.0)
        self.assertAlmostEqual(metrics.max_eigenvalue, 5.0)
        self.assertAlmostEqual(metrics.trace, 7.0)
        self.assertAlmostEqual(metrics.determinant, 10.0)

    def test_non_convex_spectrum_classification(self):
        """Verify non-positive definite Hessian matrix yields non_convex regime."""
        H_non_convex = np.array([[-1.0, 0.0], [0.0, 3.0]])
        metrics = cgp.analyze_hgph_spectrum(H_non_convex)

        self.assertEqual(metrics.regime, cgp.ManifoldRegime.NON_CONVEX.value)
        self.assertAlmostEqual(metrics.min_eigenvalue, -1.0)
        self.assertLessEqual(metrics.min_eigenvalue, 1e-6)

    def test_boundary_epsilon_transition(self):
        """Verify exact boundary behavior around epsilon = 1e-6."""
        eps = 1e-6
        H_above = np.array([[eps + 1e-8, 0.0], [0.0, 2.0]])
        metrics_above = cgp.analyze_hgph_spectrum(H_above, convexity_epsilon=eps)
        self.assertEqual(metrics_above.regime, cgp.ManifoldRegime.STRICTLY_CONVEX.value)

        H_below = np.array([[eps - 1e-8, 0.0], [0.0, 2.0]])
        metrics_below = cgp.analyze_hgph_spectrum(H_below, convexity_epsilon=eps)
        self.assertEqual(metrics_below.regime, cgp.ManifoldRegime.NON_CONVEX.value)

    def test_linear_differential_cgp_solver(self):
        """Verify state trajectory integration under Linear CGP solver."""
        theta_0 = np.array([1.0, 0.0])
        W = np.array([[0.0, 1.0], [-1.0, 0.0]])
        H_sym = np.eye(2) * 2.0
        bias = np.zeros(2)

        theta_term = cgp.solve_differential_cgp(
            theta_0, W, H_sym, bias, mode=cgp.EquationMode.LINEAR_DIFFERENTIAL_CGP
        )
        self.assertEqual(theta_term.shape, (2,))
        self.assertFalse(np.isnan(theta_term).any())

    def test_non_linear_curvature_damped_cgp_solver(self):
        """Verify state trajectory integration under Non-Linear CGP solver."""
        theta_0 = np.array([1.0, 0.5])
        W = np.array([[0.5, -0.2], [0.1, 0.4]])
        H_sym = np.array([[-2.0, 0.0], [0.0, 1.0]])
        bias = np.array([0.1, -0.1])

        theta_term = cgp.solve_differential_cgp(
            theta_0, W, H_sym, bias, mode=cgp.EquationMode.NON_LINEAR_DIFFERENTIAL_CGP
        )
        self.assertEqual(theta_term.shape, (2,))
        self.assertFalse(np.isnan(theta_term).any())


class TestUnifiedCGPExecutionPipeline(unittest.TestCase):
    """Verifies master execute_unified_hgph_cgp entrypoint and provenance audit records."""

    def setUp(self):
        self.theta_0 = np.array([0.5, -0.5])
        self.W = np.eye(2) * 0.5
        self.bias = np.zeros(2)

    def test_unified_convex_live_success(self):
        """Verify unified execution with strictly convex Hessian and live success."""
        H_convex = np.eye(2) * 2.0

        async def dummy_live_fn(cgp_packet):
            return {"status": "LIVE_SUCCESS", "payload": cgp_packet["payload"]}

        res, prov = asyncio.run(
            cgp.execute_unified_hgph_cgp(
                payload="Test Payload",
                theta_0=self.theta_0,
                W=self.W,
                hessian_matrix=H_convex,
                bias=self.bias,
                live_fn=dummy_live_fn,
                live_override=True,
            )
        )

        self.assertEqual(res["status"], "LIVE_SUCCESS")
        self.assertEqual(prov.route_taken, "live")
        self.assertTrue(prov.live_enabled)
        self.assertEqual(prov.equation_mode, cgp.EquationMode.LINEAR_DIFFERENTIAL_CGP.value)
        self.assertEqual(prov.spectrum["regime"], "strictly_convex")
        self.assertEqual(len(prov.provenance_sha256), 64)

    def test_unified_non_convex_fallback_on_error(self):
        """Verify non-convex Hessian triggers Non-Linear CGP and falls back gracefully on error."""
        H_non_convex = np.array([[-0.5, 0.0], [0.0, 2.0]])

        async def dummy_failing_live(cgp_packet):
            raise TimeoutError("Live model connection timed out")

        async def dummy_fallback(cgp_packet):
            return {"status": "FALLBACK_SUCCESS", "mode": cgp_packet["equation_mode"]}

        res, prov = asyncio.run(
            cgp.execute_unified_hgph_cgp(
                payload="Test Payload",
                theta_0=self.theta_0,
                W=self.W,
                hessian_matrix=H_non_convex,
                bias=self.bias,
                live_fn=dummy_failing_live,
                fallback_fn=dummy_fallback,
                live_override=True,
            )
        )

        self.assertEqual(res["status"], "FALLBACK_SUCCESS")
        self.assertEqual(prov.route_taken, "fallback")
        self.assertEqual(prov.equation_mode, cgp.EquationMode.NON_LINEAR_DIFFERENTIAL_CGP.value)
        self.assertEqual(prov.spectrum["regime"], "non_convex")
        self.assertIn("TimeoutError", prov.fallback_reason)

    def test_unified_strict_error_propagation(self):
        """Verify strict=True causes execute_unified_hgph_cgp to re-raise exception."""
        H_convex = np.eye(2) * 2.0

        async def dummy_failing_live(cgp_packet):
            raise RuntimeError("Backend service connection refused")

        with self.assertRaises(RuntimeError) as ctx:
            asyncio.run(
                cgp.execute_unified_hgph_cgp(
                    payload="Test Payload",
                    theta_0=self.theta_0,
                    W=self.W,
                    hessian_matrix=H_convex,
                    bias=self.bias,
                    live_fn=dummy_failing_live,
                    live_override=True,
                    strict=True,
                )
            )
        self.assertIn("Backend service connection refused", str(ctx.exception))


if __name__ == "__main__":
    unittest.main()
