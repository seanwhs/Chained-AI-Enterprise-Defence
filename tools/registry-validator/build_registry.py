#!/usr/bin/env python3
"""Compose the canonical registry from part files and generate the derived graph.

Usage: python3 build_registry.py [--repo ROOT]
Writes: content/registry/enterprise-defense.json
"""
import argparse
import json
import sys
from pathlib import Path

REQUIRED_KEYS = [
    "meta", "objectives", "components", "trustBoundaries", "assets", "stages",
    "threats", "aiThreats", "controls", "telemetryEvents", "telemetryScenarios",
    "detections", "labs", "exercises", "ttxWaves", "ttxInjects", "socInvestigations",
    "resilience", "publications", "references", "glossary", "omissions"
]


def merge_parts(parts_dir: Path) -> dict:
    registry: dict = {}
    for part in sorted(parts_dir.glob("*.json")):
        data = json.loads(part.read_text(encoding="utf-8"))
        for key, value in data.items():
            if key in registry:
                raise SystemExit(f"Duplicate top-level key '{key}' defined in {part.name} and an earlier part")
            registry[key] = value
    return registry


def generate_graph(registry: dict) -> dict:
    """Deterministically derive the Attack Path / Defense Path graph from stages and controls.

    Attack graph: GAN-000 entry node -> one node per stage, chained sequentially.
    Defense graph: GDN-001..012 per-stage control nodes plus boundary and detection nodes.
    Interrupts: each stage's preventive controls interrupt the attack edge entering that stage.
    """
    stages = registry["stages"]
    control_by_id = {c["id"]: c for c in registry["controls"]}
    attack_nodes, attack_edges = [], []
    attack_nodes.append({
        "id": "GAN-000" if False else "GAN-013",  # entry node uses GAN-013 to keep 001..012 for stages
        "label": "External attacker",
        "kind": "entry",
        "description": "Untrusted network position with no enterprise access. The attack path begins here.",
        "stageId": stages[0]["id"],
        "controlIds": [],
    })
    for idx, stage in enumerate(stages, start=1):
        attack_nodes.append({
            "id": f"GAN-{idx:03d}",
            "label": f"Stage {idx}: {stage['title']}",
            "kind": "step",
            "description": stage["summary"],
            "stageId": stage["id"],
            "controlIds": stage["controls"]["preventive"],
        })
    attack_edges.append({
        "source": "GAN-013", "target": "GAN-001",
        "label": "Initial foothold via identity trust weakness",
    })
    for idx in range(1, 12):
        attack_edges.append({
            "source": f"GAN-{idx:03d}", "target": f"GAN-{idx + 1:03d}",
            "label": "Enables next stage using access and knowledge gained",
        })

    defense_nodes, defense_edges = [], []
    boundary_nodes = {
        1: "Federation trust enforced", 2: "Workflow integrity enforced",
        3: "Edge information controls", 4: "Isolation zone enforced",
        5: "Data-zone authentication", 6: "Session protection",
        7: "Secrets governance", 8: "Agent-to-tool boundary",
        9: "Per-workload DB identity", 10: "Warehouse segmentation",
        11: "Integration boundary", 12: "Customer-data boundary",
    }
    for idx, stage in enumerate(stages, start=1):
        all_controls = (
            stage["controls"]["preventive"] + stage["controls"]["detective"]
            + stage["controls"]["responsive"] + stage["controls"]["recovery"]
        )
        defense_nodes.append({
            "id": f"GDN-{idx:03d}",
            "label": boundary_nodes[idx],
            "kind": "control",
            "description": stage["defensiveArchitecture"],
            "stageId": stage["id"],
            "controlIds": sorted(set(all_controls)),
        })
    detection_by_stage = {}
    for det in registry["detections"]:
        for sid in det["stageIds"]:
            detection_by_stage.setdefault(sid, []).append(det["id"])
    for idx, stage in enumerate(stages, start=1):
        det_ids = detection_by_stage.get(stage["id"], [])
        if det_ids:
            defense_nodes.append({
                "id": f"GDN-{idx + 12:03d}",
                "label": f"Detection: {', '.join(d['title'] for d in registry['detections'] if d['id'] in det_ids)}",
                "kind": "detection",
                "description": "Detective coverage wired into the SOC pipeline.",
                "stageId": stage["id"],
                "controlIds": sorted({c for d in registry["detections"] if d["id"] in det_ids for c in d.get("controlIds", [])}),
            })
    recovery = registry["controls"][[i for i, c in enumerate(registry["controls"]) if c["id"] == "CTRL-IR-004"][0]]
    defense_nodes.append({
        "id": "GDN-025",
        "label": "Recovery and validated rotation",
        "kind": "recovery",
        "description": recovery["summary"] + " " + recovery["implementation"],
        "stageId": stages[-1]["id"],
        "controlIds": ["CTRL-IR-003", "CTRL-IR-004"],
    })
    for idx in range(1, 12):
        defense_edges.append({
            "source": f"GDN-{idx:03d}", "target": f"GDN-{idx + 1:03d}",
            "label": "Reduces likelihood of downstream stage success",
        })
    for idx in range(1, 13):
        det_node = idx + 12
        if any(n["id"] == f"GDN-{det_node:03d}" for n in defense_nodes):
            defense_edges.append({
                "source": f"GDN-{idx:03d}", "target": f"GDN-{det_node:03d}",
                "label": "Supported by detection coverage",
            })
            defense_edges.append({
                "source": f"GDN-{det_node:03d}", "target": "GDN-025",
                "label": "Feeds response and recovery",
            })

    interrupts = []
    for edge in attack_edges:
        target_node = next(n for n in attack_nodes if n["id"] == edge["target"])
        for ctrl_id in target_node["controlIds"]:
            ctrl = control_by_id.get(ctrl_id, {})
            interrupts.append({
                "controlId": ctrl_id,
                "attackEdge": f"{edge['source']}->{edge['target']}",
                "note": ctrl.get("name", ctrl_id),
            })
    return {
        "attackNodes": attack_nodes, "attackEdges": attack_edges,
        "defenseNodes": defense_nodes, "defenseEdges": defense_edges,
        "interrupts": interrupts,
    }


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--repo", type=Path, default=Path(__file__).resolve().parents[2])
    args = parser.parse_args()
    repo = args.repo
    parts_dir = repo / "content" / "registry" / "parts"

    registry = merge_parts(parts_dir)
    missing = [k for k in REQUIRED_KEYS if k not in registry]
    if missing:
        raise SystemExit(f"Registry parts missing required sections: {missing}")
    registry["graph"] = generate_graph(registry)

    out = repo / "content" / "registry" / "enterprise-defense.json"
    out.write_text(json.dumps(registry, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    stats = {
        key: (len(registry[key]) if isinstance(registry[key], list) else "object")
        for key in REQUIRED_KEYS + ["graph"]
    }
    print(f"Composed registry -> {out}")
    for key, value in stats.items():
        print(f"  {key}: {value}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
