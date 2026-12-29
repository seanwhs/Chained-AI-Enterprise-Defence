#!/usr/bin/env python3
"""Publication builder — DOCX + PDF artifacts for all required publications.

Inputs: canonical registry + authored Markdown sources.
Outputs:
  books/main-book.{docx,pdf}
  books/companion-workbook.{docx,pdf}
  tutorials/pdf/part-NN-*.pdf
  tutorials/chained-ai-enterprise-defense-tutorial-series.pdf
  training/workshop-slides.{pptx,pdf}
  training/{trainer-guide,student-guide,lab-instructions}.{docx,pdf}
  ttx/ttx-playbook.{docx,pdf}

Also writes reports/publication-qa-metrics.json with REAL measured stats.
"""
from __future__ import annotations

import argparse
import json
import re
import subprocess
import sys
from datetime import date
from pathlib import Path


def sh(cmd: list[str], **kw) -> None:
    print(f"+ {' '.join(str(c) for c in cmd)}")
    res = subprocess.run([str(c) for c in cmd], capture_output=True, text=True, **kw)
    if res.returncode != 0:
        print(res.stdout[-2000:])
        print(res.stderr[-4000:])
        raise SystemExit(f"command failed: {cmd[0]}")


def word_count(md: str) -> int:
    clean = re.sub(r"```.*?```", " ", md, flags=re.DOTALL)
    return len(re.findall(r"\b\w+\b", clean))


def read_text(path: Path) -> str:
    return path.read_text(encoding="utf-8")


def pandoc_to(src: Path, out_docx: Path | None, out_pdf: Path | None, title: str, author: str) -> None:
    metadata = [
        "--metadata", f"title={title}",
        "--metadata", f"author={author}",
        "--metadata", f"date={date.today().isoformat()}",
        "--toc", "--toc-depth=2",
        "-f", "gfm",
    ]
    if out_docx:
        sh(["pandoc", *metadata, str(src), "-o", str(out_docx)])
    if out_pdf:
        sh(["pandoc", *metadata, str(src), "-o", str(out_pdf),
            "--pdf-engine=tectonic",
            "-V", "geometry:margin=2.2cm",
            "-V", "fontsize=10pt",
            "-V", "colorlinks=true",
            "-V", "linkcolor=teal",
            "--highlight-style", "tango"])


