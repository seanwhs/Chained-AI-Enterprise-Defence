#!/usr/bin/env python3
"""Automated traceability validator.

For each of the twelve case-study stages, verifies presence and correctness of the
required educational and technical mappings, including on-disk publication files,
portal registry sync, graph nodes, telemetry, detections, TTX coverage (or a
documented omission), and resilience simulator coverage.

Writes:
  reports/traceability-report.json
  reports/traceability-report.md
  reports/content-quality-report.md

Exit 0 = no critical errors; exit 1 = critical errors (release must fail).
"""
import argparse
import json
import re
import sys
from pathlib import Path

PLACEHOLDER_PATTERNS = [
    (r"TODO(?!-)", "TODO marker"),
    (r"FIXME", "FIXME marker"),
    (r"\bTBD\b", "TBD marker"),
    (r"lorem ipsum", "lorem ipsum text"),
    (r"\[insert[^\]]*\]", "insert-placeholder bracket"),
    (r"\bXXX\b", "XXX marker"),
]
WHITELIST_EXACT = "<conceptual_placeholder>"
# Wildcard identifier notation (CTRL-xxx-xxx) and deliberate in-narrative markers are
# educational content, not unfinished placeholders. Strip them before scanning.
WHITELIST_PATTERNS = [
    r"\b(?:CTRL|DETECT|TELEM|SIM|TTX|TSCEN|LAB|SOCINV|THREAT|THREATAI)-xxx(?:-xxx)?\b",
    r"\b(?:STAGE|GAN|GDN)-xx\b",
    r"\bTB-xx\b",
    r"TODO: remove\b",
    r"under a TODO\.?",
]


def load_json(path: Path):
    return json.loads(path.read_text(encoding="utf-8"))


