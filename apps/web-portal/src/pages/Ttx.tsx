import { useState } from "react";
import { registry, stageById } from "../lib/registry";
import { downloadText, useLocal, useMastery } from "../lib/store";
import { Btn, Card, Chip, SectionTitle } from "../components/ui";

const ROLES = [
  { name: "Incident Commander", duties: "Owns the decision timeline, assigns owners, keeps evidence-before-containment discipline." },
  { name: "IAM / Platform Lead", duties: "Federation trust, session revocation, privileged access, directory changes." },
  { name: "AI / MCP Architect", duties: "Agent and MCP containment, credential broker, tool-scope decisions." },
  { name: "DBA / Data Owner", duties: "Warehouse containment, linked-server decisions, data-owner risk acceptance." },
  { name: "SOC / Detection Lead", duties: "Evidence preservation, correlation, detection hypotheses, forensics handoff." },
  { name: "Executive Communications Lead", duties: "Business impact framing, regulator/notification posture, internal comms." },
];

interface Decision { id: string; wave: string; inject: string; decision: string; owner: string; ts: string }

export default function Ttx() {
  const [waveId, setWaveId] = useState("TTXW-1");
  const [decisions, setDecisions] = useLocal<Decision[]>("ttx-decisions", []);
  const [draft, setDraft] = useState({ inject: "", decision: "", owner: "" });
  const { mark } = useMastery();

  const wave = registry.ttxWaves.find(w => w.id === waveId)!;
  const injects = registry.ttxInjects.filter(i => i.waveId === waveId);

  const addDecision = () => {
    if (!draft.decision.trim() || !draft.inject) return;
    setDecisions(prev => [...prev, { id: `D-${String(prev.length + 1).padStart(3, "0")}`, wave: waveId, ...draft, ts: new Date().toISOString() }]);
    setDraft({ inject: "", decision: "", owner: "" });
    mark("ttxDone", waveId);
  };

  const exportJson = () => downloadText("ttx-decision-log.json", JSON.stringify(decisions, null, 2), "application/json");
  const exportMd = () => downloadText("ttx-decision-log.md", [
    "# TTX decision log", "",
    ...decisions.map(d => `- **${d.id}** [${d.wave}] ${d.inject}: ${d.decision} — owner: ${d.owner || "unassigned"} — ${d.ts}`),
  ].join("\n"), "text/markdown");

  return (
    <div className="space-y-5">
      <SectionTitle sub="Five waves, twelve injects. Focus: containment, governance, communications, evidence preservation, recovery, business continuity.">
        Enterprise incident tabletop exercise
      </SectionTitle>

      <div className="flex flex-wrap gap-2">
        {registry.ttxWaves.map(w => (
          <button key={w.id} onClick={() => setWaveId(w.id)}
            className={`rounded-lg border px-3 py-1.5 text-sm ${waveId === w.id ? "border-teal-500 text-[var(--accent)]" : "border-[var(--line)] text-[var(--muted)]"}`}>
            Wave {w.number}: {w.title}
          </button>
        ))}
      </div>

      <Card>
        <p className="text-sm text-[var(--muted)]">{wave.description}</p>
        <p className="mt-2 text-xs text-[var(--muted)]">Stages: {wave.stageIds.map(sid => `${sid} (${stageById.get(sid)?.title})`).join(" · ")}</p>
        {wave.complications?.length ? (
          <p className="mt-1 text-xs text-amber-300">Complications: {wave.complications.join(" · ")}</p>
        ) : null}
      </Card>

      <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
        <div className="space-y-4">
          {injects.map(inj => (
            <Card key={inj.id}>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-semibold text-[var(--accent)]">{inj.title}</h3>
                <Chip tone="danger">{inj.id}</Chip>
              </div>
              <p className="mt-2 text-sm text-[var(--muted)]">{inj.body}</p>
              <p className="mt-2 text-sm"><span className="font-semibold text-amber-300">Decision required: </span>{inj.decisionRequired}</p>
              <details className="mt-2 text-sm">
                <summary className="cursor-pointer text-[var(--accent2)]">Expected discussion & evaluation</summary>
                <ul className="mt-1 list-disc space-y-0.5 pl-5 text-xs text-[var(--muted)]">
                  {inj.expectedDiscussion.map(d => <li key={d}>{d}</li>)}
                </ul>
                <p className="mt-1 text-xs text-[var(--muted)]">Evaluation: {inj.evaluation}</p>
              </details>
            </Card>
          ))}
          {wave.facilitatorGuidance && (
            <Card className="border-teal-800/50">
              <h3 className="font-semibold text-teal-300">Facilitator guidance (wave {wave.number})</h3>
              <p className="mt-1 text-sm text-[var(--muted)]">{wave.facilitatorGuidance}</p>
              <ul className="mt-2 list-disc space-y-0.5 pl-5 text-xs text-[var(--muted)]">
                {wave.evaluationCriteria?.map(c => <li key={c}>{c}</li>)}
              </ul>
            </Card>
          )}
        </div>

        <div className="space-y-4">
          <Card>
            <h3 className="font-semibold text-[var(--accent)]">Roles</h3>
            <ul className="mt-2 space-y-2 text-xs">
              {ROLES.map(r => (
                <li key={r.name}>
                  <p className="font-semibold text-[var(--ink)]">{r.name}</p>
                  <p className="text-[var(--muted)]">{r.duties}</p>
                </li>
              ))}
            </ul>
          </Card>

          <Card>
            <h3 className="font-semibold text-[var(--accent)]">Decision log</h3>
            <div className="mt-2 space-y-2 text-sm">
              <select value={draft.inject} onChange={e => setDraft(d => ({ ...d, inject: e.target.value }))} aria-label="Inject"
                className="w-full rounded-lg border border-[var(--line)] bg-[var(--panel)] px-2 py-1.5 text-xs">
                <option value="">Select inject…</option>
                {registry.ttxInjects.map(i => <option key={i.id} value={i.id}>{i.id} — {i.title}</option>)}
              </select>
              <textarea value={draft.decision} onChange={e => setDraft(d => ({ ...d, decision: e.target.value }))}
                rows={3} placeholder="What did the team decide, and why?" aria-label="Decision"
                className="w-full rounded-lg border border-[var(--line)] bg-[var(--panel)] p-2 text-xs" />
              <input value={draft.owner} onChange={e => setDraft(d => ({ ...d, owner: e.target.value }))}
                placeholder="Named owner" aria-label="Owner"
                className="w-full rounded-lg border border-[var(--line)] bg-[var(--panel)] px-2 py-1.5 text-xs" />
              <Btn onClick={addDecision} disabled={!draft.decision.trim() || !draft.inject}>Record decision</Btn>
            </div>
            <ul className="mt-3 max-h-52 space-y-1 overflow-y-auto text-xs text-[var(--muted)]">
              {decisions.map(d => (
                <li key={d.id} className="rounded border border-[var(--line)] p-1.5">
                  <span className="text-[var(--accent2)]">{d.id}</span> [{d.wave}] {d.inject}: {d.decision} <em>({d.owner || "unassigned"})</em>
                </li>
              ))}
              {decisions.length === 0 && <li>No decisions recorded yet.</li>}
            </ul>
            <div className="mt-3 flex gap-2">
              <Btn variant="ghost" onClick={exportJson}>Export JSON</Btn>
              <Btn variant="ghost" onClick={exportMd}>Export Markdown</Btn>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
