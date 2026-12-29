import { useCallback, useEffect, useState } from "react";
import { libraryAll, libraryDelete, libraryGet, libraryPut, downloadText } from "../lib/store";
import { Btn, Callout, Card, Chip, SectionTitle } from "../components/ui";
import type { DocEntry } from "../lib/store";

export default function Library() {
  const [docs, setDocs] = useState<DocEntry[]>([]);
  const [category, setCategory] = useState("General");
  const [q, setQ] = useState("");

  const refresh = useCallback(async () => setDocs(await libraryAll()), []);
  useEffect(() => { void refresh(); }, [refresh]);

  const onUpload = async (files: FileList | null) => {
    if (!files) return;
    for (const f of Array.from(files)) {
      const entry: DocEntry = {
        id: `lib-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        name: f.name, category, addedAt: new Date().toISOString(), size: f.size, type: f.type || "unknown",
      };
      await libraryPut(entry, f);
    }
    await refresh();
  };

  const openDoc = async (id: string) => {
    const row = await libraryGet(id);
    if (!row) return;
    const url = URL.createObjectURL(row.blob);
    window.open(url, "_blank", "noopener");
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  };

  const filtered = docs.filter(d => d.name.toLowerCase().includes(q.trim().toLowerCase()));
  const exportMeta = () => downloadText("library-metadata.json", JSON.stringify(docs, null, 2), "application/json");

  return (
    <div className="space-y-5">
      <SectionTitle sub="Upload and organize your own learning materials. Stored in your browser's IndexedDB — never transmitted to any server.">
        Content uploader & local library
      </SectionTitle>

      <Callout title="Local-first privacy" tone="info">
        Files remain in this browser profile. Export your metadata any time; clearing site data removes the library.
      </Callout>

      <Card>
        <div className="flex flex-wrap items-center gap-2">
          <select value={category} onChange={e => setCategory(e.target.value)} aria-label="Category for new uploads"
            className="rounded-lg border border-[var(--line)] bg-[var(--panel)] px-2 py-1.5 text-sm">
            {["General", "Case study", "Identity", "AI/MCP", "Data", "SOC", "TTX", "My notes"].map(c => <option key={c}>{c}</option>)}
          </select>
          <label className="cursor-pointer rounded-lg bg-teal-600 px-3.5 py-1.5 text-sm font-semibold text-slate-950 hover:bg-teal-500">
            Upload files…
            <input type="file" multiple className="hidden" aria-label="Upload files to your local library"
              onChange={e => void onUpload(e.target.files)} />
          </label>
          <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search by name…" aria-label="Search library"
            className="w-56 rounded-lg border border-[var(--line)] bg-[var(--panel)] px-3 py-1.5 text-sm" />
          <Btn variant="ghost" onClick={exportMeta}>Export metadata</Btn>
        </div>
      </Card>

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {filtered.map(d => (
          <Card key={d.id} className="text-sm">
            <p className="font-semibold">{d.name}</p>
            <div className="mt-1 flex flex-wrap gap-1.5 text-xs">
              <Chip tone="accent">{d.category}</Chip>
              <Chip tone="muted">{(d.size / 1024).toFixed(1)} KB</Chip>
              <Chip tone="muted">{new Date(d.addedAt).toLocaleDateString()}</Chip>
            </div>
            <div className="mt-2 flex gap-2">
              <Btn variant="ghost" onClick={() => void openDoc(d.id)}>Open</Btn>
              <Btn variant="danger" onClick={() => { void libraryDelete(d.id).then(refresh); }}>Remove</Btn>
            </div>
          </Card>
        ))}
        {filtered.length === 0 && <p className="text-sm text-[var(--muted)]">No documents yet — upload something to get started.</p>}
      </div>
    </div>
  );
}
