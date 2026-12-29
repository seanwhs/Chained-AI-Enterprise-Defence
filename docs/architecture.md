# Architecture

## The one-rule design

```
                    content/registry/enterprise-defense.json
                    (canonical registry — single source of truth)
                     defined by content/schemas/registry.schema.json
                                   |
        +------------+-------------+------------+---------------+
        |            |             |            |               |
   publications   portal data   services    simulations      reports
   (build.py)   (sync script)  (read it)   (engines)      (validators)
```

Every deliverable either **consumes the registry directly** (portal, services, engines,
validators) or **derives from sources that reference registry IDs** (book chapters, labs,
tutorials cite `STAGE-*`, `CTRL-*`, `DETECT-*`, `REF-*`). Nothing hand-maintains a second
copy of the twelve stages. The traceability validator makes that consistency measurable
and fails the release when it breaks.

## Layers

### 1. Canonical content (`content/`)

- `registry/parts/*.json` — authored part files (meta, stages, controls, threats, aiThreats,
  telemetry, detections, labs, exercises, TTX, SOC investigations, resilience, publications,
  references, glossary, omissions).
- `tools/registry-validator/build_registry.py` — composes `enterprise-defense.json` and
  deterministically derives the attack/defense graph from stages + controls.
- `schemas/registry.schema.json` — Draft 2020-12 schema; strict `additionalProperties`;
  every cross-reference is a pattern-constrained ID.
- Stable ID conventions: `STAGE-01..12`, `CTRL-<FAM>-NNN` (14 families), `THREAT-NNN`,
  `THREATAI-NNN`, `TELEM-NNN`, `TSCEN-NNN`, `DETECT-NNN`, `LAB-001..020`, `EXERCISE-NNN`,
  `TTXW-N` / `TTX-NNN`, `SOCINV-NNN`, `SIM-NNN`, `PRESET-NNN`, `CHAPTER-001..022`,
  `TUTORIAL-000..012`, `OBJ-001..012`, `REF-001..022`, `OMIT-NNN`, `GAN/GDN-*` graph nodes.

### 2. Validation (`tools/`)

- **registry-validator** — schema conformance, duplicate identifiers, referential
  integrity, orphan controls, version compatibility.
- **traceability-validator** — per-stage presence of: description, assets, boundaries,
  failure category, impact, threats, root causes, defensive architecture, all four control
  classes, AI considerations, framework mappings, chapter/lab/tutorial/portal/graph/
  telemetry/detection/TTX/simulator mappings, ≥2 verification criteria — including
  on-disk existence of every publication file and portal route registration. Documented
  omissions (`OMIT-*`) satisfy intentionally uncovered mappings; anything else is a
  critical error that fails CI and releases.
- **publication-builder** — pandoc (DOCX via default reference styles; PDF via tectonic),
  python-pptx + LibreOffice (slides), plus the AI threat model document generated from
  the registry so prose can never drift from data.
- **release-verifier** — third-party verification; every check reports passed/failed/skipped.

### 3. Applications (`apps/`)

- **web-portal** — React 19 + TypeScript 5 + Vite + Tailwind 4 + React Router 7; R3F/drei
  for the 3D game (lazy-loaded chunk, WebGL detection, context-loss fallback to 2D);
  three defensive tools embedded (shared TS engines); SOC lab over the committed synthetic
  dataset; resilience simulator running the TS port of the engine; TTX interface with
  decision log; mastery tracker, local library (IndexedDB), readers for all publications.
  Portal data under `src/data/` is **generated** by `scripts/sync_portal_data.py`.
  GitHub Pages: base via `VITE_BASE`, `404.html` SPA fallback, base-aware Router.
- **mcp-config-linter / rag-ingestion-scanner / sandbox-egress-validator** — pure
  TypeScript rule engines (Vitest-tested), imported by the portal, usable standalone.

### 4. Services (`services/`)

- **telemetry-generator** — deterministic (seeded) synthetic events; 14 event types whose
  schemas come from the registry; the eight scenarios planted as anomalies over a normal
  baseline; outputs NDJSON/SQLite.
- **resilience-engine** — documented educational model: components graph (dependency +
  stage-chain edges), defended-stage logic (full preventive set ⇒ no propagation), blast
  radius weighted by criticality, exposure normalized to the fully-connected baseline,
  detection coverage per affected stage. Python engine + TS port kept in lockstep.
- **api** — FastAPI, read-only over local files.

### 5. Security boundaries of the project itself

- No secrets, no real credentials, no external calls from portal/tools (local-first).
- All case-study data synthetic; hostile-content rules enforced by reviewers and the
  content-quality scan.
- docker-compose runs the API read-only with `no-new-privileges`.

## Testing strategy

- `tests/` (pytest): registry tools, telemetry invariants (determinism, scenario ground
  truth), resilience model behavior (baseline=100%, zero-trust ≤30%, failure raises
  exposure, full-stage-coverage requirement), API contract.
- Vitest: the three defensive engines + parity checks.
- Playwright (`apps/web-portal/tests/e2e/`): seven core learner journeys against the
  production build.

See `docs/RELEASE.md` for reproduction and `docs/SCHEMA_MIGRATIONS.md` for versioning.
