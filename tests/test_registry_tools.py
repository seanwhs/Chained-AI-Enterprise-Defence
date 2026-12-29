"""Registry and traceability tooling tests."""
import json
import subprocess
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[1]


def test_registry_validates_clean():
    res = subprocess.run([sys.executable, "-I", "tools/registry-validator/validate_registry.py", "--repo", str(REPO)],
                         capture_output=True, text=True)
    assert res.returncode == 0, res.stdout + res.stderr
    report = json.loads((REPO / "reports/registry-validation-report.json").read_text())
    assert report["ok"] and report["counts"]["stages"] == 12 and report["counts"]["controls"] == 57


def test_registry_graph_covers_all_stages():
    registry = json.loads((REPO / "content/registry/enterprise-defense.json").read_text())
    attack_ids = {n["id"] for n in registry["graph"]["attackNodes"]}
    defense_ids = {n["id"] for n in registry["graph"]["defenseNodes"]}
    for stage in registry["stages"]:
        assert stage["mappings"]["graphAttackNodeId"] in attack_ids
        assert stage["mappings"]["graphDefenseNodeId"] in defense_ids
    assert len(registry["graph"]["interrupts"]) >= 40


def test_stage_omissions_documented():
    registry = json.loads((REPO / "content/registry/enterprise-defense.json").read_text())
    for stage in registry["stages"]:
        if not stage["mappings"]["ttxWaveIds"]:
            assert any(o["targetId"] == stage["id"] and o["kind"] == "stage-ttx" for o in registry["omissions"]), stage["id"]


def test_telemetry_dataset_exists_and_matches_registry_events():
    registry = json.loads((REPO / "content/registry/enterprise-defense.json").read_text())
    expected_types = {e["id"] for e in registry["telemetryEvents"]}
    ndjson = REPO / "content/telemetry/soc-lab.ndjson"
    assert ndjson.exists()
    seen = set()
    for line in ndjson.read_text(encoding="utf-8").splitlines():
        if line.strip():
            seen.add(json.loads(line)["event_type"])
    assert seen == expected_types
