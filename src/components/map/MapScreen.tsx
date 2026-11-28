'use client';

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { authClient } from '@/lib/auth/client';
import { AiSettingsDialog } from '@/components/refine/AiSettingsDialog';
import { RefineButton } from '@/components/refine/RefineButton';
import { ReviewPanel } from '@/components/refine/ReviewPanel';
import { TestButton } from '@/components/test/TestButton';
import { TestPanel } from '@/components/test/TestPanel';
import { isCheckInDue } from '@/lib/test/logic';
import { useTests } from '@/lib/test/useTests';
import { SiteHeader } from '@/components/site/SiteHeader';
import { Sheet } from '@/components/ui/Sheet';
import { Toast } from '@/components/ui/Toast';
import { cx } from '@/lib/cx';
import { COLUMNS } from '@/lib/map/columns';
import { FitIcon } from '@/components/ui/icons';
import { downloadMap } from '@/lib/map/download';
import { keepStorage, lastBackup, needsBackup } from '@/lib/map/safekeeping';
import { useSync } from '@/lib/sync/useSync';
import { AccountDialog } from '@/components/sync/AccountDialog';
import { pendingCode } from '@/lib/auth/pending';
import { HistoryView } from '@/components/sync/HistoryView';
import { boardMetrics, fitAllMetrics, fitsAllLanes, lineage, PHONE_MAX_WIDTH, windowStartFor } from '@/lib/map/geometry';
import type { HistoryMeta } from '@/lib/map/history';
import type { MapAction } from '@/lib/map/reducer';
import { useMapDoc, type HistoryListener } from '@/lib/map/useMapDoc';
import { hasMapContent, loadMap } from '@/lib/map/storage';
import { WorkspaceProvider, useWorkspace } from '@/lib/workspace/context';
import { announceBrowserSessionChange, browserSessionRevision, onBrowserSessionChange } from '@/lib/workspace/session';
import { accountWorkspace, clearBrowserWorkspaces, LOCAL_WORKSPACE } from '@/lib/workspace/storage';
import type { Review } from '@/lib/refine/types';
import { useRefine } from '@/lib/refine/useRefine';
import { ExampleBanner } from './ExampleBanner';
import { LaneMinimap } from './LaneMinimap';
import { MapBoard, type BoardPreview } from './MapBoard';
import { MapMenu } from './MapMenu';
import { MapTitle } from './MapTitle';
import { PhoneMap } from './phone/PhoneMap';
import { UndoRedo, useUndoShortcuts } from './UndoRedo';
import { useElementWidth } from './useElementWidth';
import styles from './MapScreen.module.css';

/** Horizontal padding inside the paper sheet. The board gets the rest. */
const SHEET_PADDING_X = 32;
const SPOTLIGHT_MS = 1800;

interface ToastState {
  key: number;
  message: string;
  /** Defaults to Undo. */
  action?: { label: string; run: () => void };
}

/** The change a suggestion would make, in the board's terms. */
function toBoardPreview(review: Review): BoardPreview {
  const cardIds = [
    review.cardId,
    review.link?.from,
    review.link?.to,
    review.newCard?.linkFrom ?? undefined,
  ].filter((id): id is string => !!id);
  return {
    cardIds,
    link: review.link,
    newCard: review.newCard,
    rewrite: review.cardId && review.rewrite ? { cardId: review.cardId, text: review.rewrite } : null,
  };
}

/**
 * Picks the layout from the space available:
 * - phone: one lane at a time
 * - otherwise: a board showing as many adjacent lanes as fit (all five when wide)
 * Also hosts Refine (button, suggestions panel, previews, AI settings) and undo/redo.
 */
