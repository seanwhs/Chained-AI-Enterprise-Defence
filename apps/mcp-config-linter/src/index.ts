/**
 * MCP and AI-platform configuration linter.
 * Defensive rule engine for synthetic or user-provided MCP server configurations.
 * Runs entirely client-side; nothing is transmitted anywhere.
 */
export type Severity = "critical" | "high" | "medium" | "low" | "info";

export interface Finding {
  ruleId: string;
  severity: Severity;
  title: string;
  evidence: string;
  rationale: string;
  remediation: string;
  controlRef?: string;
}

export interface LintResult {
  ok: boolean;
  findings: Finding[];
  summary: { critical: number; high: number; medium: number; low: number; info: number; total: number };
  verdict: "fail" | "warn" | "pass";
  secureExample: string;
}

const SEVERITY_ORDER: Severity[] = ["critical", "high", "medium", "low", "info"];

function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

function truthy(value: unknown): boolean {
  return value === true || value === "true" || value === 1 || value === "yes" || value === "enabled";
}

function str(value: unknown): string {
  return typeof value === "string" ? value : value === undefined || value === null ? "" : JSON.stringify(value);
}

/** Lint a parsed MCP configuration object against defensive rules. */
export function lintMcpConfig(config: unknown): LintResult {
  const findings: Finding[] = [];
  const cfg = asRecord(config);
  if (!cfg) {
    return {
      ok: false,
      findings: [{
        ruleId: "MCP-STRUCT-001",
        severity: "high",
        title: "Configuration is not a JSON object",
        evidence: String(config).slice(0, 80),
        rationale: "The linter expects an MCP server configuration object (e.g. { server, authType, tools }).",
        remediation: "Provide a JSON object; see the bundled insecure-mcp fixture for shape.",
      }],
      summary: { critical: 0, high: 1, medium: 0, low: 0, info: 0, total: 1 },
      verdict: "fail",
      secureExample: SECURE_EXAMPLE,
    };
  }

  // R01 — authentication missing or disabled
  const authType = str(cfg.authType ?? asRecord(cfg.auth)?.type).toLowerCase();
  const hasAuthBlock = authType !== "" || cfg.mtls !== undefined || cfg.oauth !== undefined;
  if (!hasAuthBlock || authType === "none" || authType === "null" || authType === "anonymous") {
    findings.push({
      ruleId: "MCP-AUTH-001",
      severity: "critical",
      title: "MCP server has no caller authentication",
      evidence: `authType=${authType || "(absent)"}`,
      rationale: "Without server authentication, any reachable process can invoke tools and receive credentials — the stage-8 failure (STAGE-08).",
      remediation: "Require mTLS or OAuth2 client credentials for every caller; make authType=None fail admission checks.",
      controlRef: "CTRL-MCP-001",
    });
  } else if (authType === "api-key" || authType === "basic") {
    findings.push({
      ruleId: "MCP-AUTH-002",
      severity: "medium",
      title: "Weak authentication scheme",
      evidence: `authType=${authType}`,
      rationale: "Static shared keys do not bind calls to a verified workload identity and are hard to rotate per caller.",
      remediation: "Prefer mTLS or OAuth2 client credentials with per-caller identity.",
      controlRef: "CTRL-MCP-001",
    });
  }

  // R02 — excessive tool permissions
  const tools = Array.isArray(cfg.tools) ? cfg.tools.map(asRecord).filter(Boolean) as Record<string, unknown>[] : [];
  const unrestricted = tools.filter(t => {
    const scopes = Array.isArray(t.scopes) ? t.scopes.map(str) : [];
    return scopes.length === 0 || scopes.includes("*") || scopes.includes("db.*") || truthy(t.admin);
  });
  if (tools.length > 0 && unrestricted.length > 0) {
    findings.push({
      ruleId: "MCP-SCOPE-001",
      severity: "high",
      title: "Tools with unrestricted or undefined scopes",
      evidence: `${unrestricted.length}/${tools.length} tools lack explicit scopes (${unrestricted.map(t => str(t.name)).join(", ")})`,
      rationale: "Over-scoped tools convert a task-scoped agent into a standing superuser (THREATAI-007).",
      remediation: "Declare explicit per-tool scopes derived from the calling agent's task; deny by default.",
      controlRef: "CTRL-MCP-002",
    });
  }

  // R03 — insecure transport
  const transport = asRecord(cfg.transport) ?? cfg;
  const tls = transport.tls ?? cfg.tls;
  const url = str(cfg.url ?? cfg.endpoint ?? transport.url);
  if (tls === false || tls === "off" || url.startsWith("http://")) {
    findings.push({
      ruleId: "MCP-TLS-001",
      severity: "critical",
      title: "Transport encryption disabled",
      evidence: `tls=${str(tls)} url=${url}`,
      rationale: "Tool arguments and dynamic credentials cross this transport; plaintext allows interception and session theft.",
      remediation: "Enforce TLS 1.2+ for all transports; bind sessions to the TLS channel.",
      controlRef: "CTRL-MCP-004",
    });
  }

  // R04 — weak secret handling (inline secrets)
  const secretLike = /"(password|secret|token|apiKey|api_key)"\s*:\s*"[^"]{4,}"/i;
  const raw = JSON.stringify(config);
  if (secretLike.test(raw)) {
    findings.push({
      ruleId: "MCP-SEC-001",
      severity: "critical",
      title: "Inline credential material in configuration",
      evidence: "Configuration contains a password/secret/token field with a literal value",
      rationale: "Config files become credential stores (the STAGE-07 failure); they leak through sessions, repos, and backups.",
      remediation: "Reference a secrets manager (vault://path) and issue credentials through a broker at runtime.",
      controlRef: "CTRL-SEC-001",
    });
  }

  // R05 — unrestricted tool access at server level
  if (truthy(cfg.allowAllTools) || str(cfg.toolPolicy).toLowerCase() === "allow-all" || truthy(cfg.openTools)) {
    findings.push({
      ruleId: "MCP-SCOPE-002",
      severity: "high",
      title: "Server-level allow-all tool policy",
      evidence: `toolPolicy=${str(cfg.toolPolicy) || "allowAllTools=true"}`,
      rationale: "An allow-all policy removes the tool authorization boundary for every agent.",
      remediation: "Default-deny; enumerate permitted tools per agent class.",
      controlRef: "CTRL-MCP-002",
    });
  }

  // R06 — missing audit configuration
  const audit = asRecord(cfg.audit);
  if (!audit || !truthy(audit.enabled)) {
    findings.push({
      ruleId: "MCP-AUD-001",
      severity: "high",
      title: "Audit logging not enabled",
      evidence: audit ? `audit.enabled=${str(audit.enabled)}` : "no audit block",
      rationale: "Without MCP audit events (TELEM-008/009), agent-mediated database actions are uninvestigable (THREATAI-010).",
      remediation: "Log every invocation and credential issuance with agent identity and correlation IDs to the SOC pipeline.",
      controlRef: "CTRL-MCP-005",
    });
  }

  // R07 — inadequate session controls
  const session = asRecord(cfg.session);
  const sessionBinding = str(session?.binding ?? cfg.sessionBinding).toLowerCase();
  if (!session || truthy(session?.shared) || sessionBinding === "none" || sessionBinding === "") {
    findings.push({
      ruleId: "MCP-SESS-001",
      severity: "high",
      title: "Sessions are not bound to an authenticated identity",
      evidence: session ? `session.binding=${sessionBinding || "(unset)"}` : "no session block",
      rationale: "Unbound session IDs can be reused across identities, hijacking an agent's authority mid-conversation.",
      remediation: "Cryptographically bind session IDs to the client credential and reject cross-identity reuse.",
      controlRef: "CTRL-MCP-004",
    });
  }

  // R08 — unsafe defaults
  if (truthy(cfg.debug) || truthy(cfg.verboseErrors) || str(cfg.env).toLowerCase() === "development") {
    findings.push({
      ruleId: "MCP-CONF-001",
      severity: "medium",
      title: "Unsafe defaults enabled",
      evidence: `debug=${str(cfg.debug)} env=${str(cfg.env)}`,
      rationale: "Debug and development settings leak schema and stack detail that maps the tool surface for attackers.",
      remediation: "Disable debug in production; make secure values the defaults.",
      controlRef: "CTRL-API-001",
    });
  }

  // R09 — missing authorization boundary (per-agent identities)
  const requireAgentIdentity = cfg.requireAgentIdentity ?? session?.requireAgentIdentity;
  if (!truthy(requireAgentIdentity)) {
    findings.push({
      ruleId: "MCP-AUTHZ-001",
      severity: "high",
      title: "No per-agent authorization boundary",
      evidence: "requireAgentIdentity is not enabled",
      rationale: "Tool authorization requires knowing WHICH agent is calling; anonymous callers cannot be scoped (DETECT-008).",
      remediation: "Require a verified agent identity on every invocation; reject agent_identity=null.",
      controlRef: "CTRL-MCP-002",
    });
  }

  // R10 — insecure dynamic credential configuration
  const dyn = asRecord(cfg.dynamicCredentials);
  const ttl = Number(dyn?.ttlSeconds ?? cfg.credentialTtlSeconds ?? NaN);
  const audience = str(dyn?.audience ?? cfg.credentialAudience);
  if (dyn || !Number.isNaN(ttl)) {
    if (!Number.isNaN(ttl) && ttl > 3600) {
      findings.push({
        ruleId: "MCP-DYN-001",
        severity: "critical",
        title: "Dynamic credentials with excessive lifetime",
        evidence: `ttlSeconds=${ttl}`,
        rationale: "Long-lived dynamic credentials are bearer keys to the warehouse zone; the scenario issued 86400s tokens to an unauthenticated caller.",
        remediation: "Issue short-lived (≤ 15 min), audience-bound credentials through a broker; log every issuance (DETECT-008).",
        controlRef: "CTRL-MCP-003",
      });
    }
    if (audience === "*" || audience === "") {
      findings.push({
        ruleId: "MCP-DYN-002",
        severity: "high",
        title: "Dynamic credentials not audience-bound",
        evidence: `audience=${audience || "(unset)"}`,
        rationale: "Without an audience restriction, one credential works everywhere — a lateral-movement primitive.",
        remediation: "Bind every issued credential to the specific target system and tool scope.",
        controlRef: "CTRL-MCP-003",
      });
    }
  } else {
    findings.push({
      ruleId: "MCP-DYN-003",
      severity: "info",
      title: "No explicit dynamic-credential configuration",
      evidence: "no dynamicCredentials block found",
      rationale: "If this server mints database credentials, the broker settings must be explicit and reviewed.",
      remediation: "Declare dynamicCredentials with ttlSeconds <= 900, a concrete audience, and scope list.",
      controlRef: "CTRL-MCP-003",
    });
  }

  const summary = { critical: 0, high: 0, medium: 0, low: 0, info: 0, total: findings.length } as LintResult["summary"];
  for (const f of findings) summary[f.severity] += 1;
  const verdict: LintResult["verdict"] = summary.critical > 0 ? "fail" : summary.high > 0 ? "warn" : "pass";
  findings.sort((a, b) => SEVERITY_ORDER.indexOf(a.severity) - SEVERITY_ORDER.indexOf(b.severity));
  return { ok: true, findings, summary, verdict, secureExample: SECURE_EXAMPLE };
}

