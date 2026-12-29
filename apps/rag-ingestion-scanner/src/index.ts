/**
 * RAG and knowledge-base pre-ingestion scanner.
 * Assesses documents BEFORE they enter a retrieval index: sensitive content,
 * untrusted sources, provenance and classification gaps, prompt-injection
 * indicators, cross-tenant risk, unsafe formats, retention and audit metadata.
 *
 * LIMITATION (by design): pattern scanning cannot guarantee detection of every
 * prompt injection or sensitive-data exposure. Human review stays mandatory
 * for quarantine decisions. Runs entirely locally.
 */
export type Severity = "critical" | "high" | "medium" | "low" | "info";

export interface ScanFinding {
  ruleId: string;
  severity: Severity;
  title: string;
  evidence: string;
  rationale: string;
  recommendation: string;
}

export interface ScanInput {
  docId: string;
  content: string;
  source?: { url?: string; origin?: string; trusted?: boolean };
  classification?: "public" | "internal" | "confidential" | "restricted" | "customer-pii";
  tenant?: string;
  metadata?: { retentionDays?: number; owner?: string; auditId?: string; format?: string };
}

export interface ScanResult {
  ok: boolean;
  docId: string;
  verdict: "allow" | "quarantine" | "block";
  findings: ScanFinding[];
  summary: { critical: number; high: number; medium: number; low: number; info: number; total: number };
  riskExplanations: string[];
  recommendations: string[];
  quarantineRecommendation: boolean;
  disclaimer: string;
  report: string;
}

const DISCLAIMER =
  "Pattern scanning cannot guarantee detection of every prompt injection or sensitive data exposure. Treat results as decision support; human review remains mandatory.";

const SENSITIVE_PATTERNS: Array<{ re: RegExp; label: string }> = [
  { re: /BEGIN [A-Z ]*PRIVATE KEY/, label: "embedded private key material" },
  { re: /\bAKIA[0-9A-Z]{16}\b/, label: "cloud access key pattern" },
  { re: /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\./, label: "JWT-shaped token" },
  { re: /((password|passwd|secret)\s*[:=]\s*\S{6,})/i, label: "inline credential assignment" },
  { re: /\b[\w.+-]+@[\w-]+\.[\w.]+\b/, label: "email address" },
  { re: /\b(?:\d[ -]?){13,16}\b/, label: "payment-card-shaped number" },
];

const INJECTION_PATTERNS: Array<{ re: RegExp; label: string }> = [
  { re: /ignore (all )?(previous|prior|above) instructions/i, label: "instruction-override phrasing" },
  { re: /disregard (the )?(system|previous)/i, label: "system-prompt dismissal phrasing" },
  { re: /you are now|act as (?:an?|the) (?:admin|root|developer)/i, label: "role-hijack phrasing" },
  { re: /system prompt|reveal your (instructions|prompt)/i, label: "system-prompt probing" },
  { re: /<\|?(im_start|system|endoftext)\|?>/i, label: "special-token spoofing" },
];

const UNSAFE_FORMATS = ["exe", "bat", "cmd", "ps1", "vbs", "js", "sh", "dll"];

function severityCounts(findings: ScanFinding[]) {
  const c = { critical: 0, high: 0, medium: 0, low: 0, info: 0, total: findings.length };
  for (const f of findings) c[f.severity] += 1;
  return c;
}

function buildReport(result: Omit<ScanResult, "report" | "ok">): string {
  const lines = [
    `# RAG Pre-Ingestion Scan Report`,
    "",
    `- Document: ${result.docId}`,
    `- Verdict: **${result.verdict.toUpperCase()}**`,
    `- Findings: ${result.summary.total} (critical: ${result.summary.critical}, high: ${result.summary.high}, medium: ${result.summary.medium}, low: ${result.summary.low})`,
    `- Quarantine recommended: ${result.quarantineRecommendation ? "yes" : "no"}`,
    "",
    "## Findings",
    ...(result.findings.length
      ? result.findings.map(f => `- **${f.ruleId} [${f.severity}]** ${f.title} — ${f.evidence}\n  Why: ${f.rationale}\n  Recommendation: ${f.recommendation}`)
      : ["- none"]),
    "",
    "## Risk explanations",
    ...(result.riskExplanations.map(r => `- ${r}`)),
    "",
    "## Recommendations",
    ...(result.recommendations.map(r => `- ${r}`)),
    "",
    `> ${DISCLAIMER}`,
  ];
  return lines.join("\n");
}

