import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { registry, controlsByIds, stageByNumber } from "../lib/registry";
import { useLocal, type LearningMode } from "../lib/store";
import { Card, Chip, SectionTitle, Callout } from "../components/ui";

const CATEGORY_TONES: Record<string, "danger" | "warn" | "accent" | "default"> = {
  "identity-trust": "danger", "orchestration-governance": "warn", "information-disclosure": "warn",
  "isolation-failure": "danger", "secrets-management": "warn", "ai-authorization": "danger",
  "database-identity": "warn", "cross-system-trust": "danger", "middleware-exposure": "warn", "sensitive-data": "danger",
};

function ControlGroup({ title, ids }: { title: string; ids: string[] }) {
  const controls = controlsByIds(ids);
  if (!controls.length) return null;
  return (
    <div>
      <p className="mt-2 text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">{title}</p>
      <div className="mt-1 flex flex-wrap gap-1.5">
        {controls.map(c => (
          <span key={c.id} title={`${c.name} — ${c.summary}`} className="cursor-help">
            <Chip tone="accent">{c.id}</Chip>
          </span>
        ))}
      </div>
      <ul className="mt-1 space-y-0.5 text-xs text-[var(--muted)]">
        {controls.map(c => <li key={c.id}><span className="text-[var(--ink)]">{c.id}</span> — {c.name}</li>)}
      </ul>
    </div>
  );
}

