/** Puzzle player: look at the table, decide, then hear why. */
import './scenario.css';
import type { ComponentChildren } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { level } from '../content/levels.ts';
import { pickCards, positionOf, type Scenario, type ScenarioOption } from '../content/scenario.ts';
import {
  type Card,
  cardNameDe,
  cardText,
  contract,
  GAME_NAME,
  GAME_NAME_DE,
  type Game,
  type GameState,
  GRAND,
  isJack,
  legalCards,
  NULL,
  type Suit,
  sortHand,
  viewOf,
  whyIllegal,
  whyNotDeclare,
} from '../engine/index.ts';
import { Say } from '../lessons/kit.tsx';
import { Both, Label } from '../ui/both.tsx';
import { CardRef, Hand, SuitIcon } from '../ui/cards.tsx';
import { Scope } from '../ui/gloss.tsx';
import { AnswerMark } from '../ui/mark.tsx';
import { Ask } from './ask.tsx';
import { describePosition } from './describe.ts';
import { levelSteps } from './learn-next.ts';
import { markDone, markMissed, type Progress, progress, useProgress } from './progress.ts';
import {
  type Answer,
  asksForGame,
  framesAfter,
  gameOf,
  type Judged,
  judge,
  optionOrder,
  sayLabel,
  sortGame,
} from './scenario-judge.ts';
import { PuzzleTable } from './scenario-table.tsx';
import { CONTENT, InnerHead, Missing, reveal, scenarioById } from './shell.tsx';
import { Icon } from './shell-icons.tsx';
import { LevelMat } from './shell-tally.tsx';
import { text } from './shell-text.tsx';
import type { Verdict } from './train-select.ts';

/**
 * The last answer, so that a solved puzzle is still solved after its position has been played out, after a look at
 * another screen and after a reload. Only the last one: whoever comes back later wants to solve it again.
 */
interface Kept {
  id: string;
  answer: Answer;
}
const KEPT = 'reizend.answer';
let kept: Kept | null | undefined;
export function lastAnswer(id: string): Answer | null {
  if (kept === undefined) {
    kept = null;
    try {
      const x = JSON.parse(sessionStorage.getItem(KEPT) ?? 'null') as Kept | null;
      if (typeof x?.id === 'string' && typeof x.answer?.kind === 'string') kept = x;
    } catch {
      /* no store: remembered as long as the page lives */
    }
  }
  return kept?.id === id ? kept.answer : null;
}
export function keepAnswer(k: Kept | null): void {
  kept = k;
  try {
    if (k) sessionStorage.setItem(KEPT, JSON.stringify(k));
    else sessionStorage.removeItem(KEPT);
  } catch {
    /* see above */
  }
}
/** The answer is two cards of the hand: put away by the declarer, or handed on before a Ramsch. */
const twoCards = (s: Scenario): boolean => s.kind === 'discard' || s.kind === 'push';
/** The answer is something you say. */
const spoken = (s: Scenario): boolean => s.kind === 'bid' || s.kind === 'kontra';

/** Judges the remembered answer again. The puzzle may have changed since, then it starts afresh. */
function restore(s: Scenario, g: GameState): { answer: Answer; judged: Judged } | null {
  const answer = lastAnswer(s.id);
  if (!answer) return null;
  try {
    const fits =
      s.kind === 'play'
        ? answer.kind === 'play' && g.hands[0].includes(answer.card)
        : twoCards(s)
          ? answer.kind === 'discard' && answer.cards.every((c) => g.hands[0].includes(c))
          : answer.kind === 'say' && s.options.some((o) => o.pick === answer.pick);
    return fits ? { answer, judged: judge(s, g, answer) } : null;
  } catch {
    return null;
  }
}

export interface PuzzlePlayerProps {
  s: Scenario;
  /** The way on after the answer. */
  next: { label: ComponentChildren } & ({ href: string } | { onClick: () => void });
  onJudged?: (v: Verdict) => void;
  /** Ask in any case, even if this was the last puzzle answered. */
  afresh?: boolean;
}

const VERDICT: Record<Verdict, readonly [en: string, de: string]> = {
  best: ['That is the one.', 'Genau richtig.'],
  fine: ['Good enough, but there is better.', 'Geht auch, es gibt Besseres.'],
  bad: ['Not this one.', 'Das nicht.'],
};
const NOT_LIKE_THIS = ['Not like this.', 'So nicht.'] as const;

