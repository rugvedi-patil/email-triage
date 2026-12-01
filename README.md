# Email Triage

> Explainable, browser-based phishing investigation for first-pass security analysis.

[Live demo](https://email-triage-kappa.vercel.app/) · [Portfolio](https://rugvedi-portfolio.vercel.app/projects/email-triage)

## Overview
Investigate saved email messages without automatically opening suspicious links. The tool separates observed evidence from conclusions and reports which checks could actually run.

## Technology stack
| Layer | Technology |
|---|---|
| Interface | HTML, CSS, JavaScript, Browser File API |
| Analysis | JavaScript MIME parsing; Python standard-library email parser |
| Local service | FastAPI, Uvicorn |
| Deployment | Vercel static frontend |

## Architecture
```mermaid
flowchart LR
 A[EML or manual input] --> B[Browser parser]
 B --> C[Evidence checks]
 C --> D[Findings and coverage]
 D --> E[Markdown export]
```
The deployed browser analyzer processes input on-device. The local Python service is a separate analyzer for bundled fictional fixtures.

## Core capabilities
- Compare sender and reply domains.
- Compare displayed and destination link hosts without following redirects.
- Flag attachment filename extensions associated with active content.
- Display reported SPF, DKIM and DMARC claims.
- Report skipped checks and export analyst notes.

## Validation evidence
| Fictional scenario | Expected findings |
|---|---:|
| Suspicious recruitment | 3 |
| Legitimate support | 1 |
| Ordinary message | 0 |

A legitimate message can trigger a finding. Counts are not a maliciousness score or measured detection accuracy.

## Local setup
```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt uvicorn
.venv/bin/python -m uvicorn app:app --host 127.0.0.1 --port 8002
```
Open http://127.0.0.1:8002/.

## Repository structure
- `dist/` — browser interface, analyzer and investigation workflow
- `fixtures/` — fictional email samples
- `triage.py` — Python analyzer
- `app.py` — local FastAPI service

## Security scope
Authentication claims are not independently verified. Attachment contents, live reputation and redirect destinations are not scanned. Common MIME structures are supported, not every possible message format. Zero findings do not prove safety.

## Development
Independent defensive-security project focused on evidence-first triage and reproducible investigation notes.
