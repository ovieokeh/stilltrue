import Link from 'next/link';
import styles from './Logo.module.css';

/**
 * The StillTrue mark, followed by the wordmark (hidden on narrow screens).
 * The mark is a brain: the left half solid, the right half dotted, with a question mark.
 * Source: brand/stilltrue-text.svg, with thicker strokes so it reads at 26px.
 */
export function Logo() {
  return (
    <Link href="/" className={styles.logo} aria-label="StillTrue home">
      <svg className={styles.mark} width="26" height="26" viewBox="124 80 264 264" aria-hidden="true" focusable="false">
        <g transform="translate(0,-10)" fill="none" strokeLinecap="round" strokeLinejoin="round">
          <g strokeWidth={11}>
            <path d="M256 125L256 305" />
            <path d="M256 135C256 100,200 95,188 135C150 135,140 180,162 205C132 215,132 265,166 275C155 308,195 335,224 318C235 335,256 325,256 305" />
            <path d="M188 135C188 165,225 165,228 140" />
            <path d="M176 175C195 198,232 190,232 162" />
            <path d="M256 232C245 202,198 198,190 232" />
            <path d="M224 318C248 298,240 250,202 252C185 253,182 272,196 282" />
          </g>
          <g strokeWidth={10} strokeDasharray="4 14">
            <path d="M256 135C256 100,312 95,324 135C362 135,372 180,350 205C378 215,378 260,348 272" />
            <path d="M256 305C268 332,298 335,312 318" />
            <path d="M324 135C324 168,286 168,282 142" />
            <path d="M336 175C318 198,282 190,282 162" />
            <path d="M256 232C268 202,312 198,322 228" />
            <path d="M288 262C272 275,275 302,294 310" />
          </g>
          <g className={styles.query}>
            <path d="M321 308C321 294,325 288,333 280C339 274,341 268,338 261C335 255,326 254,320 258C317 260,319 264,320 268C321 273,316 277,311 277C305 277,302 272,303 266C304 254,316 246,330 246C345 246,355 255,355 267C355 280,344 287,334 293C329 296,327 301,327 308Z" />
            <circle cx="324" cy="326" r="8.5" />
          </g>
        </g>
      </svg>
      <span className={styles.word} aria-hidden="true">
        <i>Still</i>True
      </span>
    </Link>
  );
}
