import { describe, expect, it } from "vitest";
import { HARDENED_POLICY, PERMISSIVE_POLICY } from "./fixtures";
import { validateSandboxPolicy } from "./index";

describe("sandbox egress and header-trust validator", () => {
  it("fails the permissive stage-4 style policy on every axis", () => {
    const result = validateSandboxPolicy(PERMISSIVE_POLICY as never);
    const rules = result.findings.map(f => f.ruleId);
    expect(result.verdict).toBe("fail");
    for (const rule of ["EGRESS-001", "RUNTIME-001", "RUNTIME-003", "RUNTIME-005", "RES-001", "HEADER-001", "HEADER-002", "AUDIT-001"]) {
      expect(rules, `${rule} should fire`).toContain(rule);
    }
  });

  it("passes the hardened policy", () => {
    const result = validateSandboxPolicy(HARDENED_POLICY as never);
    expect(result.verdict).toBe("pass");
    expect(result.summary.critical).toBe(0);
    expect(result.summary.high).toBe(0);
  });

  it("flags wildcard destinations and unbound rules in a partial policy", () => {
    const result = validateSandboxPolicy({
      sandboxClass: "partial",
      egress: { mode: "allowlist", destinations: [{ host: "*.corp.example", identityBound: false }] },
      runtime: { nestedExecutionAllowed: false, readOnlyRoot: true, capabilities: [], seccompProfile: "default" },
      resources: { cpuLimit: "2", memoryMb: 1024, maxDurationSeconds: 120 },
      headerTrust: { acceptedForwardedHeaders: [], requireSignedHeaders: true, identityBinding: "workload" },
      audit: { enabled: true, correlationIds: true },
    } as never);
    const rules = result.findings.map(f => f.ruleId);
    expect(rules).toContain("EGRESS-003");
    expect(rules).toContain("EGRESS-004");
    expect(result.verdict).toBe("warn");
  });

  it("rejects structurally invalid policies gracefully", () => {
    const result = validateSandboxPolicy({} as never);
    expect(result.ok).toBe(false);
    expect(result.findings[0].ruleId).toBe("STRUCT-001");
  });

  it("cites registry control IDs", () => {
    const result = validateSandboxPolicy(PERMISSIVE_POLICY as never);
    const refs = result.findings.map(f => f.controlRef).filter(Boolean);
    expect(refs).toContain("CTRL-SBX-002");
    expect(refs).toContain("CTRL-SP-001");
  });
});
