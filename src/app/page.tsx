import type { ReactNode } from 'react';
import { SiteFooter } from '@/components/site/SiteFooter';
import { SiteHeader } from '@/components/site/SiteHeader';
import { BookIcon, CalendarCheckIcon, FlaskIcon, LinkedCardsIcon, LockIcon } from '@/components/ui/icons';
import { PillLink } from '@/components/ui/PillLink';
import { cx } from '@/lib/cx';
import styles from './page.module.css';

/** The coach pilot has no sign-up yet. Point this at the form or email once it exists. */
const COACH_PILOT_HREF = '#coaches';

const SCENES = [
  'You said you’d delegate. You rewrote it anyway, at 11pm.',
  'You meant to speak up in the meeting. You stayed quiet, again.',
  'You blocked the morning for deep work. By 9:15 you were on social media.',
];

const STEPS = [
  {
    when: 'The first hour',
    quote: '“Oh. That’s why I do it.”',
    text: 'You write down the goal, what you do instead, and the worry underneath. Then you spot the belief you’ve been protecting.',
  },
  {
    when: 'The next few weeks',
    quote: '“I tried it, and nothing bad happened.”',
    text: 'You run small, safe experiments against the belief. You notice when you fall back into the pattern, and when you see evidence against the belief.',
  },
  {
    when: 'Over time',
    quote: '“It used to feel true. Now I’m not so sure.”',
    text: 'Each week you rate how true it still feels. Your rating changes because of what you saw, not because anyone told you to think differently.',
  },
];

const COACH_POINTS: Array<{ text: string; pilot?: boolean }> = [
  { text: 'Build the map together in session, on any screen' },
  { text: 'Clients run tests and weekly check-ins on their own' },
  { text: 'See each client’s progress, with their permission', pilot: true },
  { text: 'Your name and practice on the client’s view', pilot: true },
];

/**
 * The StillTrue landing page. It leads with the felt moment, then shows how the
 * belief loosens over time, then the three tools. Mirrors the "StillTrue · landing"
 * board on the design canvas.
 */
