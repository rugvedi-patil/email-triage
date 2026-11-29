"use strict";

const byId = id => document.getElementById(id);
const fileMode = byId("file-mode");
const manualMode = byId("manual-mode");
const fileInput = byId("file");
const manual = byId("manual-panel");
const drop = byId("drop");
let request = 0;

function setMode(isManual) {
  fileMode.setAttribute("aria-pressed", String(!isManual));
  manualMode.setAttribute("aria-pressed", String(isManual));
  byId("file-panel").hidden = isManual;
  manual.hidden = !isManual;
}

function reset(message = "Ready for an email") {
  clearFileReview();
  setFileStatus("");
  request += 1;
  const ready = message === "Ready for an email";
  byId("status").textContent = message;
  byId("initial").hidden = !ready;
  byId("output").hidden = true;
  byId("clear").hidden = ready;
  byId("findings").replaceChildren();
  byId("coverage").replaceChildren();
  clearInvestigation();
}

function append(parent, tag, text, className = "") {
  const element = document.createElement(tag);
  element.textContent = text;
  if (className) element.className = className;
  parent.append(element);
}

function show(input, label, raw = "") {
  renderResults(analyze(input), label, collectEvidence(input, raw));
}

function renderResults({ findings, coverage }, label, details = []) {
  reset();
  const count = findings.length;
  const skipped = coverage.filter(check => /\bskipped\b/i.test(check)).length;
  const coverageSummary = skipped
    ? ` · ${skipped} coverage ${skipped === 1 ? "notice" : "notices"} with skipped evidence`
    : "";
  byId("status").textContent =
    `${label} · ${count} ${count === 1 ? "finding" : "findings"}${coverageSummary}`;
  byId("initial").hidden = true;
  byId("output").hidden = false;
  byId("clear").hidden = false;

  if (!count) {
    const message = skipped
      ? "No indicators found. Some evidence could not be checked. See Check coverage."
      : "No configured indicators found. Use other evidence to assess the email.";
    append(byId("findings"), "p", message);
  }
  for (const { title, evidence, verify } of findings) {
    const card = document.createElement("article");
    card.className = "card";
    append(card, "h3", title);
    append(card, "p", evidence, "evidence");
    append(card, "p", verify);
    byId("findings").append(card);
  }
  for (const check of coverage) append(byId("coverage"), "li", check);
  showInvestigation(label, findings, coverage, details);
}

const fileReview = byId("file-review");
const reviewButtons = byId("samples").querySelectorAll("[data-sample]");
const removeFileButton = byId("remove-email-file");
const gmailSampleButton = byId("try-gmail-sample");
let hasSelectedFile = false;

function setFileReviewMode(selected) {
  hasSelectedFile = selected;
  removeFileButton.hidden = !selected;
  gmailSampleButton.hidden = selected;
  byId("sample-mode-title").textContent = selected
    ? "Review the selected email"
    : "Try a fictional email";
  byId("sample-mode-description").textContent = selected
    ? "All three buttons review the same selected email."
    : "Choose an example below. No email file is selected.";

  for (const button of reviewButtons) {
    if (selected) button.setAttribute("aria-pressed", "false");
    else button.removeAttribute("aria-pressed");
  }
}

function clearFileReview() {
  setFileReviewMode(false);
  fileReview.hidden = true;
  fileReview.replaceChildren();
}

function showFileReview(button) {
  if (!investigationResult || !hasSelectedFile) return;
  const { findings, coverage } = investigationResult;
  const view = button.dataset.sample;

  fileReview.replaceChildren();
  fileReview.hidden = false;
  for (const item of reviewButtons) {
    item.setAttribute("aria-pressed", String(item === button));
  }

  append(fileReview, "h3", button.textContent.trim());

  if (view === "suspicious") {
    if (!findings.length) {
      append(fileReview, "p", "Nothing suspicious detected by the checks that ran. See Check coverage for skipped checks.");
    }
    for (const finding of findings) {
      append(fileReview, "p", `${finding.title}: ${finding.evidence}`, "evidence");
    }
    append(fileReview, "p", "Example: a link displays careers.example but points to forms.example.");
  } else if (view === "legitimate") {
    const mismatch = findings.find(item => item.title === "Reply domain differs from sender");
    if (mismatch) {
      append(fileReview, "p", mismatch.evidence, "evidence");
      append(fileReview, "p", "A support provider could explain this mismatch. Confirm the reply address through a contact you already trust.");
    } else {
      append(fileReview, "p", "No reply-domain mismatch was flagged. Check coverage to see whether both addresses were available.");
    }
    append(fileReview, "p", "Example: a company sends from studio.example and receives replies through support-vendor.example.");
  } else {
    const summary = findings.length
      ? "This email has indicators to review. The coverage below shows what the tool checked."
      : "No indicators were flagged. Review the coverage below before drawing a conclusion.";
    append(fileReview, "p", summary);
    const list = document.createElement("ul");
    for (const check of coverage) append(list, "li", check);
    fileReview.append(list);
    append(fileReview, "p", "Example: a link that displays studio.example and also points to studio.example passes the host comparison.");
  }

  fileReview.focus({ preventScroll: true });
  fileReview.scrollIntoView({ block: "nearest" });
}

