#!/usr/bin/env python3
"""Sync canonical sources into the portal's data directory.

The portal never hand-maintains stages, controls, chapters, labs, tutorials, or telemetry —
this script derives everything from the registry and the authored publications.

Usage: python3 scripts/sync_portal_data.py [--repo ROOT]
Outputs (apps/web-portal/src/data/):
  registry.json, routes.json, telemetry.json, soc-solutions.json,
  book/ch-NN.json, workbook/lab-NN.json, tutorials/part-NN.json
"""
import argparse
import json
import re
import sys
from pathlib import Path

ROUTES = [
    ("/", "Home"), ("/roadmap", "Roadmap"), ("/book", "Book reader"), ("/workbook", "Workbook"),
    ("/tutorials", "Tutorials"), ("/case-study", "Case study"), ("/visualizer", "Attack/Defense visualizer"),
    ("/threat-model", "AI threat model"), ("/tools", "Defensive tools"), ("/soc", "SOC lab"),
    ("/simulator", "Resilience simulator"), ("/ttx", "Tabletop exercise"), ("/exercises", "Exercises"),
    ("/start", "Start here"), ("/game", "Break the Chain game"), ("/library", "Local library"), ("/mastery", "Mastery tracker"),
    ("/references", "References & glossary"), ("/downloads", "Download centre"), ("/about", "About"),
]


def read_text(path: Path) -> str:
    return path.read_text(encoding="utf-8")


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--repo", type=Path, default=Path(__file__).resolve().parents[1])
    args = parser.parse_args()
    repo = args.repo
    data = repo / "apps/web-portal/src/data"
    data.mkdir(parents=True, exist_ok=True)

    registry = json.loads(read_text(repo / "content/registry/enterprise-defense.json"))

    # 1. Registry itself
    (data / "registry.json").write_text(json.dumps(registry, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")

    # 2. Routes manifest (consumed by the traceability validator)
    (data / "routes.json").write_text(json.dumps(ROUTES, indent=2), encoding="utf-8")

    # 3. Book chapters
    book_dir = data / "book"
    book_dir.mkdir(parents=True, exist_ok=True)
    for ch in registry["publications"]["book"]["chapters"]:
        src = repo / ch["file"]
        if not src.exists():
            print(f"  [pending] chapter file not built yet: {ch['file']}")
            continue
        num = f"{ch['number']:02d}"
        payload = {"id": ch["id"], "title": ch["title"], "md": read_text(src), "meta": {"stageIds": ch["stageIds"], "number": ch["number"]}}
        (book_dir / f"ch-{num}.json").write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")

    # 4. Workbook labs
    lab_dir = data / "workbook"
    lab_dir.mkdir(parents=True, exist_ok=True)
    for lab in registry["labs"]:
        src = repo / lab["file"]
        if not src.exists():
            print(f"  [pending] lab file not built yet: {lab['file']}")
            continue
        num = f"{lab['number']:02d}"
        payload = {"id": lab["id"], "title": lab["title"], "md": read_text(src), "meta": {"stageIds": lab["stageIds"], "difficulty": lab.get("difficulty")}}
        (lab_dir / f"lab-{num}.json").write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")

    # 5. Tutorials
    tut_dir = data / "tutorials"
    tut_dir.mkdir(parents=True, exist_ok=True)
    for tut in registry["publications"]["tutorials"]:
        src = repo / tut["file"]
        if not src.exists():
            print(f"  [pending] tutorial file not built yet: {tut['file']}")
            continue
        num = f"{tut['number']:02d}"
        payload = {"id": tut["id"], "title": tut["title"], "md": read_text(src), "meta": {"stageIds": tut["stageIds"], "number": tut["number"]}}
        (tut_dir / f"part-{num}.json").write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")

    # 6. Telemetry sample
    ndjson = repo / "content/telemetry/soc-lab.ndjson"
    if ndjson.exists():
        events = [json.loads(line) for line in ndjson.read_text(encoding="utf-8").splitlines() if line.strip()]
        (data / "telemetry.json").write_text(json.dumps(events, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    else:
        print("  [pending] telemetry dataset not generated yet")

    # 7. SOC instructor solutions
    sol = repo / "content/labs/soc-solutions.md"
    if sol.exists():
        (data / "soc-solutions.json").write_text(json.dumps({"md": read_text(sol)}, ensure_ascii=False), encoding="utf-8")
    else:
        print("  [pending] soc-solutions.md not authored yet")

    print(f"Synced portal data -> {data}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