def validate_stages(registry: dict, repo: Path, portal_routes: set | None) -> tuple[list, list]:
    errors, warnings = [], []
    omissions = {(o["kind"], o["targetId"]): o for o in registry.get("omissions", [])}
    graph_attack = {n["id"] for n in registry["graph"]["attackNodes"]}
    graph_defense = {n["id"] for n in registry["graph"]["defenseNodes"]}
    all_threat_stage_refs = set()
    for t in registry["threats"] + registry["aiThreats"]:
        all_threat_stage_refs.update(t["stageIds"])

    for stage in registry["stages"]:
        sid = stage["id"]
        m = stage["mappings"]

        def need(cond, msg):
            if not cond:
                errors.append(f"{sid}: {msg}")

        need(stage.get("summary"), "missing stage description (summary)")
        need(len(stage.get("assetIds", [])) > 0, "no assets mapped")
        need(len(stage.get("trustBoundaryIds", [])) > 0, "no trust boundaries mapped")
        need(bool(stage.get("failureCategory")), "missing failure category")
        impact = stage.get("impact", {})
        need(bool(impact.get("business")) and bool(impact.get("technical")), "missing business or technical impact")
        need(len(stage.get("threatIds", [])) > 0, "no threat scenarios mapped")
        need(len(stage.get("rootCauses", [])) > 0, "no root-cause analysis")
        need(bool(stage.get("defensiveArchitecture")), "missing defensive architecture recommendation")
        controls = stage.get("controls", {})
        need(len(controls.get("preventive", [])) > 0, "no preventive controls")
        need(len(controls.get("detective", [])) > 0, "no detective controls")
        need(len(controls.get("responsive", [])) > 0, "no response measures")
        need(len(controls.get("recovery", [])) > 0, "no recovery measures")
        need(len(stage.get("aiThreatIds", [])) > 0, "no AI-specific considerations mapped")
        need(len(stage.get("frameworkMappings", [])) > 0, "no framework mappings")
        need(len(stage.get("verification", [])) >= 2, "fewer than two verification criteria")

        # Publication file checks
        chapter = next((c for c in registry["publications"]["book"]["chapters"] if c["id"] == m["chapterId"]), None)
        need(chapter is not None, f"chapter mapping '{m['chapterId']}' not found in registry")
        if chapter:
            path = repo / chapter["file"]
            need(path.exists(), f"main book chapter file missing on disk: {chapter['file']}")
        if not m["workbookLabIds"]:
            need(("stage-lab", sid) in omissions, "no workbook lab and no documented omission")
        for lab_id in m["workbookLabIds"]:
            lab = next((l for l in registry["labs"] if l["id"] == lab_id), None)
            if lab is None:
                errors.append(f"{sid}: lab mapping '{lab_id}' not found in registry")
            else:
                need((repo / lab["file"]).exists(), f"workbook lab file missing on disk: {lab['file']}")
        tut = next((t for t in registry["publications"]["tutorials"] if t["id"] == m["tutorialId"]), None)
        need(tut is not None, f"tutorial mapping '{m['tutorialId']}' not found in registry")
        if tut:
            need((repo / tut["file"]).exists(), f"tutorial file missing on disk: {tut['file']}")

        # Portal
        if portal_routes is None:
            errors.append(f"{sid}: portal route manifest not available (apps/web-portal/src/data/routes.json missing)")
        else:
            base = m["portalRoute"].split("#")[0]
            need(base in portal_routes, f"portal route '{base}' not registered in portal")

        # Graphs
        need(m["graphAttackNodeId"] in graph_attack, f"attack-path graph node '{m['graphAttackNodeId']}' not found")
        need(m["graphDefenseNodeId"] in graph_defense, f"defense-path graph node '{m['graphDefenseNodeId']}' not found")

        # Telemetry + detection
        need(len(m["telemetryScenarioIds"]) > 0, "no synthetic telemetry scenario mapped")
        for tscen in m["telemetryScenarioIds"]:
            need(any(s["id"] == tscen for s in registry["telemetryScenarios"]), f"telemetry scenario '{tscen}' not found")
        need(len(m["detectionIds"]) > 0, "no detection hypothesis mapped (stage lacks detection coverage)")
        for det in m["detectionIds"]:
            need(any(d["id"] == det for d in registry["detections"]), f"detection '{det}' not found")

        # TTX (or documented omission)
        if not m["ttxWaveIds"]:
            need(("stage-ttx", sid) in omissions, "no TTX wave and no documented omission")
        for wave_id in m["ttxWaveIds"]:
            need(any(w["id"] == wave_id for w in registry["ttxWaves"]), f"TTX wave '{wave_id}' not found")

        # Simulator
        need(len(m["simulatorScenarioIds"]) > 0, "no resilience simulator scenario mapped")

        # Controls referenced must exist and cover remediation
        all_stage_controls = set().union(*[set(v) for v in controls.values()])
        for c in all_stage_controls:
            need(any(x["id"] == c for x in registry["controls"]), f"control '{c}' not found in registry")

    # Unused educational content (warning-level)
    mapped_labs = set()
    for stage in registry["stages"]:
        mapped_labs.update(stage["mappings"]["workbookLabIds"])
    for lab in registry["labs"]:
        if lab["id"] not in mapped_labs and lab["stageIds"]:
            warnings.append(f"Lab '{lab['id']}' ({lab['title']}) is not mapped from any stage though it targets stages {lab['stageIds']}")
        elif lab["id"] not in mapped_labs:
            warnings.append(f"Lab '{lab['id']}' ({lab['title']}) is cross-cutting and mapped to no single stage (intentional for AI/RAG coverage)")

    # Stages not referenced by any threat (consistency warning)
    for stage in registry["stages"]:
        if stage["id"] not in all_threat_stage_refs:
            warnings.append(f"{stage['id']} is not referenced by any threat record")

    return errors, warnings