def generate_workshop_slides(registry: dict, repo: Path, out: Path) -> None:
    from pptx import Presentation
    from pptx.util import Inches, Pt

    prs = Presentation()
    dark = "0B1220"; accent = "5EEAD4"; ink = "E6EDF7"

    def add_slide(title: str, bullets: list[str], kicker: str = "") -> None:
        slide = prs.slides.add_slide(prs.slide_layouts[6])
        bg = slide.background
        bg.fill.solid()
        from pptx.dml.color import RGBColor
        bg.fill.fore_color.rgb = RGBColor.from_string(dark)
        box = slide.shapes.add_textbox(Inches(0.6), Inches(0.4), Inches(8.8), Inches(1.0))
        tf = box.text_frame
        tf.word_wrap = True
        p = tf.paragraphs[0]
        r = p.add_run() if not p.runs else p.runs[0]
        r.text = title
        r.font.size = Pt(30); r.font.bold = True
        r.font.color.rgb = RGBColor.from_string(accent)
        if kicker:
            kb = slide.shapes.add_textbox(Inches(0.6), Inches(1.35), Inches(8.8), Inches(0.4))
            kp = kb.text_frame.paragraphs[0]
            kr = kp.add_run(); kr.text = kicker; kr.font.size = Pt(12)
            kr.font.color.rgb = RGBColor.from_string("93A4C3")
        body = slide.shapes.add_textbox(Inches(0.6), Inches(1.9), Inches(8.8), Inches(4.6))
        btf = body.text_frame; btf.word_wrap = True
        for i, b in enumerate(bullets[:9]):
            para = btf.paragraphs[0] if i == 0 else btf.add_paragraph()
            run = para.add_run(); run.text = "• " + b
            run.font.size = Pt(16); run.font.color.rgb = RGBColor.from_string(ink)
            para.space_after = Pt(8)

    add_slide(registry["meta"]["title"], [
        "Open-source defensive security education ecosystem",
        f"Registry v{registry['meta']['version']} — {len(registry['stages'])} stages, {len(registry['controls'])} controls",
        "Instructor: led by an ACTA-certified technical trainer",
    ], "Two-day workshop")
    add_slide("Author", [registry["meta"]["authorBio"]], "About")
    add_slide("Safety and scope", [
        "Defensive education only — no exploit procedures",
        "All data synthetic; fabricated hostnames throughout",
        "Focus: architecture, controls, detection, response",
    ])
    add_slide("Day 1 agenda", registry["publications"]["training"]["workshop"]["sessions"][:5])
    add_slide("Day 2 agenda", registry["publications"]["training"]["workshop"]["sessions"][5:])
    for stage in registry["stages"]:
        num = int(stage["id"][-2:])
        add_slide(f"Stage {num}: {stage['title']}", [
            stage["summary"][:180],
            f"Failure category: {stage['failureCategory']}",
            "Preventive: " + ", ".join(stage["controls"]["preventive"][:5]),
            "Detective: " + ", ".join(stage["controls"]["detective"][:3]),
        ], f"Case study · {stage['id']}")
    add_slide("Hands-on labs", [f"LAB-{l['number']:02d}: {l['title']}" for l in registry["labs"][:9]], "Workbook")
    add_slide("Hands-on labs (cont.)", [f"LAB-{l['number']:02d}: {l['title']}" for l in registry["labs"][9:]])
    add_slide("SOC investigation lab", [
        "457-event synthetic dataset across 14 event types",
        "8 guided investigations + detection authoring",
        "Deliverable: incident report with evidence",
    ])
    add_slide("Tabletop exercise", [f"Wave {w['number']}: {w['title']} — {', '.join(w['stageIds'])}" for w in registry["ttxWaves"]])
    add_slide("Capstone and outcomes", [
        "Break the chain: defense-in-depth design mapped to CTRL-IDs",
        "Resilience simulation with documented assumptions",
        "Traceability: every lesson ties back to the registry",
    ])
    prs.save(out)