const Cards = ({ cards }: { cards: readonly Card[] }) => (
  <>
    {cards.map((c, i) => (
      <span key={c}>
        {i > 0 && ' '}
        <CardRef c={c} />
      </span>
    ))}
  </>
);

const namesDe = (cards: readonly Card[]): string => cards.map(cardNameDe).join(' und ');

/** "Play ♣A", "Kreuz-Ass spielen": what the button under the cards is about to do. */
function ConfirmText({ s, cards, game }: { s: Scenario; cards: readonly Card[]; game: Game | null }) {
  if (s.kind === 'play')
    return (
      <Both
        en={
          <>
            Play <Cards cards={cards} />
          </>
        }
        de={`${namesDe(cards)} spielen`}
      />
    );
  if (s.kind === 'push')
    return (
      <Both
        en={
          <>
            Hand on <Cards cards={cards} />
          </>
        }
        de={`${namesDe(cards)} weitergeben`}
      />
    );
  return (
    <Both
      en={
        <>
          Put <Cards cards={cards} /> away{game !== null && `, play ${nameOfGame(game)}`}
        </>
      }
      de={`${namesDe(cards)} drücken${game === null ? '' : `, ${GAME_NAME_DE[game]} spielen`}`}
    />
  );
}
const nameOfGame = (game: Game): string => (game < 4 ? GAME_NAME[game]! : GAME_NAME_DE[game]!);

/** An option in a few words: "♦A", "♣10 ♣Q away, Karo", "Say 20". */
function PickText({ s, o, g }: { s: Scenario; o: ScenarioOption; g: GameState }) {
  if (s.kind === 'play') return <Cards cards={pickCards(o.pick)} />;
  if (s.kind === 'discard') {
    const game = gameOf(o.pick);
    return (
      <>
        <Cards cards={pickCards(o.pick)} /> away
        {game !== null && (
          <>
            , play <i lang="de">{GAME_NAME_DE[game]}</i>
          </>
        )}
      </>
    );
  }
  if (s.kind === 'push')
    return (
      <>
        Hand on <Cards cards={pickCards(o.pick)} />
      </>
    );
  if (spoken(s)) {
    const { en, de } = sayLabel(o.pick, g);
    return (
      <>
        {en}
        {de && (
          <>
            , <i lang="de">{de}</i>
          </>
        )}
      </>
    );
  }
  return <>{text(o.pick)}</>;
}

/** The same in plain text, as a fact for the question to Claude. */
function plainPick(s: Scenario, o: ScenarioOption, g: GameState): string {
  if (s.kind === 'play')
    return pickCards(o.pick)
      .map((c) => cardText(c))
      .join(' ');
  if (s.kind === 'discard') {
    const game = gameOf(o.pick);
    const cards = pickCards(o.pick).map((c) => cardText(c));
    return `put ${cards.join(' ')} away${game === null ? '' : ` and play ${GAME_NAME_DE[game]}`}`;
  }
  if (s.kind === 'push')
    return `hand on ${pickCards(o.pick)
      .map((c) => cardText(c))
      .join(' ')}`;
  return spoken(s) ? sayLabel(o.pick, g).en : o.pick;
}

/** "Solve it again" starts a new player, so that nothing of the first try is left over. */
export function PuzzlePlayer(props: PuzzlePlayerProps) {
  const [round, setRound] = useState(0);
  return (
    <Round
      key={round}
      {...props}
      again={() => {
        keepAnswer(null);
        setRound(round + 1);
      }}
    />
  );
}

