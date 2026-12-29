"""Resilience engine — blast-radius and exposure simulation for the case-study enterprise.

EDUCATIONAL MODEL (documented assumptions, also in registry resilience.assumptions):
- Nodes are registry components; edges are trust dependencies (component C dependsOn D
  creates D -> C: compromising D grants reach to C) plus the stage-chain edges
  (components of stage i enable components of stage i+1).
- A stage is DEFENDED iff every preventive control mapped to it is deployed; defended
  stages drop their outgoing stage-chain edges. Partial deployment gives partial
  credit only in the report, never silently in reachability.
- Blast radius = sum of criticality weights (low=1, medium=2, high=4, critical=8) over
  reachable components (entries included). Exposure = 100 * blast_radius / blast_radius
  of the fully-connected baseline. These are EDUCATIONAL INDICATORS from this
  registry's dependency model — not calibrated real-world risk measurements.

CLI examples:
    python3 engine.py --scenario SIM-001 --preset PRESET-001
    python3 engine.py --scenario SIM-001 --preset PRESET-004 --fail CTRL-IAM-002
"""
from __future__ import annotations

import argparse
import json
import sys
from collections import defaultdict, deque
from pathlib import Path

CRITICALITY_WEIGHT = {"low": 1, "medium": 2, "high": 4, "critical": 8}


class ResilienceEngine:
    def __init__(self, registry: dict):
        self.registry = registry
        self.components = {c["id"]: c for c in registry["components"]}
        self._build_edges()

    def _stage_components(self) -> dict[str, set[str]]:
        out: dict[str, set[str]] = defaultdict(set)
        for comp in self.registry["components"]:
            for sid in comp["stageIds"]:
                out[sid].add(comp["id"])
        return out

    def _build_edges(self) -> None:
        edges: list[tuple[str, str, str]] = []
        for comp in self.registry["components"]:
            for dep in comp.get("dependsOn", []):
                edges.append((dep, comp["id"], "dependency"))
        stage_comp = self._stage_components()
        stages = sorted(stage_comp.keys())
        for a, b in zip(stages, stages[1:]):
            for src in stage_comp[a]:
                for dst in stage_comp[b]:
                    edges.append((src, dst, f"stage-chain:{b}"))
        self.edges = edges
        self.adj: dict[str, list[str]] = defaultdict(list)
        for s, t, _ in edges:
            self.adj[s].append(t)

    def preventive_for_stage(self) -> dict[str, set[str]]:
        return {s["id"]: set(s["controls"]["preventive"]) for s in self.registry["stages"]}

    def detective_for_stage(self) -> dict[str, set[str]]:
        return {s["id"]: set(s["controls"]["detective"]) for s in self.registry["stages"]}

    def defended_stages(self, deployed: set[str]) -> tuple[set[str], dict[str, float]]:
        fully, partial = set(), {}
        for sid, prev in self.preventive_for_stage().items():
            if prev and prev <= deployed:
                fully.add(sid)
            elif prev:
                partial[sid] = round(len(prev & deployed) / len(prev), 2)
        return fully, partial

    def reachable(self, entries: set[str], deployed: set[str]) -> set[str]:
        defended, _ = self.defended_stages(deployed)
        stage_comp = self._stage_components()
        node_defended = {n for sid in defended for n in stage_comp.get(sid, set())}
        seen: set[str] = set()
        queue = deque(entries)
        while queue:
            node = queue.popleft()
            if node in seen:
                continue
            seen.add(node)
            if node in node_defended:
                # A fully defended stage does not propagate compromise onward.
                continue
            queue.extend(self.adj.get(node, []))
        return seen

    def blast_radius(self, comp_ids: set[str]) -> int:
        return sum(CRITICALITY_WEIGHT.get(self.components[c]["criticality"], 1) for c in comp_ids if c in self.components)

    def baseline_blast(self) -> int:
        return self.blast_radius(set(self.components))

    def exposure_score(self, comp_ids: set[str]) -> int:
        base = self.baseline_blast()
        return round(100 * self.blast_radius(comp_ids) / base) if base else 0

    def detection_coverage(self, comp_ids: set[str], deployed: set[str]) -> dict:
        stage_comp = self._stage_components()
        det_by_stage = self.detective_for_stage()
        per_stage = {}
        for sid, comps in stage_comp.items():
            if comps & comp_ids:
                det = det_by_stage.get(sid, set())
                per_stage[sid] = round(len(det & deployed) / len(det), 2) if det else None
        covered = [v for v in per_stage.values() if v is not None]
        avg = round(sum(covered) / len(covered), 2) if covered else 0.0
        return {"perAffectedStage": per_stage, "averageCoverage": avg}

    def simulate(self, scenario_id: str, deployed: set[str], failed: set[str] | None = None) -> dict:
        scen = next((s for s in self.registry["resilience"]["scenarios"] if s["id"] == scenario_id), None)
        if scen is None:
            raise KeyError(f"Unknown scenario {scenario_id}")
        failed = failed or set()
        effective = deployed - failed
        entries = set(scen["componentIds"])
        reached = self.reachable(entries, effective)
        return {
            "scenario": scenario_id,
            "name": scen["name"],
            "failureDescription": scen["failureDescription"],
            "deployedControls": sorted(deployed),
            "failedControls": sorted(failed),
            "entryComponents": sorted(entries),
            "reachableComponents": sorted(reached),
            "reachableCount": len(reached),
            "blastRadius": self.blast_radius(reached),
            "exposureScore": self.exposure_score(reached),
            "detection": self.detection_coverage(reached, effective),
            "barriersRemaining": sorted(self.preventive_for_stage_map_diff(effective, reached)),
            "disclaimer": "Educational indicator derived from the registry dependency model; not a calibrated real-world risk measurement.",
        }

    def preventive_for_stage_map_diff(self, deployed: set[str], reached: set[str]) -> set[str]:
        stage_comp = self._stage_components()
        out = set()
        for sid, prev in self.preventive_for_stage().items():
            if stage_comp.get(sid, set()) & reached:
                out |= prev - deployed
        return out

    def preset(self, preset_id: str) -> set[str]:
        p = next((p for p in self.registry["resilience"]["presets"] if p["id"] == preset_id), None)
        if p is None:
            raise KeyError(f"Unknown preset {preset_id}")
        return set(p["controlIds"])


def load_registry(repo: Path) -> dict:
    return json.loads((repo / "content/registry/enterprise-defense.json").read_text(encoding="utf-8"))


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Resilience simulator engine (educational model)")
    parser.add_argument("--repo", type=Path, default=Path(__file__).resolve().parents[2])
    parser.add_argument("--scenario", default="SIM-001")
    parser.add_argument("--preset", default="PRESET-001")
    parser.add_argument("--deploy", nargs="*", default=[], help="additional control IDs")
    parser.add_argument("--fail", nargs="*", default=[], help="control IDs to fail")
    args = parser.parse_args(argv)

    engine = ResilienceEngine(load_registry(args.repo))
    deployed = engine.preset(args.preset) | set(args.deploy)
    result = engine.simulate(args.scenario, deployed, set(args.fail))
    print(json.dumps(result, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
