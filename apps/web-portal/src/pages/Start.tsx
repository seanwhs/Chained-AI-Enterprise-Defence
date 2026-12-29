import { Link } from "react-router-dom";
import primers from "../../../../content/primers.json";
import MarkdownDoc from "../components/MarkdownDoc";
import { registry } from "../lib/registry";

export default function Start() {
  return (
    <div className="mx-auto max-w-3xl">
      <h2 className="text-3xl font-bold">Start here</h2>
      <p className="mt-3 leading-7">No security background needed. Modern companies connect logins, automation, AI assistants and databases. Each connection is an act of trust, and attackers look for trust that nobody checks.</p>
      <h3 className="mt-6 font-semibold">Choose your path</h3>
      <ul className="mt-2 list-disc space-y-1 pl-5 leading-7">
        <li><strong>Beginner:</strong> read the topics below, then <Link className="underline" to="/game">play the game</Link>.</li>
        <li><strong>Practitioner:</strong> work through the <Link className="underline" to="/tutorials">tutorials</Link> and <Link className="underline" to="/workbook">labs</Link>.</li>
        <li><strong>Expert:</strong> go to the <Link className="underline" to="/threat-model">threat model</Link> and <Link className="underline" to="/soc">SOC lab</Link>.</li>
      </ul>
      <h3 className="mt-6 font-semibold">Topics</h3>
      <div className="mt-2 divide-y divide-[var(--line)] border-y border-[var(--line)]">
        {Object.entries(primers).map(([key, md]) => (
          <details key={key} className="py-3">
            <summary className="cursor-pointer font-semibold">{md.split("\n")[0].replace("## In plain language: ", "")}</summary>
            <MarkdownDoc md={md.slice(md.indexOf("\n"))} />
          </details>
        ))}
      </div>
      <h3 className="mt-8 font-semibold">Words you will meet</h3>
      <dl className="mt-2 space-y-2 text-sm">
        {registry.glossary.map(g => (<div key={g.term}><dt className="font-semibold">{g.term}</dt><dd className="text-[var(--muted)]">{g.definition}</dd></div>))}
      </dl>
    </div>
  );
}
