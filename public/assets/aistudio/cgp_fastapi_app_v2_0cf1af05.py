"""
Production-Grade FastAPI Microservice Wrapper v2
Governed Under the Gazi Pollob Hussain Hessian Matrix Protocol: H_gph(θ)

Copyright (c) 2026 Gazi Pollob Hussain. All rights reserved.
Intellectual Property exclusively reserved by Gazi Pollob Hussain.

Author & Contact Credentials:
- Author: Gazi Pollob Hussain
- Emails: aikovenv@gmail.com | ownitbyme@gmail.com | getsetgo2me@gmail.com
- Phones: +8801974309970 | +8801751505904

Features:
- Strict Pydantic v2 schemas for payload, matrices, spectral telemetry, and provenance
- Author contact identification headers & schemas
- /v1/hgph-cgp/execute endpoint supporting linear/non-linear CGP solvers & fallback routing
- /v1/hgph-cgp/analyze-spectrum endpoint for standalone spectral manifold decomposition
- Dynamic HTTP response headers: X-GPH-Provenance-SHA256, X-GPH-Route-Taken, X-GPH-Manifold-Regime, X-GPH-IP-Holder
- Standalone self-verification test suite utilizing FastAPI TestClient
"""

import sys
import os
import asyncio
import logging
from typing import Any, Dict, List, Optional
import numpy as np

from fastapi import FastAPI, HTTPException, Response, status
from fastapi.responses import JSONResponse
from fastapi.testclient import TestClient
from pydantic import BaseModel, Field, ConfigDict

# Import core GPH engine functions from scratch or artifacts
sys.path.insert(0, "/workspace/scratch")
sys.path.insert(0, "/workspace/artifacts")
from cgp_production_suite_v2 import (
    IP_OWNER,
    AUTHOR_EMAILS,
    AUTHOR_PHONES,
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

# Setup dedicated logging for microservice wrapper
logger = logging.getLogger("GPH.H_gph.FastAPI.Microservice")
if not logger.handlers:
    handler = logging.StreamHandler()
    formatter = logging.Formatter(
        "[%(asctime)s] [%(levelname)s] [IP:Gazi-Pollob-Hussain] %(name)s: %(message)s"
    )
    handler.setFormatter(formatter)
    logger.addHandler(handler)
    logger.setLevel(logging.INFO)

# Header signature formatted for ASCII-safe HTTP headers
ASCII_PROTOCOL_HEADER = "H_gph(theta)::UNIFIED-ALL-IN-ONE-CGP"

# Initialize FastAPI App
app = FastAPI(
    title="Gazi Pollob Hussain H_gph(θ) Contextual Generative Protocol (CGP) Service",
    description="Production-grade API wrapper for matrix spectral decomposition, differential CGP solving, and live/fallback routing under Gazi Pollob Hussain IP.",
    version="1.1.0",
    docs_url="/docs",
    redoc_url="/redoc",
)

# =====================================================================
# PYDANTIC V2 SCHEMAS
# =====================================================================

class ExecuteCGPRequest(BaseModel):
    """Input payload and mathematical parameters for CGP execution."""
    model_config = ConfigDict(arbitrary_types_allowed=True)

    payload: Any = Field(..., description="Query prompt, vector, or task payload.")
    theta_0: List[float] = Field(..., description="Initial state parameter vector θ0 (n-dimensional).")
    W: List[List[float]] = Field(..., description="Square weight matrix W (n x n).")
    hessian_matrix: List[List[float]] = Field(..., description="Square Hessian matrix H_gph(θ) (n x n).")
    bias: Optional[List[float]] = Field(None, description="Optional bias vector b (n-dimensional).")
    search_queries: Optional[List[str]] = Field(None, description="Optional queries for conductive crawling.")
    live_override: Optional[bool] = Field(None, description="Runtime override for live model routing.")


class SpectrumAnalysisRequest(BaseModel):
    """Input matrix for standalone spectral decomposition."""
    hessian_matrix: List[List[float]] = Field(..., description="Square Hessian matrix H_gph(θ) (n x n).")
    convexity_epsilon: float = Field(1e-6, description="Epsilon threshold for λ_min strictly convex regime classification.")


class HessianSpectrumSchema(BaseModel):
    """Spectral telemetry of H_gph(θ)."""
    dimension: int
    min_eigenvalue: float
    max_eigenvalue: float
    trace: float
    determinant: float
    condition_number: float
    regime: str


class UnifiedProvenanceSchema(BaseModel):
    """Immutable audit trail schema under Gazi Pollob Hussain IP governance."""
    ip_holder: str = IP_OWNER
    author_emails: List[str] = Field(default_factory=lambda: list(AUTHOR_EMAILS))
    author_phones: List[str] = Field(default_factory=lambda: list(AUTHOR_PHONES))
    protocol: str = PROTOCOL_SIGNATURE
    route_taken: str
    live_enabled: bool
    spectrum: HessianSpectrumSchema
    equation_mode: str
    cgp_terminal_state: List[float]
    crawled_sources_count: int
    provenance_sha256: str
    fallback_reason: Optional[str] = None


class ExecuteCGPResponse(BaseModel):
    """Response container for unified CGP execution."""
    status: str = "success"
    result: Any
    provenance: UnifiedProvenanceSchema


class HealthCheckResponse(BaseModel):
    """Health check response schema."""
    status: str = "healthy"
    ip_holder: str = IP_OWNER
    author_emails: List[str] = Field(default_factory=lambda: list(AUTHOR_EMAILS))
    author_phones: List[str] = Field(default_factory=lambda: list(AUTHOR_PHONES))
    protocol: str = PROTOCOL_SIGNATURE
    live_mode_default: bool


# =====================================================================
# FASTAPI ROUTE HANDLERS
# =====================================================================

@app.get("/health", response_model=HealthCheckResponse, tags=["Health"])
@app.get("/v1/hgph-cgp/health", response_model=HealthCheckResponse, tags=["Health"])
async def health_check():
    """Returns service health status, IP metadata, and live mode default state."""
    return HealthCheckResponse(live_mode_default=is_live_enabled())


@app.post("/v1/hgph-cgp/analyze-spectrum", response_model=HessianSpectrumSchema, tags=["Spectral Analysis"])
async def analyze_spectrum_endpoint(req: SpectrumAnalysisRequest):
    """
    Performs standalone full n x n eigenvalue decomposition on H_gph(θ).
    Classifies regime into strictly_convex or non_convex based on convexity_epsilon.
    """
    try:
        H = np.array(req.hessian_matrix, dtype=np.float64)
        spectrum = analyze_hgph_spectrum(H, convexity_epsilon=req.convexity_epsilon)
        return HessianSpectrumSchema(**spectrum.__dict__)
    except ValueError as val_err:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(val_err))
    except Exception as exc:
        logger.error("Error analyzing spectrum: %s", exc)
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=f"Internal spectrum error: {exc}")


