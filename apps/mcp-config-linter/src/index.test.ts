import { describe, expect, it } from "vitest";
import { INSECURE_FIXTURE, HARDENED_FIXTURE } from "./fixtures";
import { formatReport, lintMcpConfig, lintMcpConfigText } from "./index";

describe("MCP configuration linter", () => {
  it("flags every insecure pattern in the stage-8 style fixture", () => {
    const result = lintMcpConfig(INSECURE_FIXTURE);
    const rules = result.findings.map(f => f.ruleId);
    expect(result.verdict).toBe("fail");
    for (const rule of ["MCP-AUTH-001", "MCP-SCOPE-001", "MCP-SCOPE-002", "MCP-TLS-001", "MCP-SEC-001", "MCP-AUD-001", "MCP-SESS-001", "MCP-CONF-001", "MCP-AUTHZ-001", "MCP-DYN-001", "MCP-DYN-002"]) {
      expect(rules, `${rule} should fire`).toContain(rule);
    }
    expect(result.findings.find(f => f.ruleId === "MCP-DYN-001")?.evidence).toContain("86400");
  });

  it("passes the hardened fixture with no critical or high findings", () => {
    const result = lintMcpConfig(HARDENED_FIXTURE);
    expect(result.verdict).toBe("pass");
    expect(result.summary.critical).toBe(0);
    expect(result.summary.high).toBe(0);
  });

  it("handles garbage input gracefully", () => {
    const result = lintMcpConfigText("not json {");
    expect(result.ok).toBe(false);
    expect(result.findings[0].ruleId).toBe("MCP-STRUCT-001");
    const array = lintMcpConfigText("[]");
    expect(array.ok).toBe(false);
  });

  it("references registry control IDs in remediation", () => {
    const result = lintMcpConfig(INSECURE_FIXTURE);
    const refs = result.findings.map(f => f.controlRef).filter(Boolean);
    expect(refs).toContain("CTRL-MCP-001");
    expect(refs).toContain("CTRL-MCP-003");
  });

  it("produces a deterministic markdown report with secure example", () => {
    const a = formatReport(lintMcpConfig(INSECURE_FIXTURE));
    const b = formatReport(lintMcpConfig(INSECURE_FIXTURE));
    expect(a).toBe(b);
    expect(a).toContain("# MCP Configuration Lint Report");
    expect(a).toContain("FAIL");
    expect(a).toContain("```json");
  });
});
