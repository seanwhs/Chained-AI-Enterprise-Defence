/**
 * Sandbox egress and header-trust validator.
 * Assesses synthetic sandbox policies and service-integration configurations:
 * outbound access, segmentation, runtime boundaries, forwarded-header trust,
 * identity binding, request provenance, and audit context. Local-only.
 */
export type Severity = "critical" | "high" | "medium" | "low" | "info";

export interface ValidationFinding {
  ruleId: string;
  severity: Severity;
  title: string;
  evidence: string;
  rationale: string;
  recommendation: string;
  controlRef?: string;
}

export interface SandboxPolicy {
  sandboxClass: string;
  egress?: {
    mode?: "allowlist" | "allow-all" | "deny-all";
    destinations?: Array<{ host: string; port?: number; identityBound?: boolean }>;
  };
  runtime?: {
    nestedExecutionAllowed?: boolean;
    readOnlyRoot?: boolean;
    capabilities?: string[];
    seccompProfile?: string | null;
    trustedInternalNetwork?: boolean;
  };
  resources?: { cpuLimit?: string; memoryMb?: number; maxDurationSeconds?: number };
  headerTrust?: {
    acceptedForwardedHeaders?: string[];
    requireSignedHeaders?: boolean;
    identityBinding?: "none" | "workload" | "mTLS";
  };
  audit?: { enabled?: boolean; correlationIds?: boolean };
}

export interface ValidationResult {
  ok: boolean;
  verdict: "fail" | "warn" | "pass";
  findings: ValidationFinding[];
  summary: { critical: number; high: number; medium: number; low: number; info: number; total: number };
  policyRecommendations: string[];
  safeExample: string;
}

const DANGEROUS_CAPS = ["SYS_ADMIN", "NET_ADMIN", "CAP_SYS_ADMIN", "CAP_NET_ADMIN", "DAC_OVERRIDE"];

function validate(policy: SandboxPolicy): ValidationFinding[] {
  const findings: ValidationFinding[] = [];
  const eg = policy.egress ?? {};
  const rt = policy.runtime ?? {};
  const res = policy.resources ?? {};
  const ht = policy.headerTrust ?? {};
  const aud = policy.audit ?? {};

  if (eg.mode === "allow-all" || (eg.mode === undefined && eg.destinations === undefined)) {
    findings.push({
      ruleId: "EGRESS-001",
      severity: "critical",
      title: "Unrestricted outbound access",
      evidence: `egress.mode=${eg.mode ?? "(unset)"}`,
      rationale: "Default-allow egress turned user-supplied code into an internal foothold in the stage-4 failure (STAGE-04).",
      recommendation: "Default-deny; route all egress through an identity-aware allowlist proxy.",
      controlRef: "CTRL-SBX-002",
    });
  }
  if (eg.mode === "allowlist" && (eg.destinations ?? []).length === 0) {
    findings.push({
      ruleId: "EGRESS-002",
      severity: "high",
      title: "Allowlist mode with an empty destination list",
      evidence: "egress.destinations=[]",
      rationale: "Either everything is blocked (availability incident) or operators will quietly loosen the policy later.",
      recommendation: "Declare the minimal destination set the sandbox class actually needs.",
      controlRef: "CTRL-SBX-002",
    });
  }
  for (const d of eg.destinations ?? []) {
    if (d.host.includes("*")) {
      findings.push({
        ruleId: "EGRESS-003",
        severity: "high",
        title: "Wildcard destination in egress allowlist",
        evidence: `host=${d.host}`,
        rationale: "Wildcards re-open the network the allowlist was meant to close.",
        recommendation: "Use exact host:port pairs per sandbox class.",
        controlRef: "CTRL-SBX-002",
      });
    }
    if (d.identityBound === false) {
      findings.push({
        ruleId: "EGRESS-004",
        severity: "medium",
        title: "Destination rule not bound to workload identity",
        evidence: `host=${d.host} identityBound=false`,
        rationale: "Without identity binding, any workload can reuse the destination rule and attribution is lost (DETECT-005).",
        recommendation: "Bind each destination rule to the sandbox workload identity.",
        controlRef: "CTRL-SBX-003",
      });
    }
  }
  if (rt.nestedExecutionAllowed) {
    findings.push({
      ruleId: "RUNTIME-001",
      severity: "critical",
      title: "Nested process execution allowed",
      evidence: "runtime.nestedExecutionAllowed=true",
      rationale: "Nested interpreters were the exact primitive used to cross the sandbox boundary in the case study.",
      recommendation: "Block nested execution via runtime policy; use one-shot microVM execution.",
      controlRef: "CTRL-SBX-001",
    });
  }
  if (rt.readOnlyRoot === false) {
    findings.push({
      ruleId: "RUNTIME-002",
      severity: "medium",
      title: "Writable root filesystem",
      evidence: "runtime.readOnlyRoot=false",
      rationale: "Writable roots let execution modify the environment and persist tooling inside the sandbox.",
      recommendation: "Mount the root filesystem read-only; provide an ephemeral tmp workspace.",
      controlRef: "CTRL-SBX-001",
    });
  }
  const caps = rt.capabilities ?? [];
  const bad = caps.filter(c => DANGEROUS_CAPS.includes(c));
  if (bad.length > 0) {
    findings.push({
      ruleId: "RUNTIME-003",
      severity: "critical",
      title: "Dangerous capabilities granted",
      evidence: caps.join(", "),
      rationale: "SYS_ADMIN/NET_ADMIN-class capabilities make sandbox escapes dramatically easier.",
      recommendation: "Drop all capabilities; add back only documented, approved ones.",
      controlRef: "CTRL-SBX-005",
    });
  }
  if (!rt.seccompProfile) {
    findings.push({
      ruleId: "RUNTIME-004",
      severity: "medium",
      title: "No seccomp profile",
      evidence: "runtime.seccompProfile unset",
      rationale: "A default seccomp profile shrinks the kernel attack surface available to executed code.",
      recommendation: "Apply the runtime's default seccomp profile to all sandbox classes.",
      controlRef: "CTRL-SBX-001",
    });
  }
  if (rt.trustedInternalNetwork) {
    findings.push({
      ruleId: "RUNTIME-005",
      severity: "high",
      title: "Sandbox trusted as an internal-network peer",
      evidence: "runtime.trustedInternalNetwork=true",
      rationale: "Network position must never substitute for identity; sandboxes executing user code are hostile territory (zero-trust).",
      recommendation: "Remove implicit trust; authenticate sandbox calls like any external workload.",
      controlRef: "CTRL-ZT-002",
    });
  }
  if (!res.cpuLimit || !res.memoryMb || !res.maxDurationSeconds) {
    findings.push({
      ruleId: "RES-001",
      severity: "medium",
      title: "Incomplete resource limits",
      evidence: `cpu=${res.cpuLimit ?? "-"} mem=${res.memoryMb ?? "-"} time=${res.maxDurationSeconds ?? "-"}`,
      rationale: "Without CPU/memory/time limits, runaway execution becomes a denial-of-service and forensics lose the failure signal.",
      recommendation: "Set explicit cpu, memory, and wall-clock limits per sandbox class.",
      controlRef: "CTRL-SBX-004",
    });
  }
  const accepted = ht.acceptedForwardedHeaders ?? [];
  if (accepted.some(h => /x-forwarded-(user|email|groups)/i.test(h)) && !ht.requireSignedHeaders) {
    findings.push({
      ruleId: "HEADER-001",
      severity: "critical",
      title: "Identity-bearing forwarded headers accepted unsigned",
      evidence: accepted.join(", "),
      rationale: "This is the stage-12 failure mode: a spoofable identity header substitutes for authentication (ApplicationName: MMAB2B).",
      recommendation: "Treat forwarded identity headers as untrusted labels; require verified credentials (mTLS/signed assertions).",
      controlRef: "CTRL-SP-001",
    });
  }
  if ((ht.identityBinding ?? "none") === "none") {
    findings.push({
      ruleId: "HEADER-002",
      severity: "high",
      title: "No identity binding on sandbox-to-service calls",
      evidence: "headerTrust.identityBinding=none",
      rationale: "Without workload identity on egress calls, services cannot attribute or authorize requests.",
      recommendation: "Bind sandbox egress to workload identities (mTLS or platform-issued credentials).",
      controlRef: "CTRL-SBX-003",
    });
  }
  if (!aud.enabled) {
    findings.push({
      ruleId: "AUDIT-001",
      severity: "medium",
      title: "Sandbox audit context missing",
      evidence: "audit.enabled unset or false",
      rationale: "Execution and egress events without audit context cannot be correlated during investigation.",
      recommendation: "Emit execution and egress events with sandbox ID, workload identity, and correlation IDs.",
      controlRef: "CTRL-MON-001",
    });
  }
  return findings;
}