export function MapScreen() {
  const session = authClient.useSession();
  const { refetch } = session;
  const revision = useSyncExternalStore(onBrowserSessionChange, browserSessionRevision, () => '');
  const [checkedRevision, setCheckedRevision] = useState(revision);
  const [checkedInitialSession, setCheckedInitialSession] = useState(false);

  useEffect(() => {
    if (!session.isPending) setCheckedInitialSession(true);
  }, [session.isPending]);

  useEffect(() => {
    if (revision === checkedRevision) return;
    let current = true;
    void refetch().finally(() => {
      if (current) setCheckedRevision(revision);
    });
    return () => { current = false; };
  }, [checkedRevision, refetch, revision]);

  if (!checkedInitialSession || revision !== checkedRevision) {
    return <div className={styles.screen}><SiteHeader /><main className={styles.placeholder} aria-busy="true" /></div>;
  }

  const currentSession = session.error ? null : session.data;
  const user = currentSession?.user ?? null;
  const workspace = user ? accountWorkspace(user.id) : LOCAL_WORKSPACE;
  return (
    <WorkspaceProvider key={`${currentSession?.session.id ?? workspace}:${revision}`} workspace={workspace} userId={user?.id}>
      <MapWorkspace user={user} />
    </WorkspaceProvider>
  );
}

