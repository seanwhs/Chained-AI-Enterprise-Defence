# Third-Party Notices

This project depends on the following third-party open-source components. Runtime
versions are pinned in `package-lock.json` (Node) and documented for Python below.
This file is a summary; machine-readable records live in `attributions.json` and the
release SBOM.

## JavaScript / portal (npm)

| Package | License | Use |
|---|---|---|
| react, react-dom | MIT | Portal UI framework |
| react-router-dom | MIT | Client routing |
| react-markdown, remark-gfm | MIT | Markdown rendering for readers |
| three | MIT | 3D engine for Break the Chain |
| @react-three/fiber | MIT | React renderer for three |
| @react-three/drei | MIT | 3D helpers (OrbitControls, Text, Line) |
| vite | MIT | Build tool |
| @vitejs/plugin-react | MIT | React plugin for Vite |
| vitest | MIT | Test runner |
| typescript | Apache-2.0 | Type checking |
| tailwindcss, @tailwindcss/vite | MIT | Styling |
| @types/* | MIT / Apache-2.0 | Type definitions |

## Python services

| Package | License | Use |
|---|---|---|
| fastapi | MIT | API service |
| pydantic | MIT | Data validation |
| uvicorn | BSD-3-Clause | ASGI server |
| httpx | BSD-3-Clause | API tests |
| python-pptx | MIT | Workshop slide generation |
| python-docx | MIT | Publication QA (DOCX integrity) |
| pypdf | BSD-3-Clause | Publication QA (PDF integrity) |
| pytest | MIT | Test runner |
| jsonschema | MIT | Registry schema validation |

## Build tooling

| Tool | License | Use |
|---|---|---|
| pandoc | GPL-2.0-or-later | Markdown → DOCX/PDF conversion (invoked as an external binary; not distributed with this project) |
| tectonic | MIT | LaTeX-based PDF engine (invoked as an external binary) |
| LibreOffice | MPL-2.0 | Slides PDF conversion (invoked as an external binary) |

## Referenced standards and knowledge bases

Referenced at the family level and cited in the registry's references register (with
links): NIST SP 800-207, NIST CSF 2.0, NIST SP 800-53 Rev. 5, NIST SP 800-63B, NIST
SP 800-190, NIST AI RMF 1.0, OWASP Top 10 2021, OWASP API Security Top 10 2023, OWASP
LLM Top 10 2025, MITRE ATT&CK, MITRE ATLAS, CIS Controls v8, OASIS SAML v2.0, Model
Context Protocol specification, Redis documentation, Sigma (SIGMAHQ), FIDO Alliance,
SPDX. These are referenced; no content is copied from them.

## Fonts

PDF output uses TeX Gyre / Latin Modern fonts distributed with TeX Live under the GUST
Font License / LPPL; they are rendered into artifacts by tectonic and not bundled here.
