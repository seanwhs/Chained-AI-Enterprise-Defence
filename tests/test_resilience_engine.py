"""Tests for the resilience engine (educational blast-radius model)."""
import json
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(REPO / "services" / "resilience-engine"))

import pytest
from engine import ResilienceEngine, load_registry


@pytest.fixture(scope="module")
def engine():
    return ResilienceEngine(load_registry(REPO))


def test_registry_has_expected_scenarios(engine):
    ids = {s["id"] for s in engine.registry["resilience"]["scenarios"]}
    assert ids == {f"SIM-{i:03d}" for i in range(1, 10)}


def test_baseline_full_exposure(engine):
    result = engine.simulate("SIM-001", deployed=set())
    assert result["exposureScore"] == 100
    assert result["reachableCount"] == len(engine.components)


def test_zero_trust_preset_contains_stage_one(engine):
    result = engine.simulate("SIM-001", deployed=engine.preset("PRESET-004"))
    assert result["exposureScore"] <= 30
    assert "COMP-017" not in result["reachableComponents"]


def test_failing_control_raises_exposure(engine):
    deployed = engine.preset("PRESET-004")
    intact = engine.simulate("SIM-001", deployed=deployed)
    failed = engine.simulate("SIM-001", deployed=deployed, failed={"CTRL-IAM-002"})
    assert failed["exposureScore"] > intact["exposureScore"]


def test_sandbox_defense_needs_full_stage_coverage(engine):
    partial = engine.simulate("SIM-003", deployed=engine.preset("PRESET-003"))
    full = engine.simulate("SIM-003", deployed=engine.preset("PRESET-004"))
    assert full["exposureScore"] < partial["exposureScore"]
    assert "COMP-017" not in full["reachableComponents"]


def test_all_scenarios_simulate(engine):
    for preset in ("PRESET-001", "PRESET-004"):
        for scen in engine.registry["resilience"]["scenarios"]:
            result = engine.simulate(scen["id"], deployed=engine.preset(preset))
            assert 0 <= result["exposureScore"] <= 100


def test_determinism(engine):
    a = engine.simulate("SIM-005", deployed=engine.preset("PRESET-003"), failed={"CTRL-DATA-001"})
    b = engine.simulate("SIM-005", deployed=engine.preset("PRESET-003"), failed={"CTRL-DATA-001"})
    assert json.dumps(a, sort_keys=True) == json.dumps(b, sort_keys=True)


def test_reset_is_baseline(engine):
    fresh = engine.simulate("SIM-001", deployed=set())
    assert fresh["exposureScore"] == 100 and fresh["blastRadius"] == engine.baseline_blast()


def test_detection_coverage_reported(engine):
    result = engine.simulate("SIM-001", deployed=engine.preset("PRESET-004"))
    assert result["detection"]["averageCoverage"] >= 0.99
