import { registry } from "../lib/registry";
import { useMastery } from "../lib/store";
import { Card, Chip, SectionTitle, Toggle } from "../components/ui";

export default function Roadmap() {
  const { mastery, toggle } = useMastery();
  const t = registry.publications.training;
  const cohortDone = (i: number) => mastery.exercisesDone.includes(`cohort-week-${i}`);
  const workshopDone = (i: number) => mastery.exercisesDone.includes(`workshop-s${i}`);

  return (
    <div className="space-y-8">
      <SectionTitle sub="Two complementary formats over the same canonical content. Progress saves locally.">Training programmes</SectionTitle>

      <section>
        <h3 className="mb-3 text-lg font-semibold text-[var(--accent2)]">Six-week self-paced cohort</h3>
        <div className="grid gap-4 md:grid-cols-2">
          {t.cohort.weeks.map((week, i) => (
            <Card key={week} className="text-sm">
              <div className="flex items-start justify-between gap-3">
                <p className="font-semibold">{week}</p>
                <Toggle checked={cohortDone(i)} onChange={() => toggle("exercisesDone", `cohort-week-${i}`)} label="done" />
              </div>
            </Card>
          ))}
        </div>
      </section>

      <section>
        <h3 className="mb-3 text-lg font-semibold text-[var(--accent2)]">Two-day instructor-led workshop</h3>
        <Card>
          <ol className="list-decimal space-y-2 pl-5 text-sm">
            {t.workshop.sessions.map((s, i) => (
              <li key={s} className="flex items-start justify-between gap-3">
                <span>{s}</span>
                <Toggle checked={workshopDone(i)} onChange={() => toggle("exercisesDone", `workshop-s${i}`)} label="done" />
              </li>
            ))}
          </ol>
          <p className="mt-4 text-xs text-[var(--muted)]">
            Downloadable materials: <Chip tone="muted">training/workshop-slides.pptx</Chip> <Chip tone="muted">trainer-guide.docx</Chip>{" "}
            <Chip tone="muted">student-guide.docx</Chip> <Chip tone="muted">lab-instructions.docx</Chip> — see the <a className="underline" href="/downloads">download centre</a>.
          </p>
        </Card>
      </section>

      <section>
        <h3 className="mb-3 text-lg font-semibold text-[var(--accent2)]">Suggested reading order (independent study)</h3>
        <Card>
          <ol className="list-decimal space-y-1 pl-5 text-sm text-[var(--muted)]">
            <li>Book chapters 1–3 → Tutorial parts 0–2 → Labs 1–2</li>
            <li>Book chapters 4–8 → Tutorials 3–5 → Labs 3–8</li>
            <li>Book chapters 9–11 → Tutorials 6–7 → Labs 9–11</li>
            <li>Book chapters 12–15 → Tutorials 8–9 → Labs 12–15</li>
            <li>Book chapters 16–19 → Tutorials 10–11 → Labs 16–19 + SOC lab + simulator + TTX</li>
            <li>Book chapter 20–22 → Tutorial 12 → Lab 20 (capstone)</li>
          </ol>
        </Card>
      </section>
    </div>
  );
}
