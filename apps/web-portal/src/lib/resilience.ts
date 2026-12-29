/** Resilience engine (TypeScript) — parity port of services/resilience-engine/engine.py.
 * Educational indicator model driven entirely by the canonical registry; see the
 * registry's resilience.assumptions for the documented limitations.
 */
import { registry } from "./registry";
import type { Control, Registry } from "./types";

const WEIGHT: Record<string, number> = { low: 1, medium: 2, high: 4, critical: 8 };

export interface SimResult {
  scenario: string;
  name: string;
  failureDescription: string;
  deployedControls: string[];
  failedControls: string[];
  entryComponents: string[];
  reachableComponents: string[];
  reachableCount: number;
  blastRadius: number;
  exposureScore: number;
  detection: { perAffectedStage: Record<string, number | null>; averageCoverage: number };
  barriersRemaining: string[];
  partialStages: Record<string, number>;
}

export class ResilienceSim {
  private reg: Registry;
  private components: Map<string, { criticality: string; name: string; trustZone: string }>;
  private adj: Map<string, string[]>;
  private stageComps: Map<string, string[]>;

  constructor(reg: Registry = registry) {
    this.reg = reg;
    this.components = new Map(reg.components.map(c => [c.id, { criticality: c.criticality, name: c.name, trustZone: c.trustZone }]));
    this.adj = new Map();
    for (const c of reg.components) {
      for (const dep of c.dependsOn ?? []) {
        if (!this.adj.has(dep)) this.adj.set(dep, []);
        this.adj.get(dep)!.push(c.id);
      }
    }
    this.stageComps = new Map();
    for (const c of reg.components) {
      for (const sid of c.stageIds) {
        const arr = this.stageComps.get(sid) ?? [];
        arr.push(c.id);
        this.stageComps.set(sid, arr);
      }
    }
    // stage-chain edges: stage i's components -> stage i+1's components
    const sids = reg.stages.map(s => s.id);
    for (let i = 0; i < sids.length - 1; i++) {
      for (const src of this.stageComps.get(sids[i]) ?? []) {
        const targets = this.stageComps.get(sids[i + 1]) ?? [];
        this.adj.set(src, [...(this.adj.get(src) ?? []), ...targets]);
      }
    }
  }

  defendedStages(deployed: Set<string>): { fully: Set<string>; partial: Record<string, number> } {
    const fully = new Set<string>();
    const partial: Record<string, number> = {};
    for (const s of this.reg.stages) {
      const prev = s.controls.preventive;
      if (prev.length === 0) continue;
      const have = prev.filter(c => deployed.has(c)).length;
      if (have === prev.length) fully.add(s.id);
      else partial[s.id] = Math.round((have / prev.length) * 100) / 100;
    }
    return { fully, partial };
  }

  reachable(entries: string[], deployed: Set<string>): Set<string> {
    const { fully } = this.defendedStages(deployed);
    const defendedNodes = new Set<string>();
    for (const sid of fully) for (const n of this.stageComps.get(sid) ?? []) defendedNodes.add(n);
    const seen = new Set<string>();
    const queue = [...entries];
    while (queue.length) {
      const node = queue.shift()!;
      if (seen.has(node)) continue;
      seen.add(node);
      if (defendedNodes.has(node)) continue; // fully defended stages do not propagate
      for (const nxt of this.adj.get(node) ?? []) queue.push(nxt);
    }
    return seen;
  }

  blast(compIds: Set<string>): number {
    let sum = 0;
    for (const id of compIds) sum += WEIGHT[this.components.get(id)?.criticality ?? "low"] ?? 1;
    return sum;
  }

  baselineBlast(): number {
    return this.blast(new Set(this.components.keys()));
  }

  exposure(compIds: Set<string>): number {
    const base = this.baselineBlast();
    return base === 0 ? 0 : Math.round((100 * this.blast(compIds)) / base);
  }

  detection(reached: Set<string>, effective: Set<string>): SimResult["detection"] {
    const perStage: Record<string, number | null> = {};
    let sum = 0, count = 0;
    for (const s of this.reg.stages) {
      const comps = this.stageComps.get(s.id) ?? [];
      if (!comps.some(c => reached.has(c))) continue;
      const det = s.controls.detective;
      if (det.length === 0) { perStage[s.id] = null; continue; }
      const frac = det.filter(c => effective.has(c)).length / det.length;
      perStage[s.id] = Math.round(frac * 100) / 100;
      sum += frac; count += 1;
    }
    return { perAffectedStage: perStage, averageCoverage: count ? Math.round((sum / count) * 100) / 100 : 0 };
  }

  simulate(scenarioId: string, deployed: Set<string>, failed: Set<string> = new Set()): SimResult {
    const scen = this.reg.resilience.scenarios.find(s => s.id === scenarioId);
    if (!scen) throw new Error(`Unknown scenario ${scenarioId}`);
    const effective = new Set([...deployed].filter(c => !failed.has(c)));
    const reached = this.reachable(scen.componentIds, effective);
    const { partial } = this.defendedStages(effective);
    const barriers = new Set<string>();
    for (const s of this.reg.stages) {
      const comps = this.stageComps.get(s.id) ?? [];
      if (comps.some(c => reached.has(c))) {
        for (const c of s.controls.preventive) if (!effective.has(c)) barriers.add(c);
      }
    }
    return {
      scenario: scenarioId,
      name: scen.name,
      failureDescription: scen.failureDescription,
      deployedControls: [...deployed].sort(),
      failedControls: [...failed].sort(),
      entryComponents: [...scen.componentIds],
      reachableComponents: [...reached].sort(),
      reachableCount: reached.size,
      blastRadius: this.blast(reached),
      exposureScore: this.exposure(reached),
      detection: this.detection(reached, effective),
      barriersRemaining: [...barriers].sort(),
      partialStages: partial,
    };
  }

  preset(presetId: string): Set<string> {
    const p = this.reg.resilience.presets.find(p => p.id === presetId);
    if (!p) throw new Error(`Unknown preset ${presetId}`);
    return new Set(p.controlIds);
  }

  componentInfo(id: string) {
    return this.components.get(id);
  }

  control(id: string): Control | undefined {
    return this.reg.controls.find(c => c.id === id);
  }
}