function MapWorkspace({ user }: { user: { id: string; email: string } | null }) {
  const { workspace, isCurrent } = useWorkspace();
  const historyListener = useRef<HistoryListener | null>(null);
  const { doc, dispatch, ready, isExample, importDoc, checkpoint, saveCheckpoint, undo, redo, undoLabel, redoLabel } = useMapDoc({
    onHistory: (kind, meta) => historyListener.current?.(kind, meta),
  });
  const refine = useRefine(doc, dispatch, { ready, persist: !isExample });
  const tests = useTests(doc, dispatch);
  const [areaRef, areaWidth] = useElementWidth<HTMLDivElement>();
  const [windowStart, setWindowStart] = useState(0);
  /** Laptop: show all five lanes at once, narrower. */
  const [fitAll, setFitAll] = useState(false);
  // The right-hand panel: Refine or Test. Opening one closes the other.
  const [panel, setPanel] = useState<'refine' | 'test' | null>(null);
  const [testStartCard, setTestStartCard] = useState<string | null>(null);
  const panelOpen = panel === 'refine';
  const setPanelOpen = useCallback((open: boolean) => setPanel(open ? 'refine' : null), []);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [panelFocus, setPanelFocus] = useState<string | null>(null);
  const [spotlight, setSpotlight] = useState<string | null>(null);
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);

  useEffect(() => {
    historyListener.current = refine.onHistory;
  }, [refine.onHistory]);

  useUndoShortcuts(undo, redo);

  const isPhone = areaWidth > 0 && areaWidth < PHONE_MAX_WIDTH;
  const boardWidth = areaWidth - 2 * SHEET_PADDING_X;
  const metrics = useMemo(() => {
    if (areaWidth <= 0 || isPhone) return null;
    return fitAll ? fitAllMetrics(boardWidth) : boardMetrics(boardWidth, windowStart);
  }, [areaWidth, boardWidth, fitAll, isPhone, windowStart]);

  const showToast = useCallback((message: string) => setToast({ key: Date.now(), message }), []);

  // Syncing to the signed-in account: across devices, with history, and for assistants (MCP). Off when signed out.
  const sync = useSync({ user, doc, ready, isExample, replaceDoc: importDoc, checkpoint, saveCheckpoint });
  const [connectOpen, setConnectOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const canCopyLocal = useMemo(() => {
    if (!connectOpen || !user || isExample) return false;
    const local = loadMap(LOCAL_WORKSPACE)?.doc;
    return !!local && hasMapContent(local);
  }, [connectOpen, isExample, user]);

  const copyLocal = () => {
    if (!isCurrent()) return;
    const local = loadMap(LOCAL_WORKSPACE)?.doc;
    if (!local || !hasMapContent(local)) return;
    if (window.confirm('Copy the signed-out map into this account? It will replace the map in this account. The signed-out copy stays here.')) {
      importDoc(local);
      setConnectOpen(false);
    }
  };

  const clearDevice = async () => {
    if (!window.confirm('Clear all StillTrue maps, reviews, and AI settings saved in this browser? This signs you out. Synced copies stay in their accounts.')) return;
    if (!isCurrent()) return;
    const error = await sync.signOut();
    if (error) return window.alert(error);
    announceBrowserSessionChange();
    if (!clearBrowserWorkspaces()) window.alert('Couldn’t clear all browser data. Check your browser’s site data settings.');
  };
  // When the map changed here and on the server, open the dialog that asks which to keep.
  useEffect(() => {
    if (sync.conflict) setConnectOpen(true);
  }, [sync.conflict]);
  // A sign-in code was sent and the page reloaded (switching apps to copy it can do that): reopen the sheet.
  useEffect(() => {
    if (!sync.user && pendingCode()) setConnectOpen(true);
  }, [sync.user]);
  const syncHint =
    sync.status === 'off' ? '' : sync.status === 'conflict' ? 'Needs a choice' : sync.status === 'error' ? 'Not synced' : 'Synced';

  // The map lives only in this browser. Once it holds something, ask the browser to keep it.
  const docRef = useRef(doc);
  useEffect(() => {
    docRef.current = doc;
  });
  const hasContent = doc.cards.some((card) => card.text.trim());
  useEffect(() => {
    if (ready && hasContent && !isExample) void keepStorage();
  }, [hasContent, isExample, ready]);

  /** After a check-in, suggest a backup when the last one is a week old or there is none. */
  const suggestBackup = useCallback(() => {
    if (isExample || !needsBackup(lastBackup(workspace))) return;
    setToast({
      key: Date.now(),
      message: 'Check-in saved. Back up your map?',
      action: { label: 'Download', run: () => { if (isCurrent()) downloadMap(workspace, docRef.current); } },
    });
  }, [isCurrent, isExample, workspace]);
  const hideToast = useCallback(() => setToast(null), []);

  // Board and phone edits go through here so deleting a card offers Undo.
  const editMap = useCallback(
    (action: MapAction, meta?: HistoryMeta) => {
      dispatch(action, meta);
      if (action.type === 'removeCard') showToast('Card deleted');
    },
    [dispatch, showToast],
  );

  const showLane = useCallback(
    (col: number) => {
      if (metrics) setWindowStart(windowStartFor(metrics, col));
    },
    [metrics],
  );

  /** Slides the window as little as possible so every given lane is visible (if they fit). */
  const showLanes = useCallback(
    (cols: number[]) => {
      if (!metrics || cols.length === 0) return;
      const lo = Math.min(...cols);
      const hi = Math.max(...cols);
      const start = Math.min(Math.max(metrics.start, hi - metrics.count + 1), lo);
      setWindowStart(Math.max(0, Math.min(start, COLUMNS.length - metrics.count)));
    },
    [metrics],
  );

  const showCard = useCallback(
    (id: string) => {
      const card = doc.cards.find((c) => c.id === id);
      if (!card) return;
      showLane(card.col);
      setSpotlight(null);
      requestAnimationFrame(() => setSpotlight(id));
    },
    [doc.cards, showLane],
  );

  useEffect(() => {
    if (!spotlight) return;
    const timer = window.setTimeout(() => setSpotlight(null), SPOTLIGHT_MS);
    return () => window.clearTimeout(timer);
  }, [spotlight]);

  // Preview: the hovered/focused open suggestion, drawn on the board.
  const previewReview = useMemo(
    () => (previewId ? (refine.open.find((r) => r.id === previewId) ?? null) : null),
    [previewId, refine.open],
  );
  // Or, from the Test panel: an assumption and the chain it holds up.
  const [testPreviewId, setTestPreviewId] = useState<string | null>(null);
  const boardPreview = useMemo((): BoardPreview | null => {
    if (previewReview) return toBoardPreview(previewReview);
    if (!testPreviewId || panel !== 'test') return null;
    return { cardIds: [...lineage(doc.links, testPreviewId).cards], link: null, newCard: null, rewrite: null };
  }, [doc.links, panel, previewReview, testPreviewId]);

  useEffect(() => {
    const col = doc.cards.find((c) => c.id === testPreviewId)?.col;
    if (col !== undefined) showLane(col);
    // Only when the previewed card changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [testPreviewId]);

  useEffect(() => {
    if (!previewReview) return;
    const colOf = (id: string) => doc.cards.find((c) => c.id === id)?.col;
    const cols = [
      ...toBoardPreview(previewReview).cardIds.map(colOf),
      previewReview.newCard?.col,
    ].filter((col): col is number => col !== undefined);
    showLanes(cols);
    // Only when the previewed suggestion changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [previewReview?.id]);

  const reviewCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const review of refine.open) {
      if (review.cardId) counts.set(review.cardId, (counts.get(review.cardId) ?? 0) + 1);
    }
    return counts;
  }, [refine.open]);

  const openRefine = () => {
    setPanelFocus(null);
    setPanelOpen(true);
    if (!refine.result && refine.status !== 'running') void refine.run();
  };

  const openReviewsFor = useCallback(
    (cardId: string) => {
      setPanelFocus(cardId);
      setPanelOpen(true);
    },
    [setPanelOpen],
  );

  const openTest = useCallback((cardId: string | null) => {
    setPreviewId(null);
    setTestStartCard(cardId);
    setPanel('test');
  }, []);

  /** After a test wraps up: close the panel and put the cursor in the card to rewrite it. */
  const editCard = useCallback(
    (cardId: string) => {
      setPanel(null);
      showCard(cardId);
      window.setTimeout(() => {
        document.querySelector<HTMLTextAreaElement>(`[data-card-id="${CSS.escape(cardId)}"] textarea`)?.focus();
      }, 350);
    },
    [showCard],
  );

  const checkInDue = tests.runs.some((run) => isCheckInDue(run));
  const testingCardIds = useMemo(() => new Set(tests.runs.map((r) => r.cardId)), [tests.runs]);

  const applyReview = useCallback(
    (review: Review) => {
      showToast(refine.apply(review));
    },
    [refine, showToast],
  );

  const history = { undoLabel, redoLabel, onUndo: undo, onRedo: redo };
  // Under the board: the lane bars, and Fit all when not every lane fits.
  // In Fit all, the bars all show as visible and don't move anything (hovering would otherwise jump).
  const minimap =
    metrics && !fitsAllLanes(boardWidth) ? (
      <div className={styles.lanesRow}>
        <LaneMinimap start={metrics.start} count={metrics.count} onShow={fitAll ? () => {} : showLane} />
        <button
          type="button"
          className={styles.fitAll}
          aria-pressed={fitAll}
          title={fitAll ? 'Back to the usual lane width' : 'Show all five lanes at once'}
          onClick={() => setFitAll((on) => !on)}
        >
          <FitIcon size={14} />
          Fit all
        </button>
      </div>
    ) : null;

  return (
    <div className={cx(styles.screen, panel && styles.withPanel)}>
      <SiteHeader
        actions={
          <>
            {ready && !isPhone ? <UndoRedo {...history} /> : null}
            {ready ? (
              <RefineButton
                running={refine.status === 'running'}
                count={refine.open.length}
                expanded={panelOpen}
                onClick={() => (panelOpen ? setPanelOpen(false) : openRefine())}
              />
            ) : null}
            {ready ? (
              <TestButton
                due={checkInDue}
                expanded={panel === 'test'}
                onClick={() => (panel === 'test' ? setPanel(null) : openTest(null))}
              />
            ) : null}
            {ready ? (
              <MapMenu
                doc={doc}
                onImport={importDoc}
                onOpenAiSettings={() => setSettingsOpen(true)}
                onOpenAccount={() => setConnectOpen(true)}
                onClearDevice={() => void clearDevice()}
                signedIn={!!sync.user}
                syncHint={syncHint}
                onOpenHistory={sync.user ? () => setHistoryOpen(true) : undefined}
              />
            ) : null}
          </>
        }
      >
        {ready ? <MapTitle value={doc.title} onChange={(title) => dispatch({ type: 'setTitle', title })} /> : null}
      </SiteHeader>
      {ready && isExample ? (
        <div className={styles.bannerSlot}>
          <ExampleBanner />
        </div>
      ) : null}
      <main className={styles.main}>
        <div ref={areaRef} className={styles.area}>
          {!ready || areaWidth === 0 ? (
            <div className={styles.placeholder} aria-busy="true" />
          ) : isPhone ? (
            <PhoneMap
              doc={doc}
              dispatch={editMap}
              reviewCounts={reviewCounts}
              spotlight={spotlight}
              onOpenReviews={openReviewsFor}
              testingCardIds={testingCardIds}
              onTest={openTest}
              history={history}
            />
          ) : metrics ? (
            <Sheet className={styles.sheet} style={{ paddingInline: SHEET_PADDING_X }}>
              <MapBoard
                doc={doc}
                dispatch={editMap}
                preview={boardPreview}
                metrics={metrics}
                onShowLane={showLane}
                reviewCounts={reviewCounts}
                spotlight={spotlight}
                onOpenReviews={openReviewsFor}
                testingCardIds={testingCardIds}
                onTest={openTest}
              />
            </Sheet>
          ) : null}
          {minimap}
        </div>
      </main>

      {panelOpen ? (
        <ReviewPanel
          doc={doc}
          refine={refine}
          focusCardId={panelFocus}
          previewId={previewId}
          onPreview={isPhone ? null : setPreviewId}
          onApply={applyReview}
          onShowCard={showCard}
          onOpenSettings={() => setSettingsOpen(true)}
          onClose={() => {
            setPreviewId(null);
            setPanelOpen(false);
          }}
        />
      ) : null}
      {panel === 'test' ? (
        <TestPanel
          key={testStartCard ?? 'test'}
          doc={doc}
          tests={tests}
          startCardId={testStartCard}
          onShowCard={showCard}
          onEditCard={editCard}
          onPreview={isPhone ? null : setTestPreviewId}
          onCheckedIn={suggestBackup}
          onClose={() => setPanel(null)}
        />
      ) : null}
      {settingsOpen ? <AiSettingsDialog onClose={() => setSettingsOpen(false)} /> : null}
      {connectOpen ? (
        <AccountDialog
          sync={sync}
          coachNotes={doc.coach?.notes ?? ''}
          onSaveCoachNotes={(notes) => dispatch({ type: 'setCoachNotes', notes }, { label: 'coaching notes' })}
          onCopyLocal={canCopyLocal ? copyLocal : undefined}
          onExport={() => { if (isCurrent()) downloadMap(workspace, docRef.current); }}
          onClose={() => setConnectOpen(false)}
        />
      ) : null}
      {historyOpen && sync.user ? (
        <HistoryView
          onRestored={() => {
            setHistoryOpen(false);
            void sync.refresh();
            setToast({
              key: Date.now(),
              message: 'Map restored. The version before it is in History.',
              action: { label: 'History', run: () => setHistoryOpen(true) },
            });
          }}
          onClose={() => setHistoryOpen(false)}
        />
      ) : null}
      {toast ? (
        <Toast
          key={toast.key}
          message={toast.message}
          actionLabel={toast.action?.label ?? 'Undo'}
          onAction={toast.action?.run ?? undo}
          onDone={hideToast}
          duration={toast.action ? 10000 : undefined}
        />
      ) : null}
    </div>
  );
}
