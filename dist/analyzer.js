"use strict";

const maxEmailBytes = 10 * 1024 * 1024;
const reviewSuffixes = new Set(
  ".exe .scr .msi .js .vbs .ps1 .bat .cmd .lnk .iso .html .htm .docm .xlsm".split(" ")
);

function urlHost(value) {
  try {
    const url = new URL(value.trim());
    if (url.protocol === "https:" || url.protocol === "http:") {
      return url.hostname.replace(/\.$/, "");
    }
  } catch {
    // Missing or invalid URLs cannot be compared.
  }
  return "";
}

function domains(values) {
  const result = new Set();
  for (const value of values) {
    for (const match of value.matchAll(/@([a-z0-9](?:[a-z0-9.-]*[a-z0-9])?)\.?(?=[>\s,;)]|$)/gi)) {
      result.add(match[1].toLowerCase());
    }
  }
  return [...result].sort();
}

function analyze(input) {
  const findings = [];
  const coverage = [];
  const add = (title, evidence, verify) => findings.push({ title, evidence, verify });
  const sender = domains(input.from);
  const reply = domains(input.reply);

  if (input.isFile && (input.from.length !== 1 || sender.length !== 1)) {
    add("Sender header needs review", sender.join(", ") || "No usable sender domain",
      "Verify the sender through a contact you already trust.");
  }

  if (sender.length && reply.length) {
    coverage.push("Reply domain compared with sender domain.");
    if (sender.join(", ") !== reply.join(", ")) {
      add("Reply domain differs from sender",
        `From: ${sender.join(", ")}\nReply-To: ${reply.join(", ")}`,
        "Confirm the reply address through a known contact or support portal.");
    }
  } else {
    coverage.push("Reply domain comparison skipped. A usable From and Reply-To are required.");
  }

  let compared = 0;
  for (const [label, href] of input.links) {
    const shown = urlHost(label);
    const destination = urlHost(href);
    if (!shown || !destination) continue;
    compared += 1;
    if (shown !== destination) {
      add("Displayed link host differs from destination",
        `Shown: ${shown}\nDestination: ${destination}`,
        "Open the organisation’s known website separately to check the request.");
    }
  }
  coverage.push(compared
    ? `${compared} HTTP(S) link host comparison(s).`
    : "Link host comparison skipped. Two usable HTTP(S) URLs are required.");

  for (const filename of input.attachments) {
    const dot = filename.lastIndexOf(".");
    if (dot > 0 && reviewSuffixes.has(filename.slice(dot).toLowerCase())) {
      add("Attachment type needs review", filename,
        "Confirm the sender intended to share the file. This check only looks at the filename.");
    }
  }
  coverage.push(input.attachments.length
    ? `${input.attachments.length} attachment filename(s) checked.`
    : "Attachment filename check skipped. No names were available.");

  const unique = new Map(findings.map(finding => [JSON.stringify(finding), finding]));
  return { findings: [...unique.values()], coverage: [...new Set([...input.warnings, ...coverage])] };
}

function parameter(value, name) {
  const pattern = new RegExp(`(?:^|;)\\s*${name}\\s*=\\s*(?:"([^"]*)"|([^;\\s]+))`, "i");
  const match = value.match(pattern);
  return match ? (match[1] ?? match[2]) : "";
}

function parseEmail(raw) {
  const input = { from: [], reply: [], links: [], attachments: [], warnings: [], isFile: true };
  const pending = [{ text: raw.replace(/\r\n?/g, "\n"), depth: 0 }];
  let count = 0;

  while (pending.length) {
    const { text, depth } = pending.pop();
    if (++count > 500) {
      input.warnings.push("Analysis stopped at 500 MIME parts.");
      break;
    }
    if (depth > 20) {
      input.warnings.push("Some deeply nested MIME parts were skipped.");
      continue;
    }

    const split = text.indexOf("\n\n");
    const headerText = split < 0 ? text : text.slice(0, split);
    const body = split < 0 ? "" : text.slice(split + 2);
    const headers = new Map();
    for (const line of headerText.replace(/\n[ \t]+/g, " ").split("\n")) {
      const field = line.match(/^([!-9;-~]+):\s*(.*)$/);
      if (!field) {
        if (line) input.warnings.push("Some header lines could not be read.");
        continue;
      }
      const name = field[1].toLowerCase();
      if (!headers.has(name)) headers.set(name, []);
      headers.get(name).push(field[2]);
    }
    const header = name => headers.get(name)?.[0] ?? "";

    if (depth === 0) {
      if (!headers.size) throw new Error("No email headers could be read.");
      input.from = headers.get("from") ?? [];
      input.reply = headers.get("reply-to") ?? [];
    }

    const type = header("content-type");
    const media = type.split(";")[0].trim().toLowerCase();
    const disposition = header("content-disposition");
    const filename = parameter(disposition, "filename") || parameter(type, "name");
    if (filename) input.attachments.push(filename);
    if (filename || /^attachment(?:\s*;|\s*$)/i.test(disposition) || media.startsWith("message/")) continue;

    if (media.startsWith("multipart/")) {
      const boundary = parameter(type, "boundary");
      const marker = "--" + boundary;
      const parts = [];
      let lines = null;
      let closed = false;

      if (boundary) {
        for (const line of body.split("\n")) {
          const delimiter = line.trimEnd();
          if (delimiter === marker || delimiter === marker + "--") {
            if (lines) parts.push(lines.join("\n"));
            if (delimiter === marker + "--") {
              closed = true;
              lines = null;
              break;
            }
            lines = [];
          } else if (lines) {
            lines.push(line);
          }
        }
      }

      if (lines?.length) parts.push(lines.join("\n"));
      if (!closed || !parts.length) input.warnings.push("A multipart boundary was missing or incomplete.");
      for (const child of parts.reverse()) pending.push({ text: child, depth: depth + 1 });
    } else if (media === "text/html") {
      try {
        const encoding = header("content-transfer-encoding").trim().toLowerCase();
        let decoded = body;
        if (encoding === "base64") {
          decoded = atob(body.replace(/\s/g, ""));
        } else if (encoding === "quoted-printable") {
          decoded = body.replace(/=\n/g, "").replace(/=([\da-f]{2})/gi,
            (_, hex) => String.fromCharCode(parseInt(hex, 16)));
        } else if (encoding && !["7bit", "8bit", "binary"].includes(encoding)) {
          throw new Error("Unsupported transfer encoding.");
        }

        const charset = parameter(type, "charset") || "utf-8";
        const bytes = Uint8Array.from(decoded, character => character.charCodeAt(0));
        const template = document.createElement("template");
        template.innerHTML = new TextDecoder(charset).decode(bytes);
        for (const anchor of template.content.querySelectorAll("a[href]")) {
          input.links.push([anchor.textContent, anchor.getAttribute("href")]);
        }
      } catch {
        input.warnings.push("An HTML part could not be decoded.");
      }
    }
  }
  return input;
}

function emailBytes(buffer) {
  const bytes = new Uint8Array(buffer);
  const chunks = [];
  for (let offset = 0; offset < bytes.length; offset += 16384) {
    chunks.push(String.fromCharCode(...bytes.subarray(offset, offset + 16384)));
  }
  return chunks.join("");
}
