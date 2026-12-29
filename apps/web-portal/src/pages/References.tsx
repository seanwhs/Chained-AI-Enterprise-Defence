import { useState } from "react";
import { registry } from "../lib/registry";
import { Card, Chip, SectionTitle } from "../components/ui";

export default function References() {
  const [q, setQ] = useState("");
  const needle = q.trim().toLowerCase();
  const refs = registry.references.filter(r => !needle || `${r.title} ${r.publisher} ${r.note ?? ""}`.toLowerCase().includes(needle));
  const glossary = registry.glossary.filter(g => !needle || `${g.term} ${g.definition}`.toLowerCase().includes(needle));

  return (
    <div className="space-y-6">
      <SectionTitle sub="The references register and glossary live in the canonical registry — this page renders them directly.">
        References & glossary
      </SectionTitle>

      <input value={q} onChange={e => setQ(e.target.value)} placeholder="Filter references and terms…" aria-label="Filter"
        className="w-72 rounded-lg border border-[var(--line)] bg-[var(--panel)] px-3 py-1.5 text-sm" />

      <section>
        <h3 className="mb-2 text-lg font-semibold text-[var(--accent2)]">References register ({refs.length})</h3>
        <Card>
          <ol className="space-y-2 text-sm">
            {refs.map(r => (
              <li key={r.id} id={r.id}>
                <span className="font-mono text-xs text-[var(--accent)]">[{r.id}]</span>{" "}
                <a href={r.url} target="_blank" rel="noopener noreferrer" className="underline">{r.title}</a>{" "}
                — {r.publisher}{r.version ? `, ${r.version}` : ""}
                {r.note && <span className="block pl-8 text-xs text-[var(--muted)]">{r.note}</span>}
              </li>
            ))}
          </ol>
          <p className="mt-3 text-xs text-[var(--muted)]">
            Versions were accurate to the best of the project's knowledge at publication; verify current versions at the
            linked sources before relying on them for audits or compliance.
          </p>
        </Card>
      </section>

      <section>
        <h3 className="mb-2 text-lg font-semibold text-[var(--accent2)]">Glossary ({glossary.length})</h3>
        <div className="grid gap-3 md:grid-cols-2">
          {glossary.map(g => (
            <Card key={g.term} className="text-sm">
              <p className="font-semibold text-[var(--accent)]">{g.term}</p>
              <p className="mt-1 text-[var(--muted)]">{g.definition}</p>
              {g.related?.length ? <div className="mt-1 flex gap-1.5">{g.related.map(r => <Chip key={r} tone="muted">{r}</Chip>)}</div> : null}
            </Card>
          ))}
        </div>
      </section>
    </div>
  );
}
