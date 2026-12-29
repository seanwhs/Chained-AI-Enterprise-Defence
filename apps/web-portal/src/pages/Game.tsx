import { Suspense, lazy, useMemo, useState } from "react";
import { registry, stageById, stageByNumber } from "../lib/registry";
import { downloadText, useLocal, useMastery, webglAvailable } from "../lib/store";
import { Btn, Card, Chip, Progress, SectionTitle } from "../components/ui";

const Scene3D = lazy(() => import("../game/Scene3D"));

interface Level {
  stageId: string;
  title: string;
  brief: string;
  correct: string[];
  options: Array<{ id: string; name: string; correct: boolean }>;
}

function buildLevels(): Level[] {
  // Curated 8-level progression across the chain's major phases.
  const picks = [1, 2, 4, 6, 7, 8, 10, 12];
  return picks.map(num => {
    const stage = stageByNumber.get(num)!;
    const correct = stage.controls.preventive;
    const distractors = registry.controls
      .filter(c => !correct.includes(c.id) && c.types.includes("preventive"))
      .map(c => c.id)
      .sort((a, b) => (a.length % 7) - (b.length % 7))
      .slice(num, num + 4);
    const options = [
      ...correct.map(id => ({ id, name: registry.controls.find(c => c.id === id)?.name ?? id, correct: true })),
      ...distractors.map(id => ({ id, name: registry.controls.find(c => c.id === id)?.name ?? id, correct: false })),
    ].sort(() => Math.random() - 0.5);
    return {
      stageId: stage.id, title: `Stage ${num}: ${stage.title}`,
      brief: stage.rootCauses[0], correct, options,
    };
  });
}