def content_quality(registry: dict, repo: Path) -> dict:
    """Scan authored publication content for placeholders and structural basics."""
    quality = {"filesScanned": 0, "findings": [], "placeholderCounts": {}, "totalWords": 0}
    targets = []
    for c in registry["publications"]["book"]["chapters"]:
        targets.append(repo / c["file"])
    for l in registry["labs"]:
        targets.append(repo / l["file"])
    for t in registry["publications"]["tutorials"]:
        targets.append(repo / t["file"])

    counts = {label: 0 for _, label in PLACEHOLDER_PATTERNS}
    words = 0
    scanned = 0
    for path in targets:
        if not path.exists():
            continue
        scanned += 1
        text = path.read_text(encoding="utf-8", errors="replace")
        words += len(re.findall(r"\b\w+\b", text))
        clean = text.replace(WHITELIST_EXACT, "")
        for pattern in WHITELIST_PATTERNS:
            clean = re.sub(pattern, "", clean, flags=re.IGNORECASE)
        for pattern, label in PLACEHOLDER_PATTERNS:
            for match in re.finditer(pattern, clean, flags=re.IGNORECASE):
                counts[label] += 1
                quality["findings"].append(f"{path.relative_to(repo)}:{text[:match.start()].count(chr(10)) + 1}: {label}: {match.group(0)[:40]}")
    quality["filesScanned"] = scanned
    quality["placeholderCounts"] = {k: v for k, v in counts.items() if v}
    quality["totalWords"] = words
    return quality


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--repo", type=Path, default=Path(__file__).resolve().parents[2])
    args = parser.parse_args()
    repo = args.repo

    registry = load_json(repo / "content/registry/enterprise-defense.json")
    routes_path = repo / "apps/web-portal/src/data/routes.json"
    portal_routes = None
    if routes_path.exists():
        raw = load_json(routes_path)
        portal_routes = {r[0] if isinstance(r, (list, tuple)) else r for r in raw}

    errors, warnings = validate_stages(registry, repo, portal_routes)
    quality = content_quality(registry, repo)

    stage_rows = []
    for stage in registry["stages"]:
        m = stage["mappings"]
        stage_errors = [e for e in errors if e.startswith(stage["id"] + ":")]
        stage_rows.append({
            "id": stage["id"], "title": stage["title"],
            "chapter": m["chapterId"], "labs": m["workbookLabIds"], "tutorial": m["tutorialId"],
            "detections": m["detectionIds"], "telemetry": m["telemetryScenarioIds"],
            "ttx": m["ttxWaveIds"] or ["omitted (documented)"], "simulator": m["simulatorScenarioIds"],
            "errors": stage_errors,
        })

    ok = not errors
    report = {
        "ok": ok,
        "summary": {
            "stagesValidated": len(registry["stages"]),
            "criticalErrors": len(errors),
            "warnings": len(warnings),
            "contentFilesScanned": quality["filesScanned"],
            "placeholderFindings": sum(quality["placeholderCounts"].values()),
        },
        "errors": errors,
        "warnings": warnings,
        "stages": stage_rows,
        "contentQuality": quality,
    }
    (repo / "reports").mkdir(exist_ok=True)
    (repo / "reports/traceability-report.json").write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")

    md = ["# Traceability Report", "",
          f"**Result:** {'PASS — no critical traceability errors' if ok else 'FAIL — critical errors present'}",
          f"**Stages validated:** {len(registry['stages'])}  ",
          f"**Critical errors:** {len(errors)}  ",
          f"**Warnings:** {len(warnings)}", ""]
    if errors:
        md += ["## Critical errors", ""] + [f"- {e}" for e in errors] + [""]
    if warnings:
        md += ["## Warnings", ""] + [f"- {w}" for w in warnings] + [""]
    md += ["## Per-stage coverage", "", "| Stage | Chapter | Labs | Tutorial | Detections | Telemetry | TTX | Simulator | Errors |",
           "|---|---|---|---|---|---|---|---|---|"]
    for r in stage_rows:
        md.append(f"| {r['id']} | {r['chapter']} | {', '.join(r['labs']) or '—'} | {r['tutorial']} | "
                  f"{', '.join(r['detections'])} | {', '.join(r['telemetry'])} | {', '.join(r['ttx'])} | "
                  f"{', '.join(r['simulator'])} | {len(r['errors'])} |")
    md += ["", "## Intentional omissions", ""]
    for o in registry.get("omissions", []):
        md.append(f"- **{o['targetId']}** ({o['kind']}): {o['reason']} Compensating coverage: {o['compensatingCoverage']}")
    (repo / "reports/traceability-report.md").write_text("\n".join(md) + "\n", encoding="utf-8")

    cq = quality
    cmd = ["# Content Quality Report", "",
           f"- Content files scanned: {cq['filesScanned']}",
           f"- Total word count across scanned content: {cq['totalWords']:,}",
           f"- Placeholder findings: {sum(cq['placeholderCounts'].values())}",
           f"- Placeholder breakdown: {cq['placeholderCounts'] or 'none'}", ""]
    if cq["findings"]:
        cmd += ["## Findings", ""] + [f"- `{f}`" for f in cq["findings"][:200]]
    (repo / "reports/content-quality-report.md").write_text("\n".join(cmd) + "\n", encoding="utf-8")

    print(f"Traceability validation: {'PASS' if ok else 'FAIL'} — {len(errors)} critical errors, {len(warnings)} warnings")
    print(f"Content quality: {cq['filesScanned']} files, {cq['totalWords']:,} words, {sum(cq['placeholderCounts'].values())} placeholder findings")
    for e in errors[:40]:
        print(f"  ERROR: {e}")
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
