import nodemailer from 'nodemailer';

/**
 * Sends email by SMTP, so any mail service works (Resend, Postmark, Namecheap Private Email…).
 * Settings, from the server's environment:
 * - SMTP_HOST, SMTP_USER, SMTP_PASS (required)
 * - SMTP_PORT (default 587; 465 uses TLS from the start)
 * - MAIL_FROM, else FEEDBACK_FROM, else "StillTrue <SMTP_USER>"
 */
export function mailConfigured(): boolean {
  const env = process.env;
  return Boolean(env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS);
}

export async function sendMail(message: {
  to: string;
  subject: string;
  text: string;
  replyTo?: string;
  headers?: Record<string, string>;
}): Promise<void> {
  const env = process.env;
  const port = Number(env.SMTP_PORT) || 587;
  const transport = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port,
    secure: port === 465,
    // Never send credentials or mail over an unencrypted connection, and don't hang on a dead relay.
    requireTLS: port !== 465,
    connectionTimeout: 15_000,
    greetingTimeout: 15_000,
    socketTimeout: 30_000,
    auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
  });
  await transport.sendMail({
    from: env.MAIL_FROM || env.FEEDBACK_FROM || `StillTrue <${env.SMTP_USER}>`,
    ...message,
  });
}
