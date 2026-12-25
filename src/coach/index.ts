/**
 * The coach. The simulation knows which card is best; the coach knows why, in the words a club player would use.
 * It only ever looks at a `View`. See docs/coach.md.
 */
export { type BidPlan, bidPlan, explainBid, explainDeclare, explainSkat, reviewDeclare } from './bids.ts';
export { explainKontra, reviewKontra } from './kontra.ts';
export { explainPlay, reviewPlay, settle } from './play.ts';
export { explainPush, reviewPush } from './push.ts';
export { situation } from './situation.ts';
export { type Counts, type Habit, type Summary, summarize } from './summary.ts';
export * from './types.ts';
