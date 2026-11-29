"use strict";

const samples = {
  suspicious: `From: Careers <recruiting@careers.example>
Reply-To: External Intake <intake@forms.example>
Subject: Demo recruitment email
MIME-Version: 1.0
Content-Type: multipart/mixed; boundary="demo"

--demo
Content-Type: text/html; charset=utf-8

<p>Fictional example</p>
<a href="https://forms.example/demo?sample=not-shown">https://careers.example/demo</a>
--demo
Content-Type: text/plain; name="sample.js"
Content-Disposition: attachment; filename="sample.js"

Inert attachment label fixture.
--demo--
`,
  legitimate: `From: Help Desk <support@studio.example>
Reply-To: Ticket Queue <tickets@support-vendor.example>
Subject: Demo support update
Content-Type: text/plain; charset=utf-8

This fictional organisation confirms that the reply address belongs to its support vendor.
`,
  ordinary: `From: Help Desk <support@studio.example>
Reply-To: Support <support@studio.example>
Subject: Demo support update
Content-Type: text/html; charset=utf-8

<a href="https://studio.example/help">https://studio.example/help</a>
`
};
