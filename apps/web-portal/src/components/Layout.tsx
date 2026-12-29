import { NavLink, Outlet } from "react-router-dom";
import { useLocal, type LearningMode } from "../lib/store";
import { registry } from "../lib/registry";

const NAV = [
  { to: "/", label: "Home" },
  { to: "/roadmap", label: "Roadmap" },
  { to: "/book", label: "Book" },
  { to: "/workbook", label: "Workbook" },
  { to: "/tutorials", label: "Tutorials" },
  { to: "/case-study", label: "Case Study" },
  { to: "/visualizer", label: "Visualizer" },
  { to: "/threat-model", label: "AI Threats" },
  { to: "/tools", label: "Tools" },
  { to: "/soc", label: "SOC Lab" },
  { to: "/simulator", label: "Simulator" },
  { to: "/ttx", label: "TTX" },
  { to: "/exercises", label: "Exercises" },
  { to: "/game", label: "Game" },
  { to: "/library", label: "Library" },
  { to: "/mastery", label: "Mastery" },
  { to: "/references", label: "References" },
  { to: "/downloads", label: "Downloads" },
  { to: "/about", label: "About" },
];

const MODES: Array<{ id: LearningMode; label: string; hint: string }> = [
  { id: "applied", label: "Applied / Simulation", hint: "Hands-on summaries, minimal theory." },
  { id: "analytical", label: "Analytical / Standard", hint: "Balanced explanation with architecture detail." },
  { id: "deep-dive", label: "Deep-Dive / Formal", hint: "Full formal treatment: assumptions, mappings, verification." },
];

export default function Layout() {
  const [mode, setMode] = useLocal<LearningMode>("mode", "analytical");
  return (
    <div className="min-h-screen">
      <header className="no-print sticky top-0 z-40 border-b border-[var(--line)] bg-[#0b1220]/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2.5">
          <NavLink to="/" className="mr-2 text-sm font-bold tracking-wide text-[var(--accent)]">
            ⛓ Chained AI Defense Academy
          </NavLink>
          <nav aria-label="Primary" className="flex flex-1 flex-wrap gap-x-3 gap-y-1 text-sm">
            {NAV.map(n => (
              <NavLink key={n.to} to={n.to} end={n.to === "/"}
                className={({ isActive }) => isActive ? "font-semibold text-[var(--accent)]" : "text-[var(--muted)] hover:text-[var(--ink)]"}>
                {n.label}
              </NavLink>
            ))}
          </nav>
          <label className="flex items-center gap-2 text-xs text-[var(--muted)]">
            Mode
            <select aria-label="Learning mode" value={mode} onChange={e => setMode(e.target.value as LearningMode)}
              className="rounded-md border border-[var(--line)] bg-[#101a2e] px-2 py-1 text-xs text-[var(--ink)]">
              {MODES.map(m => <option key={m.id} value={m.id}>{m.label}</option>)}
            </select>
          </label>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6">
        <Outlet />
      </main>

      <footer className="no-print mt-10 border-t border-[var(--line)] px-4 py-6 text-xs text-[var(--muted)]">
        <div className="mx-auto max-w-7xl space-y-2">
          <p>
            {registry.meta.title} · registry v{registry.meta.version} · code {registry.meta.license.code} · docs {registry.meta.license.docs} · updated {registry.meta.updated}
          </p>
          <p className="max-w-4xl">{registry.meta.authorBio}</p>
          <p>All lab data is synthetic. Nothing in this platform describes or enables unauthorized access.</p>
        </div>
      </footer>
    </div>
  );
}
