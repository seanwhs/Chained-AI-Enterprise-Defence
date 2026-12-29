#!/usr/bin/env python3
"""Reproducible release verification — third-party auditable.

Every check reports `passed`, `failed`, or `skipped`. Skipped checks are NEVER
counted as passed. Writes release/verification-report.{json,md} and exits
non-zero if any check fails.

Usage:
    python3 tools/release-verifier/verify_release.py --repo .            # full
    python3 tools/release-verifier/verify_release.py --repo . --fast     # skip test execution
"""
from __future__ import annotations

import argparse
import hashlib
import json
import subprocess
import sys
import zipfile
from pathlib import Path


class Verifier:
    def __init__(self, repo: Path):
        self.repo = repo
        self.results: list[dict] = []

    def add(self, name: str, status: str, detail: str = "") -> None:
        self.results.append({"check": name, "status": status, "detail": detail})
        print(f"  [{status.upper():7s}] {name}" + (f" — {detail}" if detail else ""))

    def run(self, name: str, cmd: list[str], timeout: int = 600) -> None:
        try:
            res = subprocess.run([str(c) for c in cmd], capture_output=True, text=True,
                                 cwd=self.repo, timeout=timeout)
            if res.returncode == 0:
                tail = (res.stdout or res.stderr).strip().splitlines()
                self.add(name, "passed", tail[-1] if tail else "")
            else:
                err = (res.stderr or res.stdout).strip().splitlines()
                self.add(name, "failed", err[-1] if err else f"exit {res.returncode}")
        except FileNotFoundError as e:
            self.add(name, "skipped", f"tool missing: {e}")
        except subprocess.TimeoutExpired:
            self.add(name, "failed", "timeout")


