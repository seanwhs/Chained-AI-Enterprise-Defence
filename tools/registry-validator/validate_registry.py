#!/usr/bin/env python3
"""Validate the composed canonical registry.

Checks: JSON Schema conformance, duplicate identifiers, referential integrity,
orphan detection, version compatibility. Writes reports/registry-validation-report.json.

Exit code 0 = pass; 1 = critical errors found.
"""
import argparse
import hashlib
import json
import sys
from collections import Counter
from pathlib import Path

import jsonschema


def load(repo: Path):
    registry = json.loads((repo / "content/registry/enterprise-defense.json").read_text(encoding="utf-8"))
    schema = json.loads((repo / "content/schemas/registry.schema.json").read_text(encoding="utf-8"))
    return registry, schema


def collect_ids(registry: dict) -> dict:
    keys = ["objectives", "components", "trustBoundaries", "assets", "stages", "threats",
            "aiThreats", "controls", "telemetryEvents", "telemetryScenarios", "detections",
            "labs", "exercises", "ttxWaves", "ttxInjects", "socInvestigations", "references"]
    ids = {}
    for key in keys:
        for item in registry.get(key, []):
            ids.setdefault(item["id"], []).append(key)
    for node in registry.get("graph", {}).get("attackNodes", []) + registry.get("graph", {}).get("defenseNodes", []):
        ids.setdefault(node["id"], []).append("graph.nodes")
    for scenario in registry.get("resilience", {}).get("scenarios", []):
        ids.setdefault(scenario["id"], []).append("resilience.scenarios")
    for preset in registry.get("resilience", {}).get("presets", []):
        ids.setdefault(preset["id"], []).append("resilience.presets")
    for chapter in registry["publications"]["book"]["chapters"]:
        ids.setdefault(chapter["id"], []).append("publications.book.chapters")
    for tut in registry["publications"]["tutorials"]:
        ids.setdefault(tut["id"], []).append("publications.tutorials")
    for om in registry.get("omissions", []):
        ids.setdefault(om["id"], []).append("omissions")
    return ids


def check_referential_integrity(registry: dict) -> list:
    errors = []
    id_set = set(collect_ids(registry).keys())

    def ref(value: str, context: str):
        if value not in id_set:
            errors.append(f"Dangling reference '{value}' in {context}")

    stage_ids = {s["id"] for s in registry["stages"]}
    control_ids = {c["id"] for c in registry["controls"]}

    for stage in registry["stages"]:
        ctx = f"stage {stage['id']}"
        for key, fmt in [("assetIds", None), ("trustBoundaryIds", None), ("threatIds", None), ("aiThreatIds", None)]:
            for v in stage.get(key, []):
                ref(v, f"{ctx}.{key}")
        for group, vals in stage["controls"].items():
            for v in vals:
                ref(v, f"{ctx}.controls.{group}")
        m = stage["mappings"]
        ref(m["chapterId"], f"{ctx}.mappings.chapterId")
        for v in m["workbookLabIds"]:
            ref(v, f"{ctx}.mappings.workbookLabIds")
        ref(m["tutorialId"], f"{ctx}.mappings.tutorialId")
        ref(m["graphAttackNodeId"], f"{ctx}.mappings.graphAttackNodeId")
        ref(m["graphDefenseNodeId"], f"{ctx}.mappings.graphDefenseNodeId")
        for v in m["telemetryScenarioIds"] + m["detectionIds"] + m["ttxWaveIds"] + m["simulatorScenarioIds"]:
            ref(v, f"{ctx}.mappings")
        for v in m.get("exerciseIds", []) + m.get("socInvestigationIds", []):
            ref(v, f"{ctx}.mappings")
    for threat in registry["threats"]:
        for v in threat["stageIds"]:
            if v not in stage_ids:
                errors.append(f"Dangling stage ref '{v}' in threat {threat['id']}")
        for v in threat.get("controlIds", []):
            if v not in control_ids:
                errors.append(f"Dangling control ref '{v}' in threat {threat['id']}")
    for at in registry["aiThreats"]:
        for v in at["stageIds"]:
            if v not in stage_ids:
                errors.append(f"Dangling stage ref '{v}' in aiThreat {at['id']}")
        for v in at.get("controlIds", []):
            if v not in control_ids:
                errors.append(f"Dangling control ref '{v}' in aiThreat {at['id']}")
    for ctrl in registry["controls"]:
        for v in ctrl["stageIds"]:
            if v not in stage_ids:
                errors.append(f"Dangling stage ref '{v}' in control {ctrl['id']}")
    for lab in registry["labs"]:
        for v in lab["stageIds"]:
            if v not in stage_ids:
                errors.append(f"Dangling stage ref '{v}' in lab {lab['id']}")
    for wave in registry["ttxWaves"]:
        for v in wave["injectIds"]:
            ref(v, f"ttxWave {wave['id']}")
        for v in wave["stageIds"]:
            if v not in stage_ids:
                errors.append(f"Dangling stage ref '{v}' in ttxWave {wave['id']}")
    for inj in registry["ttxInjects"]:
        ref(inj["waveId"], f"ttxInject {inj['id']}")
    for inv in registry["socInvestigations"]:
        for v in inv["telemetryScenarioIds"] + inv["detectionIds"] + inv["stageIds"]:
            ref(v, f"socInvestigation {inv['id']}")
    for comp in registry["components"]:
        for v in comp.get("dependsOn", []):
            ref(v, f"component {comp['id']}")
    return errors


