"""FastAPI service exposing the canonical registry, synthetic telemetry, and the resilience engine.

Read-only, local-first, no external calls. Runs with:
    uvicorn services.api.main:app --port 8088
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

from fastapi import FastAPI, HTTPException, Query
from fastapi.responses import JSONResponse

REPO = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(REPO / "services" / "resilience-engine"))
from engine import ResilienceEngine, load_registry  # noqa: E402

app = FastAPI(title="Chained AI & Enterprise Defense API", version="1.0.0",
              description="Read-only access to the canonical registry and synthetic SOC lab data.")
registry = load_registry(REPO)
engine = ResilienceEngine(registry)

TELEMET_PATH = REPO / "content/telemetry/soc-lab.ndjson"


def telemetry_events() -> list[dict]:
    if not TELEMET_PATH.exists():
        return []
    return [json.loads(line) for line in TELEMET_PATH.read_text(encoding="utf-8").splitlines() if line.strip()]


@app.get("/")
def root() -> dict:
    return {"service": "chained-ai-enterprise-defense-api", "registryVersion": registry["meta"]["version"],
            "endpoints": ["/registry", "/stages/{stage_id}", "/controls", "/detections", "/telemetry",
                          "/resilience/scenarios", "/resilience/simulate", "/healthz"]}


@app.get("/registry")
def get_registry() -> JSONResponse:
    return JSONResponse(content=registry)


@app.get("/stages/{stage_id}")
def get_stage(stage_id: str) -> dict:
    stage = next((s for s in registry["stages"] if s["id"].lower() == stage_id.lower()), None)
    if stage is None:
        raise HTTPException(status_code=404, detail=f"Unknown stage {stage_id}")
    return stage


@app.get("/controls")
def get_controls(category: str | None = None) -> list[dict]:
    controls = registry["controls"]
    if category:
        controls = [c for c in controls if c["category"] == category.upper()]
    return controls


@app.get("/detections")
def get_detections() -> list[dict]:
    return registry["detections"]


@app.get("/telemetry")
def get_telemetry(event_type: str | None = None, q: str | None = Query(default=None, max_length=64),
                  limit: int = Query(default=200, le=1000)) -> dict:
    events = telemetry_events()
    if event_type:
        events = [e for e in events if e.get("event_type") == event_type]
    if q:
        needle = q.lower()
        events = [e for e in events if needle in json.dumps(e).lower()]
    return {"total": len(events), "returned": min(limit, len(events)), "events": events[:limit],
            "disclaimer": "Entirely synthetic lab data."}


@app.get("/resilience/scenarios")
def get_scenarios() -> dict:
    return registry["resilience"]


@app.get("/resilience/simulate")
def simulate(scenario: str = "SIM-001", preset: str = "PRESET-001",
             deploy: str | None = None, fail: str | None = None) -> dict:
    deployed = engine.preset(preset)
    if deploy:
        deployed |= {c for c in deploy.split(",") if c}
    failed = {c for c in (fail or "").split(",") if c}
    try:
        return engine.simulate(scenario, deployed, failed)
    except KeyError as err:
        raise HTTPException(status_code=404, detail=str(err)) from err


@app.get("/healthz")
def healthz() -> dict:
    return {"ok": True, "stages": len(registry["stages"]), "telemetryEvents": len(telemetry_events())}
