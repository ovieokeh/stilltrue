'use client';

import { useCallback, useMemo, useState } from 'react';
import { SiteHeader } from '@/components/site/SiteHeader';
import { Sheet } from '@/components/ui/Sheet';
import { COLUMNS } from '@/lib/map/columns';
import { boardMetrics, PHONE_MAX_WIDTH, windowStartFor } from '@/lib/map/geometry';
import { useMapDoc } from '@/lib/map/useMapDoc';
import { ExampleBanner } from './ExampleBanner';
import { LaneMinimap } from './LaneMinimap';
import { MapBoard } from './MapBoard';
import { MapMenu } from './MapMenu';
import { MapTitle } from './MapTitle';
import { PhoneMap } from './phone/PhoneMap';
import { useElementWidth } from './useElementWidth';
import styles from './MapScreen.module.css';

/** Horizontal padding inside the paper sheet. The board gets the rest. */
const SHEET_PADDING_X = 32;

/**
 * Picks the layout from the space available:
 * - phone: one lane at a time
 * - otherwise: a board showing as many adjacent lanes as fit (all five when wide)
 */
export function MapScreen() {
  const { doc, dispatch, ready, isExample, importDoc } = useMapDoc();
  const [areaRef, areaWidth] = useElementWidth<HTMLDivElement>();
  const [windowStart, setWindowStart] = useState(0);

  const isPhone = areaWidth > 0 && areaWidth < PHONE_MAX_WIDTH;
  const metrics = useMemo(
    () => (areaWidth > 0 && !isPhone ? boardMetrics(areaWidth - 2 * SHEET_PADDING_X, windowStart) : null),
    [areaWidth, isPhone, windowStart],
  );

  const showLane = useCallback(
    (col: number) => {
      if (metrics) setWindowStart(windowStartFor(metrics, col));
    },
    [metrics],
  );

  const minimap =
    metrics && metrics.count < COLUMNS.length ? (
      <LaneMinimap start={metrics.start} count={metrics.count} onShow={showLane} />
    ) : null;

  return (
    <div className={styles.screen}>
      <SiteHeader
        actions={
          <>
            {minimap}
            {ready ? <MapMenu doc={doc} onImport={importDoc} /> : null}
          </>
        }
      >
        <MapTitle value={doc.title} onChange={(title) => dispatch({ type: 'setTitle', title })} />
      </SiteHeader>
      {ready && isExample ? <ExampleBanner /> : null}
      <main className={styles.main}>
        <div ref={areaRef} className={styles.area}>
          {!ready || areaWidth === 0 ? (
            <div className={styles.placeholder} aria-busy="true" />
          ) : isPhone ? (
            <PhoneMap doc={doc} dispatch={dispatch} />
          ) : metrics ? (
            <Sheet className={styles.sheet} style={{ paddingInline: SHEET_PADDING_X }}>
              <MapBoard doc={doc} dispatch={dispatch} metrics={metrics} onShowLane={showLane} />
            </Sheet>
          ) : null}
        </div>
      </main>
    </div>
  );
}