export default function CaseStudy() {
  const location = useLocation();
  const [open, setOpen] = useState<string | null>("STAGE-01");
  const [mode] = useLocal<LearningMode>("mode", "analytical");

  useEffect(() => {
    const hash = location.hash.replace("#", "");
    if (hash.startsWith("step-")) {
      const num = Number(hash.slice(5));
      const stage = stageByNumber.get(num);
      if (stage) setOpen(stage.id);
      document.getElementById(hash)?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [location.hash]);

  return (
    <div className="space-y-6">
      <SectionTitle sub="Educational reconstruction of a chained enterprise security failure. All data is synthetic; no operational exploit detail is included.">
        The twelve-stage case study
      </SectionTitle>

      <Callout title="Safety note" tone="warn">
        Attack chains are described at the architectural level needed to understand weaknesses and defenses.
        There are no working payloads, extraction procedures, or access instructions in this material.
      </Callout>

      <div className="relative space-y-4 border-l-2 border-[var(--line)] pl-6">
        {registry.stages.map((stage, i) => {
          const m = stage.mappings;
          const isOpen = open === stage.id;
          return (
            <article key={stage.id} id={stage.anchor} className="scroll-mt-20">
              <button onClick={() => setOpen(isOpen ? null : stage.id)}
                className="absolute -left-[13px] mt-1.5 h-6 w-6 rounded-full border-2 border-[var(--line)] bg-[var(--hover)] text-xs font-bold text-[var(--accent)]"
                aria-expanded={isOpen} aria-controls={`${stage.id}-panel`}>
                {i + 1}
              </button>
              <Card className={isOpen ? "border-teal-700/60" : ""}>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-lg font-bold">Stage {i + 1}: {stage.title}</h3>
                  <Chip tone={CATEGORY_TONES[stage.failureCategory] ?? "default"}>{stage.failureCategory}</Chip>
                  <Chip tone="muted">{stage.id}</Chip>
                </div>
                <p className="mt-2 text-sm text-[var(--muted)]">{stage.summary}</p>

                {isOpen && (
                  <div id={`${stage.id}-panel`} className="mt-4 space-y-3 text-sm">
                    <div className="grid gap-3 md:grid-cols-2">
                      <div className="rounded-lg border border-[var(--line)] p-3">
                        <p className="text-xs font-semibold uppercase text-[var(--muted)]">Business impact</p>
                        <p className="mt-1 text-[var(--muted)]">{stage.impact.business}</p>
                      </div>
                      <div className="rounded-lg border border-[var(--line)] p-3">
                        <p className="text-xs font-semibold uppercase text-[var(--muted)]">Technical impact</p>
                        <p className="mt-1 text-[var(--muted)]">{stage.impact.technical}</p>
                      </div>
                    </div>

                    <div>
                      <p className="text-xs font-semibold uppercase text-[var(--muted)]">Root causes</p>
                      <ul className="mt-1 list-disc space-y-0.5 pl-5 text-[var(--muted)]">
                        {stage.rootCauses.map(rc => <li key={rc}>{rc}</li>)}
                      </ul>
                    </div>

                    <div>
                      <p className="text-xs font-semibold uppercase text-[var(--muted)]">Defensive architecture</p>
                      <p className="mt-1 text-[var(--muted)]">{stage.defensiveArchitecture}</p>
                    </div>

                    <div className="grid gap-x-6 md:grid-cols-2">
                      <ControlGroup title="Preventive controls" ids={stage.controls.preventive} />
                      <ControlGroup title="Detective controls" ids={stage.controls.detective} />
                      <ControlGroup title="Response measures" ids={stage.controls.responsive} />
                      <ControlGroup title="Recovery measures" ids={stage.controls.recovery} />
                    </div>

                    {mode !== "applied" && (
                      <div className="rounded-lg border border-[var(--line)] p-3">
                        <p className="text-xs font-semibold uppercase text-[var(--muted)]">Framework mappings</p>
                        <ul className="mt-1 space-y-0.5 text-xs text-[var(--muted)]">
                          {stage.frameworkMappings.map(fm => (
                            <li key={fm.framework + fm.item}><span className="text-[var(--ink)]">{fm.framework}</span> — {fm.item} <em>({fm.note})</em></li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {mode === "deep-dive" && (
                      <div className="grid gap-3 md:grid-cols-2">
                        <div className="rounded-lg border border-[var(--line)] p-3">
                          <p className="text-xs font-semibold uppercase text-[var(--muted)]">Verification &amp; acceptance</p>
                          <ul className="mt-1 space-y-1 text-xs text-[var(--muted)]">
                            {stage.verification.map(v => <li key={v.criterion}><span className="text-[var(--ink)]">{v.criterion}</span> — <em>{v.method}</em></li>)}
                          </ul>
                        </div>
                        <div className="rounded-lg border border-[var(--line)] p-3">
                          <p className="text-xs font-semibold uppercase text-[var(--muted)]">Traceability</p>
                          <p className="mt-1 text-xs leading-relaxed text-[var(--muted)]">
                            Chapter {m.chapterId} · Labs {m.workbookLabIds.join(", ") || "—"} · Tutorial {m.tutorialId} ·
                            Detections {m.detectionIds.join(", ")} · Telemetry {m.telemetryScenarioIds.join(", ")} ·
                            TTX {m.ttxWaveIds.join(", ") || "omitted (documented)"} · Sim {m.simulatorScenarioIds.join(", ")}
                          </p>
                        </div>
                      </div>
                    )}

                    <div className="flex flex-wrap gap-2 pt-1 text-xs">
                      <Link className="rounded-lg border border-[var(--line)] px-2.5 py-1 hover:border-teal-500" to="/visualizer">Graph: {m.graphAttackNodeId} → {m.graphDefenseNodeId}</Link>
                      <Link className="rounded-lg border border-[var(--line)] px-2.5 py-1 hover:border-teal-500" to="/soc">Investigations: {m.socInvestigationIds?.join(", ") || "—"}</Link>
                    </div>
                  </div>
                )}
              </Card>
            </article>
          );
        })}
      </div>

      <Card className="text-sm">
        <h3 className="font-semibold text-[var(--accent)]">The pattern</h3>
        <p className="mt-1 text-[var(--muted)]">
          Identity → orchestration → knowledge (recon) → isolation → cache → secrets → AI tool boundary →
          database identity → lateral trust → middleware → customer data. Every stage compounds the previous one;
          every stage has controls that break the chain. Explore them in the{" "}
          <Link className="underline" to="/visualizer">visualizer</Link> and practice breaking the chain in the{" "}
          <Link className="underline" to="/simulator">resilience simulator</Link>.
        </p>
      </Card>
    </div>
  );
}