function Round({ s, next, onJudged, afresh, again }: PuzzlePlayerProps & { again: () => void }) {
  const g = useMemo(() => positionOf(s), [s]);
  // Only what was there when the puzzle came up counts, not the answer given in the meantime.
  const before = useMemo(() => (afresh ? null : restore(s, g)), [s, g]);
  const frames = useMemo(() => {
    try {
      return framesAfter(s, g);
    } catch {
      return []; // the question stands without the rest of the deal
    }
  }, [s, g]);
  const was = before?.answer;
  const [picked, setPicked] = useState<Card[]>(
    was?.kind === 'play' ? [was.card] : was?.kind === 'discard' ? [...was.cards] : [],
  );
  const [game, setGame] = useState<Game | null>(was?.kind === 'discard' ? was.game : null);
  const [said, setSaid] = useState<string | null>(was?.kind === 'say' ? was.pick : null);
  const [judged, setJudged] = useState<Judged | null>(before?.judged ?? null);
  const [note, setNote] = useState('');
  /** The first thought of a good player, for whoever does not know where to start. */
  const [hint, setHint] = useState(false);
  const [open, setOpen] = useState(false);
  const [past, setPast] = useState(false);
  /** Step of the rest of the deal, or null while the question is on the table. */
  const [step, setStep] = useState<number | null>(null);
  const [thoughts, setThoughts] = useState(1);
  /** The stroke this answer has earned. */
  const [fresh, setFresh] = useState(false);
  const judgedAt = useRef(0);
  const table = useRef<HTMLDivElement>(null);
  const choices = useRef<HTMLDivElement>(null);
  const verdict = useRef<HTMLHeadingElement>(null);

  const options = useMemo(() => optionOrder(s), [s]);
  const byCard = s.kind === 'play' || twoCards(s);
  const wanted = twoCards(s) ? 2 : 1;
  const needsGame = asksForGame(s);
  const legal =
    s.kind === 'play'
      ? legalCards(g.hands[0], g.trick, g.contract!.game)
      : g.hands[0].filter((c) => s.kind !== 'push' || !isJack(c));

  const answer = (a: Answer): void => {
    if (judged) return;
    const j = judge(s, g, a);
    const { done, missed } = progress();
    judgedAt.current = Date.now();
    keepAnswer({ id: s.id, answer: a });
    setJudged(j);
    setNote('');
    // An open list of tricks would push the verdict off the screen.
    setPast(false);
    setFresh(j.verdict !== 'bad' && (!done[s.id] || !!missed[s.id]));
    if (j.verdict === 'bad') markMissed(s.id);
    else markDone(s.id);
    onJudged?.(j.verdict);
  };
  const confirm = (): void => {
    if (s.kind === 'play') answer({ kind: 'play', card: picked[0]! });
    else answer({ kind: 'discard', cards: [picked[0]!, picked[1]!], game });
  };
  const pick = (c: Card): void => {
    if (!legal.includes(c)) {
      setNote(
        s.kind === 'push'
          ? 'Jacks stay with you. That is the usual rule.'
          : (whyIllegal(c, g.hands[0], g.trick, g.contract!.game) ?? ''),
      );
      return;
    }
    setNote('');
    if (s.kind === 'play' && picked[0] === c) confirm();
    else if (picked.includes(c)) setPicked(picked.filter((x) => x !== c));
    else setPicked([...picked, c].slice(-wanted));
  };

  // The question has done its work: bring the table to the top, so that the reasons appear right below it. The button
  // that had the focus is gone, so the keyboard goes on from the verdict.
  useEffect(() => {
    if (!judged || judged === before?.judged) return;
    reveal((byCard ? table : choices).current);
    verdict.current?.focus({ preventScroll: true });
  }, [judged, byCard, before]);

  /** "Next" takes the place of "Play": the second tap of a double tap must not skip the reasons. */
  const tooSoon = (): boolean => Date.now() - judgedAt.current < 500;

  /** What the learner did, in plain words. */
  const chosen = (): string => {
    if (s.kind === 'play') return cardText(picked[0]!);
    if (twoCards(s))
      return `${picked.map((c) => cardText(c)).join(' ')} ${s.kind === 'push' ? 'handed on' : 'away'}${game === null ? '' : `, ${GAME_NAME_DE[game]}`}`;
    return spoken(s) ? sayLabel(said ?? '', g).en : (said ?? '');
  };

  const frame = step === null ? null : frames[step]!;
  const shown = frame?.state ?? g;
  const show = (n: number | null): void => {
    setStep(n);
    setPast(false);
    reveal(table.current);
  };
  const bestCards = judged && byCard ? pickCards(judged.best.pick) : [];
  const words = twoCards(s) && judged?.verdict === 'bad' ? NOT_LIKE_THIS : VERDICT[judged?.verdict ?? 'best'];
  const ready = picked.length === wanted && (!needsGame || game !== null);
  const prompt =
    picked.length === 0
      ? s.kind === 'play'
        ? 'Tap the card you would play'
        : `Tap two cards${s.kind === 'push' ? ' to hand on' : needsGame && game === null ? ' and choose a game' : ''}`
      : picked.length < wanted
        ? 'One more card'
        : 'Now choose the game';
  /** What to do next, why a card is not allowed, or the hint. */
  const help = (
    <>
      {(byCard || hint) && (
        <p aria-live="polite" class={note || hint ? 'pz-note' : undefined}>
          {note ? (
            text(note)
          ) : hint ? (
            <>
              <b>
                <Both en="First thought:" de="Erster Gedanke:" side />
              </b>{' '}
              {text(s.think[0]!)}
            </>
          ) : (
            prompt
          )}
        </p>
      )}
      {!hint && s.think.length > 1 && (
        <button type="button" class="pz-hint" onClick={() => setHint(true)}>
          <Label en="Hint" />
        </button>
      )}
    </>
  );

  return (
    <Scope class={`pz${judged ? ' is-judged' : ''}`}>
      <div class="pz-ask">
        <p>{text(s.situation)}</p>
        <h2>{text(s.question)}</h2>
      </div>

      <div class="pz-left" ref={table}>
        <PuzzleTable
          g={shown}
          trick={frame?.trick ?? null}
          open={open}
          past={past}
          covered={s.level === 'ouvert' && !judged}
          onPast={() => setPast(!past)}
          hand={
            frame ? (
              shown.hands[0].length > 0 ? (
                <Hand
                  cards={sortHand(shown.hands[0], sortGame(shown))}
                  size="var(--hand, 66px)"
                  label="your hand"
                />
              ) : (
                <p class="cap pz-empty">All cards are played.</p>
              )
            ) : (
              <Hand
                cards={sortHand(g.hands[0], sortGame(g))}
                size="var(--hand, 66px)"
                label="your hand"
                onPick={byCard && !judged ? pick : undefined}
                picked={picked}
                win={bestCards}
                dim={byCard && !judged ? g.hands[0].filter((c) => !legal.includes(c)) : []}
              />
            )
          }
          foot={
            frame && (
              <div class="pz-steps">
                <p aria-live="polite">{text(frame.text)}</p>
                <div class="a-row">
                  <button type="button" class="btn" onClick={() => setStep(step! > 0 ? step! - 1 : null)}>
                    <Label en="Back" />
                  </button>
                  {step! < frames.length - 1 ? (
                    <button type="button" class="btn primary" onClick={() => setStep(step! + 1)}>
                      <Label en="Next trick" />
                    </button>
                  ) : (
                    <button type="button" class="btn primary" onClick={() => show(null)}>
                      <Label en="Back to the question" />
                    </button>
                  )}
                  <span class="num">
                    {step! + 1} of {frames.length}
                  </span>
                </div>
              </div>
            )
          }
        />
      </div>

      <div class="pz-right">
        {!byCard && (
          <div class="opts" ref={choices}>
            {options.map((o) => {
              const mark = !judged
                ? null
                : o.verdict === 'best'
                  ? 'right'
                  : o.pick === said
                    ? o.verdict === 'fine'
                      ? 'okay'
                      : 'wrong'
                    : 'off';
              return (
                <button
                  key={o.pick}
                  type="button"
                  class={`opt${mark ? ` ${mark}` : ''}`}
                  data-pick={o.pick}
                  aria-disabled={judged ? 'true' : undefined}
                  onClick={() => {
                    if (judged) return;
                    setSaid(o.pick);
                    answer({ kind: 'say', pick: o.pick });
                  }}
                >
                  {spoken(s) ? <BidText pick={o.pick} g={g} /> : <span>{text(o.pick)}</span>}
                  {mark && mark !== 'off' && <AnswerMark is={mark} />}
                </button>
              );
            })}
          </div>
        )}
        {!byCard && !judged && <div class="pz-prompt">{help}</div>}
        {needsGame && !judged && (
          <GamePicker
            g={g}
            value={game}
            onPick={(x) => {
              setNote('');
              setGame(x);
            }}
            onRefuse={setNote}
          />
        )}

        <div class="pz-verdict" aria-live="polite">
          {judged && (
            <>
              {fresh && <Stroke s={s} />}
              <h2 class={`is-${judged.verdict}`} ref={verdict} tabIndex={-1}>
                <Both en={words[0]} de={words[1]} side />
              </h2>
              <p>{text(judged.why)}</p>
              {judged.verdict !== 'best' && (
                <p>
                  <b>
                    <Both en="Better:" de="Besser:" side /> <PickText s={s} o={judged.best} g={g} />
                    {/[.?]$/.test(judged.best.pick) ? '' : '.'}
                  </b>{' '}
                  {text(judged.best.why)}
                </p>
              )}
            </>
          )}
        </div>

        {judged && (
          <>
            <Others s={s} g={g} judged={judged} />
            <div class="think">
              <h3>
                <Both en="How a player gets there" de="So denkt ein Spieler" side />
              </h3>
              <ol aria-live="polite">
                {s.think.slice(0, thoughts).map((t) => (
                  <li key={t}>{text(t)}</li>
                ))}
              </ol>
              {thoughts < s.think.length && (
                <button type="button" class="btn" onClick={() => setThoughts(thoughts + 1)}>
                  <Label en="Next thought" />
                </button>
              )}
            </div>
            <p class="keep pz-keep">{text(s.takeaway)}</p>
            {s.say && <Say id={s.say} />}
            <section class="pz-more">
              <h3>
                <Both en="Look behind the cards" de="Hinter die Karten schauen" side />
              </h3>
              <div class="a-row">
                <button
                  type="button"
                  class="btn"
                  aria-pressed={open}
                  onClick={() => {
                    setOpen(!open);
                    if (!open) reveal(table.current);
                  }}
                >
                  <Label en={open ? 'Hide their cards' : 'Show all cards'} />
                </button>
                {frames.length > 0 && step === null && (
                  <button type="button" class="btn" onClick={() => show(0)}>
                    <Label en="Watch the rest" />
                  </button>
                )}
                <a class="btn" href={`#play-${s.id}`}>
                  <Label en="Play it out" />
                </a>
                <button type="button" class="btn" onClick={again}>
                  <Label en="Solve it again" />
                </button>
              </div>
            </section>
            <Ask
              key={s.id}
              facts={() =>
                [
                  describePosition(viewOf(g, 0)),
                  `The question of the puzzle: ${s.question}`,
                  `The learner chose: ${chosen()} (${judged.verdict === 'best' ? 'right' : judged.verdict === 'fine' ? 'playable' : 'wrong'}).`,
                  `Best choice: ${plainPick(s, judged.best, g)}. Why: ${judged.best.why}`,
                  `Takeaway: ${s.takeaway}`,
                ].join('\n')
              }
            />
          </>
        )}
      </div>

      {judged ? (
        <div class="pz-bar">
          {'href' in next ? (
            <a
              class="btn primary"
              href={next.href}
              onClick={(e) => {
                if (tooSoon()) e.preventDefault();
              }}
            >
              {next.label}
            </a>
          ) : (
            <button
              type="button"
              class="btn primary"
              onClick={() => {
                if (!tooSoon()) next.onClick();
              }}
            >
              {next.label}
            </button>
          )}
        </div>
      ) : (
        byCard && (
          <div class="pz-bar">
            {(!ready || note) && <div class="pz-prompt">{help}</div>}
            {ready && (
              <button type="button" class="btn primary" onClick={confirm}>
                <ConfirmText s={s} cards={picked} game={game} />
              </button>
            )}
          </div>
        )
      )}
    </Scope>
  );
}

