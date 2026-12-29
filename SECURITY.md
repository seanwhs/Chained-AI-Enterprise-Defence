# Security Policy

## Supported scope

This project is an **educational platform**. Its attack content is intentionally
architectural and synthetic. We treat the following as security issues in the platform
itself:

- Vulnerabilities in the portal, tools, services, or build pipeline (dependency
  vulnerabilities, XSS in rendered content, path traversal in file handling, etc.).
- Content that accidentally includes real credentials, personal data, exploitable
  procedures, or working attack code (this would violate the project's own safety rules).

## How to report

- Open a **private security advisory** via GitHub's "Report a vulnerability" feature, or
- Email the maintainers (address published with each release announcement).

Please include: affected component/path, version/commit, reproduction steps, and impact.
Do not open public issues for unpatched vulnerabilities.

## Response targets

- Acknowledgement: within 7 days.
- Triage and severity assignment: within 14 days.
- Fix or mitigation for confirmed issues: within 90 days (critical: best effort 14 days).

## Hardening notes for operators

- The portal and tools are client-side; nothing transmits user input to external services.
  Deployed instances should still be served over HTTPS with a strict CSP.
- The API service is read-only over local files; do not expose it to untrusted networks
  without authentication fronting (it has none by design — it is a lab service).
- The SOC dataset and all fixtures are synthetic. If you find what looks like real data, it
  is either a bug or a misunderstanding — please report it either way.
