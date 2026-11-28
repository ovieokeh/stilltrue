import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteFooter } from '@/components/site/SiteFooter';
import { SiteHeader } from '@/components/site/SiteHeader';
import { FEEDBACK_ADDRESS } from '@/lib/feedback/email';
import styles from './page.module.css';

export const metadata: Metadata = {
  title: 'Privacy · StillTrue',
  description: 'What StillTrue keeps, where, and how to delete it.',
};

/** Plain-words privacy page. Keep it true to what the code does: update it when storage or sharing changes. */
export default function PrivacyPage() {
  return (
    <div className={styles.page}>
      <SiteHeader contained />
      <main className={styles.main}>
        <h1>Privacy</h1>
        <p className={styles.lede}>
          Your map is personal. Here is what StillTrue keeps, where it lives, and how to delete it. Last updated 28
          November 2026.
        </p>

        <h2>Without an account</h2>
        <p>
          Your signed-out map stays in this browser unless you choose to copy it into an account or ask for AI help.
          Use <b>Clear data on this device</b> in the map menu to sign out and clear StillTrue maps, reviews, and AI
          settings saved in this browser.
        </p>

        <h2>With an account</h2>
        <ul>
          <li>
            <b>What’s kept:</b> your email address, your map, every saved version of it (the history), your coaching
            notes, the assistants you connect, and any passkeys you add (a public key only; your fingerprint or face never leaves your device).
          </li>
          <li>
            <b>Where:</b> one database on a server we run ourselves, not a third-party app service.
          </li>
          <li>
            <b>In transit:</b> every connection uses HTTPS.
          </li>
          <li>
            <b>At rest:</b> your map, its history and your coaching notes are encrypted with a key that belongs to
            your account alone. That key is itself encrypted with a server key kept outside the database, so a copy
            of the database or of a backup can’t be read on its own.
          </li>
          <li>
            <b>Backups:</b> a copy of the database is made each night and kept for 14 days, on the same server, so a
            damaged database can be put back. The operator accesses backups through restricted server storage.
            Restoring any copy re-applies deletions, so a deleted account can’t come back.
          </li>
          <li>
            <b>Who can read it:</b> you, and assistants you connect. The running server has to read your map to sync
            it and to answer assistants, so the operator could technically read it. We don’t look at maps.
          </li>
        </ul>

        <h2>Sign-in emails</h2>
        <p>
          Sign-in codes are sent from our own email account. The code expires after 10 minutes and is stored only as a
          hash.
        </p>

        <h2>AI help</h2>
        <p>
          When you ask for a review or for help with a test, your map is sent to the AI provider you chose (today,
          Anthropic) for that one request. If you enter your own API key, it’s kept in this browser and sent only with
          those requests. We never store or log it.
        </p>
        <p>
          If you connect an assistant such as ChatGPT or Claude, you sign in and choose to allow it. It can then read
          and change your map until you disconnect it in <b>Account</b>, which ends its access at once. What it does
          with what it reads is governed by that assistant’s own privacy terms.
        </p>

        <h2>Reminder emails</h2>
        <p>
          If you turn them on in <b>Account</b>, we email you when a check-in or a planned test is due, at most once a
          day. To do that we keep your time zone. The emails say what’s due, never what’s on your map. Every email has
          a link to turn them off.
        </p>

        <h2>Feedback</h2>
        <p>Messages you send with the feedback form come to us by email, with the email address you give.</p>

        <h2>What we don’t do</h2>
        <ul>
          <li>No ads, no tracking scripts, no analytics.</li>
          <li>We don’t sell or share your data.</li>
          <li>The only cookies are the ones that keep you signed in.</li>
        </ul>

        <h2>Deleting your data</h2>
        <p>
          Signed in, open <b>Account</b> and choose <b>Delete my account</b>. That removes your account, your map and
          its whole history from the live server. Copies in the nightly backups age out within 14 days. We keep the
          deleted account’s internal ID so restoring a backup can’t bring the account back. The account’s workspace is
          cleared in this browser. Downloaded map files and copies in other browsers are separate.
        </p>

        <h2>Questions</h2>
        <p>
          Email <a href={`mailto:${FEEDBACK_ADDRESS}`}>{FEEDBACK_ADDRESS}</a>.
        </p>

        <p className={styles.back}>
          <Link href="/map">Back to your map</Link>
        </p>
      </main>
      <SiteFooter />
    </div>
  );
}
