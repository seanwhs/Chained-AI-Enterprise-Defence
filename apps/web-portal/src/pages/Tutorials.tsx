import { useEffect, useState } from "react";
import { registry } from "../lib/registry";
import { useMastery } from "../lib/store";
import { Card, Chip, SectionTitle, Toggle } from "../components/ui";
import MarkdownDoc from "../components/MarkdownDoc";
import type { DocJson } from "../lib/types";

export default function Tutorials() {
  const parts = registry.publications.tutorials;
  const [current, setCurrent] = useState("TUTORIAL-000");
  const [doc, setDoc] = useState<DocJson | null>(null);
  const [loading, setLoading] = useState(false);
  const { mastery, mark } = useMastery();

  const part = parts.find(p => p.id === current)!;
  const num = String(part.number).padStart(2, "0");

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    import(`../data/tutorials/part-${num}.json`)
      .then(mod => { if (!cancelled) setDoc(mod.default as DocJson); })
      .catch(() => { if (!cancelled) setDoc(null); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [num]);

  return (
    <div className="space-y-4">
      <SectionTitle sub="Thirteen self-contained parts for independent study. Individual PDFs plus a consolidated edition in the download centre.">
        Tutorial series
      </SectionTitle>

      <div className="grid gap-4 lg:grid-cols-[300px_1fr]">
        <Card className="no-print h-fit text-sm lg:sticky lg:top-16">
          <ol className="space-y-1">
            {parts.map(p => (
              <li key={p.id}>
                <button onClick={() => setCurrent(p.id)}
                  className={`block w-full rounded px-2 py-1 text-left ${current === p.id ? "bg-teal-600/20 font-semibold text-[var(--accent)]" : "text-[var(--muted)] hover:text-[var(--ink)]"}`}>
                  Part {String(p.number).padStart(2, "0")}: {p.title}
                </button>
              </li>
            ))}
          </ol>
        </Card>

        <Card>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              <Chip tone="muted">{part.id}</Chip>
              {part.stageIds.map(sid => <Chip key={sid} tone="accent">{sid}</Chip>)}
            </div>
            <Toggle checked={mastery.tutorialsDone.includes(part.id)} onChange={() => mark("tutorialsDone", part.id)} label="Mark part complete" />
          </div>
          {loading ? <p className="text-[var(--muted)]">Loading part…</p>
            : doc ? <MarkdownDoc md={doc.md} />
              : <p className="text-[var(--muted)]">Tutorial content not found. Build the publications first (see docs).</p>}
        </Card>
      </div>
    </div>
  );
}