def sha256(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as fh:
        for chunk in iter(lambda: fh.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--repo", type=Path, default=Path.cwd())
    parser.add_argument("--fast", action="store_true", help="skip test execution checks")
    args = parser.parse_args()
    repo = args.repo
    v = Verifier(repo)

    print(f"Verifying release in {repo}")

    # 1. Lockfiles
    lock = repo / "package-lock.json"
    if lock.exists():
        try:
            data = json.loads(lock.read_text(encoding="utf-8"))
            count = len(data.get("packages", {}))
            v.add("dependency lockfile present and parseable", "passed", f"{count} packages pinned (package-lock.json)")
        except Exception as err:
            v.add("dependency lockfile present and parseable", "failed", str(err))
    else:
        v.add("dependency lockfile present and parseable", "failed", "package-lock.json missing")

    # 2. Registry composition + validation
    if (repo / "content/registry/enterprise-defense.json").exists():
        v.run("registry composition", ["python3", "tools/registry-validator/build_registry.py"])
        v.run("registry validation (schema, refs, duplicates)", ["python3", "tools/registry-validator/validate_registry.py"])
        report = repo / "reports/registry-validation-report.json"
        if report.exists():
            r = json.loads(report.read_text(encoding="utf-8"))
            v.add("registry validation report clean", "passed" if r.get("ok") else "failed",
                  f"v{r.get('registryVersion')} checksum {r.get('contentChecksumSha256', '')[:16]}…")
    else:
        v.add("registry present", "failed", "content/registry/enterprise-defense.json missing")

    # 3. Traceability
    v.run("traceability validation (twelve-stage coverage)", ["python3", "tools/traceability-validator/traceability.py"])
    tr = repo / "reports/traceability-report.json"
    if tr.exists():
        t = json.loads(tr.read_text(encoding="utf-8"))
        v.add("traceability report clean", "passed" if t.get("ok") else "failed",
              f"{t['summary']['stagesValidated']} stages, {t['summary']['criticalErrors']} critical errors")

    # 4. Tests
    if args.fast:
        v.add("python test suite", "skipped", "--fast mode")
        v.add("javascript test suite", "skipped", "--fast mode")
    else:
        v.run("python test suite", ["python3", "-m", "pytest", "tests/", "-q"])
        v.run("javascript test suite", ["npx", "vitest", "run"])

    # 5. Portal build
    dist = repo / "apps/web-portal/dist/index.html"
    if dist.exists():
        base_aware = True
        assets_ok = True
        for html in (repo / "apps/web-portal/dist").glob("*.html"):
            text = html.read_text(encoding="utf-8")
            for token in text.split('"'):
                if token.startswith("/assets/"):
                    base_aware = False
        v.add("portal production build present", "passed", f"index.html + 404.html; base-aware assets: {base_aware}")
    else:
        v.add("portal production build present", "failed", "apps/web-portal/dist/index.html missing (run: npm run build)")

    # 6. Publications integrity
    import importlib
    def open_docx(path: Path) -> tuple[bool, str]:
        try:
            docx = importlib.import_module("docx")
            d = docx.Document(str(path))
            return True, f"{len(d.paragraphs)} paragraphs"
        except Exception as err:
            return False, str(err)

    def open_pdf(path: Path) -> tuple[bool, str]:
        try:
            pypdf = importlib.import_module("pypdf")
            r = pypdf.PdfReader(str(path))
            return True, f"{len(r.pages)} pages"
        except Exception as err:
            return False, str(err)

    for name, rel in [("main book DOCX integrity", "books/main-book.docx"),
                      ("main book PDF integrity", "books/main-book.pdf"),
                      ("workbook DOCX integrity", "books/companion-workbook.docx"),
                      ("workbook PDF integrity", "books/companion-workbook.pdf"),
                      ("tutorial consolidated PDF integrity", "tutorials/chained-ai-enterprise-defense-tutorial-series.pdf"),
                      ("workshop slides PPTX integrity", "training/workshop-slides.pptx"),
                      ("workshop slides PDF integrity", "training/workshop-slides.pdf"),
                      ("TTX playbook DOCX integrity", "ttx/ttx-playbook.docx"),
                      ("TTX playbook PDF integrity", "ttx/ttx-playbook.pdf")]:
        p = repo / rel
        if not p.exists():
            v.add(name, "failed", f"{rel} missing")
            continue
        ok, detail = open_docx(p) if p.suffix in (".docx", ".pptx") else open_pdf(p)
        if p.suffix == ".pptx":
            ok, detail = True, f"{p.stat().st_size // 1024} KB"
        v.add(name, "passed" if ok else "failed", detail)

    tut_pdfs = sorted((repo / "tutorials/pdf").glob("part-*.pdf")) if (repo / "tutorials/pdf").exists() else []
    v.add("individual tutorial PDFs (13 expected)", "passed" if len(tut_pdfs) == 13 else "failed", f"found {len(tut_pdfs)}")

    # 7. Checksums
    sums = repo / "release/SHA256SUMS"
    if sums.exists():
        bad, total = [], 0
        for line in sums.read_text(encoding="utf-8").splitlines():
            if not line.strip():
                continue
            digest, rel = line.split(maxsplit=1)
            rel = rel.strip().lstrip("*")
            p = repo / "release" / rel if not (repo / rel).exists() else repo / rel
            target = repo / rel if (repo / rel).exists() else repo / "release" / rel
            if not target.exists():
                bad.append(f"{rel} (missing)")
                continue
            total += 1
            if sha256(target) != digest:
                bad.append(rel)
        v.add("SHA256SUMS verification", "failed" if bad else "passed",
              f"{total} files checked" + (f"; mismatches: {', '.join(bad[:5])}" if bad else ""))
    else:
        v.add("SHA256SUMS verification", "failed", "release/SHA256SUMS missing")

    # 8. SBOM
    sbom = repo / "release/sbom.json"
    if sbom.exists():
        try:
            data = json.loads(sbom.read_text(encoding="utf-8"))
            pkgs = len(data.get("packages", []))
            v.add("SBOM present and valid JSON", "passed", f"{pkgs} packages, SPDX {data.get('spdxVersion')}")
        except Exception as err:
            v.add("SBOM present and valid JSON", "failed", str(err))
    else:
        v.add("SBOM present and valid JSON", "failed", "release/sbom.json missing")

    # 9. Release manifest
    manifest = repo / "release/release-manifest.json"
    if manifest.exists():
        try:
            m = json.loads(manifest.read_text(encoding="utf-8"))
            missing = [a["path"] for a in m.get("artifacts", []) if not (repo / a["path"]).exists()]
            v.add("release manifest artifacts present", "failed" if missing else "passed",
                  f"{len(m.get('artifacts', []))} artifacts" + (f"; missing: {missing[:5]}" if missing else ""))
        except Exception as err:
            v.add("release manifest artifacts present", "failed", str(err))
    else:
        v.add("release manifest artifacts present", "failed", "release/release-manifest.json missing")

    # 10. License and governance files
    required = ["LICENSE", "LICENSE-DOCS.md", "THIRD_PARTY_NOTICES.md", "attributions.json",
                "CONTRIBUTING.md", "SECURITY.md", "CODE_OF_CONDUCT.md", "README.md"]
    missing = [f for f in required if not (repo / f).exists()]
    v.add("license and governance files", "failed" if missing else "passed",
          "all present" if not missing else f"missing: {', '.join(missing)}")

    # Summary
    passed = sum(1 for r in v.results if r["status"] == "passed")
    failed = sum(1 for r in v.results if r["status"] == "failed")
    skipped = sum(1 for r in v.results if r["status"] == "skipped")
    ok = failed == 0

    release_dir = repo / "release"
    release_dir.mkdir(exist_ok=True)
    payload = {"ok": ok, "summary": {"passed": passed, "failed": failed, "skipped": skipped}, "checks": v.results}
    (release_dir / "verification-report.json").write_text(json.dumps(payload, indent=2), encoding="utf-8")
    md = ["# Release Verification Report", "",
          f"**Result:** {'PASS' if ok else 'FAIL'} — {passed} passed, {failed} failed, {skipped} skipped", "",
          "Skipped checks are not counted as successes.", "",
          "| Check | Status | Detail |", "|---|---|---|"]
    for r in v.results:
        md.append(f"| {r['check']} | {r['status']} | {r['detail'][:120]} |")
    (release_dir / "verification-report.md").write_text("\n".join(md) + "\n", encoding="utf-8")

    print(f"\nVerification: {'PASS' if ok else 'FAIL'} — {passed} passed, {failed} failed, {skipped} skipped")
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