const BidText = ({ pick, g }: { pick: string; g: GameState }): ComponentChildren => {
  const { en, de } = sayLabel(pick, g);
  return (
    <>
      <b>{en}</b>
      {de && (
        <span class="opt-de" lang="de">
          {de}
        </span>
      )}
    </>
  );
};

/** The six games to choose from after picking up the skat. */
const GAME_CHOICES = [0, 1, 2, 3, GRAND, NULL] as const;

function GamePicker({
  g,
  value,
  onPick,
  onRefuse,
}: {
  g: GameState;
  value: Game | null;
  onPick: (x: Game) => void;
  /** Called with the reason when a game is not possible. */
  onRefuse: (why: string) => void;
}) {
  const two = g.hands[0].slice(0, 2);
  return (
    <fieldset class="seg pz-games">
      <legend>
        <Both en="And what do you play?" de="Und was spielst du?" side />
      </legend>
      {GAME_CHOICES.map((x) => {
        // Null has a fixed value; if the bid was higher, it is not on offer.
        const no = whyNotDeclare(g, contract(x), two);
        return (
          <button
            key={x}
            type="button"
            aria-pressed={value === x}
            aria-disabled={no ? 'true' : undefined}
            onClick={() => (no ? onRefuse(no) : onPick(x))}
          >
            {x < 4 && <SuitIcon suit={x as Suit} />}
            <span lang="de">{GAME_NAME_DE[x]}</span>
          </button>
        );
      })}
    </fieldset>
  );
}

