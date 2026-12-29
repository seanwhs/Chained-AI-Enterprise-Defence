import { useState } from "react";
import { Link } from "react-router-dom";
import { registry } from "../lib/registry";
import { Card, SectionTitle } from "../components/ui";

const SECTIONS = [
  { to: "/roadmap", title: "Learning roadmap", desc: "Two-day workshop or six-week cohort paths with checkpoints." },
  { to: "/case-study", title: "Twelve-stage case study", desc: "The chained failure, stage by stage, from the canonical registry." },
  { to: "/visualizer", title: "Attack vs Defense visualizer", desc: "See which controls interrupt which trust failures." },
  { to: "/threat-model", title: "AI threat model", desc: "30 agentic, MCP, RAG, model, data, and infrastructure threats." },
  { to: "/tools", title: "Defensive tools", desc: "MCP config linter, RAG pre-ingestion scanner, egress validator." },
  { to: "/soc", title: "SOC investigation lab", desc: "457 synthetic events, eight investigations, detection authoring." },
  { to: "/simulator", title: "Resilience simulator", desc: "Deploy controls, break one, watch blast radius change." },
  { to: "/ttx", title: "Tabletop exercise", desc: "Five waves, twelve injects, decision log, facilitator guidance." },
  { to: "/game", title: "Break the Chain (3D)", desc: "Deploy defenses in a 3D enterprise map (2D fallback included)." },
  { to: "/downloads", title: "Download centre", desc: "Books, workbook, tutorials, training and TTX packs." },
  { to: "/library", title: "Local library", desc: "Upload and organize your own materials — stored only in your browser." },
  { to: "/mastery", title: "Mastery tracker", desc: "Progress persists locally across all activities." },
];

function Hero() {
  const [cut, setCut] = useState<number | null>(null);
  const stages = registry.stages;
  return (
    <section className="py-6 md:py-12">
      <h1 className="max-w-3xl text-4xl font-extrabold leading-[1.05] tracking-tight md:text-6xl">
        One weak link is a bug. A chain of them is a breach.
      </h1>
      <p className="mt-5 max-w-2xl text-lg leading-relaxed text-[var(--muted)]">
        Chained AI &amp; Enterprise Defense: learn to secure MCP, RAG, sandboxes and core data warehouses,
        with {registry.labs.length} labs and a fully synthetic SOC dataset.
      </p>
      <div className="mt-7 flex flex-wrap gap-3">
        <Link to="/roadmap" className="rounded-lg bg-teal-500 px-5 py-3 font-semibold text-slate-950 hover:bg-teal-400">Start learning</Link>
        <Link to="/game" className="rounded-lg border border-[var(--line)] px-5 py-3 font-semibold hover:bg-[var(--hover)]">Play Break the Chain</Link>
      </div>

      <p className="mt-12 font-semibold">Try it: pick a link to break the chain</p>
      <ol className="mt-3 grid grid-cols-6 gap-y-3 md:grid-cols-12">
        {stages.map((s, i) => {
          const tone = cut === null || i < cut ? "border-[var(--danger)] text-[var(--danger)]"
            : i === cut ? "border-dashed border-[var(--accent)] text-[var(--accent)]"
            : "border-[var(--accent)] text-[var(--accent)]";
          return (
            <li key={s.id} className="flex justify-center">
              <button type="button" aria-pressed={cut === i} aria-label={`Break the chain at stage ${i + 1}: ${s.title}`}
                onClick={() => setCut(cut === i ? null : i)}
                className={`h-10 w-full max-w-16 rounded-full border-4 text-sm font-bold transition-colors ${tone}`}>
                {cut === i ? "✂" : i + 1}
              </button>
            </li>
          );
        })}
      </ol>
      <p aria-live="polite" className="mt-3 min-h-12 text-sm text-[var(--muted)]">
        {cut === null
          ? "Red links are exposed: each failure leads to the next."
          : `Broken at stage ${cut + 1}, ${stages[cut].title}. In this simplified view, the ${stages.length - cut - 1} stages after it are cut off.`}
      </p>
    </section>
  );
}

export default function Home() {
  return (
    <div className="space-y-8">
      <Hero />

      <section>
        <SectionTitle sub="Everything derives from one canonical registry — the book, labs, tools, and sims all share the same IDs.">What you can do here</SectionTitle>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {SECTIONS.map(s => (
            <Link key={s.to} to={s.to} className="group">
              <Card className="h-full transition group-hover:border-teal-600">
                <h3 className="font-semibold text-[var(--accent)]">{s.title}</h3>
                <p className="mt-1 text-sm text-[var(--muted)]">{s.desc}</p>
              </Card>
            </Link>
          ))}
        </div>
      </section>

      <section>
        <SectionTitle sub="Mapped across the book, workbook, tutorials, and portal.">Competencies</SectionTitle>
        <div className="grid gap-3 md:grid-cols-2">
          {registry.objectives.map(o => (
            <Card key={o.id} className="text-sm">
              <p className="font-semibold">{o.competency} <span className="text-[var(--muted)]">({o.id})</span></p>
              <p className="mt-1 text-[var(--muted)]">{o.description}</p>
            </Card>
          ))}
        </div>
      </section>
    </div>
  );
}
