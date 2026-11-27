import { mailConfigured, sendMail } from '@/lib/server/mail';
import { FEEDBACK_ADDRESS, feedbackEmail, type FeedbackInput } from '../email';

/** Feedback goes to FEEDBACK_TO (default FEEDBACK_ADDRESS), using the shared mail settings (lib/server/mail.ts). */
export const feedbackConfigured = mailConfigured;

export async function sendFeedback(input: FeedbackInput): Promise<void> {
  const { subject, text } = feedbackEmail(input);
  await sendMail({
    to: process.env.FEEDBACK_TO || FEEDBACK_ADDRESS,
    replyTo: input.email?.trim() || undefined,
    subject,
    text,
  });
}
