"""API service tests (FastAPI TestClient, local registry + synthetic telemetry only)."""
import json
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(REPO / "services" / "api"))

from fastapi.testclient import TestClient  # noqa: E402
from main import app  # noqa: E402

client = TestClient(app)


def test_root_and_health():
    assert client.get("/").json()["registryVersion"] == "1.0.0"
    health = client.get("/healthz").json()
    assert health["ok"] and health["stages"] == 12 and health["telemetryEvents"] > 400


def test_stage_endpoint():
    stage = client.get("/stages/STAGE-08").json()
    assert stage["title"].startswith("MCP")
    assert client.get("/stages/STAGE-99").status_code == 404


def test_controls_filter():
    mcp = client.get("/controls?category=MCP").json()
    assert len(mcp) == 6 and all(c["category"] == "MCP" for c in mcp)


def test_telemetry_search_is_synthetic():
    res = client.get("/telemetry?event_type=TELEM-009").json()
    assert res["total"] >= 1
    assert "issuer_auth" in json.dumps(res["events"])
    assert "synthetic" in res["disclaimer"].lower()


def test_simulate_endpoint():
    res = client.get("/resilience/simulate?scenario=SIM-001&preset=PRESET-004").json()
    assert 0 <= res["exposureScore"] <= 30
    assert client.get("/resilience/simulate?scenario=NOPE").status_code == 404
