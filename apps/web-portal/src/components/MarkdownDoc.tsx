import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

export default function MarkdownDoc({ md }: { md: string }) {
  return (
    <div className="md-content">
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={{
        pre({ children, node, ...rest }) {
          const code = node?.children[0];
          if (code?.type === "element" && String(code.properties.className).includes("language-flow")) {
            const text = code.children[0]?.type === "text" ? code.children[0].value : "";
            return (
              <figure className="flow" aria-label="Flow diagram">
                {text.trim().split("\n").map(s => <div key={s}>{s}</div>)}
              </figure>
            );
          }
          return <pre {...rest}>{children}</pre>;
        },
      }}>{md}</ReactMarkdown>
    </div>
  );
}

/** Extract a table of contents from markdown headings (## and ###). */
export function tocOf(md: string): Array<{ level: number; text: string }> {
  const out: Array<{ level: number; text: string }> = [];
  let inFence = false;
  for (const line of md.split("\n")) {
    if (line.trimStart().startsWith("```")) inFence = !inFence;
    if (inFence) continue;
    const m = /^(#{2,3})\s+(.*)$/.exec(line);
    if (m) out.push({ level: m[1].length, text: m[2].replace(/[#*`]/g, "").trim() });
  }
  return out;
}
