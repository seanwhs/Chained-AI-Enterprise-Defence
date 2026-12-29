import { useState } from "react";
import { registry, controlsByIds } from "../lib/registry";
import { Card, Chip, SectionTitle, Tabs } from "../components/ui";

const DOMAINS = [
  { id: "agent", label: "Agent security" },
  { id: "mcp", label: "MCP" },
  { id: "rag", label: "RAG & knowledge bases" },
  { id: "model-prompt", label: "Model & prompt" },
  { id: "data-privacy", label: "AI data & privacy" },
  { id: "infrastructure", label: "AI infrastructure" },
] as const;

export default function ThreatModel() {
  const [domain, setDomain] = useState<string>("agent");
  const threats = registry.aiThreats.filter(t => t.domain === domain);

  return (
    <div className="space-y-5">
      <SectionTitle sub={`${registry.aiThreats.length} threats across six domains, mapped to controls, case-study stages, and frameworks (OWASP LLM Top 10 2025, NIST AI RMF, MITRE ATLAS at family level).`}>
        AI-specific threat model
      </SectionTitle>

      <Tabs tabs={DOMAINS.map(d => ({ id: d.id, label: d.label }))} active={domain} onChange={setDomain} />

      <div className="space-y-4">
        {threats.map(t => (
          <Card key={t.id} className="text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-semibold text-[var(--accent)]">{t.title}</h3>
              <Chip tone="danger">{t.id}</Chip>
              {t.stageIds.map(sid => <Chip key={sid} tone="muted">{sid}</Chip>)}
            </div>
            <p className="mt-2 text-[var(--muted)]">{t.description}</p>
            <p className="mt-2"><span className="font-semibold text-teal-300">Defensive posture: </span><span className="text-[var(--muted)]">{t.defensiveNotes}</span></p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {controlsByIds(t.controlIds).map(c => (
                <span key={c.id} title={c.summary} className="cursor-help"><Chip tone="accent">{c.id}</Chip></span>
              ))}
            </div>
            {t.frameworkMappings?.length ? (
              <ul className="mt-2 space-y-0.5 text-xs text-[var(--muted)]">
                {t.frameworkMappings.map(fm => <li key={fm.framework + fm.item}>{fm.framework} — {fm.item}</li>)}
              </ul>
            ) : null}
          </Card>
        ))}
      </div>

      <Card className="text-xs text-[var(--muted)]">
        Deliverables derived from this model live in the repo: AI trust-boundary diagram and attack tree (visualizer),
        defensive control matrix (registry controls), AI security testing checklist and incident playbook (workbook labs
        10–11, 17), and the AI risk register (registry aiThreats). Framework names are cited at family level; verify
        current versions at the linked sources in <b>References</b> before relying on them in an audit.
      </Card>
    </div>
  );
}
