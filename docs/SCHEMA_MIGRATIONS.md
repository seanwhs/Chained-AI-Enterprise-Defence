# Registry schema migrations

The registry is versioned twice:

- `registry.meta.version` — the content version (semantic versioning; any content change bumps it).
- `registry.meta.schemaVersion` — the shape of the document, governed by `content/schemas/registry.schema.json`.

## Compatibility rules

1. Consumers list the schema versions they accept in `registry.meta.compatibility`. The
   validator fails when `schemaVersion` is not in that list.
2. **Patch** schema changes (clarifications, descriptions) keep `schemaVersion`.
3. **Minor** schema changes add optional fields or enums values. `schemaVersion` bumps in
   the minor position; older consumers MAY ignore unknown fields (JSON Schema
   `additionalProperties: false` means they should upgrade, but parsing still works if they
   are lenient).
4. **Major** schema changes break the shape. `schemaVersion` bumps the major position;
   consumers must upgrade and migration notes go here.

## Migration history

| From | To | Kind | Notes |
|---|---|---|---|
| 1.0.0 | 1.0.0 | initial | Twelve-stage schema as shipped in v1.0.0. Control-ID pattern widened from `[A-Z]{2,4}` to `[A-Z]{2,5}` during initial hardening (pre-release). |

## Migration procedure

1. Update `content/schemas/registry.schema.json` and bump `schemaVersion` in
   `content/registry/parts/meta.json`.
2. Update `content/registry/parts/*.json` to the new shape.
3. Update `apps/web-portal/src/lib/types.ts` to mirror the new schema.
4. Add a row to the table above.
5. Run: `build_registry.py` → `validate_registry.py` → `traceability.py` — all must pass.
6. Bump `meta.version` (content) if any content changed alongside the schema.
