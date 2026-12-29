import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { registry } from "../lib/registry";
import { useMastery } from "../lib/store";
import { Btn, Card, Chip, SectionTitle, Toggle } from "../components/ui";
import MarkdownDoc, { tocOf } from "../components/MarkdownDoc";
import type { DocJson } from "../lib/types";

export default function BookReader() {
  const { chapterNum } = useParams();
  const chapters = registry.publications.book.chapters;
  const initial = chapterNum ? Number(chapterNum) : 1;
  const [current, setCurrent] = useState(initial);
  const [doc, setDoc] = useState<DocJson | null>(null);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const { mastery, mark } = useMastery();

  useEffect(() => { setCurrent(initial); }, [initial]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const num = String(Math.min(22, Math.max(1, current))).padStart(2, "0");
    import(`../data/book/ch-${num}.json`)
      .then(mod => { if (!cancelled) setDoc(mod.default as DocJson); })
      .catch(() => { if (!cancelled) setDoc(null); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [current]);

  const read = mastery.chaptersRead.includes(`CHAPTER-${String(current).padStart(3, "0")}`);
  const toc = useMemo(() => (doc ? tocOf(doc.md) : []), [doc]);

  const searchResults = useMemo(() => {
    if (query.trim().length < 3) return [];
    const q = query.toLowerCase();
    void chapters; // listing only; search runs on loaded docs lazily
    return searchChapterIndex(q);
  }, [query, chapters]);

  return (
    <div className="space-y-4">
      <SectionTitle sub={registry.publications.book.title}>Main book reader</SectionTitle>

      <div className="flex flex-wrap items-center gap-3">
        <input
          value={query} onChange={e => setQuery(e.target.value)}
          placeholder="Search chapter titles & topics…"
          className="w-72 rounded-lg border border-[var(--line)] bg-[var(--panel)] px-3 py-1.5 text-sm"
          aria-label="Search the book"
        />
        <Toggle checked={read} onChange={() => mark("chaptersRead", `CHAPTER-${String(current).padStart(3, "0")}`)} label="Mark chapter read" />
      </div>

      {searchResults.length > 0 && (
        <Card className="text-sm">
          {searchResults.map(r => (
            <button key={r.chapter} className="block w-full py-0.5 text-left text-[var(--accent)] hover:underline" onClick={() => { setQuery(""); setCurrent(r.chapter); }}>
              Chapter {r.chapter}: {r.title} — matches: {r.hits.join(", ")}
            </button>
          ))}
        </Card>
      )}

      <div className="grid gap-4 lg:grid-cols-[260px_1fr]">
        <Card className="no-print h-fit text-sm lg:sticky lg:top-16">
          <ol className="space-y-1">
            {chapters.map(ch => (
              <li key={ch.id}>
                <button onClick={() => setCurrent(ch.number)}
                  className={`block w-full rounded px-2 py-1 text-left ${current === ch.number ? "bg-teal-600/20 font-semibold text-[var(--accent)]" : "text-[var(--muted)] hover:text-[var(--ink)]"}`}>
                  {ch.number}. {ch.title}
                </button>
              </li>
            ))}
          </ol>
        </Card>

        <Card className="min-h-[60vh]">
          {loading ? <p className="text-[var(--muted)]">Loading chapter…</p>
            : !doc ? <p className="text-[var(--muted)]">Chapter content not found. Build the publications first (see docs).</p>
              : (
                <article>
                  <div className="no-print mb-3 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap gap-1.5">
                      {doc.meta?.stageIds ? (doc.meta.stageIds as string[]).map(sid => <Chip key={sid} tone="muted">{sid}</Chip>) : null}
                    </div>
                    <div className="flex gap-2">
                      <Btn variant="ghost" disabled={current <= 1} onClick={() => setCurrent(c => c - 1)}>← Prev</Btn>
                      <Btn variant="ghost" disabled={current >= 22} onClick={() => setCurrent(c => c + 1)}>Next →</Btn>
                    </div>
                  </div>
                  {toc.length > 2 && (
                    <details className="no-print mb-4 rounded-lg border border-[var(--line)] p-3 text-sm">
                      <summary className="cursor-pointer text-[var(--accent)]">Table of contents</summary>
                      <ul className="mt-2 space-y-0.5 text-[var(--muted)]">
                        {toc.map((t, i) => (
                          <li key={i} className={t.level === 3 ? "pl-5" : ""}>{t.text}</li>
                        ))}
                      </ul>
                    </details>
                  )}
                  <MarkdownDoc md={doc.md} />
                  <div className="no-print mt-6 flex justify-between">
                    <Btn variant="ghost" disabled={current <= 1} onClick={() => setCurrent(c => c - 1)}>← Prev</Btn>
                    <Btn disabled={current >= 22} onClick={() => setCurrent(c => c + 1)}>Next →</Btn>
                  </div>
                </article>
              )}
        </Card>
      </div>

      <p className="text-xs text-[var(--muted)]">
        Prefer paper or an e-reader? Get <Link className="underline" to="/downloads">main-book.pdf / .docx</Link>. This page is print-friendly.
      </p>
    </div>
  );
}

interface SearchRow { chapter: number; title: string; hits: string[] }

/** Topic search over chapter titles + registry stage/control vocabulary (no full corpus load). */
function searchChapterIndex(q: string): SearchRow[] {
  const rows: SearchRow[] = [];
  for (const ch of registry.publications.book.chapters) {
    const hay = `${ch.title} ${ch.stageIds.join(" ")}`.toLowerCase();
    const hits: string[] = [];
    for (const term of q.split(/\s+/)) {
      if (term.length >= 3 && hay.includes(term)) hits.push(term);
    }
    if (hits.length) rows.push({ chapter: ch.number, title: ch.title, hits: [...new Set(hits)] });
  }
  return rows.slice(0, 8);
}