/** The mat of the level, with one stroke more than before. */
function Stroke({ s }: { s: Scenario }) {
  const steps = levelSteps(s.level, useProgress(), CONTENT);
  const done = steps.filter((x) => x.state === 'done').length;
  return (
    <LevelMat
      id={s.level}
      steps={steps}
      fresh={s.id}
      label={`One more stroke on the mat: ${done} of ${steps.length} in level ${level(s.level).n}.`}
    />
  );
}

/** What speaks against the choices the learner did not make. */
function Others({ s, g, judged }: { s: Scenario; g: GameState; judged: Judged }) {
  const rest = s.options.filter((o) => o !== judged.option && o !== judged.best);
  if (!rest.length) return null;
  return (
    <details class="pz-others">
      <summary>
        <Both en="What about the others?" de="Und die anderen?" side />
        <Icon name="next" />
      </summary>
      <dl>
        {rest.map((o) => (
          <div key={o.pick}>
            <dt>
              <PickText s={s} o={o} g={g} />
              {o.verdict !== 'bad' && (
                <span class="pz-tag">
                  {o.verdict === 'best' ? (
                    <Both en="as good" de="genauso gut" side />
                  ) : (
                    <Both en="playable" de="geht auch" side />
                  )}
                </span>
              )}
            </dt>
            <dd>{text(o.why)}</dd>
          </div>
        ))}
      </dl>
    </details>
  );
}

