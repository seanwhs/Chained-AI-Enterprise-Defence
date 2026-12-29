import { describe, expect, it } from "vitest";
import { CLEAN_DOC_INPUT, POISONED_DOC } from "./fixtures";
import { scanDocument, scanText } from "./index";

describe("RAG pre-ingestion scanner", () => {
  it("blocks a poisoned document and names the injection pattern", () => {
    const result = scanText("faq-draft-042", POISONED_DOC);
    expect(result.verdict).toBe("block");
    expect(result.quarantineRecommendation).toBe(true);
    const rules = result.findings.map(f => f.ruleId);
    expect(rules).toContain("RAG-INJ-001");
    expect(rules).toContain("RAG-SENS-001");
  });

  it("allows a fully labeled clean document", () => {
    const result = scanDocument(CLEAN_DOC_INPUT);
    expect(result.verdict).toBe("allow");
    expect(result.summary.total).toBe(0);
  });

  it("flags missing classification and provenance on bare text", () => {
    const result = scanText("mystery-doc", "Totally harmless onboarding notes.");
    const rules = result.findings.map(f => f.ruleId);
    expect(rules).toContain("RAG-CLS-001");
    expect(rules).toContain("RAG-PROP-001");
    expect(rules).toContain("RAG-RET-001");
    expect(rules).toContain("RAG-AUD-001");
  });

  it("detects cross-tenant content", () => {
    const result = scanDocument({
      docId: "tenant-doc",
      content: 'Meeting notes: tenant "beta-corp" renewal is due March. Contact: billing@beta-corp.example',
      source: { url: "https://kb.corp.example/x", trusted: true },
      classification: "confidential",
      tenant: "alpha-corp",
      metadata: { retentionDays: 180, owner: "cs-team", auditId: "ing-2", format: "md" },
    });
    expect(result.findings.map(f => f.ruleId)).toContain("RAG-TNNT-001");
    expect(result.verdict).not.toBe("allow");
  });

  it("always includes the capability disclaimer", () => {
    for (const r of [scanText("a", "x"), scanDocument(CLEAN_DOC_INPUT)]) {
      expect(r.disclaimer).toMatch(/cannot guarantee/i);
      expect(r.report).toContain("cannot guarantee");
    }
  });
});
