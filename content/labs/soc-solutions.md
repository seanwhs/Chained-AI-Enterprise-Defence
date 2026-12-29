# SOC Investigation — Instructor Solutions

> Worked solutions for SOCINV-001 through SOCINV-008. All analysis operates on the
> project's committed synthetic dataset (`content/telemetry/soc-lab.ndjson`, regenerable
> with `python3 services/telemetry-generator/generate.py --seed 20261229`).
> These are instructor materials — withhold from learners until they have reported.

## SOCINV-001 — Suspicious identity activity

**Expected findings (guidance):**
- First failing assertion: `asr-forged-1`, account `archive-sync.example`, 03:12, audience
  `legacy-portal.corp.example`, source `203.0.113.73` (synthetic external range). Both forged
  assertions (`asr-forged-1/2`) carry `signature_valid=false` yet `result="anomaly"` — the legacy
  service provider accepted them.
- The dormant account then produces an admin login (TELEM-002 at 03:15). Correlation id `corr-s1-*`
  ties the chain together.
- Containment: revoke sessions for `archive-sync.example` (CTRL-IAM-004), enforce CTRL-IAM-002
  validation on the legacy SP, restrict the admin interface (CTRL-IAM-003).
- Detection check: DETECT-001 fires on two failures in 15 minutes; DETECT-002 fires on the
  off-hours admin login from the untrusted range.

## SOCINV-002 — Unusual workflow changes

- The clone at 03:40 (`wf-nightly-settlement-copy v12`) and rename at 03:41
  (`wf-settlement-maint v12`) both carry `approved=false`; actor `archive-sync.example`.
- Three executions of the renamed copy follow hourly from 03:50. Because the platform binds
  authorization to name, not version hash, the copies inherited production permissions — the
  STAGE-02 root cause.
- Learners should reconstruct the provenance chain from `corr-s2-*` and note that approved
  executions reference `wf-nightly-settlement v12` only.
- Requirement they should produce: alert on clone/rename/delete of production workflows
  (CTRL-ORCH-001/003) plus nightly reconciliation against the approved registry.

## SOCINV-003 — Unexpected sandbox egress

- Sandbox `sbx-4471` shows `nested_execution=true` at 04:05 (TELEM-005).
- Egress: three denied attempts to `10.20.5.11:1433` (04:06–04:08), then one **allowed** transfer
  of 1,934,112 bytes at 04:10 — the allowlist misconfiguration is the teaching point (TELEM-006).
- Timeline reconstruction comes from `corr-s3-*`. Identity attribution is weak (`sbx-runner`
  shared identity) — learners should recommend per-task workload identity (CTRL-SBX-003).
- DETECT-005 fires on nested execution + repeated egress retries.

## SOCINV-004 — Abnormal MCP tool invocation

- Two invocations with `agent_identity=null`, `authorized=false` (04:20, 04:21), tools
  `warehouse.query` (metadata probe) then `warehouse.exec` (OPENQUERY) — session `mcp-sess-unbound`.
- Credential issuance `MCP_ADW_daily` with `issuer_auth="None"`, `audience="*"`,
  `ttl_seconds=86400` (04:22). First warehouse authentication from the sandbox host at 04:23.
- Root cause: the MCP server runs `authType=None` (STAGE-08). Fixes: CTRL-MCP-001 admission
  rejection, CTRL-MCP-003 broker (short TTL, bound audience), CTRL-MCP-005 audit.
- DETECT-008 fires on both the null-identity invocations and the long-TTL issuance.

## SOCINV-005 — Suspicious session behavior

- The cache read: `keys sess:*` returning **746** items, unauthenticated, from `203.0.113.73`
  at 04:35 (TELEM-007). This is the registry scenario figure — 746 active JWTs / 163 employees.
- Replay: `asr-replayed-746-13` for `jtan.example` at 04:50 (`signature_valid=true` — a replayed
  valid token, `result="anomaly"`), then 14 admin `config_read` calls for `cfg-mcp/MCP_ADW_daily#*`
  from 04:52 (DETECT-007, the STAGE-07 configuration exposure).
- Containment: mass revocation (CTRL-IAM-004), cache authentication + minimization
  (CTRL-CACHE-001/002), secrets vaulting (CTRL-SEC-001).

## SOCINV-006 — Unusual database access

- Login `mcp_adw_daily` authenticates to all four warehouses (`wh-a..wh-d.sql.example`) from four
  distinct hosts — sandbox, app-01, bi-01, and the attacker range — 05:00–05:15 (TELEM-010).
- DETECT-009 correlation: `GROUP BY login_name` with distinct hosts/warehouses ≥ 2.
- Rotation must be sequenced (TTX wave 4): rotate the shared credential everywhere (CTRL-DATA-001
  eliminates the shared account), and attribute which host did what — evidence is in
  `corr-s6-*`.

## SOCINV-007 — Cross-system reconnaissance and correlation

- Single source `203.0.113.73` performs, under one correlation id (`corr-s7-*`):
  `/api/openapi.json` fetch 05:15 (DETECT-004) → `sys.servers` metadata + OPENQUERY probes of
  wh-b/c/d 05:30–05:33 (DETECT-010) → unauthenticated middleware spec download 05:40
  (DETECT-011) → `scan topo:*` on search 05:45 (DETECT-013).
- Ordering matches the case-study chain: knowledge (stage 3) → database trust (stage 10) →
  middleware (stage 11) → search/infra (stage 5).
- The attacker now knows: API surface, linked-server topology, partner operations, and cache
  topology. Learners should quantify this as "architecture knowledge gained" and map each leak
  to its disclosure control (CTRL-API-001, CTRL-DATA-003, CTRL-MID-002, CTRL-CACHE-003).

## SOCINV-008 — Potential sensitive-data exposure

- Five reads 05:40–05:48 with `principal=null`, self-declared `application_name="MMAB2B"`,
  alternating `customer` and `pcode` classes, totals 3,200 records (TELEM-013).
- Authorization failure mode: identity accepted from a spoofable header (STAGE-12) —
  `authenticated=false` on the middleware events in the same correlation id.
- The incident report must state known (volumes, timestamps, missing principals), assumed
  (intent, downstream spread), and unknown (whether copies left the zone). Notification
  assessment is a legal decision — learners document inputs, not conclusions.
- Controls: CTRL-SP-001 (cryptographic app identity), CTRL-SP-002 (object-level checks),
  CTRL-SP-003/004 (DLP + audit integrity), DETECT-012 for future detection.
