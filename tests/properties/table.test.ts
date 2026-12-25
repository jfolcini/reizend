/**
 * The table as a machine (src/app/play/table.ts): any order of things that can happen to it, with players who answer late,
 * differently, or never. See room.ts for what has to hold at every moment.
 */
import * as fc from 'fast-check';
import { describe } from 'vitest';
import { owesAnswer, WISHES } from '../../src/app/play/state.ts';
import { type Action, apply, type GameState, newGame, toAct } from '../../src/engine/index.ts';
import { decide, SEATS } from './arbitraries.ts';
import { act, choice, HOUSES, manner, pick, takeBack } from './learner.ts';
import { forAll } from './property.ts';
import { Room } from './room.ts';
import { everything } from './rulebook.ts';

/** What the test remembers by itself. The room keeps the rest. */
interface Model {
  asleep: boolean;
}
type Deed = (room: Room, n: number, m: Model) => void | Promise<void>;

/** One thing that happens at the table, with a number that says how. Everything can happen at any time. */
class Command implements fc.AsyncCommand<Model, Room> {
  private readonly name: string;
  private readonly n: number;

  constructor(name: string, n: number) {
    this.name = name;
    this.n = n;
  }

  check(): boolean {
    return true;
  }
  async run(m: Model, room: Room): Promise<void> {
    await DEEDS[this.name]!(room, this.n, m);
    await room.breathe();
    room.inspect();
  }
  toString(): string {
    return `${this.name}(${this.n})`;
  }
}

/** Plays like a sensible learner until the deal is over. */
async function playOut(room: Room, n: number): Promise<void> {
  const { table } = room;
  for (let i = 0; i < 80; i++) {
    await room.settle();
    const { game: g, quiz } = table.state;
    if (!g || table.over) return;
    if (quiz) {
      table.answer((n + i) % quiz.q.options.length);
      table.closeQuiz();
    } else if (owesAnswer(table.state)) table.playOn();
    else act(table, choice(g, i % 7 === n % 7 ? n : 1));
  }
  throw new Error('The deal does not end.');
}

/** Somewhere in the middle of a deal in which everybody has done the plainest thing. */
function position(n: number): GameState {
  let g = newGame(n, pick(SEATS, n));
  for (let i = 0; i < n % 25 && g.phase !== 'done'; i++)
    g = apply(g, decide(g, 0, { ...manner, auction: 'alone' }));
  return g;
}

/** What may be said out of turn, the first two by the learner. The others are for somebody else to say. */
const OUT_OF_TURN: readonly Action[] = [
  { type: 'kontra', seat: 0 },
  { type: 're' },
  { type: 'concede' },
  { type: 'kontra', seat: 1 },
  { type: 'kontra', seat: 2 },
];

/** The table and those who sit at it. */
const AT_THE_TABLE: Record<string, Deed> = {
  act({ table }, n) {
    const g = table.state.game;
    const mine = g && toAct(g) === 0 && g.phase !== 'done';
    act(table, mine ? choice(g, n) : { type: 'pass' });
  },
  tryAnything({ table }, n) {
    const g = table.state.game;
    if (g) act(table, pick(everything(g), n * 7));
  },
  speakUp({ table }, n) {
    if (table.state.game) act(table, pick(OUT_OF_TURN, n));
  },
  playOn: ({ table }) => table.playOn(),
  takeBack({ table }) {
    takeBack(table);
  },
  waver({ table }) {
    const same = takeBack(table);
    if (same) act(table, same);
  },
  rewind({ table }, n) {
    const moves = table.state.deal?.moves ?? [];
    if (moves.length > 0) table.rewind(pick(moves, n).id);
  },
  hurry: ({ table }) => table.hurry(),
  hush: ({ table }, n) => table.hush(pick(table.state.bubbles, n)?.n ?? n),
  nudge: ({ table }) => table.nudge(),
  answer({ table }, n) {
    table.answer(n % 4);
  },
  closeQuiz: ({ table }) => table.closeQuiz(),
};

/** What is chosen before, between and after the deals. */
const AROUND_IT: Record<string, Deed> = {
  deal({ table }, n) {
    void table.next(n % 3 === 0 ? {} : { seed: n });
  },
  puzzle({ table }, n, m) {
    const start = n % 2 === 0;
    m.asleep ||= !start;
    table.playFrom(position(n), start);
  },
  again: ({ table }) => table.again(),
  playAs: ({ table }, n) => table.playAs(n % 2 ? 1 : 2),
  leave: ({ table }) => table.leave(),
  prefs({ table }, n) {
    table.setPrefs({ wish: pick(WISHES, n), test: n % 3 === 0 });
  },
  settings(room, n) {
    room.settings = {
      ...room.settings,
      auction: n % 3 === 0 ? 'skip' : 'bid',
      strength: pick(['beginner', 'club', 'master'], n),
      house: pick(HOUSES, n >> 2),
      chatter: n % 5 > 0,
      suitsOnly: n % 2 > 0,
    };
  },
  clearSheet: ({ table }) => table.clearSheet(),
  sleep({ table }, _n, m) {
    m.asleep = true;
    table.sleep();
  },
  wake({ table }, _n, m) {
    m.asleep = false;
    table.wake();
  },
  reload(room, _n, m) {
    m.asleep = false;
    room.reload();
  },
};

