'use client';

import { useEffect, useRef, useState } from 'react';
import { DayPicker } from 'react-day-picker';
import { CalendarIcon } from '@/components/ui/icons';
import { cx } from '@/lib/cx';
import styles from './DateTimeField.module.css';

interface DateTimeFieldProps {
  id: string;
  /** ISO date-time, or null for no time. */
  value: string | null;
  onChange: (value: string | null) => void;
}

const DEFAULT_HOUR = 9;
/** 07:00 to 21:30, every 30 minutes. */
const TIMES = Array.from({ length: 30 }, (_, i) => ({ h: 7 + Math.floor(i / 2), m: (i % 2) * 30 }));

const pad = (n: number) => String(n).padStart(2, '0');
const startOfToday = () => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
};

/** "Mon, Nov 30 · 10:00" in the viewer's locale. */
export function formatWhen(iso: string): string {
  const d = new Date(iso);
  const day = d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
  const time = d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
  return `${day} · ${time}`;
}

function withDay(day: Date, current: Date | null): Date {
  const next = new Date(day);
  next.setHours(current?.getHours() ?? DEFAULT_HOUR, current?.getMinutes() ?? 0, 0, 0);
  return next;
}

function daysFromToday(days: number): Date {
  const d = startOfToday();
  d.setDate(d.getDate() + days);
  return d;
}

/** Days until the given weekday (0 = Sunday), counting today as 0 only when `allowToday`. */
function daysUntil(weekday: number, allowToday: boolean): number {
  const diff = (weekday - new Date().getDay() + 7) % 7;
  return diff === 0 && !allowToday ? 7 : diff;
}

/**
 * A button showing the chosen date and time. It opens a calendar, a time list,
 * and quick picks, in the flow of the form (so a dialog never clips it).
 */
export function DateTimeField({ id, value, onChange }: DateTimeFieldProps) {
  const [open, setOpen] = useState(false);
  const times = useRef<HTMLDivElement>(null);
  const date = value ? new Date(value) : null;

  useEffect(() => {
    if (!open) return;
    times.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'center' });
  }, [open]);

  const set = (next: Date | null) => onChange(next ? next.toISOString() : null);
  const quick = [
    { label: 'Tomorrow', day: () => daysFromToday(1) },
    { label: 'Next Monday', day: () => daysFromToday(daysUntil(1, false)) },
    { label: 'This weekend', day: () => daysFromToday(daysUntil(6, true)) },
  ];

  return (
    <div className={styles.field}>
      <button
        id={id}
        type="button"
        className={cx(styles.trigger, open && styles.open, !date && styles.empty)}
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        <CalendarIcon size={15} />
        {date ? formatWhen(date.toISOString()) : 'Pick a day and time'}
      </button>

      {open ? (
        <div className={styles.panel}>
          <div className={styles.body}>
            <DayPicker
              mode="single"
              selected={date ?? undefined}
              defaultMonth={date ?? undefined}
              onSelect={(day) => day && set(withDay(day, date))}
              disabled={{ before: startOfToday() }}
              weekStartsOn={1}
              classNames={{
                root: styles.calendar,
                months: styles.months,
                month: styles.month,
                month_caption: styles.caption,
                caption_label: styles.captionLabel,
                nav: styles.nav,
                button_previous: styles.navButton,
                button_next: styles.navButton,
                chevron: styles.chevron,
                month_grid: styles.grid,
                weekdays: styles.weekdays,
                weekday: styles.weekday,
                week: styles.week,
                day: styles.day,
                day_button: styles.dayButton,
                selected: styles.selected,
                today: styles.today,
                disabled: styles.disabled,
                outside: styles.outside,
                hidden: styles.hidden,
              }}
            />
            <div ref={times} className={styles.times} role="listbox" aria-label="Time">
              {TIMES.map(({ h, m }) => {
                const selected = !!date && date.getHours() === h && date.getMinutes() === m;
                return (
                  <button
                    key={`${h}:${m}`}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    className={styles.time}
                    onClick={() => {
                      const next = new Date(date ?? daysFromToday(0));
                      next.setHours(h, m, 0, 0);
                      set(next);
                    }}
                  >
                    {pad(h)}:{pad(m)}
                  </button>
                );
              })}
            </div>
          </div>
          <div className={styles.quick}>
            {quick.map((q) => (
              <button key={q.label} type="button" onClick={() => set(withDay(q.day(), date))}>
                {q.label}
              </button>
            ))}
            <button type="button" onClick={() => set(null)}>
              No time
            </button>
            <span className={styles.grow} />
            <button type="button" className={styles.done} onClick={() => setOpen(false)}>
              Done
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
