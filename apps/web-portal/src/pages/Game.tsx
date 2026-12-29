import { Suspense, lazy, useMemo, useState } from "react";
import { registry, stageById, stageByNumber } from "../lib/registry";
import { downloadText, useLocal, useMastery, webglAvailable } from "../lib/store";
import { Btn, Callout, Card, Chip, Progress, SectionTitle } from "../components/ui";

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
  const [webgl, setWebgl] = useLocal<boolean>("game-webgl", webglAvailable());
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

      <Card>
        <div className="flex flex-wrap items-center gap-3">
          <Chip tone="accent">Level {levelIdx + 1}/{levels.length}</Chip>
          <Chip>Score: {score}</Chip>
          <div className="min-w-40 flex-1"><Progress value={((levelIdx + (graded ? 1 : 0)) / levels.length) * 100} /></div>
          <Btn variant="ghost" onClick={resetGame}>Restart</Btn>
        </div>
      </Card>

      {webgl && !contextLost ? (
        <Suspense fallback={<div className="rounded-xl border border-[var(--line)] p-10 text-center text-[var(--muted)]">Loading 3D scene…</div>}>
          <Scene3D
            nodes={levels.map((l, i) => ({
              id: l.stageId,
              label: `S${i + 1}`,
              broken: brokenIds.includes(l.stageId) || (graded !== null && i === levelIdx),
            }))}
            onNodeClick={id => {
              const idx = levels.findIndex(l => l.stageId === id);
              if (idx <= levelIdx) setLevelIdx(idx);
            }}
            onContextLost={() => { setContextLost(true); setWebgl(false); }}
          />
        </Suspense>
      ) : (
        <Card>
          <h3 className="font-semibold text-[var(--accent)]">2D fallback view {contextLost && "(WebGL context lost — switched automatically)"}</h3>
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            {levels.map((l, i) => (
              <span key={l.stageId} className="flex items-center gap-1.5">
                <button onClick={() => { if (i <= levelIdx) setLevelIdx(i); }}
                  className={`rounded-lg border px-2 py-1 text-xs ${i < levelIdx || (i === levelIdx && graded) ? "border-teal-500 text-teal-300" : i === levelIdx ? "border-indigo-400 text-indigo-300" : "border-[var(--line)] text-[var(--muted)]"}`}>
                  S{i + 1}
                </button>
                {i < levels.length - 1 && <span className="text-[var(--muted)]">→</span>}
              </span>
            ))}
          </div>
          <p className="mt-2 text-xs text-[var(--muted)]">Teal = defended, indigo = current, gray = ahead of you. All actions are keyboard-accessible buttons.</p>
        </Card>
      )}

      <Card>
        <h3 className="font-semibold text-[var(--accent)]">{level.title}</h3>
        <p className="mt-1 text-sm text-[var(--muted)]">{stage.summary}</p>
        <p className="mt-1 text-xs text-amber-300">Weakness in play: {level.brief}</p>
        <p className="mt-3 text-xs font-semibold uppercase text-[var(--muted)]">Select every preventive control this stage needs ({level.correct.length} correct options):</p>
        <div className="mt-2 grid gap-2 md:grid-cols-2">
          {level.options.map(opt => {
            const isPicked = picked.includes(opt.id);
            const reveal = graded ? (opt.correct ? "correct" : isPicked ? "wrong" : null) : null;
            return (
              <button key={opt.id} disabled={graded !== null}
                onClick={() => setPicked(prev => prev.includes(opt.id) ? prev.filter(p => p !== opt.id) : [...prev, opt.id])}
                className={`rounded-lg border p-2.5 text-left text-sm transition ${reveal === "correct" ? "border-teal-500 bg-teal-950/40" : reveal === "wrong" ? "border-red-600 bg-red-950/40" : isPicked ? "border-indigo-400 bg-indigo-950/30" : "border-[var(--line)] hover:border-indigo-400"}`}>
                <span className="font-mono text-xs text-[var(--muted)]">{opt.id}</span>
                <p>{opt.name}</p>
              </button>
            );
          })}
        </div>
        {!graded ? (
          <Btn className="mt-3" onClick={grade} disabled={picked.length === 0}>Deploy &amp; check</Btn>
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

      <Callout title="Controls" tone="info">
        Drag with the mouse to orbit the 3D map; click a platform to revisit a defended stage. Every action has a
        keyboard-accessible button equivalent, and the 2D view is always available. WebGL context loss automatically
        switches to the fallback view. Total mastery score: {mastery.gameScore + score}.
      </Callout>
    </div>
  );
}