export default function Game() {
  const [levels] = useState(buildLevels);
  const [levelIdx, setLevelIdx] = useLocal<number>("game-level", 0);
  const [picked, setPicked] = useState<string[]>([]);
  const [graded, setGraded] = useState<null | { hit: number; miss: number; explanation: string }>(null);
  const [score, setScore] = useLocal<number>("game-score", 0);
  const [webgl] = useState(webglAvailable);
  const [contextLost, setContextLost] = useState(false);
  const { mastery, mark } = useMastery();

  const level = levels[Math.min(levelIdx, levels.length - 1)];
  const stage = stageById.get(level.stageId)!;
  const brokenIds = useMemo(
    () => levels.slice(0, levelIdx).map(l => l.stageId),
    [levels, levelIdx]);

  const grade = () => {
    const hit = picked.filter(p => level.correct.includes(p)).length;
    const miss = picked.filter(p => !level.correct.includes(p)).length;
    const points = Math.max(0, hit * 10 - miss * 5);
    setScore(s => s + points);
    setGraded({
      hit, miss,
      explanation: hit === level.correct.length && miss === 0
        ? "Perfect. The stage's full preventive set is deployed, so this link in the chain is broken (registry: " + level.correct.join(", ") + ")."
        : `Correct selections: ${hit}/${level.correct.length}. The registry's preventive set for this stage is: ${level.correct.join(", ")}. Partial deployment leaves residual exposure — exactly the lesson of the resilience simulator.`,
    });
    mark("simAchievements", `game-${level.stageId}`);
  };

  const next = () => {
    setGraded(null);
    setPicked([]);
    setLevelIdx(i => Math.min(i + 1, levels.length - 1));
  };

  const resetGame = () => { setLevelIdx(0); setScore(0); setGraded(null); setPicked([]); };
  const finished = levelIdx === levels.length - 1 && graded !== null;

  return (
    <div className="space-y-5">
      <SectionTitle sub="Deploy the right controls at each stage of the chain. Conceptual and defensive — there is no attacker simulation here.">
        Break the Chain: Architecture Defense
      </SectionTitle>

      <details open className="rounded-xl border border-[var(--line)] bg-[var(--panel)] p-4 text-sm">
        <summary className="cursor-pointer font-semibold">How to play</summary>
        <p className="mt-3">An attack moves through 8 stages. Your job is to choose the controls that would stop it at each one.</p>
        <ol className="mt-2 list-decimal space-y-1 pl-5">
          <li>Read the stage description and its weakness.</li>
          <li>Click every control that would <strong>prevent</strong> that weakness. Click again to unselect.</li>
          <li>Press <strong>Check my answer</strong>. You get one try per stage.</li>
          <li>Read the result, then press <strong>Next stage</strong>.</li>
        </ol>
        <p className="mt-2 text-[var(--muted)]">Each correct pick is +10 points and each unneeded pick is −5. A stage never scores below 0. There is no time limit, and Restart clears your score.</p>
      </details>

      <Card>
        <div className="flex flex-wrap items-center gap-3">
          <Chip tone="accent">Level {levelIdx + 1}/{levels.length}</Chip>
          <Chip>Score: {score}</Chip>
          <div className="min-w-40 flex-1"><Progress value={((levelIdx + (graded ? 1 : 0)) / levels.length) * 100} /></div>
          <Btn variant="ghost" onClick={resetGame}>Restart</Btn>
        </div>
      </Card>

      <Card>
        <h3 className="font-semibold text-[var(--accent)]">{level.title}</h3>
        <p className="mt-1 text-sm text-[var(--muted)]">{stage.summary}</p>
        <p className="mt-1 text-xs text-amber-300">Weakness in play: {level.brief}</p>
        <p className="mt-3 text-sm font-semibold">Pick {level.correct.length} controls. Selected: {picked.length}</p>
        <div className="mt-2 grid gap-2 md:grid-cols-2">
          {level.options.map(opt => {
            const isPicked = picked.includes(opt.id);
            const reveal = graded ? (opt.correct ? "correct" : isPicked ? "wrong" : null) : null;
            return (
              <button key={opt.id} disabled={graded !== null} aria-pressed={isPicked}
                onClick={() => setPicked(prev => prev.includes(opt.id) ? prev.filter(p => p !== opt.id) : [...prev, opt.id])}
                className={`rounded-lg border p-2.5 text-left text-sm transition ${reveal === "correct" ? "border-teal-500 bg-teal-950/40" : reveal === "wrong" ? "border-red-600 bg-red-950/40" : isPicked ? "border-indigo-400 bg-indigo-950/30" : "border-[var(--line)] hover:border-indigo-400"}`}>
                <span className="font-mono text-xs text-[var(--muted)]">{opt.id}</span>
                <p>{opt.name}</p>
                {graded && (opt.correct || isPicked) && (
                  <p className="mt-1 text-xs font-semibold">{!opt.correct ? "✗ Not needed here" : isPicked ? "✓ Correct" : "Missed: this one was needed"}</p>
                )}
                {!graded && isPicked && <p className="mt-1 text-xs font-semibold">Selected</p>}
              </button>
            );
          })}
        </div>
        {!graded ? (
          <Btn className="mt-3" onClick={grade} disabled={picked.length === 0}>Check my answer</Btn>
        ) : (
          <div className="mt-3 space-y-2">
            <p className="text-sm"><span className="font-semibold text-teal-300">+{Math.max(0, graded.hit * 10 - graded.miss * 5)} pts</span> — {graded.hit} correct, {graded.miss} unnecessary.</p>
            <p className="text-sm text-[var(--muted)]">{graded.explanation}</p>
            {finished ? (
              <div className="flex gap-2">
                <Btn onClick={() => downloadText("break-the-chain-result.txt", `Score: ${score} — chain defended through ${levels.length} stages (training game, synthetic).`)}>Download result</Btn>
                <Btn variant="ghost" onClick={resetGame}>Play again</Btn>
              </div>
            ) : (
              <Btn onClick={next}>Next stage →</Btn>
            )}
          </div>
        )}
      </Card>

      {webgl && !contextLost ? (
        <Suspense fallback={<div className="rounded-xl border border-[var(--line)] p-10 text-center text-[var(--muted)]">Loading 3D scene…</div>}>
          <Scene3D
            nodes={levels.map((l, i) => ({
              id: l.stageId,
              label: `S${i + 1}`,
              broken: brokenIds.includes(l.stageId) || (graded !== null && i === levelIdx),
            }))}
            onNodeClick={() => {}}
            onContextLost={() => { setContextLost(true); }}
          />
        </Suspense>
      ) : (
        <Card>
          <h3 className="font-semibold text-[var(--accent)]">2D fallback view {contextLost && "(WebGL context lost — switched automatically)"}</h3>
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            {levels.map((l, i) => (
              <span key={l.stageId} className="flex items-center gap-1.5">
                <span
                  className={`rounded-lg border px-2 py-1 text-xs ${i < levelIdx || (i === levelIdx && graded) ? "border-teal-500 text-teal-300" : i === levelIdx ? "border-indigo-400 text-indigo-300" : "border-[var(--line)] text-[var(--muted)]"}`}>
                  S{i + 1}
                </span>
                {i < levels.length - 1 && <span className="text-[var(--muted)]">→</span>}
              </span>
            ))}
          </div>
          <p className="mt-2 text-xs text-[var(--muted)]">Teal = defended, indigo = current, gray = still ahead.</p>
        </Card>
      )}

      <p className="text-xs text-[var(--muted)]">
        The map shows your progress: a red orb marks an undefended stage and a teal ring a defended one. Drag to rotate it.
        Total mastery score: {mastery.gameScore + score}.
      </p>
    </div>
  );
}
