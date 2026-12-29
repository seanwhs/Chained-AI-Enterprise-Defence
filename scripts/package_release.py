#!/usr/bin/env python3
"""Package the release: checksums, SBOM, manifest.

Usage: python3 scripts/package_release.py [--repo ROOT]
"""
import argparse
import hashlib
import json
import subprocess
from datetime import datetime, timezone
from pathlib import Path


def sha256(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as fh:
        for chunk in iter(lambda: fh.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--repo", type=Path, default=Path(__file__).resolve().parents[1])
    args = parser.parse_args()
    repo = args.repo
    release = repo / "release"
    release.mkdir(exist_ok=True)

    artifacts = [
        "books/main-book.docx", "books/main-book.pdf",
        "books/companion-workbook.docx", "books/companion-workbook.pdf",
        "tutorials/chained-ai-enterprise-defense-tutorial-series.pdf",
        "training/workshop-slides.pptx", "training/workshop-slides.pdf",
        "training/trainer-guide.docx", "training/trainer-guide.pdf",
        "training/student-guide.docx", "training/student-guide.pdf",
        "training/lab-instructions.docx", "training/lab-instructions.pdf",
        "ttx/ttx-playbook.docx", "ttx/ttx-playbook.pdf",
        "content/threat-models/ai-threat-model.docx",
        "content/registry/enterprise-defense.json",
        "content/telemetry/soc-lab.ndjson",
        "reports/registry-validation-report.json",
        "reports/traceability-report.json",
        "reports/traceability-report.md",
        "reports/publication-qa-report.md",
    ]
    artifacts += [str(p.relative_to(repo)) for p in sorted((repo / "tutorials/pdf").glob("part-*.pdf"))]

    lines = []
    entries = []
    for rel in artifacts:
        p = repo / rel
        if not p.exists():
            print(f"  [missing] {rel}")
            continue
        lines.append(f"{sha256(p)}  {rel}")
        entries.append({"path": rel, "sha256": sha256(p), "bytes": p.stat().st_size})

    (release / "SHA256SUMS").write_text("\n".join(lines) + "\n", encoding="utf-8")

    # SBOM (SPDX 2.3, JSON) — python + node package inventories
    def pip_freeze() -> list[str]:
        try:
            out = subprocess.run(["python3", "-m", "pip", "list", "--format=freeze"], capture_output=True, text=True, check=True).stdout
            return [line for line in out.splitlines() if line.strip()]
        except Exception:
            return []

    def npm_deps() -> list[str]:
        lock = repo / "package-lock.json"
        if lock.exists():
            data = json.loads(lock.read_text(encoding="utf-8"))
            return sorted({name.split("node_modules/")[-1] for name in data.get("packages", {}) if "node_modules/" in name})
        return []

    packages = [
        {"SPDXID": f"SPDXRef-Python-{i}", "name": spec.split("==")[0], "versionInfo": spec.split("==")[1] if "==" in spec else "NOASSERTION", "downloadLocation": f"https://pypi.org/project/{spec.split('==')[0]}/", "licenseConcluded": "NOASSERTION"}
        for i, spec in enumerate(pip_freeze())
    ] + [
        {"SPDXID": f"SPDXRef-NPM-{name.replace('@', 'at-').replace('/', '-')}", "name": name, "versionInfo": "NOASSERTION", "downloadLocation": f"https://www.npmjs.com/package/{name}", "licenseConcluded": "NOASSERTION"}
        for name in npm_deps()
    ]
    sbom = {
        "spdxVersion": "SPDX-2.3", "dataLicense": "CC0-1.0", "SPDXID": "SPDXRef-DOCUMENT",
        "name": "chained-ai-enterprise-defense-sbom",
        "documentDescribes": ["SPDXRef-Project"],
        "creationInfo": {"created": datetime.now(timezone.utc).isoformat(), "creators": ["Tool: scripts/package_release.py"]},
        "packages": [{"SPDXID": "SPDXRef-Project", "name": "chained-ai-enterprise-defense", "versionInfo": "1.0.0",
                      "downloadLocation": "NOASSERTION", "licenseConcluded": "MIT AND CC-BY-SA-4.0",
                      "copyrightText": "NOASSERTION", "relationship": [{"spdxElementId": "SPDXRef-DOCUMENT", "relatedSpdxElement": "SPDXRef-Project", "relationshipType": "DESCRIBES"}]}] + packages,
    }
    (release / "sbom.json").write_text(json.dumps(sbom, indent=2), encoding="utf-8")

    registry_report = {}
    rp = repo / "reports/registry-validation-report.json"
    if rp.exists():
        registry_report = json.loads(rp.read_text(encoding="utf-8"))
    manifest = {
        "name": "chained-ai-enterprise-defense",
        "version": "1.0.0",
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "registryVersion": registry_report.get("registryVersion"),
        "registryChecksumSha256": registry_report.get("contentChecksumSha256"),
        "artifacts": entries,
        "sbom": "release/sbom.json",
        "checksums": "release/SHA256SUMS",
        "verification": "release/verification-report.md",
        "reproducibleInstructions": "docs/RELEASE.md",
    }
    (release / "release-manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    print(f"Packaged {len(entries)} artifacts -> {release}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
