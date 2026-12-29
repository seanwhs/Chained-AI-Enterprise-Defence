/** Small local UI kit (shadcn-style patterns, no runtime deps beyond React). */
import type { ReactNode } from "react";

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-xl border border-[var(--line)] bg-[var(--panel)] p-5 shadow-sm ${className}`}>{children}</div>;
}

export function Chip({ children, tone = "default" }: { children: ReactNode; tone?: "default" | "accent" | "danger" | "warn" | "muted" }) {
  const tones: Record<string, string> = {
    default: "bg-[var(--hover)] text-[var(--ink)] border-[var(--line)]",
    accent: "bg-teal-900/40 text-teal-200 border-teal-700/60",
    danger: "bg-red-900/40 text-red-200 border-red-700/60",
    warn: "bg-amber-900/40 text-amber-200 border-amber-700/60",
    muted: "bg-transparent text-[var(--muted)] border-[var(--line)]",
  };
  return <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${tones[tone]}`}>{children}</span>;
}

const SEV_TONES: Record<string, "danger" | "warn" | "accent" | "muted"> = {
  critical: "danger", high: "danger", medium: "warn", low: "accent", info: "muted",
};

export function SevBadge({ severity }: { severity: string }) {
  return <Chip tone={SEV_TONES[severity] ?? "muted"}>{severity}</Chip>;
}

export function Btn({
  children, onClick, variant = "primary", type = "button", disabled = false, className = "", title,
}: {
  children: ReactNode; onClick?: () => void; variant?: "primary" | "ghost" | "danger";
  type?: "button" | "submit"; disabled?: boolean; className?: string; title?: string;
}) {
  const variants = {
    primary: "bg-teal-600 hover:bg-teal-500 text-slate-950 font-semibold",
    ghost: "border border-[var(--line)] hover:border-teal-500 text-[var(--ink)]",
    danger: "bg-red-800 hover:bg-red-700 text-white",
  };
  return (
    <button type={type} title={title} disabled={disabled} onClick={onClick}
      className={`rounded-lg px-3.5 py-1.5 text-sm transition disabled:cursor-not-allowed disabled:opacity-40 ${variants[variant]} ${className}`}>
      {children}
    </button>
  );
}

export function Tabs({ tabs, active, onChange }: {
  tabs: Array<{ id: string; label: string }>; active: string; onChange: (id: string) => void;
}) {
  return (
    <div role="tablist" className="flex flex-wrap gap-2 border-b border-[var(--line)] pb-2">
      {tabs.map(t => (
        <button key={t.id} role="tab" aria-selected={active === t.id} onClick={() => onChange(t.id)}
          className={`rounded-lg px-3 py-1.5 text-sm ${active === t.id ? "bg-teal-600 font-semibold text-slate-950" : "text-[var(--muted)] hover:text-[var(--ink)]"}`}>
          {t.label}
        </button>
      ))}
    </div>
  );
}

export function Callout({ title, children, tone = "info" }: { title: string; children: ReactNode; tone?: "info" | "warn" | "danger" }) {
  const tones = {
    info: "border-sky-700/60 bg-sky-950/40",
    warn: "border-amber-700/60 bg-amber-950/40",
    danger: "border-red-700/60 bg-red-950/40",
  };
  return (
    <div className={`rounded-lg border p-4 text-sm ${tones[tone]}`}>
      <p className="mb-1 font-semibold">{title}</p>
      <div className="text-[var(--muted)] [&_a]:underline">{children}</div>
    </div>
  );
}

export function Progress({ value, label }: { value: number; label?: string }) {
  return (
    <div>
      {label && <div className="mb-1 flex justify-between text-xs text-[var(--muted)]"><span>{label}</span><span>{Math.round(value)}%</span></div>}
      <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--hover)]">
        <div className="h-full rounded-full bg-gradient-to-r from-teal-500 to-indigo-400" style={{ width: `${Math.min(100, Math.max(0, value))}%` }} />
      </div>
    </div>
  );
}

export function SectionTitle({ children, sub }: { children: ReactNode; sub?: string }) {
  return (
    <div className="mb-4">
      <h2 className="text-2xl font-bold text-[var(--accent)]">{children}</h2>
      {sub && <p className="mt-1 text-sm text-[var(--muted)]">{sub}</p>}
    </div>
  );
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <label className="flex cursor-pointer items-center gap-2 text-sm">
      <input type="checkbox" checked={checked} onChange={e => onChange(e.target.checked)} className="h-4 w-4 accent-teal-500" />
      <span>{label}</span>
    </label>
  );
}
