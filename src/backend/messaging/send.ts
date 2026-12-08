/**
 * Sends email (SMTP) and phone messages (WhatsApp or SMS through Twilio). Without a configured provider the
 * message goes to the dev outbox, which only the test site shows; on the live site a missing provider is an error,
 * so a magic link is never silently lost.
 *
 * Email: SMTP_URL (smtps://user:pass@host:465), MAIL_FROM ("JastipConnect <no-reply@example.com>").
 *   SPF and DKIM for MAIL_FROM's domain are set at the DNS host (docs/deploy.md); backlog 3.5.
 * Phone: TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM ("whatsapp:+14155238886" or "+1555…" for SMS).
 */
import { getDb } from '../db/client';
import { devOutbox } from '../db/schema';
import { env } from '../env';

export type Channel = 'email' | 'phone';
export type OutgoingMessage = { channel: Channel; to: string; subject: string; body: string };

/** Header values must not carry line breaks (header injection). */
const oneLine = (s: string) => s.replace(/[\r\n]+/g, ' ').slice(0, 200);

export async function send(msg: OutgoingMessage): Promise<void> {
  const configured = msg.channel === 'email' ? !!process.env.SMTP_URL : !!process.env.TWILIO_ACCOUNT_SID;
  if (!configured) {
    if (env.production() && !env.demoMode()) throw new Error(`No ${msg.channel} provider configured`);
    await getDb().insert(devOutbox).values({ channel: msg.channel, to: msg.to, subject: oneLine(msg.subject), body: msg.body });
    return;
  }
  if (msg.channel === 'email') return sendEmail(msg);
  return sendPhone(msg);
}

async function sendEmail(msg: OutgoingMessage) {
  const nodemailer = await import('nodemailer');
  const transport = nodemailer.createTransport(process.env.SMTP_URL!, { disableFileAccess: true, disableUrlAccess: true });
  await transport.sendMail({ from: process.env.MAIL_FROM, to: msg.to, subject: oneLine(msg.subject), text: msg.body });
}

async function sendPhone(msg: OutgoingMessage) {
  const sid = process.env.TWILIO_ACCOUNT_SID!;
  const from = process.env.TWILIO_FROM!;
  const to = from.startsWith('whatsapp:') ? `whatsapp:${msg.to}` : msg.to;
  const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`, {
    method: 'POST',
    headers: {
      authorization: `Basic ${Buffer.from(`${sid}:${process.env.TWILIO_AUTH_TOKEN}`).toString('base64')}`,
      'content-type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({ From: from, To: to, Body: `${msg.subject}\n${msg.body}` }),
  });
  if (!res.ok) throw new Error(`Twilio send failed: ${res.status}`);
}
