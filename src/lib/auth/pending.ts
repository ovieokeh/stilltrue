/**
 * Remembers that a sign-in code was just emailed, for as long as the code lasts.
 *
 * Switching apps to copy the code can make a phone browser reload the page (in-app browsers like
 * ChatGPT's do this often). Without this, the sign-in sheet would come back at the email step and the
 * emailed code could never be entered.
 */

const KEY = 'stilltrue:pendingSignIn';
const CODE_MS = 10 * 60 * 1000;

export function rememberPendingCode(email: string) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ email, sentAt: Date.now() }));
  } catch {
    // Storage unavailable: the sheet just starts over after a reload.
  }
}

/** The email a still-valid code was sent to, or null. */
export function pendingCode(): string | null {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as {
      email?: unknown;
      sentAt?: unknown;
    } | null;
    if (saved && typeof saved.email === 'string' && typeof saved.sentAt === 'number' && Date.now() - saved.sentAt < CODE_MS) {
      return saved.email;
    }
  } catch {
    // Unreadable: treat as none.
  }
  forgetPendingCode();
  return null;
}

export function forgetPendingCode() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // Storage unavailable.
  }
}
