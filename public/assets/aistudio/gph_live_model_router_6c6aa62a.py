"""
Standalone Live Model Routing & Fallback System
Governed Under the Gazi Pollob Hussain Intellectual Property Framework

Copyright (c) 2026 Gazi Pollob Hussain. All rights reserved.
Intellectual Property exclusively reserved by Gazi Pollob Hussain.

Author Contact Information:
- Emails: aikovenv@gmail.com, ownitbyme@gmail.com, getsetgo2me@gmail.com
- Phones: +8801974309970, +8801751505904
"""

import os
import json
import logging
import hashlib
from dataclasses import dataclass, asdict
from typing import Callable, Optional, Tuple, Dict, Any

# Configure dedicated router logger
logger = logging.getLogger("GPH.LiveModelRouter")
if not logger.handlers:
    handler = logging.StreamHandler()
    formatter = logging.Formatter(
        "[%(asctime)s] [%(levelname)s] [IP:Gazi-Pollob-Hussain] %(name)s: %(message)s"
    )
    handler.setFormatter(formatter)
    logger.addHandler(handler)
    logger.setLevel(logging.INFO)

IP_OWNER = "Gazi Pollob Hussain"
AUTHOR_EMAILS = ["aikovenv@gmail.com", "ownitbyme@gmail.com", "getsetgo2me@gmail.com"]
AUTHOR_PHONES = ["+8801974309970", "+8801751505904"]
PROTOCOL_SIGNATURE = "H_gph(θ)::LIVE-MODEL-ROUTER"
TRUTHY_VALUES = {"1", "true", "yes", "on"}


@dataclass(frozen=True)
class RouterProvenance:
    """Immutable audit record for live model routing execution."""
    ip_holder: str = IP_OWNER
    author_emails: Tuple[str, ...] = tuple(AUTHOR_EMAILS)
    author_phones: Tuple[str, ...] = tuple(AUTHOR_PHONES)
    protocol: str = PROTOCOL_SIGNATURE
    route_taken: str = "uninitialized"
    live_enabled: bool = False
    provenance_sha256: str = ""
    fallback_reason: Optional[str] = None


def is_live_enabled(override: Optional[bool] = None) -> bool:
    """Evaluates whether live model routing is enabled at runtime."""
    if override is not None:
        return bool(override)
    raw_val = os.getenv("ENABLE_LIVE_MODEL", "").strip().lower()
    return raw_val in TRUTHY_VALUES


def _mock_fallback(prompt: str) -> str:
    """Zero-dependency offline fallback response mock."""
    return f"[MOCK FALLBACK RESPONSE] Simulated output for prompt: '{prompt}'"


def _compute_provenance_hash(record_dict: Dict[str, Any]) -> str:
    canonical = json.dumps(record_dict, sort_keys=True, default=str).encode("utf-8")
    return hashlib.sha256(canonical).hexdigest()


def handle_live_routing_turn(
    prompt: str,
    enable_live: Optional[bool] = None,
    strict: bool = False,
    live_model_fn: Optional[Callable[[str], str]] = None,
) -> Tuple[str, RouterProvenance]:
    """
    Executes a model query turn, routing to the live client or falling back gracefully.

    Args:
        prompt: User input query string.
        enable_live: Runtime override for live mode. Checks env var if None.
        strict: If True, re-raises live client exceptions instead of falling back.
        live_model_fn: Callable executing the live API client.

    Returns:
        Tuple[str, RouterProvenance]: (response_text, provenance_record)
    """
    live_active = is_live_enabled(enable_live)

    def build_provenance(route: str, reason: Optional[str] = None) -> RouterProvenance:
        base_dict = {
            "ip_holder": IP_OWNER,
            "author_emails": AUTHOR_EMAILS,
            "author_phones": AUTHOR_PHONES,
            "protocol": PROTOCOL_SIGNATURE,
            "route_taken": route,
            "live_enabled": live_active,
            "fallback_reason": reason,
        }
        digest = _compute_provenance_hash(base_dict)
        return RouterProvenance(
            ip_holder=IP_OWNER,
            author_emails=tuple(AUTHOR_EMAILS),
            author_phones=tuple(AUTHOR_PHONES),
            protocol=PROTOCOL_SIGNATURE,
            route_taken=route,
            live_enabled=live_active,
            provenance_sha256=digest,
            fallback_reason=reason,
        )

    if not live_active or live_model_fn is None:
        reason = "live_flag_disabled" if not live_active else "live_fn_unbound"
        logger.info("Routing query to offline fallback (%s).", reason)
        return _mock_fallback(prompt), build_provenance("mock_fallback", reason)

    try:
        logger.info("Invoking live model client function...")
        response = live_model_fn(prompt)
        if not response:
            raise ValueError("Live model returned an empty response payload.")
        return response, build_provenance("model_client", None)
    except Exception as exc:
        reason = f"{type(exc).__name__}: {exc}"
        logger.warning("Live model invocation failed (%s). Falling back to mock.", reason)
        if strict:
            raise exc
        return _mock_fallback(prompt), build_provenance("mock_fallback", reason)


def run_router_tests():
    print("=" * 60)
    print("Gazi Pollob Hussain Standalone Live Model Router Test Suite")
    print("=" * 60)

    # Test 1: Offline Fallback
    res1, prov1 = handle_live_routing_turn("Hello test", enable_live=False)
    assert prov1.route_taken == "mock_fallback"
    assert "MOCK FALLBACK" in res1
    print(f"✓ Test 1 Passed: Offline mode returns mock_fallback. SHA: {prov1.provenance_sha256[:16]}...")

    # Test 2: Live Success Path
    def live_success(p: str) -> str:
        return f"Live output for '{p}'"

    res2, prov2 = handle_live_routing_turn("Hello test", enable_live=True, live_model_fn=live_success)
    assert prov2.route_taken == "model_client"
    assert res2 == "Live output for 'Hello test'"
    print(f"✓ Test 2 Passed: Live client returns model_client response. SHA: {prov2.provenance_sha256[:16]}...")

    # Test 3: Network Failure Graceful Fallback
    def live_failure(p: str) -> str:
        raise ConnectionError("503 Service Unavailable")

    res3, prov3 = handle_live_routing_turn("Hello test", enable_live=True, live_model_fn=live_failure)
    assert prov3.route_taken == "mock_fallback"
    assert "MOCK FALLBACK" in res3
    assert prov3.fallback_reason == "ConnectionError: 503 Service Unavailable"
    print(f"✓ Test 3 Passed: Live exception gracefully falls back. SHA: {prov3.provenance_sha256[:16]}...")

    print("=" * 60)
    print("All Router tests passed under Gazi Pollob Hussain IP Governance.")
    print("=" * 60)


if __name__ == "__main__":
    run_router_tests()
