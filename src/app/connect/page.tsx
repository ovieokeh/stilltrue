import type { Metadata } from 'next';
import { ConnectSignIn } from '@/components/connect/ConnectSignIn';
import styles from '@/components/connect/Connect.module.css';
import { SiteHeader } from '@/components/site/SiteHeader';

export const metadata: Metadata = { title: 'Connect · StillTrue' };

/** Where an assistant (ChatGPT, Claude) sends someone to sign in before connecting to their map. */
export default function ConnectPage() {
  return (
    <div className={styles.page}>
      <SiteHeader />
      <ConnectSignIn />
    </div>
  );
}
