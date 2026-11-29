"""Inspect saved email locally and generate a static HTML evidence report."""

import argparse
from dataclasses import dataclass
from email import policy
from email.parser import BytesParser
from html import escape
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlsplit

MAX_BYTES = 10 * 1024 * 1024
REVIEW_SUFFIXES = {".exe", ".scr", ".msi", ".js", ".vbs", ".ps1", ".bat",
                   ".cmd", ".lnk", ".iso", ".html", ".htm", ".docm", ".xlsm"}


@dataclass(frozen=True)
class Finding:
    signal: str
    evidence: str
    interpretation: str


def http_host(value):
    try:
        url = urlsplit(value.strip())
        if url.scheme.lower() in {"http", "https"} and url.hostname:
            return url.hostname.rstrip(".").encode("idna").decode("ascii").lower()
    except (ValueError, UnicodeError):
        pass
    return None


class AnchorReader(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.href = None
        self.label = []
        self.links = []

    def handle_starttag(self, tag, attrs):
        if tag == "a":
            self.finish_anchor()
            self.href = dict(attrs).get("href")

    def handle_data(self, data):
        if self.href is not None:
            self.label.append(data)

    def handle_endtag(self, tag):
        if tag == "a":
            self.finish_anchor()

    def finish_anchor(self):
        if self.href is not None:
            self.links.append(("".join(self.label).strip(), self.href))
        self.href = None
        self.label = []


def address_domains(message, field):
    return {
        address.domain.rstrip(".").lower()
        for header in message.get_all(field, [])
        for address in header.addresses if address.domain
    }


def inspect(raw):
    message = BytesParser(policy=policy.default).parsebytes(raw)
    findings = []
    sender = address_domains(message, "From")
    reply = address_domains(message, "Reply-To")
    if len(sender) != 1 or len(message.get_all("From", [])) != 1:
        findings.append(Finding("Sender header needs review",
                                ", ".join(sorted(sender)) or "No usable sender domain",
                                "The message lacks a single unambiguous sender domain."))
    if sender and reply and sender != reply:
        findings.append(Finding("Reply domain differs from sender",
                                f"From: {', '.join(sorted(sender))} | Reply-To: {', '.join(sorted(reply))}",
                                "Replies go to a different domain. Help desks and mailing services can do this legitimately."))

    # Skip attached messages as well as their descendants.
    parts = [message]
    while parts:
        part = parts.pop()
        filename = part.get_filename()
        if filename and Path(filename).suffix.lower() in REVIEW_SUFFIXES:
            findings.append(Finding("Attachment type needs review", filename,
                                    "The filename suggests executable, active, or macro-capable content. Only the filename was inspected."))
        if filename or part.get_content_disposition() == "attachment" or part.get_content_maintype() == "message":
            continue
        if part.is_multipart():
            parts.extend(reversed(list(part.iter_parts())))
        elif part.get_content_type() == "text/html":
            reader = AnchorReader()
            try:
                reader.feed(part.get_content())
            except LookupError:
                body = part.get_payload(decode=True) or b""
                reader.feed(body.decode("utf-8", errors="replace"))
            reader.close()
            reader.finish_anchor()
            for label, href in reader.links:
                displayed, destination = http_host(label), http_host(href)
                if displayed and destination and displayed != destination:
                    findings.append(Finding("Displayed link host differs from destination",
                                            f"Shown: {displayed} | Destination: {destination}",
                                            "A link shows one host and points to another. Verify the destination independently."))
    return list(dict.fromkeys(findings))


def render(findings):
    sections = "".join(
        f"<section><h2>{escape(item.signal)}</h2><p class='evidence'>{escape(item.evidence)}</p>"
        f"<p>{escape(item.interpretation)}</p></section>" for item in findings
    ) or "<section><h2>No configured indicators found</h2><p>Use other evidence to assess this message.</p></section>"
    return """<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>Email triage report</title>
<style>
body{margin:0;background:#f3f5f3;color:#142622;font:1rem/1.6 system-ui,sans-serif}
main{max-width:46rem;margin:auto;padding:clamp(1.25rem,6vw,4rem)}
h1{font-size:clamp(2rem,6vw,3.5rem);letter-spacing:-.06em;line-height:1.1}
h2{font-size:1.15rem;margin:0} section{background:white;border-left:4px solid #247560;padding:1rem 1.25rem;margin:1rem 0}
.evidence{font: .9rem/1.6 ui-monospace,monospace;overflow-wrap:anywhere;color:#224c40}
</style></head><body><main><h1>Email triage report</h1>
<p>Review these indicators alongside other evidence. This report does not determine whether a message is safe.</p>
""" + sections + "</main></body></html>"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("email", type=Path, help="Saved .eml file")
    parser.add_argument("--output", type=Path, required=True, help="New HTML report path")
    args = parser.parse_args()
    try:
        with args.email.open("rb") as source:
            raw = source.read(MAX_BYTES + 1)
        if len(raw) > MAX_BYTES:
            parser.error("The email exceeds the 10 MiB limit.")
        findings = inspect(raw)
        with args.output.open("x", encoding="utf-8") as report:
            report.write(render(findings))
    except (OSError, ValueError) as error:
        parser.exit(2, f"{error}\n")
    print(f"{len(findings)} unique indicator(s). Report saved to {args.output}")


if __name__ == "__main__":
    main()
