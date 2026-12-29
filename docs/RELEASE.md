# Release process and third-party verification

Any third party can reproduce and verify a release from the source archive alone.
No undocumented local state is required.

## Requirements

- Node 22+ and npm
- Python 3.12+
- pandoc 3.x (`pandoc --version`)
- tectonic (`tectonic --version`) — PDF engine
- LibreOffice CLI (`soffice`) — slides PDF conversion
- Internet access on first run (npm packages; tectonic TeX packages)

## Reproduce the release

```bash
# 1. Install pinned dependencies
npm ci                        # or: npm install (uses package-lock.json)
python3 -m pip install -e ".[dev]"

# 2. Compose and validate the canonical registry
python3 tools/registry-validator/build_registry.py
python3 tools/registry-validator/validate_registry.py

# 3. Deterministic synthetic telemetry
python3 services/telemetry-generator/generate.py --out content/telemetry/soc-lab.ndjson

# 4. Portal data + build
python3 scripts/sync_portal_data.py
npm run build

# 5. Publications (DOCX/PDF/PPTX)
python3 tools/publication-builder/build.py

# 6. Traceability + quality + QA reports
python3 tools/traceability-validator/traceability.py
python3 tools/publication-builder/qa_report.py

# 7. Package checksums, SBOM, manifest
python3 scripts/package_release.py

# 8. Verify — the one documented verification command
python3 tools/release-verifier/verify_release.py --repo .
```

Expected outcome: `Verification: PASS`. Every check reports `passed`, `failed`, or
`skipped`; a skipped check is never counted as a success. `release/SHA256SUMS` lets
auditors verify artifact hashes directly:

```bash
cd release && sha256sum -c SHA256SUMS
```

## Notes

- The telemetry dataset is fully deterministic (seed 20261229); regenerating it produces
  byte-identical output, so checksums are stable.
- Publication builds embed the generation date in front matter; compare content rather
  than bytes when reproducing across dates, and verify checksums against the same-day
  build. Everything else is deterministic.
- Registry versions follow semver. Schema compatibility is listed in
  `registry.meta.compatibility`; consumers MUST check it before ingesting a new registry
  version. Schema migration guidance lives in `docs/SCHEMA_MIGRATIONS.md`.
