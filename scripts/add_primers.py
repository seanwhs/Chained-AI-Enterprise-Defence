#!/usr/bin/env python3
"""Insert beginner primers (content/primers.json) below the title of each source doc. Safe to re-run."""
import json, re
from pathlib import Path

root = Path(__file__).resolve().parents[1]
P = json.loads((root / "content/primers.json").read_text(encoding="utf-8"))
reg = json.loads((root / "content/registry/enterprise-defense.json").read_text(encoding="utf-8"))

# first matching keyword in the file name wins
RULES = [("secret", "secrets"), ("saml", "identity"), ("identity", "identity"), ("workflow", "workflow"), ("api", "workflow"),
         ("sandbox", "sandbox"), ("egress", "sandbox"), ("mcp", "mcp"), ("agent", "rag"), ("rag", "rag"),
         ("secret", "secrets"), ("cache", "secrets"), ("session", "secrets"), ("database", "database"),
         ("warehouse", "database"), ("middleware", "middleware"), ("sensitive", "middleware"),
         ("soc-", "soc"), ("detection", "soc"), ("incident", "response"), ("zero-trust", "response"),
         ("resilience", "resilience"), ("design", "resilience"), ("introduction", "chains")]

files = [x["file"] for x in reg["publications"]["book"]["chapters"] + reg["publications"]["tutorials"] + reg["labs"]]
done = 0
for f in files:
    path = root / f
    text = path.read_text(encoding="utf-8")
    if "## In plain language:" in text:
        continue
    words = "-" + re.sub(r"^(chapter|part|lab)-\d+-", "", path.stem) + "-"
    key = next((k for w, k in RULES if f"-{w}" in words), "chains")
    lines = text.split("\n")
    at = next((i + 1 for i, l in enumerate(lines) if l.startswith("# ")), 0)
    lines[at:at] = ["", P[key]]
    path.write_text("\n".join(lines), encoding="utf-8")
    done += 1
print(f"primers added to {done} of {len(files)} files")
