import { Link } from "react-router-dom";
import { registry } from "../lib/registry";
import { useMastery } from "../lib/store";

type Guide = { to: string; open: string; steps: string[]; done: string };

const GUIDES: Record<string, Guide> = {
  "EXERCISE-001": { to: "/book", open: "Open the book", steps: [
    "Set a 15-minute timer (the site has no built-in one).",
    "Without notes, write down how federation trust, session lifecycle and revocation work, and how each can fail.",
    "Check your answers against the book and the two related labs, and fill the gaps."],
    done: "You can explain how to revoke a stolen session everywhere, and why." },
  "EXERCISE-002": { to: "/tools", open: "Open the tools", steps: [
    "On the MCP config linter tab, choose Load synthetic sample, then Run assessment.",
    "Do the same on the Sandbox egress tab.",
    "For each finding, say whether you agree with the severity and why. Export both reports."],
    done: "Every finding has a severity you can justify and a proposed fix." },
  "EXERCISE-003": { to: "/soc", open: "Open the SOC lab", steps: [
    "Filter the timeline to API gateway access log, then Middleware access log.",
    "Look for exposed documentation, search or middleware endpoints. Add suspect events to the evidence locker.",
    "Generate the incident report."],
    done: "Each exposure you claim is backed by at least one event." },
  "EXERCISE-004": { to: "/soc", open: "Open the SOC lab", steps: [
    "Choose the investigation Abnormal MCP tool invocation.",
    "Study the MCP tool invocation and credential issuance events.",
    "Write and save a rule in the hypothesis builder, using a title, selection and condition.",
    "Test it by hand with the search box (the builder does not run rules), then compare with the instructor solution."],
    done: "Your rule matches the suspicious events and you can name a likely false positive." },
  "EXERCISE-005": { to: "/ttx", open: "Open the tabletop", steps: [
    "Set a 40-minute timer and choose Wave 5.",
    "Read each inject and record your decision before opening the expected discussion.",
    "Export the decision log."],
    done: "You have a containment decision, its owner and the evidence you preserved." },
  "EXERCISE-006": { to: "/workbook?lab=LAB-020", open: "Open lab 20", steps: [
    "Draft a defense-in-depth design for the case-study enterprise.",
    "Map each layer to controls in the lab.",
    "Ask a peer to challenge it, then write down the residual risks."],
    done: "Each residual risk has an owner and a reason for accepting it." },
};

export default function Exercises() {
  const { mastery, mark } = useMastery();
  const total = registry.exercises.length;
  const count = registry.exercises.filter(e => mastery.exercisesDone.includes(e.id)).length;
  return (
    <div className="mx-auto max-w-3xl">
      <h2 className="text-2xl font-bold">Practical exercises</h2>
      <p className="mt-2 text-[var(--muted)]">Open an exercise, follow the steps, then tick it off. {count} of {total} done.</p>
      <ul className="mt-6 divide-y divide-[var(--line)] border-y border-[var(--line)]">
        {registry.exercises.map(ex => {
          const g = GUIDES[ex.id];
          return (
            <li key={ex.id} className="flex items-start gap-4 py-4">
              <input type="checkbox" className="mt-1 h-5 w-5 accent-teal-500" aria-label={`Mark done: ${ex.title}`}
                checked={mastery.exercisesDone.includes(ex.id)} onChange={() => mark("exercisesDone", ex.id)} />
              <details className="min-w-0 flex-1" name="exercise">
                <summary className="cursor-pointer">
                  <span className="font-semibold">{ex.title}</span>
                  <span className="mt-1 block text-sm text-[var(--muted)]">{ex.description}</span>
                </summary>
                {g && (
                  <div className="mt-4 space-y-3 text-sm leading-6">
                    <ol className="list-decimal space-y-1 pl-5">{g.steps.map(s => <li key={s}>{s}</li>)}</ol>
                    <p><strong>Done when:</strong> {g.done}</p>
                    <Link to={g.to} className="inline-block rounded-lg bg-teal-600 px-4 py-2 font-semibold text-slate-950 hover:bg-teal-500">{g.open}</Link>
                    <p className="text-[var(--muted)]">Related labs: {ex.labIds?.map((id, i) => (
                      <span key={id}>{i > 0 && ", "}<Link className="underline" to={`/workbook?lab=${id}`}>{registry.labs.find(l => l.id === id)?.title}</Link></span>
                    ))}</p>
                  </div>
                )}
              </details>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
