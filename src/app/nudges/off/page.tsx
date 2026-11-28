import type { Metadata } from 'next';
import Link from 'next/link';
import styles from '@/app/privacy/page.module.css';
import { SiteFooter } from '@/components/site/SiteFooter';
import { SiteHeader } from '@/components/site/SiteHeader';

export const metadata: Metadata = { title: 'Reminders · StillTrue' };

/** Where "turn them off" in a nudge email lands. The button does it, so a link scanner can't. */
export default async function NudgesOffPage({ searchParams }: PageProps<'/nudges/off'>) {
  const params = await searchParams;
  const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? '';
  const action = `/api/nudges/off?u=${encodeURIComponent(one(params.u))}&t=${encodeURIComponent(one(params.t))}`;

  return (
    <div className={styles.page}>
      <SiteHeader contained />
      <main className={styles.main}>
        <h1>Reminders</h1>
        {params.done ? (
          <p>Done. You won’t get reminder emails any more. You can turn them back on in Account.</p>
        ) : params.failed ? (
          <p>That link didn’t work. Turn reminders off in StillTrue instead: ⋯ → Account.</p>
        ) : (
          <form method="post" action={action}>
            <p>Stop the emails that tell you when a check-in or a planned test is due?</p>
            <button type="submit">Turn off reminders</button>
          </form>
        )}
        <p className={styles.back}>
          <Link href="/map">Go to your map</Link>
        </p>
      </main>
      <SiteFooter />
    </div>
  );
}
