import { useMemo } from "react";
import { registry } from "../lib/registry";
import { useLocal, useMastery } from "../lib/store";
import { Btn, Card, Chip, Progress, SectionTitle } from "../components/ui";

export default function Mastery() {
  const { mastery, setMastery } = useMastery();
  const [mode] = useLocal<string>("mode", "analytical");

  const stats = useMemo(() => {
    const chapters = mastery.chaptersRead.length / registry.publications.book.chapters.length;
    const tutorials = mastery.tutorialsDone.length / registry.publications.tutorials.length;
    const labs = mastery.labsDone.length / registry.labs.length;
    const soc = mastery.socDone.length / Math.max(1, registry.socInvestigations.length);
    const ttx = mastery.ttxDone.length / registry.ttxWaves.length;
    const game = Math.min(1, mastery.simAchievements.filter(a => a.startsWith("game-")).length / 8);
    const overall = (chapters + tutorials + labs + soc + ttx + game) / 6;
    return { chapters, tutorials, labs, soc, ttx, game, overall };
  }, [mastery]);

  return (
    <div className="space-y-5">
      <SectionTitle sub="Progress persists locally in this browser. Nothing is uploaded anywhere.">Mastery tracker</SectionTitle>

      <Card>
        <Progress value={stats.overall * 100} label="Overall mastery" />
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <Progress value={stats.chapters * 100} label={`Book chapters (${mastery.chaptersRead.length}/22)`} />
          <Progress value={stats.tutorials * 100} label={`Tutorial parts (${mastery.tutorialsDone.length}/13)`} />
          <Progress value={stats.labs * 100} label={`Workbook labs (${mastery.labsDone.length}/20)`} />
          <Progress value={stats.soc * 100} label={`SOC investigations (${mastery.socDone.length}/8)`} />
          <Progress value={stats.ttx * 100} label={`TTX waves participated (${mastery.ttxDone.length}/5)`} />
          <Progress value={stats.game * 100} label="Game stages defended (x/8)" />
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <Chip tone="accent">Learning mode: {mode}</Chip>
          <Chip tone="muted">Knowledge checks: self-graded in the book reader</Chip>
        </div>
        <Btn className="mt-4" variant="danger" onClick={() => setMastery({
          chaptersRead: [], tutorialsDone: [], labsDone: [], exercisesDone: [],
          socDone: [], ttxDone: [], simAchievements: [], gameScore: 0,
        })}>
          Reset all progress
        </Btn>
      </Card>

      <Card className="text-sm text-[var(--muted)]">
        <h3 className="font-semibold text-[var(--ink)]">How to earn progress</h3>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>Mark chapters read and labs complete in the <b>Book</b> and <b>Workbook</b> readers.</li>
          <li>Complete tutorial parts in <b>Tutorials</b>; tick cohort weeks and workshop sessions in <b>Roadmap</b>.</li>
          <li>SOC lab: generate an incident report for an investigation to count it (use the notes/evidence flow).</li>
          <li>TTX: record at least one decision per wave in the decision log.</li>
          <li>Simulator: achieve exposure &lt; 25 on any scenario with a preset deployed.</li>
          <li>Game: defend stages to collect achievements.</li>
        </ul>
      </Card>
    </div>
  );
}