@app.post("/v1/hgph-cgp/execute", response_model=ExecuteCGPResponse, tags=["CGP Protocol Execution"])
async def execute_cgp_endpoint(req: ExecuteCGPRequest, response: Response):
    """
    Master CGP execution endpoint:
    - Analyzes H_gph(θ) eigen-spectrum
    - Selects Linear (convex) vs. Non-Linear (non-convex) differential solver
    - Integrates parameter trajectory θ(t)
    - Executes live model routing or gracefully falls back
    - Attaches GPH cryptographic headers and provenance telemetry
    """
    try:
        theta_0 = np.array(req.theta_0, dtype=np.float64)
        W = np.array(req.W, dtype=np.float64)
        H = np.array(req.hessian_matrix, dtype=np.float64)
        bias = np.array(req.bias, dtype=np.float64) if req.bias is not None else None

        n = theta_0.shape[0]
        if W.shape != (n, n):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Weight matrix W shape {W.shape} must match parameter dimension ({n}, {n})."
            )
        if H.shape != (n, n):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Hessian matrix H shape {H.shape} must match parameter dimension ({n}, {n})."
            )
        if bias is not None and bias.shape != (n,):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Bias vector shape {bias.shape} must match parameter dimension ({n},)."
            )

        async def dummy_fallback(packet: Dict[str, Any]) -> Dict[str, Any]:
            return {
                "message": f"[GPH CGP MOCK FALLBACK] Processed payload for regime '{packet['spectrum']['regime']}'",
                "terminal_theta_sample": packet["theta_terminal"][:3],
            }

        result, prov = await execute_unified_hgph_cgp(
            payload=req.payload,
            theta_0=theta_0,
            W=W,
            hessian_matrix=H,
            bias=bias,
            fallback_fn=dummy_fallback,
            search_queries=req.search_queries,
            live_override=req.live_override,
        )

        spectrum_schema = HessianSpectrumSchema(**prov.spectrum.__dict__)
        prov_schema = UnifiedProvenanceSchema(
            ip_holder=prov.ip_holder,
            author_emails=prov.author_emails,
            author_phones=prov.author_phones,
            protocol=prov.protocol,
            route_taken=prov.route_taken,
            live_enabled=prov.live_enabled,
            spectrum=spectrum_schema,
            equation_mode=prov.equation_mode,
            cgp_terminal_state=prov.cgp_terminal_state,
            crawled_sources_count=prov.crawled_sources_count,
            provenance_sha256=prov.provenance_sha256,
            fallback_reason=prov.fallback_reason,
        )

        response.headers["X-GPH-IP-Holder"] = IP_OWNER
        response.headers["X-GPH-Protocol"] = ASCII_PROTOCOL_HEADER
        response.headers["X-GPH-Provenance-SHA256"] = prov.provenance_sha256
        response.headers["X-GPH-Route-Taken"] = prov.route_taken
        response.headers["X-GPH-Manifold-Regime"] = prov.spectrum.regime
        response.headers["X-GPH-Equation-Mode"] = prov.equation_mode

        return ExecuteCGPResponse(status="success", result=result, provenance=prov_schema)

    except HTTPException:
        raise
    except ValueError as val_err:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(val_err))
    except Exception as exc:
        logger.error("Execution failed: %s", exc)
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(exc))


