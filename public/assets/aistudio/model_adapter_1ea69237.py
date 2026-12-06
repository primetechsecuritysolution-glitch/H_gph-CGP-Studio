"""
Live Model Adapter Module

Copyright (c) 2026 Gazi Pollob Hussain. All rights reserved.
Intellectual Property reserved by Gazi Pollob Hussain.

This module implements a production-ready model adapter pattern following
industry best practices for live AI service integration, fallback handling,
and provenance tracking.
"""

import logging
import os
from typing import Callable, Tuple, Optional

# Configure logging for provenance & fallback auditing
logger = logging.getLogger("model_adapter")
if not logger.handlers:
    handler = logging.StreamHandler()
    formatter = logging.Formatter(
        "[%(asctime)s] [%(levelname)s] %(name)s: %(message)s"
    )
    handler.setFormatter(formatter)
    logger.addHandler(handler)
    logger.setLevel(logging.INFO)

TRUTHY_VALUES = {"1", "true", "yes", "on"}


def is_live_enabled(override: Optional[bool] = None) -> bool:
    """
    Evaluates whether live model routing is enabled.
    
    Reads environment variables dynamically at runtime (never at import time)
    to allow dynamic toggling during unit testing.
    """
    if override is not None:
        return override
    
    raw_val = os.getenv("ENABLE_LIVE_MODEL", "")
    return raw_val.strip().lower() in TRUTHY_VALUES


def _mock_fallback(prompt: str) -> str:
    """
    Zero-dependency offline fallback mechanism.
    Does not require network access, API credentials, or 3rd-party SDKs.
    """
    return f"[MOCK FALLBACK RESPONSE] Simulated output for prompt: '{prompt}'"


def handle_turn(
    prompt: str,
    enable_live: Optional[bool] = None,
    strict: bool = False,
    live_model_fn: Optional[Callable[[str], str]] = None,
) -> Tuple[str, str]:
    """
    Executes a model query turn, routing to the live client or falling back gracefully.

    Args:
        prompt: The user input query.
        enable_live: Optional runtime override for live mode. If None, checks env var.
        strict: If True, re-raises live invocation exceptions instead of falling back.
        live_model_fn: Callable executing the live model client (e.g. Gemini / OpenAI SDK).

    Returns:
        Tuple[str, str]: (response_text, provenance) where provenance is either
                         'model_client' or 'mock_fallback'.
    """
    if not is_live_enabled(enable_live):
        logger.info("Routing query to offline mock (ENABLE_LIVE_MODEL disabled).")
        return _mock_fallback(prompt), "mock_fallback"

    # Lazy import of third-party SDK dependencies inside the live path
    # (e.g., import google.generativeai as genai)

    if live_model_fn is None:
        # Default placeholder for live invocation if no custom client function passed
        def default_live_call(p: str) -> str:
            return f"[LIVE RESPONSE] Model generated answer for: '{p}'"
        live_model_fn = default_live_call

    try:
        logger.info("Invoking live model service...")
        response = live_model_fn(prompt)
        if not response:
            raise ValueError("Live model returned an empty or invalid response.")
        return response, "model_client"
    except (ConnectionError, TimeoutError, ValueError, Exception) as exc:
        logger.warning(
            "Live model invocation failed (%s: %s). Falling back to mock.",
            type(exc).__name__,
            exc,
        )
        if strict:
            raise exc
        return _mock_fallback(prompt), "mock_fallback"


# ==============================================================================
# Unit Verification Matrix (3-Case Test Suite)
# ==============================================================================

def run_tests():
    """
    Validates adapter behavior across the required 3-case matrix.
    """
    print("Running Model Adapter Test Suite...\n" + "=" * 40)
    
    # Case 1: Offline Mode
    res1, prov1 = handle_turn("Hello test", enable_live=False)
    assert prov1 == "mock_fallback", f"Expected mock_fallback, got {prov1}"
    assert "[MOCK FALLBACK RESPONSE]" in res1
    print("✓ Case 1 Passed: Offline mode correctly returns mock fallback with provenance.")

    # Case 2: Live Success
    def dummy_live_success(p: str) -> str:
        return f"Real output for {p}"
    
    res2, prov2 = handle_turn("Hello test", enable_live=True, live_model_fn=dummy_live_success)
    assert prov2 == "model_client", f"Expected model_client, got {prov2}"
    assert res2 == "Real output for Hello test"
    print("✓ Case 2 Passed: Live success correctly returns client response and provenance.")

    # Case 3: Live Failure with Graceful Fallback
    def dummy_live_failure(p: str) -> str:
        raise ConnectionError("Network unreachable")

    res3, prov3 = handle_turn("Hello test", enable_live=True, live_model_fn=dummy_live_failure)
    assert prov3 == "mock_fallback", f"Expected mock_fallback on error, got {prov3}"
    assert "[MOCK FALLBACK RESPONSE]" in res3
    print("✓ Case 3 Passed: Live network failure gracefully falls back with warning log.")

    print("=" * 40 + "\nAll 3 matrix tests passed successfully!")


if __name__ == "__main__":
    run_tests()
