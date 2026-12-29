# Publication QA Report

All figures below are measured from the actual files on disk. Missing artifacts are
reported as incomplete rather than estimated.

## Measured publication metrics

- Main book word count (markdown sources): **51,819** across **22/22** chapters
- Workbook word count (markdown sources): **37,606** across **20/20** labs; **20** labs contain a `## Solution` section
- Tutorial word count: **24,872** across **13/13** parts

## Artifact integrity

| Artifact | Status | Detail |
|---|---|---|
| Main book DOCX | OK | opens OK — 1856 paragraphs |
| Main book PDF | OK | opens OK — 104 pages, title='Chained AI & Enterprise Defense: Securin' |
| Workbook DOCX | OK | opens OK — 1206 paragraphs |
| Workbook PDF | OK | opens OK — 77 pages, title='Companion Practical Workbook' |
| Consolidated tutorial PDF | OK | opens OK — 52 pages, title='Tutorial Series — Consolidated' |
| Workshop slides PPTX | OK | opens OK — 22 slides |
| Workshop slides PDF | OK | opens OK — 22 pages, title='' |
| Trainer guide DOCX | OK | opens OK — 57 paragraphs |
| Trainer guide PDF | OK | opens OK — 3 pages, title='Trainer Guide' |
| Student guide DOCX | OK | opens OK — 57 paragraphs |
| Student guide PDF | OK | opens OK — 2 pages, title='Student Guide' |
| Lab instructions DOCX | OK | opens OK — 18 paragraphs |
| Lab instructions PDF | OK | opens OK — 2 pages, title='Lab Instructions' |
| TTX playbook DOCX | OK | opens OK — 155 paragraphs |
| TTX playbook PDF | OK | opens OK — 6 pages, title='TTX Playbook' |
| AI threat model DOCX | OK | opens OK — 131 paragraphs |

- Individual tutorial PDFs generated: **13/13**

- Diagrams (fenced code-block figures in book chapters): **28**
- Reference register entries: **22**
- Registry references cited in publications: **21**
- Missing reference count: **0**
- Placeholder count (TODO/FIXME/TBD/lorem/[insert]): **0**
- Traceability validation: **PASS** — 0 critical errors, 5 warnings

## Known limitations

- None outstanding for required artifacts at generation time.
- Word counts include template scaffolding (tables, checklists, ASCII diagram labels);
  prose-only counts are roughly 15–25% lower.
- PPTX slide count is structural, not a design review; slides use a simple programmatic
  dark template suitable for training, not a designed deck.
- GitHub Pages deployment is exercised by the workflow in `.github/workflows/pages.yml`; it
  runs the same validation gates as CI before building with the subpath base.
