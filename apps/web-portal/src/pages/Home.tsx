import { Link } from "react-router-dom";
import { registry } from "../lib/registry";
import { Card, Chip, SectionTitle } from "../components/ui";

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

export default function Home() {
  return (
    <div className="space-y-8">
      <section className="rounded-2xl border border-[var(--line)] bg-gradient-to-br from-[#101a2e] via-[#0e1930] to-[#0b1220] p-8">
        <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-teal-400">Open-source security education platform</p>
        <h1 className="max-w-4xl text-3xl font-extrabold leading-tight md:text-4xl">
          Chained AI &amp; Enterprise Defense
        </h1>
        <p className="mt-1 text-lg text-[var(--muted)]">Securing MCP, RAG, Sandboxes, and Core Data Warehouses</p>
        <p className="mt-4 max-w-3xl text-sm leading-relaxed text-[var(--muted)]">
          Individually survivable weaknesses — a weak SAML check here, an open cache there, an MCP server with
          <code className="mx-1 rounded bg-[#0d1729] px-1">authType: None</code>
          — combine into an enterprise-wide compromise. This academy teaches you to see the whole chain and to build the
          defenses that break it: {registry.controls.length} controls, {registry.detections.length} detections,
          {" "}{registry.labs.length} labs, and a fully synthetic SOC dataset.
        </p>
        <div className="mt-5 flex flex-wrap gap-2">
          <Chip tone="accent">registry v{registry.meta.version}</Chip>
          <Chip>{registry.stages.length} stages</Chip>
          <Chip>{registry.aiThreats.length} AI threats</Chip>
          <Chip>{registry.telemetryEvents.length} telemetry event types</Chip>
          <Chip>{registry.ttxInjects.length} TTX injects</Chip>
        </div>
      </section>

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
