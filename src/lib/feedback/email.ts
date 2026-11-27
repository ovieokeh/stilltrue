/** Where feedback goes. Also the address for the "email it instead" fallback. */
export const FEEDBACK_ADDRESS = 'ovie@k3olabs.com';

export const MAX_MESSAGE = 5000;

/** What the app adds to help make sense of a message. Never the map itself. */
export interface FeedbackContext {
  page?: string;
  screen?: string;
  installed?: boolean;
}

export interface FeedbackInput {
  message: string;
  /** For a reply. Optional. */
  email?: string;
  context?: FeedbackContext;
  userAgent?: string;
}

/** The subject and plain-text body of a feedback email. */
export function feedbackEmail(input: FeedbackInput, now: Date = new Date()): { subject: string; text: string } {
  const message = input.message.trim();
  const firstLine = message.split('\n')[0].trim();
  const preview = firstLine.length > 60 ? `${firstLine.slice(0, 57).trimEnd()}…` : firstLine;
  const ctx = input.context ?? {};
  const details = [
    ['Reply to', input.email?.trim() || 'not given'],
    ['Page', ctx.page],
    ['Screen', ctx.screen],
    ['Installed app', ctx.installed === undefined ? undefined : ctx.installed ? 'yes' : 'no'],
    ['Browser', input.userAgent],
    ['Sent', now.toISOString()],
  ].filter((row): row is [string, string] => !!row[1]);

  return {
    subject: `StillTrue feedback: ${preview}`,
    text: `${message}\n\n—\n${details.map(([label, value]) => `${label}: ${value}`).join('\n')}\n`,
  };
}

/** A mailto: link with the message filled in, for when sending fails. */
export function feedbackMailto(message: string): string {
  const params = new URLSearchParams({ subject: 'StillTrue feedback', body: message });
  // URLSearchParams writes spaces as "+", which mail apps show literally.
  return `mailto:${FEEDBACK_ADDRESS}?${params.toString().replace(/\+/g, '%20')}`;
}
