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

export async function sendMail(to: string, subject: string, body: string): Promise<boolean> {
  return (await sendMailResult(to, subject, body)).ok;
}

/** Same as sendMail, but also says why an email was not sent (for the email log). */
export async function sendMailResult(to: string, subject: string, body: string): Promise<{ ok: boolean; why: string }> {
  const user = process.env.GMAIL_USER?.trim();
  const pass = process.env.GMAIL_APP_PASSWORD?.replace(/\s+/g, "");
  if (!user || !pass) return { ok: false, why: "ZEC Gmail is not set up in Vercel" };
  if (!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(to)) return { ok: false, why: "bad email address" };
  // Placeholder addresses (the Director's monitoring accounts use @example.com) can never receive mail:
  // sending would only bounce back into the ZEC Gmail inbox.
  if (/@(?:[a-z0-9-]+\.)*(?:example\.(?:com|org|net)|invalid|test|localhost)$/i.test(to)) return { ok: false, why: "placeholder address (monitoring account): not sent" };

  const text = `${body}\n\n—\nZIVA EXAMINATION CONSULT (ZEC)\nzivarukah.com/zec`;
  const message = [
    `From: "ZIVA EXAMINATION CONSULT" <${user}>`,
    `To: <${to}>`,
    `Subject: =?UTF-8?B?${b64(clean(subject))}?=`,
    `Date: ${new Date().toUTCString()}`,
    `Message-ID: <${Date.now()}.${Math.random().toString(36).slice(2)}@zivarukah.com>`,
    `MIME-Version: 1.0`,
    `Content-Type: text/plain; charset=UTF-8`,
    `Content-Transfer-Encoding: base64`,
    ``,
    (b64(text).match(/.{1,76}/g) ?? []).join("\r\n"),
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