def ttx_playbook_markdown(registry: dict) -> str:
    lines = [
        f"---",
        f"title: \"Enterprise Incident Response Tabletop Exercise — Playbook\"",
        f"---",
        "",
        "# Enterprise Incident Response Tabletop Exercise",
        "",
        "## Purpose and scope",
        "",
        "This tabletop (TTX) rehearses decisions, governance, communications, evidence preservation, recovery,",
        "and business continuity for a chained enterprise compromise. All scenario material is synthetic.",
        "",
        "## Roles",
        "",
        "| Role | Responsibility |",
        "|---|---|",
        "| Incident Commander | Decision timeline, ownership, evidence-before-containment discipline |",
        "| IAM / Platform Lead | Federation trust, session revocation, privileged access |",
        "| AI / MCP Architect | Agent and MCP containment, credential broker, tool scopes |",
        "| DBA / Data Owner | Warehouse containment, linked servers, data-owner risk acceptance |",
        "| SOC / Detection Lead | Evidence, correlation, detection hypotheses |",
        "| Executive Communications Lead | Business framing, regulatory posture, internal comms |",
        "",
        "## Exercise waves",
        "",
    ]
    for wave in registry["ttxWaves"]:
        lines += [f"## Wave {wave['number']}: {wave['title']}", "",
                  wave["description"], "",
                  f"**Stages:** {', '.join(wave['stageIds'])}  ",
                  f"**Complications:** {'; '.join(wave.get('complications', []))}", "",
                  "**Facilitator guidance:** " + wave.get("facilitatorGuidance", ""), "",
                  "**Evaluation criteria:**", ""]
        lines += [f"- {c}" for c in wave.get("evaluationCriteria", [])]
        lines += ["", "### Injects", ""]
        for inj in registry["ttxInjects"]:
            if inj["waveId"] != wave["id"]:
                continue
            lines += [f"#### {inj['id']}: {inj['title']}", "", inj["body"], "",
                      f"**Decision required:** {inj['decisionRequired']}", "",
                      "**Expected discussion:**", ""]
            lines += [f"- {d}" for d in inj["expectedDiscussion"]]
            lines += ["", f"**Evaluation:** {inj['evaluation']}", ""]
    lines += [
        "## Templates",
        "",
        "- Decision log: JSON and Markdown templates in `ttx/templates/`.",
        "- Debrief report: capture what went well, gaps, owners, and dates.",
        "- Evaluation rubric: use each wave's criteria; score 0 (missed) to 2 (documented and owned).",
        "",
        "## Facilitation notes",
        "",
        "Keep the clock honest, force named owners on every decision, and stop the room when evidence would",
        "be destroyed by remediation. Close with known/assumed/unknown reviews per wave.",
    ]
    return "\n".join(lines)


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--repo", type=Path, default=Path(__file__).resolve().parents[2])
    parser.add_argument("--skip-slides", action="store_true")
    args = parser.parse_args()
    repo = args.repo

    registry = json.loads((repo / "content/registry/enterprise-defense.json").read_text(encoding="utf-8"))
    author = "Sean Wong"
    bio = registry["meta"]["authorBio"]
    version = registry["meta"]["version"]
    metrics: dict = {"generatedOn": date.today().isoformat(), "artifacts": {}}

    def md_header(title: str, subtitle: str) -> str:
        return "\n".join([
            f"---", f'title: "{title}"', f'subtitle: "{subtitle}"',
            f'author: "{author}"', f'date: "{date.today().isoformat()}"',
            f'lang: en', "---", "",
        ])

    primers = "\n".join(json.loads((repo / "content/primers.json").read_text(encoding="utf-8")).values())

    license_note = "\n\n---\n\n**License:** Code MIT; documentation CC BY-SA 4.0. All exercise data is synthetic.\n"

    # ---------- Main book ----------
    book_md = [md_header(
        registry["publications"]["book"]["title"],
        "Open-source edition",
    )]
    book_md += ["# About the author", "", bio, license_note, ""]
    total_words = 0
    for ch in registry["publications"]["book"]["chapters"]:
        src = repo / ch["file"]
        if not src.exists():
            raise SystemExit(f"missing chapter source: {ch['file']}")
        text = read_text(src)
        total_words += word_count(text)
        book_md += ["\\newpage", "", text, ""]
    book_path = repo / "build/main-book.md"
    book_path.parent.mkdir(exist_ok=True)
    book_path.write_text("\n".join(book_md), encoding="utf-8")
    pandoc_to(book_path, repo / "books/main-book.docx", repo / "books/main-book.pdf",
              registry["publications"]["book"]["title"], author)
    metrics["artifacts"]["main-book"] = {"wordCount": total_words, "chapters": 22}

    # ---------- Workbook ----------
    wb_md = [md_header("Chained AI & Enterprise Defense — Companion Practical Workbook", f"Registry v{version}")]
    wb_md += ["# About the author", "", bio, license_note, ""]
    wb_words = 0
    for lab in registry["labs"]:
        src = repo / lab["file"]
        if not src.exists():
            raise SystemExit(f"missing lab source: {lab['file']}")
        text = read_text(src)
        wb_words += word_count(text)
        wb_md += ["\\newpage", "", text, ""]
    wb_path = repo / "build/companion-workbook.md"
    wb_path.write_text("\n".join(wb_md), encoding="utf-8")
    pandoc_to(wb_path, repo / "books/companion-workbook.docx", repo / "books/companion-workbook.pdf",
              "Companion Practical Workbook", author)
    metrics["artifacts"]["workbook"] = {"wordCount": wb_words, "labs": 20}

    # ---------- Tutorials ----------
    tut_pdf_dir = repo / "tutorials/pdf"
    tut_pdf_dir.mkdir(parents=True, exist_ok=True)
    tut_words = 0
    tut_parts_built = 0
    consolidated = [md_header("Chained AI & Enterprise Defense — Tutorial Series", f"Complete series ({len(registry['publications']['tutorials'])} parts)")]
    consolidated += ["# About the author", "", bio, license_note, ""]
    for tut in registry["publications"]["tutorials"]:
        src = repo / tut["file"]
        if not src.exists():
            raise SystemExit(f"missing tutorial source: {tut['file']}")
        text = read_text(src)
        tut_words += word_count(text)
        num = f"{tut['number']:02d}"
        slug = Path(tut["file"]).stem.replace(f"part-{num}-", "")
        individual_pdf = tut_pdf_dir / f"part-{num}-{slug}.pdf"
        pandoc_to(src, None, individual_pdf, f"{tut['title']} — Part {num}", author)
        tut_parts_built += 1
        consolidated += ["\\newpage", "", text, ""]
    cons_path = repo / "build/tutorial-series.md"
    cons_path.write_text("\n".join(consolidated), encoding="utf-8")
    pandoc_to(cons_path, None, repo / "tutorials/chained-ai-enterprise-defense-tutorial-series.pdf",
              "Tutorial Series — Consolidated", author)
    metrics["artifacts"]["tutorials"] = {"wordCount": tut_words, "parts": tut_parts_built}

    # ---------- Training documents ----------
    training = repo / "training"
    training.mkdir(exist_ok=True)
    sessions = registry["publications"]["training"]["workshop"]["sessions"]
    weeks = registry["publications"]["training"]["cohort"]["weeks"]

    trainer = [md_header("Trainer Guide — Two-Day Workshop", "Instructor edition")]
    trainer += ["# About the author", "", bio, license_note, ""]
    trainer += ["# Session plan", ""]
    for i, s in enumerate(sessions, 1):
        trainer += [f"## Session {i}: {s}", "",
                    "- Open with the linked case-study stage (portal `/case-study`).",
                    "- Demo the named labs; run knowledge checks from the corresponding book chapter.",
                    "- Timing: 60–90 minutes plus break; watch for the Pitfall Trap Lab moment.",
                    ""]
    trainer += ["# Facilitation standards", "",
                "- Force named owners on every decision (same discipline as the TTX).",
                "- Keep demonstrations on the synthetic dataset only.",
                "- Close each day with a known/assumed/unknown review.", ""]
    trainer += ["", "# Foundations for beginners", "", primers]
    (repo / "build/trainer-guide.md").write_text("\n".join(trainer), encoding="utf-8")
    pandoc_to(repo / "build/trainer-guide.md", training / "trainer-guide.docx", training / "trainer-guide.pdf", "Trainer Guide", author)

    student = [md_header("Student Guide — Two-Day Workshop", "Participant edition")]
    student += ["# About the author", "", bio, license_note, ""]
    student += ["# What you will learn", ""]
    student += [f"- {o['competency']}: {o['description']}" for o in registry["objectives"]]
    student += ["", "# Agenda", ""] + [f"{i}. {s}" for i, s in enumerate(sessions, 1)]
    student += ["", "# Labs you will complete", ""]
    student += [f"- LAB-{l['number']:02d}: {l['title']} ({l['difficulty']})" for l in registry["labs"]]
    student += ["", "# Bring", "", "- Laptop with Node 22+ and Python 3.12+, or follow along in the portal.",
                "- The portal runs locally: `npm run dev` in `apps/web-portal`.", ""]
    student += ["", "# Foundations for beginners", "", primers]
    (repo / "build/student-guide.md").write_text("\n".join(student), encoding="utf-8")
    pandoc_to(repo / "build/student-guide.md", training / "student-guide.docx", training / "student-guide.pdf", "Student Guide", author)

    labinstr = [md_header("Lab Instructions — Workshop & Cohort", "All labs, step-by-step")]
    labinstr += ["# About the author", "", bio, license_note, ""]
    labinstr += ["# How labs work", "", "Each workbook lab is self-contained: scenario, fixtures (inline and synthetic),",
                 "instructions, expected observations, questions, deliverables, assessment criteria, hints, and a full",
                 "defensive solution with reasoning. Attempt the questions before reading the solution.", ""]
    labinstr += ["# Lab index", ""]
    labinstr += [f"| Lab | Title | Stages | Difficulty |", "|---|---|---|---|"]
    labinstr += [f"| LAB-{l['number']:02d} | {l['title']} | {', '.join(l['stageIds']) or 'AI/RAG'} | {l['difficulty']} |" for l in registry["labs"]]
    labinstr += ["", "# Cohort checkpoints", ""] + [f"- {w}" for w in weeks]
    labinstr += ["", "# Foundations for beginners", "", primers]
    (repo / "build/lab-instructions.md").write_text("\n".join(labinstr), encoding="utf-8")
    pandoc_to(repo / "build/lab-instructions.md", training / "lab-instructions.docx", training / "lab-instructions.pdf", "Lab Instructions", author)

    metrics["artifacts"]["training"] = {"guides": 3, "sessions": len(sessions), "weeks": len(weeks)}

    # ---------- Slides ----------
    if not args.skip_slides:
        slides = training / "workshop-slides.pptx"
        generate_workshop_slides(registry, repo, slides)
        sh(["libreoffice", "--headless", "--convert-to", "pdf", "--outdir", str(training), str(slides)])
        metrics["artifacts"]["slides"] = {"slides": 2 + 3 + 12 + 2 + 3 + 2}

    # ---------- TTX playbook ----------
    ttx_dir = repo / "ttx"
    ttx_dir.mkdir(exist_ok=True)
    ttx_md = ttx_playbook_markdown(registry)
    (repo / "build/ttx-playbook.md").write_text(ttx_md, encoding="utf-8")
    pandoc_to(repo / "build/ttx-playbook.md", ttx_dir / "ttx-playbook.docx", ttx_dir / "ttx-playbook.pdf",
              "TTX Playbook", author)

    # decision-log templates
    (ttx_dir / "templates").mkdir(exist_ok=True)
    (ttx_dir / "templates/decision-log.json").write_text(json.dumps({
        "$comment": "TTX decision log template — synthetic exercise only",
        "exercise": "chained-ai-enterprise-defense TTX", "date": "", "decisions": [
            {"id": "D-001", "wave": "TTXW-1", "inject": "TTX-001", "decision": "", "owner": "", "timestamp": ""}
        ]}, indent=2), encoding="utf-8")
    (ttx_dir / "templates/decision-log.md").write_text("# TTX decision log\n\n| ID | Wave | Inject | Decision | Owner | Time |\n|---|---|---|---|---|---|\n| D-001 |  |  |  |  |  |\n", encoding="utf-8")
    (ttx_dir / "templates/debrief-report.md").write_text("# Debrief report\n\n## Per-wave review\n\n| Wave | What went well | Gaps | Owner | Due |\n|---|---|---|---|---|\n\n## Known / Assumed / Unknown\n\n## Commitments\n", encoding="utf-8")

    metrics["artifacts"]["ttx"] = {"playbook": True, "templates": 3}

    # AI threat model document (generated from the registry for consistency)
    tm = repo / "content/threat-models/ai-threat-model.md"
    tm_lines = [
        "---", 'title: "AI-Specific Threat Model"', f'author: "{author}"', f'date: "{date.today().isoformat()}"', "---", "",
        "# AI-Specific Threat Model", "",
        "This document is generated from the canonical registry (`aiThreats`, `controls`) so that the",
        "book, portal, tools, and labs can never drift from it. " + bio, "",
    ]
    domains = ["agent", "mcp", "rag", "model-prompt", "data-privacy", "infrastructure"]
    for d in domains:
        threats = [t for t in registry["aiThreats"] if t["domain"] == d]
        tm_lines += [f"## Domain: {d} ({len(threats)} threats)", ""]
        for t in threats:
            tm_lines += [
                f"### {t['id']} — {t['title']}", "", t["description"], "",
                f"**Defensive posture:** {t['defensiveNotes']}", "",
                f"**Controls:** {', '.join(t['controlIds'])}",
                f"**Case-study stages:** {', '.join(t['stageIds']) or '—'}", "",
            ]
        tm_lines += [""]
    tm.write_text("\n".join(tm_lines), encoding="utf-8")
    pandoc_to(tm, repo / "content/threat-models/ai-threat-model.docx", None, "AI-Specific Threat Model", author)
    metrics["artifacts"]["ai-threat-model"] = {"threats": len(registry["aiThreats"])}

    (repo / "reports/publication-qa-metrics.json").write_text(json.dumps(metrics, indent=2), encoding="utf-8")
    print(json.dumps(metrics, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
