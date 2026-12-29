import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { registry, stageById } from "../lib/registry";
import { useLocal } from "../lib/store";
import { Btn, Callout, Card, Chip, SectionTitle, Toggle } from "../components/ui";

type View = "attack" | "defense";

const NODE_H = 58;
const GAP = 14;
const W = 460;

export default function Visualizer() {
  const [view, setView] = useState<View>("attack");
  const [selected, setSelected] = useState<string>("STAGE-01");
  const [deployed, setDeployed] = useLocal<string[]>("viz-deployed", []);
  const deployedSet = useMemo(() => new Set(deployed), [deployed]);

  const attackNodes = registry.graph.attackNodes;
  const defenseNodes = registry.graph.defenseNodes.filter(n => n.kind !== "detection");
  const interrupts = registry.graph.interrupts;

  const stage = stageById.get(selected);
  const stageNum = stage ? Number(stage.id.slice(6)) : 1;
  const stagePreventive = stage?.controls.preventive ?? [];
  const allDeployed = stagePreventive.length > 0 && stagePreventive.every(c => deployedSet.has(c));
  const partial = stagePreventive.filter(c => deployedSet.has(c)).length;

  const H = (nodes: number) => nodes * (NODE_H + GAP) + 40;

  return (
    <div className="space-y-5">
      <SectionTitle sub="Conceptual, defensive visualization. Every node and edge comes from the registry graph — the portal maintains no separate copy.">
        Attack Path vs Defense Path
      </SectionTitle>

      <Callout title="Educational visualization — not a simulator" tone="warn">
        This view shows how conceptual trust failures chain together and where controls interrupt them.
        It is not an executable attack simulator and contains no operational detail. For the interactive 3D
        experience, see <Link className="underline" to="/game">Break the Chain</Link> (2D fallback included).
      </Callout>

      <div className="flex flex-wrap items-center gap-3" role="tablist" aria-label="View mode">
        {(["attack", "defense"] as View[]).map(v => (
          <button key={v} role="tab" aria-selected={view === v} onClick={() => setView(v)}
            className={`rounded-lg px-3 py-1.5 text-sm ${view === v ? "bg-teal-600 font-semibold text-slate-950" : "border border-[var(--line)] text-[var(--muted)]"}`}>
            {v === "attack" ? "Attack Path view" : "Defense Path view"}
          </button>
        ))}
        <span className="ml-auto text-xs text-[var(--muted)]">Deployed controls: {deployedSet.size} · Controls are shared with the simulator</span>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
        <Card className="overflow-x-auto">
          <svg viewBox={`0 0 ${W} ${H(view === "attack" ? attackNodes.length : defenseNodes.length)}`} width="100%" role="img"
            aria-label={view === "attack" ? "Attack path chain diagram" : "Defense path chain diagram"}>
            <defs>
              <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                <path d="M0,0 L10,5 L0,10 z" fill="#93a4c3" />
              </marker>
              <marker id="arrow-cut" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                <path d="M0,0 L10,5 L0,10 z" fill="#5eead4" />
              </marker>
            </defs>
            {(view === "attack" ? attackNodes : defenseNodes).map((node, i) => {
              const y = 20 + i * (NODE_H + GAP);
              const stageNo = Number(node.stageId.slice(6));
              const isCut = view === "attack" && i > 0 && cutForStage(stageNo, deployedSet);
              const dim = view === "attack" && i > 0 && !isCut && stageNo < stageNum;
              const fill = i === 0 ? "#16233d" : isCut ? "#134e4a" : dim ? "#16233d" : "#1a2540";
              const stroke = i === 0 ? "#5eead4" : isCut ? "#5eead4" : node.id === (view === "attack" ? `GAN-${String(stageNum).padStart(3, "0")}` : `GDN-${String(stageNum).padStart(3, "0")}`) ? "#818cf8" : "#1e2c47";
              return (
                <g key={node.id} className="cursor-pointer" onClick={() => setSelected(node.stageId)}
                  onKeyDown={e => { if (e.key === "Enter" || e.key === " ") setSelected(node.stageId); }}
                  tabIndex={0} role="button" aria-label={`Node ${node.label} for ${node.stageId}`}>
                  {i > 0 && (
                    <line x1={W / 2} y1={y - GAP} x2={W / 2} y2={y - 2}
                      stroke={isCut ? "#5eead4" : "#93a4c3"} strokeWidth={2}
                      strokeDasharray={isCut ? "6 4" : undefined} markerEnd={isCut ? "url(#arrow-cut)" : "url(#arrow)"} />
                  )}
                  {isCut && (
                    <g transform={`translate(${W / 2}, ${y - GAP / 2})`}>
                      <circle r="10" fill="#0b1220" stroke="#5eead4" strokeWidth="1.5" />
                      <path d="M-5,-5 L5,5 M5,-5 L-5,5" stroke="#5eead4" strokeWidth="2" />
                    </g>
                  )}
                  <rect x={40} y={y} width={W - 80} height={NODE_H} rx={10} fill={fill} stroke={stroke} strokeWidth={1.5} />
                  <text x={W / 2} y={y + 22} textAnchor="middle" fill="#e6edf7" fontSize="13" fontWeight="600">
                    {node.label.length > 52 ? node.label.slice(0, 52) + "…" : node.label}
                  </text>
                  <text x={W / 2} y={y + 40} textAnchor="middle" fill="#93a4c3" fontSize="10.5">
                    {node.id} · {node.stageId}{node.controlIds?.length ? ` · ${node.controlIds.length} controls` : ""}
                  </text>
                </g>
              );
            })}
          </svg>
          <p className="mt-2 text-xs text-[var(--muted)]">
            {view === "attack"
              ? "Amber-free reading: a dashed teal edge with a ✕ means the incoming attack step has been interrupted by fully deploying that stage's preventive controls."
              : "Defense view shows the layered boundary per stage and the recovery layer that closes the path. Detection nodes appear in the SOC lab."}
          </p>
        </Card>

        <div className="space-y-4">
          <Card>
            <h3 className="font-semibold text-[var(--accent)]">Stage {stageNum}: {stage?.title}</h3>
            <p className="mt-1 text-sm text-[var(--muted)]">{stage?.summary}</p>
            <div className="mt-3">
              <p className="text-xs font-semibold uppercase text-[var(--muted)]">Deploy preventive controls ({partial}/{stagePreventive.length})</p>
              <div className="mt-2 space-y-1">
                {stagePreventive.map(cid => {
                  const ctrl = registry.controls.find(c => c.id === cid);
                  return (
                    <Toggle key={cid} checked={deployedSet.has(cid)}
                      onChange={() => setDeployed(prev => prev.includes(cid) ? prev.filter(c => c !== cid) : [...prev, cid])}
                      label={`${cid} — ${ctrl?.name ?? ""}`} />
                  );
                })}
                {stagePreventive.length === 0 && <p className="text-xs text-[var(--muted)]">No preventive controls mapped.</p>}
              </div>
            </div>
            <p className="mt-3 text-xs text-[var(--muted)]">
              Status: {allDeployed
                ? <span className="font-semibold text-teal-300">Chain broken at stage {stageNum} — incoming step interrupted.</span>
                : <span className="font-semibold text-amber-300">Residual exposure — stage {stageNum} can still be reached from stage {Math.max(1, stageNum - 1)}.</span>}
            </p>
            <div className="mt-3 flex gap-2">
              <Link to={`/case-study#step-${String(stageNum).padStart(2, "0")}`}>
                <Btn variant="ghost">Open in case study</Btn>
              </Link>
              <Btn variant="ghost" onClick={() => setDeployed([])}>Reset deployment</Btn>
            </div>
          </Card>

          <Card className="text-sm">
            <h3 className="font-semibold text-[var(--accent2)]">Which controls interrupt which relationships</h3>
            <ul className="mt-2 space-y-1 text-xs text-[var(--muted)]">
              {interrupts.filter(i => registry.controls.find(c => c.id === i.controlId)?.stageIds.includes(selected)).map(i => (
                <li key={i.controlId + i.attackEdge}>
                  <Chip tone="accent">{i.controlId}</Chip> interrupts <span className="text-[var(--ink)]">{i.attackEdge}</span> — {i.note}
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    </div>
  );
}

/** An attack edge into stage N is interrupted when ALL preventive controls of stage N are deployed. */
function cutForStage(stageNo: number, deployed: Set<string>): boolean {
  const stage = stageById.get(`STAGE-${String(stageNo).padStart(2, "0")}`);
  if (!stage) return false;
  const prev = stage.controls.preventive;
  return prev.length > 0 && prev.every(c => deployed.has(c));
}
