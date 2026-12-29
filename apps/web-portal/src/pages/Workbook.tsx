import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { registry } from "../lib/registry";
import { useMastery } from "../lib/store";
import { Card, Chip, SectionTitle, Toggle } from "../components/ui";
import MarkdownDoc from "../components/MarkdownDoc";
import type { DocJson } from "../lib/types";

export default function Workbook() {
  const [params] = useSearchParams();
  const [current, setCurrent] = useState<string>(() => registry.labs.find(l => l.id === params.get("lab"))?.id ?? "LAB-001");
  const [doc, setDoc] = useState<DocJson | null>(null);
  const [loading, setLoading] = useState(false);
  const { mastery, mark } = useMastery();

  const lab = registry.labs.find(l => l.id === current)!;
  const num = String(lab.number).padStart(2, "0");

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    import(`../data/workbook/lab-${num}.json`)
      .then(mod => { if (!cancelled) setDoc(mod.default as DocJson); })
      .catch(() => { if (!cancelled) setDoc(null); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [num]);

  return (
    <div className="space-y-4">
      <SectionTitle sub={`${registry.labs.length} practical labs. Every lab includes a full defensive solution that explains the reasoning.`}>
        Companion workbook
      </SectionTitle>

      <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
        <Card className="no-print h-fit text-sm lg:sticky lg:top-16">
          <ol className="space-y-1">
            {registry.labs.map(l => (
              <li key={l.id}>
                <button onClick={() => setCurrent(l.id)}
                  className={`block w-full rounded px-2 py-1 text-left ${current === l.id ? "bg-teal-600/20 font-semibold text-[var(--accent)]" : "text-[var(--muted)] hover:text-[var(--ink)]"}`}>
                  {l.number}. {l.title} <span className="text-xs">({l.difficulty})</span>
                </button>
              </li>
            ))}
          </ol>
        </Card>

        <Card>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              <Chip tone="muted">{lab.id}</Chip>
              {lab.stageIds.map(sid => <Chip key={sid} tone="accent">{sid}</Chip>)}
            </div>
            <Toggle checked={mastery.labsDone.includes(lab.id)} onChange={() => mark("labsDone", lab.id)} label="Mark lab complete" />
          </div>
          {loading ? <p className="text-[var(--muted)]">Loading lab…</p>
            : doc ? <MarkdownDoc md={doc.md} />
              : <p className="text-[var(--muted)]">Lab content not found. Build the publications first (see docs).</p>}
        </Card>
      </div>
    </div>
  );
}
