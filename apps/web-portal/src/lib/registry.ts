/** Registry access layer — the portal consumes the canonical registry, never a hand-copied version. */
import registryJson from "../data/registry.json";
import type { ChapterMeta, Control, Registry, Stage } from "./types";

export const registry = registryJson as unknown as Registry;

export const stageById = new Map<string, Stage>(registry.stages.map(s => [s.id, s]));
export const stageByNumber = registry.stages
  .map((s, i) => [s, i + 1] as const)
  .reduce<Map<number, Stage>>((m, [s, n]) => m.set(n, s), new Map());

export const controlById = new Map<string, Control>(registry.controls.map(c => [c.id, c]));

export function controlsByIds(ids: string[]): Control[] {
  return ids.map(id => controlById.get(id)).filter((c): c is Control => Boolean(c));
}

export function chapterFor(stage: Stage): ChapterMeta | undefined {
  return registry.publications.book.chapters.find(c => c.id === stage.mappings.chapterId);
}

export function labById(id: string) {
  return registry.labs.find(l => l.id === id);
}

export function detectionById(id: string) {
  return registry.detections.find(d => d.id === id);
}

export function withBase(path: string): string {
  const base = import.meta.env.BASE_URL ?? "/";
  return base.endsWith("/") ? `${base}${path.replace(/^\//, "")}` : `${base}/${path.replace(/^\//, "")}`;
}

/** Control-category display metadata. */
export const CATEGORY_LABELS: Record<string, string> = {
  IAM: "Identity & Access", ORCH: "Orchestration", API: "API & Gateway", SBX: "Sandbox & Isolation",
  CACHE: "Cache & Search", SEC: "Secrets & Config", MCP: "MCP & Agents", RAG: "RAG & Knowledge",
  DATA: "Database & Warehouse", MID: "Middleware", SP: "Sensitive Data", IR: "Incident Response",
  ZT: "Zero Trust", MON: "Monitoring & Detection",
};