def check_orphans(registry: dict) -> list:
    """Controls not referenced by any stage, threat, aiThreat, or graph node are orphaned (warning-level)."""
    referenced = set()
    for stage in registry["stages"]:
        for group in stage["controls"].values():
            referenced.update(group)
    for t in registry["threats"]:
        referenced.update(t.get("controlIds", []))
    for t in registry["aiThreats"]:
        referenced.update(t.get("controlIds", []))
    for d in registry["detections"]:
        referenced.update(d.get("controlIds", []))
    for n in registry["graph"]["defenseNodes"]:
        referenced.update(n.get("controlIds", []))
    for p in registry["resilience"]["presets"]:
        referenced.update(p.get("controlIds", []))
    orphans = [c["id"] for c in registry["controls"] if c["id"] not in referenced]
    return orphans


def check_version(registry: dict) -> list:
    errors = []
    meta = registry["meta"]
    supported = meta.get("compatibility", [meta["schemaVersion"]])
    if meta["schemaVersion"] not in supported:
        errors.append(f"Registry schemaVersion {meta['schemaVersion']} not in supported compatibility list")
    return errors


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--repo", type=Path, default=Path(__file__).resolve().parents[2])
    args = parser.parse_args()
    repo = args.repo

    registry, schema = load(repo)
    errors: list = []
    warnings: list = []

    validator = jsonschema.Draft202012Validator(schema)
    for err in sorted(validator.iter_errors(registry), key=lambda e: list(e.absolute_path)):
        errors.append(f"Schema violation at {'/'.join(map(str, err.absolute_path)) or '<root>'}: {err.message}")

    dup_counts = {k: v for k, v in collect_ids(registry).items() if len(v) > 1}
    for dup_id, places in dup_counts.items():
        errors.append(f"Duplicate identifier '{dup_id}' defined in: {', '.join(places)}")

    errors.extend(check_referential_integrity(registry))
    errors.extend(check_version(registry))
    warnings.extend(f"Orphaned control '{oid}' (not referenced by any stage, threat, or graph node)" for oid in check_orphans(registry))

    all_ids = [k for k, v in collect_ids(registry).items() if len(v) == 1]
    body = json.dumps(registry, sort_keys=True, ensure_ascii=False)
    checksum = hashlib.sha256(body.encode("utf-8")).hexdigest()

    passed = not errors
    report = {
        "ok": passed,
        "registryVersion": registry["meta"]["version"],
        "schemaVersion": registry["meta"]["schemaVersion"],
        "schemaFile": "content/schemas/registry.schema.json",
        "contentChecksumSha256": checksum,
        "counts": {
            "stages": len(registry["stages"]), "controls": len(registry["controls"]),
            "threats": len(registry["threats"]), "aiThreats": len(registry["aiThreats"]),
            "detections": len(registry["detections"]), "telemetryEvents": len(registry["telemetryEvents"]),
            "telemetryScenarios": len(registry["telemetryScenarios"]), "labs": len(registry["labs"]),
            "exercises": len(registry["exercises"]), "ttxWaves": len(registry["ttxWaves"]),
            "ttxInjects": len(registry["ttxInjects"]), "socInvestigations": len(registry["socInvestigations"]),
            "resilienceScenarios": len(registry["resilience"]["scenarios"]),
            "references": len(registry["references"]), "glossary": len(registry["glossary"]),
            "graphNodes": len(registry["graph"]["attackNodes"]) + len(registry["graph"]["defenseNodes"]),
            "totalIdentifiers": len(all_ids) + len(dup_counts),
        },
        "criticalErrors": errors,
        "warnings": warnings,
    }
    out = repo / "reports" / "registry-validation-report.json"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")

    print(f"Registry validation: {'PASS' if passed else 'FAIL'} — {len(errors)} critical errors, {len(warnings)} warnings")
    for e in errors[:50]:
        print(f"  ERROR: {e}")
    for w in warnings[:50]:
        print(f"  WARN:  {w}")
    return 0 if passed else 1


if __name__ == "__main__":
    sys.exit(main())
