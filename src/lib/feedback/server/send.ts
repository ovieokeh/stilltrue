import nodemailer from 'nodemailer';
import { FEEDBACK_ADDRESS, feedbackEmail, type FeedbackInput } from '../email';

/**
 * Sends feedback by SMTP, so any mail service works (Resend, Postmark, Fastmail, Google Workspace…).
 * Settings, from the server's environment:
 * - SMTP_HOST, SMTP_USER, SMTP_PASS (required)
 * - SMTP_PORT (default 587; 465 uses TLS from the start)
 * - FEEDBACK_FROM (default "StillTrue <SMTP_USER>"); FEEDBACK_TO (default FEEDBACK_ADDRESS)
 */
export function feedbackConfigured(): boolean {
  const env = process.env;
  return Boolean(env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS);
}

export async function sendFeedback(input: FeedbackInput): Promise<void> {
  const env = process.env;
  const port = Number(env.SMTP_PORT) || 587;
  const transport = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port,
    secure: port === 465,
    auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
  });
  const { subject, text } = feedbackEmail(input);
  await transport.sendMail({
    from: env.FEEDBACK_FROM || `StillTrue <${env.SMTP_USER}>`,
    to: env.FEEDBACK_TO || FEEDBACK_ADDRESS,
    replyTo: input.email?.trim() || undefined,
    subject,
    text,
  });
}
