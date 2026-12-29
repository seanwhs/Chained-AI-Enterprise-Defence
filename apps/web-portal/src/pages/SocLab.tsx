import { useMemo, useState } from "react";
import telemetryData from "../data/telemetry.json";
import solutionsData from "../data/soc-solutions.json";
import { registry } from "../lib/registry";
import { downloadText, useLocal } from "../lib/store";
import { Btn, Callout, Card, Chip, SectionTitle } from "../components/ui";
import MarkdownDoc from "../components/MarkdownDoc";
import type { TelemetryEvent } from "../lib/types";

const events = telemetryData as TelemetryEvent[];

function field(ev: TelemetryEvent, name: string): string {
  const v = (ev as Record<string, unknown>)[name];
  return v === undefined || v === null ? "" : typeof v === "object" ? JSON.stringify(v) : String(v);
}

export default function SocLab() {
  const [q, setQ] = useState("");
  const [etype, setEtype] = useState<string>("all");
  const [selected, setSelected] = useState<TelemetryEvent | null>(null);
  const [invId, setInvId] = useState<string>("SOCINV-001");
  const [showSolution, setShowSolution] = useLocal<boolean>("soc-show-solution", false);
  const [notes, setNotes] = useLocal<Record<string, string>>("soc-notes", {});
  const [hypotheses, setHypotheses] = useLocal<Array<{ id: string; title: string; logic: string }>>("soc-hypotheses", []);
  const [hDraft, setHDraft] = useState({ title: "", logic: "" });
  const [evidence, setEvidence] = useLocal<string[]>("soc-evidence", []);

  const investigation = registry.socInvestigations.find(i => i.id === invId)!;

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return events.filter(ev => {
      if (etype !== "all" && ev.event_type !== etype) return false;
      if (!needle) return true;
      return JSON.stringify(ev).toLowerCase().includes(needle);
    });
  }, [q, etype]);

  const correlated = useMemo(() => {
    if (!selected?.correlation_id) return [];
    return events.filter(ev => ev.correlation_id === selected.correlation_id);
  }, [selected]);

  const addEvidence = (ev: TelemetryEvent) =>
    setEvidence(prev => prev.some(e => e === ev.event_id) ? prev.filter(x => x !== ev.event_id) : [...prev, ev.event_id]);

  const exportIncidentReport = () => {
    const evIds = new Set(evidence);
    const chosen = events.filter(ev => evIds.has(ev.event_id));
    const md = [
      "# Incident report (training exercise — synthetic data)",
      "",
      `Investigation: ${investigation.id} — ${investigation.name}`,
      `Generated: ${new Date().toISOString()}`,
      "",
      "## Scope and objectives",
      ...investigation.objectives.map(o => `- ${o}`),
      "",
      "## Investigator notes",
      notes[invId] || "(no notes recorded)",
      "",
      "## Detection hypotheses",
      ...(hypotheses.length ? hypotheses.map(h => `### ${h.title}\n\n\`\`\`sql\n${h.logic}\n\`\`\``) : ["(none recorded)"]),
      "",
      "## Evidence appendix",
      ...chosen.map(ev => `\`${ev.event_id}\` — ${ev.ts} — ${ev.event_type}\n\n\`\`\`json\n${JSON.stringify(ev, null, 2)}\n\`\`\``),
      "",
      "> All events are synthetic lab data. This report is a training artifact.",
    ].join("\n");
    downloadText(`incident-report-${invId}.md`, md, "text/markdown");
  };

  return (
    <div className="space-y-5">
      <SectionTitle sub={`${events.length} entirely synthetic events across 14 event types. Investigate, correlate, hypothesize, report. Guided and unguided modes included.`}>
        Synthetic SOC investigation environment
      </SectionTitle>

      <Callout title="Synthetic data only" tone="info">
        Every identity, hostname, address, and token here is fabricated for training. Query examples operate exclusively
        on this lab dataset.
      </Callout>

      <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
        <div className="space-y-4">
          <Card>
            <h3 className="font-semibold text-[var(--accent)]">Investigations</h3>
            <select value={invId} onChange={e => setInvId(e.target.value)} aria-label="Choose investigation"
              className="mt-2 w-full rounded-lg border border-[var(--line)] bg-[var(--panel)] px-3 py-2 text-sm">
              {registry.socInvestigations.map(i => <option key={i.id} value={i.id}>{i.id} — {i.name}</option>)}
            </select>
            <p className="mt-2 text-sm text-[var(--muted)]">{investigation.description}</p>
            <p className="mt-2 text-xs font-semibold uppercase text-[var(--muted)]">Objectives</p>
            <ul className="mt-1 list-disc space-y-0.5 pl-5 text-xs text-[var(--muted)]">
              {investigation.objectives.map(o => <li key={o}>{o}</li>)}
            </ul>
            <p className="mt-2 text-xs font-semibold uppercase text-[var(--muted)]">Guided questions</p>
            <ul className="mt-1 list-disc space-y-0.5 pl-5 text-xs text-[var(--muted)]">
              {investigation.guidedQuestions.map(o => <li key={o}>{o}</li>)}
            </ul>
            <p className="mt-2 text-xs text-[var(--muted)]">Relevant scenarios: {investigation.telemetryScenarioIds.join(", ")} · detections: {investigation.detectionIds.join(", ")}</p>
            <Btn className="mt-3" variant="ghost" onClick={() => setShowSolution(!showSolution)}>
              {showSolution ? "Hide" : "Show"} instructor solution
            </Btn>
          </Card>

          <Card>
            <h3 className="font-semibold text-[var(--accent)]">Detection hypothesis builder</h3>
            <input value={hDraft.title} onChange={e => setHDraft(d => ({ ...d, title: e.target.value }))}
              placeholder="Hypothesis title" aria-label="Hypothesis title"
              className="mt-2 w-full rounded-lg border border-[var(--line)] bg-[var(--panel)] px-3 py-1.5 text-sm" />
            <textarea value={hDraft.logic} onChange={e => setHDraft(d => ({ ...d, logic: e.target.value }))} rows={4}
              placeholder="SQL-like logic over the synthetic events (e.g. SELECT … WHERE signature_valid = false)…"
              aria-label="Detection logic"
              className="mt-2 w-full rounded-lg border border-[var(--line)] bg-[var(--field)] p-2 font-mono text-xs" />
            <div className="mt-2 flex gap-2">
              <Btn disabled={!hDraft.title.trim() || !hDraft.logic.trim()}
                onClick={() => { setHypotheses(prev => [...prev, { id: `H-${prev.length + 1}`, ...hDraft }]); setHDraft({ title: "", logic: "" }); }}>
                Save hypothesis
              </Btn>
              <Btn variant="ghost" disabled={!hypotheses.length} onClick={() => setHypotheses([])}>Clear all</Btn>
            </div>
            <ul className="mt-3 space-y-2 text-xs">
              {hypotheses.map(h => (
                <li key={h.id} className="rounded-lg border border-[var(--line)] p-2">
                  <p className="font-semibold text-[var(--ink)]">{h.id}: {h.title}</p>
                  <pre className="mt-1 overflow-x-auto text-[10.5px] text-[var(--muted)]">{h.logic}</pre>
                </li>
              ))}
            </ul>
          </Card>

          <Card>
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-[var(--accent)]">Evidence locker ({evidence.length})</h3>
              <Btn variant="ghost" onClick={exportIncidentReport}>Generate incident report</Btn>
            </div>
            <p className="mt-1 text-xs text-[var(--muted)]">Select events in the timeline to add them. The report includes your notes and hypotheses.</p>
          </Card>
        </div>

        <div className="space-y-4">
          <Card>
            <div className="flex flex-wrap items-center gap-2">
              <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search all fields (users, hosts, keys, commands…)…"
                aria-label="Search events"
                className="w-72 rounded-lg border border-[var(--line)] bg-[var(--panel)] px-3 py-1.5 text-sm" />
              <select value={etype} onChange={e => setEtype(e.target.value)} aria-label="Filter by event type"
                className="rounded-lg border border-[var(--line)] bg-[var(--panel)] px-2 py-1.5 text-sm">
                <option value="all">All event types</option>
                {[...new Set(events.map(ev => ev.event_type))].sort().map(t => <option key={t} value={t}>{t}</option>)}
              </select>
              <span className="text-xs text-[var(--muted)]">{filtered.length} / {events.length} events</span>
            </div>

            <div className="mt-3 max-h-80 overflow-y-auto rounded-lg border border-[var(--line)]">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 bg-[var(--panel)] text-[var(--muted)]">
                  <tr>
                    <th className="px-2 py-1.5">Time</th>
                    <th className="px-2 py-1.5">Type</th>
                    <th className="px-2 py-1.5">Who / what</th>
                    <th className="px-2 py-1.5">Detail</th>
                    <th className="px-2 py-1.5">Evidence</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.slice(0, 300).map(ev => {
                    const who = field(ev, "user") || field(ev, "actor") || field(ev, "login_name") || field(ev, "client_ip") || field(ev, "agent_identity") || field(ev, "application_name") || field(ev, "sandbox_id") || "";
                    const detail = field(ev, "command") || field(ev, "action") || field(ev, "path") || field(ev, "tool") || field(ev, "operation") || field(ev, "process") || field(ev, "query_class") || field(ev, "rule") || "";
                    const extra = field(ev, "key_pattern") || field(ev, "destination") || field(ev, "server") || field(ev, "record_class") || field(ev, "credential_name") || field(ev, "items") || "";
                    return (
                      <tr key={ev.event_id} onClick={() => setSelected(ev)}
                        className={`cursor-pointer border-t border-[var(--line)] hover:bg-[var(--hover)] ${selected?.event_id === ev.event_id ? "bg-teal-900/30" : ""}`}>
                        <td className="whitespace-nowrap px-2 py-1 text-[var(--muted)]">{ev.ts.slice(11, 19)}</td>
                        <td className="px-2 py-1 font-mono text-[var(--accent2)]">{ev.event_type}</td>
                        <td className="px-2 py-1">{who}</td>
                        <td className="px-2 py-1 text-[var(--muted)]">{detail} {extra}</td>
                        <td className="px-2 py-1">
                          <button onClick={e => { e.stopPropagation(); addEvidence(ev); }}
                            className="rounded border border-[var(--line)] px-1.5 py-0.5 text-[10px] hover:border-teal-500"
                            aria-label={`Toggle evidence for event ${ev.event_id}`}>
                            {evidence.includes(ev.event_id) ? "✓ in locker" : "+ add"}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {filtered.length > 300 && <p className="mt-1 text-xs text-[var(--muted)]">Showing first 300 — refine the search to narrow.</p>}
          </Card>

          {selected && (
            <Card>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-semibold text-[var(--accent)]">Selected event</h3>
                <Chip tone="muted">{selected.event_id}</Chip>
                <Chip tone="accent">corr: {selected.correlation_id}</Chip>
              </div>
              <pre className="mt-2 max-h-52 overflow-auto rounded-lg border border-[var(--line)] bg-[var(--field)] p-3 text-[11px]">{JSON.stringify(selected, null, 2)}</pre>
              {correlated.length > 1 && (
                <>
                  <p className="mt-3 text-xs font-semibold uppercase text-[var(--muted)]">Correlated events sharing this correlation_id ({correlated.length})</p>
                  <ul className="mt-1 space-y-1 text-xs">
                    {correlated.map(ev => (
                      <li key={ev.event_id}>
                        <button className="text-[var(--accent2)] hover:underline" onClick={() => setSelected(ev)}>
                          {ev.ts.slice(11, 19)} · {ev.event_type} · {field(ev, "action") || field(ev, "command") || field(ev, "rule") || field(ev, "tool") || field(ev, "query_class") || ""}
                        </button>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </Card>
          )}

          <Card>
            <h3 className="font-semibold text-[var(--accent)]">Investigation notes ({invId})</h3>
            <textarea value={notes[invId] ?? ""} onChange={e => setNotes(prev => ({ ...prev, [invId]: e.target.value }))}
              rows={5} placeholder="What did you observe? What correlates? What is known / assumed / unknown?"
              aria-label="Investigation notes"
              className="mt-2 w-full rounded-lg border border-[var(--line)] bg-[var(--field)] p-3 text-sm" />
          </Card>

          {showSolution && (
            <Card>
              <h3 className="font-semibold text-[var(--accent)]">Instructor solution</h3>
              <div id={`soc-${invId.toLowerCase()}`} className="mt-1">
                <MarkdownDoc md={extractSolution(solutionsData.md, invId)} />
              </div>
            </Card>
          )}

          <Card>
            <h3 className="font-semibold text-[var(--accent)]">Detection rule authoring exercise</h3>
            <p className="mt-1 text-xs text-[var(--muted)]">
              Write a Sigma-style rule for one of the lab scenarios (registry detections show the expected logic in
              SQL-like form). Paste your draft in the hypothesis builder above. Compare with the registry's DETECT-xxx
              logic before marking the investigation complete.
            </p>
          </Card>
        </div>
      </div>
    </div>
  );
}

function extractSolution(fullMd: string, invId: string): string {
  const marker = `## ${invId}`;
  const start = fullMd.indexOf(marker);
  if (start === -1) return fullMd;
  const next = fullMd.indexOf("\n## ", start + marker.length);
  return fullMd.slice(start, next === -1 ? undefined : next).trim();
}
