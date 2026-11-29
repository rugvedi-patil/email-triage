"use strict";

const practiceEmail = `From: Updates <news@studio.example>
Subject: Studio account update
Content-Type: text/html; charset=utf-8

<p>There is an update to your account.</p>
<a href="https://studio.example/updates">View update</a>`;

let investigationResult = null;

function topHeaders(raw) {
  const headerBlock = raw.replace(/\r\n?/g, "\n").split("\n\n", 1)[0];
  const headers = new Map();

  for (const line of headerBlock.replace(/\n[ \t]+/g, " ").split("\n")) {
    const colon = line.indexOf(":");
    if (colon < 1) continue;
    const name = line.slice(0, colon).toLowerCase();
    const value = line.slice(colon + 1).trim();
    if (!headers.has(name)) headers.set(name, []);
    headers.get(name).push(value);
  }
  return headers;
}

function collectEvidence(input, raw) {
  const headers = topHeaders(raw);
  const linkCounts = new Map();
  for (const [label, href] of input.links) {
    const shown = urlHost(label);
    const destination = urlHost(href);
    if (!shown && !destination) continue;

    const pair = `${shown || "No displayed URL"} → ${destination || "No HTTP(S) destination"}`;
    linkCounts.set(pair, (linkCounts.get(pair) ?? 0) + 1);
  }

  const links = [...linkCounts].map(([pair, count]) =>
    count === 1 ? pair : `${pair} (${count} links)`);

  return {
    fields: [
      ["Subject", headers.get("subject") ?? []],
      ["Date", headers.get("date") ?? []],
      ["From", input.from.filter(Boolean)],
      ["Reply-To", input.reply.filter(Boolean)],
      ["Link hosts", links],
      ["Attachment names", input.attachments],
    ],
    auth: headers.get("authentication-results") ?? [],
  };
}

function clearInvestigation() {
  investigationResult = null;
  document.getElementById("analyst-note").value = "";
  document.getElementById("email-evidence").replaceChildren();
  document.getElementById("auth-evidence").replaceChildren();
}

function showInvestigation(label, findings, coverage, details) {
  const fields = details.fields ?? [];
  const auth = details.auth ?? [];
  const evidence = document.getElementById("email-evidence");
  const authentication = document.getElementById("auth-evidence");

  for (const [name, values] of fields) {
    append(evidence, "dt", name);
    append(evidence, "dd", values.join("\n") || "Not available");
  }

  if (!auth.length) {
    append(authentication, "li", "No Authentication-Results header was available.");
  }

  for (const entry of auth) {
    // The first field names the reporting service. Keep the full header
    // visible as text because it is evidence supplied by the email.
    const separator = entry.indexOf(";");
    const reporter = (separator < 0 ? entry : entry.slice(0, separator)).trim() || "Unspecified";
    const results = separator < 0 ? "" : entry.slice(separator + 1).trim();
    const report = results ? `\n${results}` : "\nNo results listed.";
    append(authentication, "li", `Reporting service (as claimed): ${reporter}${report}`);
  }

  investigationResult = { label, findings, coverage, fields, auth };
}

function markdownText(value) {
  return String(value)
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map(line => line.replace(/[\\`*_{}\[\]()<>#!|~&]/g, "\\$&"))
    .join("\n    ");
}

document.getElementById("export-note").onclick = () => {
  if (!investigationResult) return;
  const { label, findings, coverage, fields, auth } = investigationResult;
  const note = document.getElementById("analyst-note").value.trim();

  const lines = [
    "# Email investigation",
    "",
    `- Analysis: ${markdownText(label)}`,
    `- Exported: ${new Date().toISOString()}`,
    "",
    "## Email evidence",
    ...fields.map(([name, values]) => `- ${name}: ${markdownText(values.join("\n") || "Not available")}`),
    "",
    "## Findings",
    ...(findings.length ? findings.flatMap(item => [
      `- ${markdownText(item.title)}`,
      `    - Evidence: ${markdownText(item.evidence)}`,
      `    - Interpretation or verification: ${markdownText(item.verify)}`,
    ]) : ["- No configured indicators found."]),
    "",
    "## Check coverage",
    ...coverage.map(check => `- ${markdownText(check)}`),
    "",
    "## Reported authentication",
    "These values come from the saved email and have not been independently verified.",
    ...(auth.length ? auth.map(header => `- ${markdownText(header)}`) : ["- No header available."]),
    "",
    "## Analyst note",
    `- ${markdownText(note || "No notes entered.")}`,
  ];

  const file = new Blob([lines.join("\n") + "\n"], { type: "text/markdown" });
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = "email-triage-investigation.md";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
