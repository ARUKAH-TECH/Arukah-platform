import "server-only";
import tls from "node:tls";

/**
 * Sends a plain-text email through Gmail (smtp.gmail.com, port 465) with the ZEC Gmail's App password.
 * GMAIL_USER and GMAIL_APP_PASSWORD are set by the owner in Vercel; they never reach the browser.
 * Without them nothing is sent and the call simply returns false.
 */
export function mailReady(): boolean {
  return Boolean(process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD);
}

const b64 = (s: string) => Buffer.from(s, "utf8").toString("base64");
const clean = (s: string) => s.replace(/[\r\n]+/g, " ").trim();

/** Who an email is from: ZEC by default; the ARUKAH CLASSIC shop uses its own name. */
export interface MailBrand {
  name: string;
  tagline: string;
  link: string;
  button: string;
  footer: string;
  icon: string;
}

export const ZEC_MAIL: MailBrand = {
  name: "ZIVA EXAMINATION CONSULT",
  tagline: "ZEC · by ZIVA Online and Special Classes",
  link: "zivarukah.com/zec",
  button: "Open ZEC",
  footer: "You received this email because you have a ZEC account. If you have a question, reply to this email.",
  icon: "https://zivarukah.com/zec-icons/icon-192.png",
};

export async function sendMail(to: string, subject: string, body: string, brand: MailBrand = ZEC_MAIL): Promise<boolean> {
  return (await sendMailResult(to, subject, body, brand)).ok;
}

/** Same as sendMail, but also says why an email was not sent (for the email log). */
export async function sendMailResult(to: string, subject: string, body: string, brand: MailBrand = ZEC_MAIL): Promise<{ ok: boolean; why: string }> {
  const user = process.env.GMAIL_USER?.trim();
  const pass = process.env.GMAIL_APP_PASSWORD?.replace(/\s+/g, "");
  if (!user || !pass) return { ok: false, why: "ZEC Gmail is not set up in Vercel" };
  if (!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(to)) return { ok: false, why: "bad email address" };
  // Placeholder addresses (the Director's monitoring accounts use @example.com) cannot receive mail.
  // Their emails still go out, to the ZEC Gmail inbox, marked as a monitoring copy, instead of bouncing.
  if (/@(?:[a-z0-9-]+\.)*(?:example\.(?:com|org|net)|invalid|test|localhost)$/i.test(to)) {
    subject = `[Monitoring copy for ${to}] ${subject}`;
    to = user;
  }

  const signoff = brand === ZEC_MAIL ? "ZIVA EXAMINATION CONSULT (ZEC)" : brand.name;
  const text = `${body}\n\nKind regards,\n${signoff}\n${brand.link}`;
  const boundary = `zec-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
  const part = (type: string, content: string) =>
    [`--${boundary}`, `Content-Type: ${type}; charset=UTF-8`, `Content-Transfer-Encoding: base64`, ``, (b64(content).match(/.{1,76}/g) ?? []).join("\r\n")].join("\r\n");
  const message = [
    `From: "${brand.name.replace(/"/g, "")}" <${user}>`,
    `To: <${to}>`,
    `Reply-To: <${user}>`,
    `Subject: =?UTF-8?B?${b64(clean(subject))}?=`,
    `Date: ${new Date().toUTCString()}`,
    `Message-ID: <${Date.now()}.${Math.random().toString(36).slice(2)}@zivarukah.com>`,
    `MIME-Version: 1.0`,
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
    ``,
    part("text/plain", text),
    part("text/html", emailHtml(clean(subject), body, brand, signoff)),
    `--${boundary}--`,
  ].join("\r\n");

  return new Promise<{ ok: boolean; why: string }>((resolve) => {
    let buf = "";
    let step = 0;
    let done = false;
    const finish = (ok: boolean, why?: string) => {
      if (done) return;
      done = true;
      if (!ok) console.error("[mail] not sent:", why);
      clearTimeout(timer);
      sock.end();
      resolve({ ok, why: ok ? "" : (why ?? "unknown").slice(0, 200) });
    };
    const sock = tls.connect({ host: "smtp.gmail.com", port: 465, servername: "smtp.gmail.com" });
    const timer = setTimeout(() => finish(false, "timeout"), 12000);
    const send = (line: string) => sock.write(line + "\r\n");
    // Each step: the reply code we expect, then what we send next.
    const steps: [string, () => void][] = [
      ["220", () => send("EHLO zivarukah.com")],
      ["250", () => send(`AUTH PLAIN ${b64(`\u0000${user}\u0000${pass}`)}`)],
      ["235", () => send(`MAIL FROM:<${user}>`)],
      ["250", () => send(`RCPT TO:<${to}>`)],
      ["250", () => send("DATA")],
      ["354", () => send(`${message}\r\n.`)],
      ["250", () => send("QUIT")],
    ];
    sock.setEncoding("utf8");
    sock.on("data", (chunk: string) => {
      buf += chunk;
      // A reply is complete when its last line has a space after the code ("250 OK", not "250-...").
      const lines = buf.split("\r\n");
      buf = lines.pop() ?? "";
      for (const line of lines) {
        if (!/^\d{3} /.test(line)) continue;
        const [want, next] = steps[step] ?? [];
        if (!want) return finish(true);
        if (!line.startsWith(want)) return finish(false, `${line.slice(0, 3)} at step ${step}`);
        step++;
        next();
        if (step === steps.length) return finish(true);
      }
    });
    sock.on("error", (e) => finish(false, e.message));
  });
}

