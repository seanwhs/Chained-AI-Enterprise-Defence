import { Link } from "react-router-dom";
import { registry } from "../lib/registry";
import { useMastery } from "../lib/store";
import { Card, Chip, SectionTitle, Toggle } from "../components/ui";

const PITFALL_NOTE = (
  <p className="text-xs text-[var(--muted)]">
    Pitfall Trap Labs appear in the book reader: chapters 3, 6, 8, 9, 12, 15, and 16 — one per major learning phase.
    Open the <Link className="underline" to="/book">book reader</Link> and search "Pitfall".
  </p>
);

export default function Exercises() {
  const { mastery, mark } = useMastery();
  return (
    <div className="space-y-5">
      <SectionTitle sub="Short, focused practice activities built on the tools, SOC lab, and case study.">Practical exercises</SectionTitle>
      {PITFALL_NOTE}
      <div className="grid gap-4 md:grid-cols-2">
        {registry.exercises.map(ex => (
          <Card key={ex.id} className="text-sm">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-semibold text-[var(--accent)]">{ex.title}</h3>
                <p className="mt-1 text-[var(--muted)]">{ex.description}</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <Chip tone="muted">{ex.id}</Chip>
                  {ex.stageIds.slice(0, 4).map(sid => <Chip key={sid} tone="accent">{sid}</Chip>)}
                  {ex.stageIds.length > 4 && <Chip tone="muted">+{ex.stageIds.length - 4} more</Chip>}
                </div>
                {ex.labIds?.length ? (
                  <p className="mt-2 text-xs text-[var(--muted)]">Related labs: {ex.labIds.map(id => registry.labs.find(l => l.id === id)?.title).filter(Boolean).join(", ")}</p>
                ) : null}
              </div>
              <Toggle checked={mastery.exercisesDone.includes(ex.id)} onChange={() => mark("exercisesDone", ex.id)} label="done" />
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
