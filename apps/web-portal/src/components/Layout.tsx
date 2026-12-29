import { useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { useLocal, type LearningMode } from "../lib/store";
import { registry } from "../lib/registry";

const NAV = [
  { to: "/", label: "Home" },
  { to: "/start", label: "Start here" },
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

const GROUPS = [
  { label: "Learn", paths: ["/start", "/roadmap", "/book", "/tutorials", "/case-study", "/library"] },
  { label: "Practice", paths: ["/exercises", "/workbook", "/soc", "/ttx", "/simulator", "/game"] },
  { label: "Explore", paths: ["/visualizer", "/threat-model", "/tools"] },
  { label: "More", paths: ["/mastery", "/references", "/downloads", "/about"] },
];

const MODES: Array<{ id: LearningMode; label: string; hint: string }> = [
  { id: "applied", label: "Applied / Simulation", hint: "Hands-on summaries, minimal theory." },
  { id: "analytical", label: "Analytical / Standard", hint: "Balanced explanation with architecture detail." },
  { id: "deep-dive", label: "Deep-Dive / Formal", hint: "Full formal treatment: assumptions, mappings, verification." },
];

function ThemeButton() {
  const [theme, setTheme] = useState(() => document.documentElement.dataset.theme ?? "dark");
  const next = theme === "dark" ? "light" : "dark";
  const toggle = () => {
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem("theme", next); } catch { /* not saved */ }
    setTheme(next);
  };
  return (
    <button type="button" onClick={toggle} aria-label={`Switch to ${next === "light" ? "day" : "night"} mode`}
      className="rounded-md border border-[var(--line)] px-2.5 py-1 text-xs hover:bg-[var(--hover)]">
      {next === "light" ? "☀️ Day" : "🌙 Night"}
    </button>
  );
}

export default function Layout() {
  const [mode, setMode] = useLocal<LearningMode>("mode", "analytical");
  const { pathname } = useLocation();
  return (
    <div className="min-h-screen">
      <header className="no-print sticky top-0 z-40 border-b border-[var(--line)] bg-[var(--bg)] backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2.5">
          <NavLink to="/" className="mr-2 text-sm font-bold tracking-wide text-[var(--accent)]">
            ⛓ Chained AI Defense Academy
          </NavLink>
          <nav aria-label="Primary" className="flex flex-1 flex-wrap gap-1 text-sm">
            {GROUPS.map(g => (
              <details key={g.label + pathname} name="nav" className="relative">
                <summary className={`cursor-pointer rounded-md px-3 py-1.5 ${g.paths.includes(pathname) ? "font-semibold text-[var(--accent)]" : "text-[var(--muted)] hover:text-[var(--ink)]"}`}>{g.label}</summary>
                <div className="absolute left-0 z-50 mt-1 w-44 rounded-lg border border-[var(--line)] bg-[var(--panel)] p-1 shadow-lg">
                  {NAV.filter(n => g.paths.includes(n.to)).map(n => (
                    <NavLink key={n.to} to={n.to}
                      className={({ isActive }) => `block rounded px-3 py-1.5 ${isActive ? "text-[var(--accent)]" : "hover:bg-[var(--line)]"}`}>
                      {n.label}
                    </NavLink>
                  ))}
                </div>
              </details>
            ))}
          </nav>
          <ThemeButton />
          <label className="flex items-center gap-2 text-xs text-[var(--muted)]">
            Mode
            <select aria-label="Learning mode" value={mode} onChange={e => setMode(e.target.value as LearningMode)}
              className="rounded-md border border-[var(--line)] bg-[var(--panel)] px-2 py-1 text-xs text-[var(--ink)]">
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