/** The players and the clock. */
const THE_OTHERS: Record<string, Deed> = {
  reply({ questions }, n) {
    if (questions.length > 0) pick(questions, n >> 4).answer(n % 16);
  },
  refuse({ questions }, n) {
    if (questions.length > 0) pick(questions, n).refuse();
  },
  wait: (room, n) => room.wait(pick([10, 20, 40, 100, 500, 2000], n)),
  async settle(room, _n, m) {
    await room.settle();
    room.inspectRest(m.asleep);
  },
};
/** A learner who does nothing else for a while. */
const PLAY_OUT: Record<string, Deed> = {
  async playOut(room, n, m) {
    if (!m.asleep) await playOut(room, n);
  },
};

const DEEDS = { ...AT_THE_TABLE, ...AROUND_IT, ...THE_OTHERS, ...PLAY_OUT };
const command = (name: string): fc.Arbitrary<Command> =>
  fc.nat({ max: 999 }).map((n) => new Command(name, n));
/**
 * Two kinds of evenings: a restless one, in which hardly anybody waits for anybody, and one in which deals are played to
 * the end. To what always happens comes a small portion of the rest: with fewer kinds of events those that are left meet
 * each other more often, and that is where the races are.
 */
const eveningsWith = (always: string): fc.Arbitrary<Iterable<fc.AsyncCommand<Model, Room>>> =>
  fc
    .subarray(Object.keys(DEEDS), { minLength: 1, maxLength: 5 })
    .chain((names) =>
      fc.commands([...always.split(' '), ...names].map(command), { maxCommands: 60, size: 'max' }),
    );
const evenings = fc.oneof(
  { weight: 2, arbitrary: eveningsWith('act reply wait deal') },
  { weight: 1, arbitrary: eveningsWith('act act reply reply wait settle settle deal playOut speakUp') },
);

/** How the evening begins: whose cards, whose rules, and what the learner wants. */
const beginnings = fc.record(
  {
    seed: fc.nat(),
    house: fc.constantFrom(...HOUSES),
    auction: fc.constantFrom('bid', 'bid', 'skip'),
    chatter: fc.boolean(),
    test: fc.boolean(),
    // One hand in a hundred wants to be a Null, so that shuffling takes its time.
    wish: fc.oneof(
      { weight: 14, arbitrary: fc.constantFrom(...WISHES.filter((w) => w !== 'null')) },
      { weight: 1, arbitrary: fc.constant('null') },
    ),
  },
  { noNullPrototype: true },
);
type Beginning = typeof beginnings extends fc.Arbitrary<infer B> ? B : never;

/** Sits down, lets everything happen in turn, and looks at the table again when it has come to rest. */
async function evening(b: Beginning, events: Iterable<fc.AsyncCommand<Model, Room>>): Promise<void> {
  const { house, auction, chatter, test, wish } = b;
  const room = new Room(b.seed, { house, auction, chatter }, { test, wish });
  const model: Model = { asleep: false };
  try {
    await fc.asyncModelRun(() => ({ model, real: room }), events);
    await room.settle();
    room.inspectRest(model.asleep);
  } finally {
    room.leaveForGood();
  }
}

/** An evening as a failure prints it: "deal(860),playOut(92)". */
const script = (text: string): Command[] =>
  [...text.matchAll(/(\w+)\((\d+)\)/g)].map(([, name, n]) => new Command(name!, Number(n)));
const PLAIN: Beginning = {
  seed: 0,
  house: HOUSES[0]!,
  auction: 'bid',
  chatter: false,
  test: false,
  wish: 'any',
};

describe('the table', () => {
  forAll(
    'keeps its cards, its sheet and its word, whatever happens and in whatever order',
    [beginnings, evenings],
    evening,
    {
      runs: 100,
      examples: [
        // The learner could give up for a declarer across the table.
        [{ ...PLAIN, auction: 'skip' }, script('deal(0),settle(0),speakUp(2)')],
        // The dealer went on asking about cards that nobody was waiting for any more, and forgot what had been said since.
        [{ ...PLAIN, wish: 'alone' }, script('deal(0),leave(0),settle(0)')],
        // The cards came although the table had said that nobody was shuffling.
        [{ ...PLAIN, wish: 'ramsch' }, script('deal(0),wake(0),reply(0)')],
        // The answer to the last deal was laid into the next one.
        [PLAIN, script('deal(0),puzzle(241),settle(0)')],
        // A puzzle begins in the middle, and after a reload it began with the first word.
        [PLAIN, script('puzzle(1),reload(0)')],
        // Asked twice, a regular gave two answers, and the later one counted from then on.
        [PLAIN, script('deal(187),again(0),reply(55),playOut(0),again(0),wait(0)')],
      ],
    },
  );
});