// ---------- The ZEC email design (owner, 13 Dec 2026): branded header, clear paragraphs, a footer ----------

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Turns the plain message into a branded HTML email. Web addresses become links; "Label: value" lines are bold labels. */
function emailHtml(subject: string, body: string, brand: MailBrand, signoff: string): string {
  const link = (t: string) =>
    t.replace(/\b((?:https?:\/\/)?(?:www\.)?zivarukah\.com[^\s<]*|https?:\/\/[^\s<]+)/gi, (u) => {
      const href = /^https?:/i.test(u) ? u : `https://${u}`;
      return `<a href="${href}" style="color:#0b3d91;font-weight:600;text-decoration:underline">${u}</a>`;
    });
  const paras = body
    .trim()
    .split(/\n\s*\n/)
    .map((p) => {
      const lines = p.split("\n").map((l) => {
        const e = link(esc(l.trim()));
        // Short "Label: value" lines (up to 4 words before the colon) get a bold label.
        return /^[^:\s][^:]{0,38}:\s\S/.test(l.trim()) && l.trim().split(":")[0].split(/\s+/).length <= 4 && !/^https?:/i.test(l.trim()) && !/^(?:the|you|we|your)\b/i.test(l.trim())
          ? e.replace(/^([^:]+:)/, "<strong>$1</strong>")
          : e;
      });
      if (lines.every((l) => /^(?:[-•*]|\d+[.)])\s/.test(l)))
        return `<ul style="margin:0 0 16px;padding-left:20px">${lines.map((l) => `<li style="margin:0 0 6px">${l.replace(/^(?:[-•*]|\d+[.)])\s/, "")}</li>`).join("")}</ul>`;
      return `<p style="margin:0 0 16px">${lines.join("<br>")}</p>`;
    })
    .join("");
  const year = new Date().getUTCFullYear();
  const bare = subject.replace(/^ZEC:\s*/, "");
  const title = bare.charAt(0).toUpperCase() + bare.slice(1);
  // The button opens the page the message points to (the first ZEC link in it), or the sign-in page.
  const target = body.match(/https:\/\/zivarukah\.com[^\s<]*/)?.[0] ?? "https://zivarukah.com/login";
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(subject)}</title></head>
<body style="margin:0;padding:0;background:#eef2f8">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eef2f8;padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:14px;overflow:hidden;font-family:Arial,Helvetica,sans-serif;color:#1f2937">
<tr><td style="background:#0b3d91;padding:20px 24px;border-bottom:4px solid #f2b705">
<table role="presentation" cellpadding="0" cellspacing="0"><tr>
<td style="padding-right:14px"><img src="${esc(brand.icon)}" width="52" height="52" alt="" style="display:block;border-radius:50%;background:#ffffff"></td>
<td><div style="color:#ffffff;font-size:18px;font-weight:bold;letter-spacing:.3px">${esc(brand.name)}</div>
<div style="color:#f2b705;font-size:12px;margin-top:2px">${esc(brand.tagline)}</div></td>
</tr></table></td></tr>
<tr><td style="padding:24px 24px 4px"><div style="font-size:17px;font-weight:bold;color:#0b3d91;margin:0 0 16px">${esc(title)}</div>
<div style="font-size:15px;line-height:1.6">${paras}<p style="margin:0 0 16px">Kind regards,<br><strong>${esc(signoff)}</strong></p></div></td></tr>
<tr><td style="padding:4px 24px 24px"><a href="${esc(target)}" style="display:inline-block;background:#0b3d91;color:#ffffff;text-decoration:none;font-weight:bold;padding:12px 22px;border-radius:999px;font-size:14px">${esc(brand.button)}</a></td></tr>
<tr><td style="background:#f8fafc;padding:16px 24px;border-top:1px solid #e5e7eb;font-size:12px;line-height:1.5;color:#6b7280">
${esc(signoff)} · <a href="https://${esc(brand.link)}" style="color:#0b3d91">${esc(brand.link)}</a><br>
${esc(brand.footer)}<br>© ${year} ZIVARUKAH. All rights reserved.
</td></tr></table></td></tr></table></body></html>`;
}
