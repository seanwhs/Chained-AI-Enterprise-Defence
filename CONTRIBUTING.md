# Contributing

Thank you for improving **Chained AI & Enterprise Defense**. This project's defining rule:

> The canonical registry (`content/registry/`) is the single source of truth. Publications,
> portal content, tools, labs, TTX material, and simulations must derive from it — never
> duplicate it by hand.

## Ground rules

1. **Stable identifiers.** `STAGE-01`, `CTRL-MCP-001`, `DETECT-008`, `LAB-009`, `TTX-003`,
   `SIM-004`, `REF-015` … IDs are permanent. Never renumber; add new objects with new IDs.
2. **Defensive only.** No working exploits, payloads, credential-harvesting or
   token-extraction procedures, evasion techniques, or attack automation. Case-study content
   stays at the architectural level with synthetic data only.
3. **Synthetic data only** in labs, telemetry, fixtures, and examples. Hostnames use
   `.example`; never real organizations, IPs, or credentials.
4. **Do not invent citations.** Framework mappings and references must exist in the
   registry's `references` array; verify versions before adding new ones.
5. **Registry first.** Content changes start in `content/registry/parts/`, then propagate:
   `build_registry.py` → `sync_portal_data.py` → publications rebuild.

## Development workflow

```bash
# after changing registry parts or content
python3 tools/registry-validator/build_registry.py
python3 tools/registry-validator/validate_registry.py     # must PASS
python3 scripts/sync_portal_data.py
python3 tools/traceability-validator/traceability.py      # must PASS before release

npm test                          # TypeScript engines + portal
python3 -m pytest tests/ -q       # Python services + validators
npm run build                     # portal production build
```

## Adding content

- **New stage / control / threat:** edit `content/registry/parts/*.json`; keep the schema
  (`content/schemas/registry.schema.json`) green; update the traceability validator's
  expectations only with documented omissions (`omissions` array).
- **New lab:** add the Markdown file under `books/source/workbook/`, register it in
  `parts/labs.json`, wire stage mappings, keep the 13-section template.
- **New detection:** add to `parts/telemetry.json` (detections) and, if needed, extend the
  telemetry generator so the scenario has ground truth; add a pytest asserting the signal.

## Pull requests

- One logical change per PR; describe which registry objects changed.
- CI must pass: registry validation, traceability, JS tests, Python tests, portal build.
- Docs changes carry the CC BY-SA 4.0 license; code changes MIT (`LICENSE`,
  `LICENSE-DOCS.md`).

## Reporting problems

Security-relevant issues: see `SECURITY.md`. Content corrections: open an issue describing
the registry ID affected.
