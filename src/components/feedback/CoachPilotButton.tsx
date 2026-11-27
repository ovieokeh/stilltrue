'use client';

import { useState } from 'react';
import { FeedbackDialog } from './FeedbackDialog';

/** "Join the coach pilot" on the landing page: opens a short sign-up that emails the builder. */
export function CoachPilotButton({ className }: { className?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)}>
        Join the coach pilot
      </button>
      {open ? <FeedbackDialog kind="pilot" onClose={() => setOpen(false)} /> : null}
    </>
  );
}
