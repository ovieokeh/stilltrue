import { MapPreview } from '@/components/landing/MapPreview';
import { SiteFooter } from '@/components/site/SiteFooter';
import { SiteHeader } from '@/components/site/SiteHeader';
import { PillLink } from '@/components/ui/PillLink';
import { Sheet } from '@/components/ui/Sheet';
import styles from './page.module.css';

export default function LandingPage() {
  return (
    <div className={styles.page}>
      <SiteHeader contained />
      <main className={styles.main}>
        <div className={styles.hero}>
          <h1 className={styles.title}>What keeps a goal from moving?</h1>
          <PillLink href="/map">Start a map</PillLink>
        </div>
        <Sheet as="figure" className={styles.preview}>
          <MapPreview />
        </Sheet>
      </main>
      <SiteFooter />
    </div>
  );
}