removeFileButton.onclick = () => {
  fileInput.value = "";
  reset();
  fileInput.focus();
};

gmailSampleButton.onclick = () => {
  const sample = [
    "From: Example Studio <updates@studio.example>",
    "Subject: Fictional Gmail-style project update",
    "Authentication-Results: mx.google.com; spf=pass smtp.mailfrom=studio.example; dkim=pass header.d=studio.example; dmarc=pass header.from=studio.example",
    "Content-Type: text/html; charset=utf-8",
    "",
    '<a href="https://studio.example/updates">https://studio.example/updates</a>'
  ].join("\\n");

  load(new File([sample], "fictional-gmail-style-example.eml", {
    type: "message/rfc822"
  }));
};

function setFileStatus(message) {
  const status = byId("file-status");
  status.textContent = message;
  status.hidden = !message;
}

async function load(file) {
  if (!file) return;
  reset("Reading email…");
  setFileStatus(`Reading ${file.name}…`);
  const current = request;
  try {
    if (!/\.eml$/i.test(file.name)) throw new Error("Choose a saved .eml file.");
    if (file.size > maxEmailBytes) throw new Error("The file exceeds 10 MiB.");
    const raw = emailBytes(await file.arrayBuffer());
    if (current !== request) return;
    show(parseEmail(raw), file.name, raw);
    setFileReviewMode(true);
    setFileStatus(`Analyzed on this device: ${file.name}`);
  } catch (error) {
    if (current !== request) return;
    const message = error.message || "The file could not be read.";
    reset(message);
    setFileStatus(`Could not analyze ${file.name}: ${message}`);
  }
}

fileMode.onclick = () => setMode(false);
manualMode.onclick = () => setMode(true);

byId("clear").onclick = () => {
  manual.reset();
  fileInput.value = "";
  reset();
};

fileInput.addEventListener("change", () => {
  load(fileInput.files[0]);
  fileInput.value = "";
});

drop.addEventListener("dragover", event => {
  event.preventDefault();
  drop.classList.add("dragging");
});
drop.addEventListener("dragleave", () => drop.classList.remove("dragging"));
drop.addEventListener("drop", event => {
  event.preventDefault();
  drop.classList.remove("dragging");
  load(event.dataTransfer.files[0]);
});

manual.addEventListener("submit", event => {
  event.preventDefault();
  const values = [...new FormData(manual).values()].map(value => value.trim());
  if (!values.some(Boolean)) {
    reset("Enter at least one email detail.");
    return;
  }
  const [from, reply, shown, target, attachments] = values;
  show({
    from: [from],
    reply: [reply],
    links: [[shown, target]],
    attachments: attachments.split(/\r?\n/).map(name => name.trim()).filter(Boolean),
    warnings: [],
    isFile: false
  }, "Manual details");
});

for (const button of reviewButtons) {
  button.onclick = async () => {
    if (hasSelectedFile) {
      showFileReview(button);
      return;
    }
    const sample = button.dataset.sample;
    const label = button.textContent.trim();

    reset("Requesting sample analysis from Python…");
    const current = request;

    try {
      const response = await fetch(`/api/samples/${encodeURIComponent(sample)}`);
      if (!response.ok) throw new Error(`API returned HTTP ${response.status}`);

      const payload = await response.json();
      if (current !== request) return;

      const findings = payload.findings.map(item => ({
        title: item.signal,
        evidence: item.evidence,
        verify: item.interpretation
      }));

      renderResults({
        findings,
        coverage: ["The Python API analyzed this fictional sample and returned its findings."]
      }, `${label} · Python API`, collectEvidence(parseEmail(samples[sample]), samples[sample]));
    } catch (error) {
      if (current === request) {
        reset(`Could not load the sample. ${error.message}`);
      }
    }
  };
}

byId("run-guided").onclick = () => {
  show(parseEmail(practiceEmail), "Practice email", practiceEmail);
};
