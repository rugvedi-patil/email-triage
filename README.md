# Email Triage

Investigate a saved email in your browser and see the evidence behind each finding.

[Try the live demo](https://email-triage-kappa.vercel.app/)

- Inspect sender and reply domains, displayed and destination link hosts, and attachment filenames.
- Review skipped checks and reported SPF, DKIM, and DMARC evidence.
- Export a Markdown investigation note or explore fictional practice emails.

## Run locally

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt uvicorn
.venv/bin/python -m uvicorn app:app --host 127.0.0.1 --port 8002
```

Open http://127.0.0.1:8002/. The JavaScript analyzer processes selected files and manual details in the browser. FastAPI serves the site and runs the Python analyzer on the three fictional files in `fixtures/`.

| Demo | Expected findings |
| --- | ---: |
| Suspicious | 3 |
| Legitimate support | 1 |
| Ordinary | 0 |

## Scope

A finding identifies evidence to review. Zero findings provide limited assurance when checks were skipped. The app reads authentication claims from the saved email, compares link hosts without following redirects, and checks attachment names without inspecting their contents. The browser parser handles common MIME structures and transfer encodings.