/** Lint a JSON string; returns a structured failure instead of throwing. */
export function lintMcpConfigText(text: string): LintResult {
  try {
    return lintMcpConfig(JSON.parse(text));
  } catch (err) {
    return lintMcpConfig(`unparseable input: ${(err as Error).message}`);
  }
}

export function formatReport(result: LintResult, title = "MCP Configuration Lint Report"): string {
  const lines = [
    `# ${title}`,
    "",
    `Verdict: **${result.verdict.toUpperCase()}** — ${result.summary.total} finding(s) ` +
      `(critical: ${result.summary.critical}, high: ${result.summary.high}, medium: ${result.summary.medium}, low: ${result.summary.low})`,
    "",
    ...result.findings.map(f =>
      `## ${f.ruleId} — ${f.title} [${f.severity}]\n- Evidence: ${f.evidence}\n- Why it matters: ${f.rationale}\n- Remediation: ${f.remediation}${f.controlRef ? `\n- Control: ${f.controlRef}` : ""}`),
    "",
    "## Secure configuration example",
    "```json",
    result.secureExample,
    "```",
  ];
  return lines.join("\n");
}

export const SECURE_EXAMPLE = JSON.stringify({
  server: "mcp-sql-prod",
  authType: "mtls",
  requireAgentIdentity: true,
  transport: { tls: true, minVersion: "1.2" },
  url: "https://mcp.sql.example/sse",
  tools: [
    { name: "warehouse.read", scopes: ["wh:wh-a:reader"], admin: false },
    { name: "warehouse.exec", scopes: ["wh:wh-a:etl-writer"], admin: false },
  ],
  toolPolicy: "deny-by-default",
  dynamicCredentials: { broker: "vault://pki/mcp-cred-broker", ttlSeconds: 900, audience: "wh-a.sql.example", scopes: ["db_datareader"] },
  session: { binding: "mTLS-bound", timeoutMinutes: 30, shared: false, requireAgentIdentity: true },
  audit: { enabled: true, destination: "soc-pipeline", correlationIds: true },
  debug: false,
  env: "production",
}, null, 2);