/** The next puzzle of the same level that is not solved yet, looking forward first. */
export function nextPuzzle(id: string, p: Progress, all = CONTENT.scenarios): string | null {
  const me = all.find((x) => x.id === id);
  const list = all.filter((x) => x.level === me?.level);
  const here = list.findIndex((x) => x.id === id);
  const order = [...list.slice(here + 1), ...list.slice(0, Math.max(0, here))];
  return order.find((x) => !p.done[x.id] || p.missed[x.id])?.id ?? null;
}

export function PuzzleScreen({ id }: { id: string }) {
  const p = useProgress();
  const s = scenarioById(id);
  if (!s) return <Missing what="puzzle" />;
  const l = level(s.level);
  const list = CONTENT.scenarios.filter((x) => x.level === s.level);
  const to = nextPuzzle(id, p);
  // After the last new puzzle the way leads back to those that went wrong. Say so, or it looks like a mistake.
  const back = to && p.missed[to] ? scenarioById(to) : null;
  return (
    <div class={`ipage lv-${s.level}`}>
      <InnerHead
        back={`#train-${s.level}`}
        backLabel={`Back to level ${l.n}`}
        title={s.title}
        titleDe={s.titleDe}
      >
        {list.findIndex((x) => x.id === id) + 1} of {list.length}
      </InnerHead>
      <PuzzlePlayer
        key={id}
        s={s}
        next={
          to
            ? {
                label: back ? (
                  <Both en={`Win back: ${back.title}`} de={`Noch einmal: ${back.titleDe}`} />
                ) : (
                  <Label en="Next puzzle" />
                ),
                href: `#puzzle-${to}`,
              }
            : {
                label: <Both en={`Back to level ${l.n}`} de={`Zurück zu Stufe ${l.n}`} />,
                href: `#train-${s.level}`,
              }
        }
      />
    </div>
  );
}

export const VerdictIcon = ({ v }: { v: Verdict }) => (
  <span
    class={`mx-mark is-${v}`}
    role="img"
    aria-label={{ best: 'right', fine: 'playable', bad: 'missed' }[v]}
  >
    <Icon name={v === 'bad' ? 'close' : 'done'} />
  </span>
);