export default function LandingPage() {
  return (
    <div className={styles.page}>
      <SiteHeader
        contained
        actions={
          <nav className={styles.nav} aria-label="Sections">
            <a href="#how">How it works</a>
            <a href="#coaches">For coaches</a>
            <PillLink href="/map" small>
              Start a map
            </PillLink>
          </nav>
        }
      />

      <main>
        <header className={cx(styles.wrap, styles.hero)}>
          <h1>Why can’t you change?</h1>
          <p>
            Find the belief you hold that keeps you stuck. Then test, in small and safe ways, whether it’s{' '}
            <em className={styles.pop}>still true</em>.
          </p>
          <PillLink href="/map">Start your map</PillLink>
          <small>Free. No account. Your map stays on your device.</small>
        </header>

        <section className={styles.section} aria-labelledby="familiar">
          <div className={styles.wrap}>
            <h2 id="familiar">Maybe this sounds familiar.</h2>
            <div className={styles.scenes}>
              {SCENES.map((scene) => (
                <blockquote key={scene} className={styles.scene}>
                  {scene}
                </blockquote>
              ))}
            </div>
            <p className={styles.reveal}>
              <b>You’re not lazy, and you’re not broken.</b> You’re protecting something. Usually it’s a belief
              about yourself that you’ve never said out loud, like “If I stop being the one who knows, I’ll have no
              value here.”
            </p>
          </div>
        </section>

        <section className={styles.section} aria-labelledby="feels">
          <div className={cx(styles.wrap, styles.shift)}>
            <div>
              <h2 id="feels">What changing feels like.</h2>
              <ol className={styles.steps}>
                {STEPS.map((step) => (
                  <li key={step.when}>
                    <span>{step.when}</span>
                    <div>
                      <q>{step.quote}</q>
                      <p>{step.text}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
            <RatingChart />
          </div>
        </section>

        <section className={styles.section} id="how" aria-labelledby="how-title">
          <div className={styles.wrap}>
            <h2 id="how-title">How it works.</h2>
            <div className={styles.features}>
              <Feature
                icon={<LinkedCardsIcon size={22} />}
                title="Map it"
                text="Lay out the goal, what you do instead, and the beliefs behind it. Ask for AI suggestions when you want to go deeper."
              >
                <div className={styles.mini}>Delegate more to my team</div>
                <div className={styles.mini}>I review everything myself</div>
                <div className={cx(styles.mini, styles.hot)}>If others can do my job, I’ll have no value</div>
              </Feature>
              <Feature
                icon={<FlaskIcon size={22} />}
                title="Test it"
                text="Plan small, safe experiments. Note when you fall into the pattern, and when you see evidence against the belief."
              >
                <div className={cx(styles.mini, styles.hot)}>Plan · Hand the Q3 report to Sam, no review before Friday</div>
                <div className={cx(styles.mini, styles.ok)}>Counterexample · Ana asked my view on hiring</div>
              </Feature>
              <Feature
                icon={<CalendarCheckIcon size={22} />}
                title="Check in"
                text="A short weekly check-in. Rate the belief, look back at what happened, and choose what’s next."
              >
                <div className={cx(styles.mini, styles.score)}>
                  <span>Weekly check-in</span>
                  <b>55</b>
                </div>
                <div className={styles.mini}>Bigger test next week, or keep noticing?</div>
              </Feature>
            </div>
          </div>
        </section>

        <section className={styles.section}>
          <div className={cx(styles.wrap, styles.trust)}>
            <div className={styles.trustCard}>
              <BookIcon size={28} />
              <h3>
                Built on a proven method.
                <a className={styles.footnote} href="#disclaimer" aria-label="See the note in the footer">
                  *
                </a>
              </h3>
              <p>
                Based on Immunity to Change, developed by Robert Kegan and Lisa Laskow Lahey at Harvard, and used by
                coaches and organizations for over 20 years.
              </p>
            </div>
            <div className={styles.trustCard}>
              <LockIcon size={28} />
              <h3>Private by default.</h3>
              <p>Your map is saved on your device. No account, no tracking. You decide when to use AI suggestions.</p>
            </div>
          </div>
        </section>

        <section className={cx(styles.section, styles.coachSection)} id="coaches" aria-labelledby="coaches-title">
          <div className={styles.wrap}>
            <div className={styles.coach}>
              <div>
                <h2 id="coaches-title">For coaches: keep the work going between sessions.</h2>
                <p>
                  Your clients build the map in one session. Changing takes weeks. Give your clients a simple place to
                  test their big assumptions, and come to each session knowing what they learned.
                </p>
                <a className={styles.coachButton} href={COACH_PILOT_HREF}>
                  Join the coach pilot
                </a>
              </div>
              <ul>
                {COACH_POINTS.map((point) => (
                  <li key={point.text}>
                    <span>
                      {point.text}
                      {point.pilot ? <em>In pilot</em> : null}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        <section className={cx(styles.wrap, styles.close)}>
          <h2>
            Start testing the beliefs you hold <em className={styles.pop}>about yourself</em>.
          </h2>
          <PillLink href="/map">Start your map</PillLink>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}

function Feature({ icon, title, text, children }: { icon: ReactNode; title: string; text: string; children: ReactNode }) {
  return (
    <div className={styles.feature}>
      <div className={styles.shot} aria-hidden="true">
        {children}
      </div>
      <div className={styles.featureText}>
        <h3>
          {icon}
          {title}
        </h3>
        <p>{text}</p>
      </div>
    </div>
  );
}

/** An example belief rating falling over six weeks, with the moments logged beneath it. */
function RatingChart() {
  const ratings = [80, 75, 70, 55, 50, 40];
  const x = (i: number) => 50 + i * 78;
  const y = (v: number) => 160 - v * 1.4;
  const counter = [230, 330];
  const pattern = [90, 160, 400];
  return (
    <figure className={styles.chart}>
      <figcaption>“If others can do my job, I’ll have no value here.”</figcaption>
      <div className={styles.number}>
        <strong>40</strong>
        <small>How true it feels, down from 80</small>
      </div>
      <svg viewBox="0 0 460 190" role="img" aria-label="Rating over six weeks: 80, 75, 70, 55, 50, 40">
        <g className={styles.grid}>
          <line x1="20" y1="20" x2="450" y2="20" />
          <line x1="20" y1="90" x2="450" y2="90" />
          <line x1="20" y1="160" x2="450" y2="160" />
        </g>
        <g className={styles.axis}>
          <text x="0" y="24">100</text>
          <text x="6" y="94">50</text>
          <text x="12" y="164">0</text>
          <text x="40" y="184">Wk 1</text>
          <text x="410" y="184">Wk 6</text>
        </g>
        <polyline className={styles.line} points={ratings.map((v, i) => `${x(i)},${y(v)}`).join(' ')} />
        <g className={styles.dots}>
          {ratings.map((v, i) => (
            <circle key={i} cx={x(i)} cy={y(v)} r={i === ratings.length - 1 ? 5.5 : 4} />
          ))}
        </g>
        <g className={styles.counter}>
          {counter.map((cx) => (
            <circle key={cx} cx={cx} cy="140" r="5" />
          ))}
        </g>
        <g className={styles.pattern}>
          {pattern.map((cx) => (
            <circle key={cx} cx={cx} cy="140" r="5" />
          ))}
        </g>
      </svg>
      <div className={styles.legend}>
        <span>
          <i className={styles.keyRating} />
          Your rating
        </span>
        <span>
          <i className={styles.keyCounter} />
          Counterexamples
        </span>
        <span>
          <i className={styles.keyPattern} />
          You fell into the pattern
        </span>
      </div>
    </figure>
  );
}