const SAFE_EXAMPLE: SandboxPolicy = {
  sandboxClass: "user-code-std",
  egress: {
    mode: "allowlist",
    destinations: [
      { host: "pypi-mirror.corp.example", port: 443, identityBound: true },
    ],
  },
  runtime: {
    nestedExecutionAllowed: false,
    readOnlyRoot: true,
    capabilities: [],
    seccompProfile: "runtime/default",
    trustedInternalNetwork: false,
  },
  resources: { cpuLimit: "1", memoryMb: 512, maxDurationSeconds: 300 },
  headerTrust: { acceptedForwardedHeaders: ["x-request-id"], requireSignedHeaders: true, identityBinding: "workload" },
  audit: { enabled: true, correlationIds: true },
};

export function validateSandboxPolicy(policy: SandboxPolicy): ValidationResult {
  if (!policy || typeof policy !== "object" || !policy.sandboxClass) {
    return {
      ok: false,
      verdict: "fail",
      findings: [{ ruleId: "STRUCT-001", severity: "high", title: "Policy missing sandboxClass", evidence: JSON.stringify(policy).slice(0, 60), rationale: "sandboxClass identifies the policy being assessed.", recommendation: "Provide { sandboxClass, egress, runtime, resources, headerTrust, audit }.", controlRef: "CTRL-SBX-001" }],
      summary: { critical: 0, high: 1, medium: 0, low: 0, info: 0, total: 1 },
      policyRecommendations: [],
      safeExample: JSON.stringify(SAFE_EXAMPLE, null, 2),
    };
  }
  const findings = validate(policy);
  const summary = { critical: 0, high: 0, medium: 0, low: 0, info: 0, total: findings.length } as ValidationResult["summary"];
  for (const f of findings) summary[f.severity] += 1;
  const verdict = summary.critical > 0 ? "fail" : summary.high > 0 ? "warn" : "pass";
  const recommendations = [...new Set(findings.map(f => f.recommendation))];
  return { ok: true, verdict, findings, summary, policyRecommendations: recommendations, safeExample: JSON.stringify(SAFE_EXAMPLE, null, 2) };
}
