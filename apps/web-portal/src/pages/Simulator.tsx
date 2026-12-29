import { useMemo, useState } from "react";
import { ResilienceSim } from "../lib/resilience";
import { registry, CATEGORY_LABELS } from "../lib/registry";
import { useLocal } from "../lib/store";
import { downloadText } from "../lib/store";
import { Btn, Callout, Card, Chip, Progress, SectionTitle, Toggle } from "../components/ui";

const sim = new ResilienceSim();

export default function Simulator() {
  const [presetId, setPresetId] = useState("PRESET-001");
  const [scenarioId, setScenarioId] = useState("SIM-001");
  const [deployed, setDeployed] = useLocal<string[]>("sim-deployed", []);
  const [failed, setFailed] = useLocal<string[]>("sim-failed", []);
  const [category, setCategory] = useState<string>("IAM");

  const deployedSet = useMemo(() => new Set(deployed), [deployed]);
  const failedSet = useMemo(() => new Set(failed), [failed]);

  const result = useMemo(() => sim.simulate(scenarioId, deployedSet, failedSet), [scenarioId, deployedSet, failedSet]);
  const scenario = registry.resilience.scenarios.find(s => s.id === scenarioId)!;

  const applyPreset = (id: string) => {
    setPresetId(id);
    const p = sim.preset(id);
    setDeployed([...p]);
    setFailed([]);
  };

  const reset = () => { setDeployed([]); setFailed([]); setPresetId("PRESET-001"); };

  const toggleDeployed = (cid: string) =>
    setDeployed(prev => prev.includes(cid) ? prev.filter(c => c !== cid) : [...prev, cid]);
  const toggleFailed = (cid: string) => {
    if (!deployedSet.has(cid)) return;
    setFailed(prev => prev.includes(cid) ? prev.filter(c => c !== cid) : [...prev, cid]);
  };

  const exportJson = () => downloadText(`simulation-${scenarioId}.json`, JSON.stringify(result, null, 2), "application/json");

  const categories = [...new Set(registry.controls.map(c => c.category))].sort();
  const controlsInCategory = registry.controls.filter(c => c.category === category);

  return (
    <div className="space-y-5">
      <SectionTitle sub="Deploy controls, simulate failures, and observe exposure and blast radius — computed from the registry's documented dependency model.">
        Enterprise architecture resilience simulator
      </SectionTitle>

      <Callout title="Educational indicator — not a calibrated risk measurement" tone="warn">
        Exposure scores derive from this registry's dependency model with documented assumptions; they are teaching
        signals, not real-world risk values. <a className="underline" href="https://github.com" onClick={e => e.preventDefault()}>Assumptions</a> are listed below the results.
      </Callout>

      <div className="grid gap-4 lg:grid-cols-[1fr_1fr]">
        <Card>
          <h3 className="font-semibold text-[var(--accent)]">Scenario</h3>
          <select value={scenarioId} onChange={e => setScenarioId(e.target.value)} aria-label="Failure scenario"
            className="mt-2 w-full rounded-lg border border-[var(--line)] bg-[var(--panel)] px-3 py-2 text-sm">
            {registry.resilience.scenarios.map(s => <option key={s.id} value={s.id}>{s.id} — {s.name}</option>)}
          </select>
          <p className="mt-2 text-sm text-[var(--muted)]">{scenario.failureDescription}</p>
          <p className="mt-1 text-xs text-[var(--muted)]">Entry components: {scenario.componentIds.join(", ")}</p>
          <p className="mt-2 text-xs text-[var(--muted)]">Registry expectation: {scenario.expectedExposure}</p>

          <h3 className="mt-5 font-semibold text-[var(--accent)]">Presets</h3>
          <div className="mt-2 flex flex-wrap gap-2">
            {registry.resilience.presets.map(p => (
              <button key={p.id} onClick={() => applyPreset(p.id)}
                className={`rounded-lg border px-2.5 py-1 text-xs ${presetId === p.id ? "border-teal-500 text-[var(--accent)]" : "border-[var(--line)] text-[var(--muted)]"}`}
                title={p.description}>
                {p.name}
              </button>
            ))}
            <Btn variant="ghost" onClick={reset}>Reset</Btn>
          </div>
        </Card>

        <Card>
          <h3 className="font-semibold text-[var(--accent)]">Results</h3>
          <div className="mt-3">
            <Progress value={result.exposureScore} label="Exposure score" />
          </div>
          <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
            <div className="rounded-lg border border-[var(--line)] p-2.5">
              <dt className="text-xs text-[var(--muted)]">Reachable components</dt>
              <dd className="text-lg font-bold">{result.reachableCount}/{registry.components.length}</dd>
            </div>
            <div className="rounded-lg border border-[var(--line)] p-2.5">
              <dt className="text-xs text-[var(--muted)]">Blast radius (weighted)</dt>
              <dd className="text-lg font-bold">{result.blastRadius}</dd>
            </div>
            <div className="rounded-lg border border-[var(--line)] p-2.5">
              <dt className="text-xs text-[var(--muted)]">Detection coverage</dt>
              <dd className="text-lg font-bold">{Math.round(result.detection.averageCoverage * 100)}%</dd>
            </div>
            <div className="rounded-lg border border-[var(--line)] p-2.5">
              <dt className="text-xs text-[var(--muted)]">Failed controls</dt>
              <dd className="text-lg font-bold">{result.failedControls.length}</dd>
            </div>
          </dl>
          <details className="mt-3 text-sm">
            <summary className="cursor-pointer text-[var(--accent2)]">Reachable components ({result.reachableComponents.length})</summary>
            <ul className="mt-2 space-y-1 text-xs text-[var(--muted)]">
              {result.reachableComponents.map(cid => (
                <li key={cid}><Chip tone={failedSet.size ? "warn" : "muted"}>{sim.componentInfo(cid)?.criticality}</Chip> {cid} — {sim.componentInfo(cid)?.name}</li>
              ))}
            </ul>
          </details>
          <details className="mt-2 text-sm">
            <summary className="cursor-pointer text-[var(--accent2)]">Barriers still missing ({result.barriersRemaining.length})</summary>
            <p className="mt-2 text-xs text-[var(--muted)]">{result.barriersRemaining.join(", ") || "none — all preventive controls for reached stages deployed"}</p>
          </details>
          <div className="mt-3 flex gap-2">
            <Btn variant="ghost" onClick={exportJson}>Export result (JSON)</Btn>
          </div>
        </Card>
      </div>

      <Card>
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="font-semibold text-[var(--accent)]">Control palette</h3>
          <span className="text-xs text-[var(--muted)]">deployed: {deployedSet.size} · failed: {failedSet.size} (a failed control must be deployed first)</span>
          <div className="ml-auto flex flex-wrap gap-1.5">
            {categories.map(cat => (
              <button key={cat} onClick={() => setCategory(cat)}
                className={`rounded-lg border px-2 py-0.5 text-xs ${category === cat ? "border-teal-500 text-[var(--accent)]" : "border-[var(--line)] text-[var(--muted)]"}`}>
                {CATEGORY_LABELS[cat] ?? cat}
              </button>
            ))}
          </div>
        </div>
        <div className="mt-3 grid gap-2 text-xs md:grid-cols-2 xl:grid-cols-3">
          {controlsInCategory.map(c => {
            const isDeployed = deployedSet.has(c.id);
            const isFailed = failedSet.has(c.id);
            return (
              <div key={c.id} className={`rounded-lg border p-2 ${isFailed ? "border-red-600 bg-red-950/30" : isDeployed ? "border-teal-600 bg-teal-950/30" : "border-[var(--line)]"}`}>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-mono text-[var(--ink)]">{c.id}</p>
                    <p className="text-[var(--muted)]">{c.name}</p>
                  </div>
                  <div className="flex shrink-0 flex-col gap-1">
                    <Toggle checked={isDeployed} onChange={() => toggleDeployed(c.id)} label="deploy" />
                    <Toggle checked={isFailed} onChange={() => toggleFailed(c.id)} label="fail" />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </Card>

      <Card className="text-xs text-[var(--muted)]">
        <h3 className="mb-2 font-semibold text-[var(--ink)]">Documented assumptions</h3>
        <ul className="list-disc space-y-1 pl-5">
          {registry.resilience.assumptions.map(a => <li key={a}>{a}</li>)}
        </ul>
      </Card>
    </div>
  );
}
