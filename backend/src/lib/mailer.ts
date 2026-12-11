// Outgoing email over SMTP (Nodemailer). Works with Gmail (smtp.gmail.com:587 + an App Password)
// or any SMTP provider. Credentials come from the environment and never leave the server.
import nodemailer from 'nodemailer';
import { env } from '../config/env.ts';

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
}

/** Password recovery by email is available only when SMTP is fully configured. */
export const passwordRecoveryEnabled = Boolean(env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS && env.SMTP_FROM);

let transport: ReturnType<typeof nodemailer.createTransport> | null = null;
function getTransport() {
  transport ??= nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_SECURE, // true for port 465; false uses STARTTLS on 587
    requireTLS: !env.SMTP_SECURE, // never send credentials or links over an unencrypted connection
    auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
  });
  return transport;
}

/** `send` is a property so tests can swap in a recorder. */
export const mailer = {
  async send(msg: MailMessage): Promise<void> {
    await getTransport().sendMail({ from: env.SMTP_FROM, to: msg.to, subject: msg.subject, text: msg.text, html: msg.html });
  },
};