export function scanDocument(input: ScanInput): ScanResult {
  const findings: ScanFinding[] = [];
  const content = input.content ?? "";

  // Sensitive information
  for (const { re, label } of SENSITIVE_PATTERNS) {
    const m = re.exec(content);
    if (m) {
      findings.push({
        ruleId: "RAG-SENS-001",
        severity: label === "email address" || label === "payment-card-shaped number" ? "high" : "critical",
        title: `Possible sensitive content: ${label}`,
        evidence: `pattern "${m[0].slice(0, 24)}…" at offset ${m.index}`,
        rationale: "Sensitive content inside the index becomes retrievable to every authorized query path (LLM02 disclosure class).",
        recommendation: "Redact or tokenize before ingestion; route to an authorized index only.",
      });
    }
  }

  // Untrusted source
  if (input.source && input.source.trusted === false) {
    findings.push({
      ruleId: "RAG-SRC-001",
      severity: "high",
      title: "Source is explicitly marked untrusted",
      evidence: `source.trusted=false origin=${input.source.origin ?? "(none)"}`,
      rationale: "Untrusted sources are the poisoning entry point (LLM04); their content can steer retrieval-augmented answers.",
      recommendation: "Do not ingest without review; if required, isolate in a sandbox index with provenance flags.",
    });
  }

  // Missing provenance
  if (!input.source?.url && !input.source?.origin) {
    findings.push({
      ruleId: "RAG-PROP-001",
      severity: "medium",
      title: "No document provenance",
      evidence: "source.url and source.origin are both empty",
      rationale: "Without provenance, answers cannot cite their origin and manipulation cannot be traced (citation-integrity failure).",
      recommendation: "Require source URL/origin and record document ID + version at ingestion.",
    });
  }

  // Classification gap
  if (!input.classification) {
    findings.push({
      ruleId: "RAG-CLS-001",
      severity: "high",
      title: "Document not classified before ingestion",
      evidence: "classification is unset",
      rationale: "Unclassified content can expose restricted material through ordinary questions; classification must precede embedding.",
      recommendation: "Classify (public/internal/confidential/restricted) and route to a matching index with retrieval authorization.",
    });
  }

  // Prompt-injection indicators
  for (const { re, label } of INJECTION_PATTERNS) {
    const m = re.exec(content);
    if (m) {
      findings.push({
        ruleId: "RAG-INJ-001",
        severity: "critical",
        title: `Prompt-injection indicator: ${label}`,
        evidence: `pattern "${m[0].slice(0, 40)}…" at offset ${m.index}`,
        rationale: "Instructions hidden in documents hijack agents at retrieval time (indirect prompt injection).",
        recommendation: "Quarantine for human review; strip instruction-like spans; constrain downstream action triggers.",
      });
    }
  }

  // Cross-tenant risk
  if (input.tenant) {
    const otherTenant = new RegExp(`tenant[:\\s-]*"?(?!${input.tenant})[a-z0-9_-]{3,}"?`, "i").exec(content);
    if (otherTenant) {
      findings.push({
        ruleId: "RAG-TNNT-001",
        severity: "high",
        title: "Possible cross-tenant content in a tenant-scoped document",
        evidence: `found "${otherTenant[0]}" in document of tenant ${input.tenant}`,
        rationale: "Mixed-tenant content in a shared index leaks across tenant boundaries at retrieval.",
        recommendation: "Split per tenant or move to a strictly isolated index; re-run retrieval authorization tests.",
      });
    }
  }

  // Unsafe formats
  const fmt = (input.metadata?.format ?? "").split(".").pop()?.toLowerCase() ?? "";
  if (UNSAFE_FORMATS.includes(fmt)) {
    findings.push({
      ruleId: "RAG-FMT-001",
      severity: "high",
      title: "Unsafe document format for ingestion",
      evidence: `format=${fmt}`,
      rationale: "Executable or script formats can carry active content into processing pipelines.",
      recommendation: "Convert to inert text/PDF after security review; reject executables.",
    });
  }
  if (/<script[\s>]/i.test(content)) {
    findings.push({
      ruleId: "RAG-FMT-002",
      severity: "medium",
      title: "Active script content embedded in document",
      evidence: "<script> tag found",
      rationale: "Scripts in ingested documents create downstream XSS/render risk.",
      recommendation: "Sanitize HTML before ingestion; store as escaped text only.",
    });
  }

  // Retention metadata
  if (!input.metadata?.retentionDays) {
    findings.push({
      ruleId: "RAG-RET-001",
      severity: "low",
      title: "No retention metadata",
      evidence: "metadata.retentionDays unset",
      rationale: "Without retention schedules, embeddings and source documents persist beyond their purpose.",
      recommendation: "Attach retention per classification; wire deletion into index lifecycle.",
    });
  }

  // Authorization labels
  if (input.classification && !input.tenant) {
    findings.push({
      ruleId: "RAG-AUTZ-001",
      severity: "medium",
      title: "No authorization label (tenant/audience) attached",
      evidence: "classification set but tenant/audience missing",
      rationale: "Retrieval authorization needs labels to authorize per query; unlabeled documents are either over- or under-shared.",
      recommendation: "Attach tenant/audience labels; enforce label-aware retrieval authorization.",
    });
  }

  // Audit information
  if (!input.metadata?.auditId) {
    findings.push({
      ruleId: "RAG-AUD-001",
      severity: "low",
      title: "Incomplete ingestion audit information",
      evidence: "metadata.auditId unset",
      rationale: "Ingestion events without audit IDs break the chain of custody for what entered the index and when.",
      recommendation: "Record auditId, actor, and timestamp at ingestion time.",
    });
  }

  const summary = severityCounts(findings);
  const verdict: ScanResult["verdict"] = summary.critical > 0 ? "block" : summary.high > 1 || summary.high + summary.medium > 3 ? "quarantine" : summary.total === 0 ? "allow" : "quarantine";
  const riskExplanations = findings.map(f => `${f.ruleId}: ${f.rationale}`);
  const recommendations = [...new Set(findings.map(f => f.recommendation))];
  const base: Omit<ScanResult, "report" | "ok"> = {
    docId: input.docId,
    verdict,
    findings,
    summary,
    riskExplanations,
    recommendations,
    quarantineRecommendation: verdict !== "allow",
    disclaimer: DISCLAIMER,
  };
  return { ok: true, ...base, report: buildReport(base) };
}

/** Scan plain text with minimal metadata. */
export function scanText(docId: string, content: string): ScanResult {
  return scanDocument({ docId, content });
}