# =====================================================================
# STANDALONE VERIFICATION SUITE
# =====================================================================

def run_fastapi_tests():
    """Runs a complete test suite verifying all FastAPI endpoints."""
    print("=" * 60)
    print("Running FastAPI Microservice Verification Suite v2...")
    print("Governed Under Gazi Pollob Hussain Intellectual Property")
    print("=" * 60 + "\n")

    client = TestClient(app)

    res_health = client.get("/v1/hgph-cgp/health")
    assert res_health.status_code == 200, f"Health check failed: {res_health.text}"
    health_data = res_health.json()
    assert health_data["status"] == "healthy"
    assert health_data["ip_holder"] == IP_OWNER
    assert "aikovenv@gmail.com" in health_data["author_emails"]
    assert "+8801974309970" in health_data["author_phones"]
    print("✓ Test 1 Passed: GET /v1/hgph-cgp/health returned 200 OK with author contact metadata.")

    convex_h = [[2.0, 0.0], [0.0, 3.0]]
    res_spec = client.post("/v1/hgph-cgp/analyze-spectrum", json={"hessian_matrix": convex_h})
    assert res_spec.status_code == 200, f"Spectrum failed: {res_spec.text}"
    spec_data = res_spec.json()
    assert spec_data["regime"] == ManifoldRegime.STRICTLY_CONVEX.value
    assert spec_data["min_eigenvalue"] == 2.0
    print("✓ Test 2 Passed: POST /v1/hgph-cgp/analyze-spectrum correctly identified strictly_convex regime.")

    exec_payload = {
        "payload": "Test Query Payload",
        "theta_0": [0.5, -0.2],
        "W": [[0.1, 0.0], [0.0, 0.1]],
        "hessian_matrix": [[2.0, 0.0], [0.0, 2.0]],
        "bias": [0.0, 0.0],
        "live_override": False,
    }
    res_exec = client.post("/v1/hgph-cgp/execute", json=exec_payload)
    assert res_exec.status_code == 200, f"Execution failed: {res_exec.text}"
    
    exec_data = res_exec.json()
    prov = exec_data["provenance"]
    assert prov["equation_mode"] == EquationMode.LINEAR_DIFFERENTIAL_CGP.value
    assert prov["route_taken"] == "fallback"
    assert "aikovenv@gmail.com" in prov["author_emails"]
    assert len(prov["provenance_sha256"]) == 64

    headers = res_exec.headers
    assert headers["X-GPH-IP-Holder"] == IP_OWNER
    assert headers["X-GPH-Provenance-SHA256"] == prov["provenance_sha256"]
    assert headers["X-GPH-Manifold-Regime"] == "strictly_convex"
    print("✓ Test 3 Passed: POST /v1/hgph-cgp/execute returned 200 OK with valid response body & GPH headers.")

    print("\n" + "=" * 60)
    print("All FastAPI verification tests passed successfully!")
    print("=" * 60 + "\n")


if __name__ == "__main__":
    run_fastapi_tests()
