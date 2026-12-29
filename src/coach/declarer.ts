/** Playing alone: how the declarer brings 61 home. Sections 5 and 7 of docs/knowledge.md. */
import {
  type Card,
  cap,
  isDud,
  isFull,
  isJack,
  isVoid,
  pointsOf,
  R10,
  RA,
  RK,
  rankOf,
  type Seat,
  type Suit,
  suitOf,
  TRUMP,
} from '../engine/index.ts'
import { behind, ledName } from './both.ts'
import { foesMayTrump, held, lineOf, sidesOf, winnersOf } from './judge.ts'
import type { Maxim } from './maxim.ts'
import { goesRound } from './odds.ts'
import {
  after,
  foeTakes,
  higherOut,
  isBoss,
  isGrand,
  isNull,
  isSuitGame,
  isTrumpCard,
  mayHold,
  mineOf,
  outOf,
  type Pos,
} from './read.ts'
import {
  cards,
  count,
  howOften,
  num,
  odds,
  onlyOdds,
  pts,
  suitName,
  suitOne,
  t,
  vary,
  who,
} from './words.ts'

const alone = (p: Pos): boolean => p.solo && !isNull(p) && p.legal.length > 1
const leads = (p: Pos): boolean => alone(p) && p.turn === 0
const follows = (p: Pos): boolean => alone(p) && p.turn > 0
const foes = (p: Pos): Seat[] => ([0, 1, 2] as Seat[]).filter((s) => s !== p.me)
/** My trumps that beat everything still out. */
const topRun = (p: Pos): Card[] => p.trumps.filter((c) => isBoss(p, c))
const pct = (x: number): string => `${Math.round(100 * x)}%`
const areOut = (n: number, what = 'trump'): string =>
  `${cap(count(n, `${what} is`, `${what}s are`))} still out`
const CJ: Card = 3 * 8 + 7

const drawTop: Maxim = {
  id: 'draw-trumps',
  rule: 'With the highest trumps in hand, draw trumps before anything else.',
  level: 'kreuz',
  saying: 'trumpf-seele',
  look(p) {
    if (!leads(p) || !foesMayTrump(p)) return null
    const run = topRun(p)
    const out = p.trumpsOut.length
    // My last trump goes too if it pulls their last one and leaves my winners free to run.
    const clears = out === 1 && sidesOf(p).some((c) => isBoss(p, c) && pointsOf(c) >= 3)
    if (run.length === 0 || (p.trumps.length < 2 && !clears)) return null
    // Drawing makes sense if my trumps outlast theirs, or if the pull itself clears the way.
    const enough = p.trumps.length >= out || p.trumps.length >= 5
    if (!enough && run.length < 2) return null
    const two = !foes(p).some((f) => isVoid(p.k, f, TRUMP))
    // ♣J and one lower jack in a Grand, the two others somewhere: they lie one and one in 10 of 19 deals.
    const once = isGrand(p) && two && out === 2 && p.trumps.length === 2 && p.k.skatPoints !== null
    const weight = once ? 0.6 : isGrand(p) ? 0.5 : run.length >= 2 ? 0.8 : 0.5
    return {
      pro: run,
      also: (c) => isTrumpCard(p, c),
      weight,
      saying: run.length >= 2 && run.every(isJack) ? 'grosse-kleine' : 'trumpf-seele',
      why: (c) =>
        out === 1
          ? `One trump is still out and ${t(c)} beats it. Pull it, and your side cards are safe.`
          : out === 2
            ? `${t(c)} beats both trumps that are out. ${
                once
                  ? 'In about half of all deals both fall at once. If only one does, stop and keep your last jack.'
                  : two
                    ? 'With luck it pulls them in one go.'
                    : 'Draw them one by one, and your side cards are safe.'
              }`
            : vary(p, 'dt', [
                `${areOut(out)} and ${t(c)} beats them all. Draw them: each of yours pulls ${two ? 'up to two' : 'one'} of theirs.`,
                `Draw trumps while you hold the highest. ${cap(num(out))} are out, and every one you pull can no longer hit your side cards.`,
                `${t(c)} pulls ${two ? 'up to two' : 'one'} of the ${num(out)} trumps that are out, and nobody can take the trick.`,
              ]),
      head: () => 'draw trumps',
      think: (c) => [
        `How many trumps are out? ${cap(num(out))}: ${isGrand(p) ? 'four jacks' : 'eleven'} minus mine and the ones that fell.`,
        `${t(c)} beats ${out === 1 ? 'it' : 'all of them'}, so drawing costs me nothing.`,
      ],
    }
  },
}

/** A trump from the middle while the highest are mine. */
const drawHigh: Maxim = {
  id: 'draw-from-the-top',
  rule: 'Draw from the top as long as the highest trumps are yours.',
  level: 'kreuz',
  look(p) {
    if (!leads(p) || !foesMayTrump(p)) return null
    const run = topRun(p)
    const con = p.trumps.filter((c) => !run.includes(c))
    if (run.length < 2 || con.length === 0) return null
    return {
      pro: [],
      con,
      weight: 0.4,
      why: () => '',
      but: (c) =>
        `${t(c)} can be beaten by ${cards(higherOut(p, c).slice(0, 3), 'or')}. ${t(run[0]!)} would have pulled trumps and kept you on lead.`,
    }
  },
}

const drawLow: Maxim = {
  id: 'draw-from-below',
  rule: 'With one jack or none, draw trumps with a cheap one.',
  level: 'kreuz',
  saying: 'trumpf-seele',
  look(p) {
    if (!leads(p) || !isSuitGame(p) || p.trumps.length < 4 || p.trumpsOut.length < 2) return null
    // With two jacks or more a jack goes first: it pulls two trumps or forces out a higher one.
    if (p.trumps.filter(isJack).length >= 2) return null
    const run = topRun(p)
    if (run.length >= 2) return null
    const above = p.trumpsOut.filter(isJack)
    const low = p.trumps.filter((c) => pointsOf(c) <= 4 && !isJack(c))
    if (above.length === 0 || low.length === 0) return null
    const one = above.length === 1
    return {
      pro: low,
      con: p.trumps.filter((c) => isFull(c) && !isBoss(p, c)),
      weight: 0.58,
      why: (c) =>
        run.length > 0
          ? `Draw trumps with a cheap one, ${t(c)}, and keep ${t(run[0]!)} to get back in. ${cards(above)} ${one ? 'is' : 'are'} still out and may fall on a trick that costs you little.`
          : vary(p, 'dl', [
              `${cards(above)} ${one ? 'is' : 'are'} still out. Lead a cheap trump like ${t(c)}, so that ${one ? 'it falls' : 'they fall'} on a trick that costs you little.`,
              `Draw trumps from below: ${t(c)} makes them spend ${one ? t(above[0]!) : 'a jack'} on a trick with few points.`,
            ]),
      but: (c) =>
        `${cards(above)} ${one ? 'is' : 'are'} still out, and leading ${t(c)} puts ${pointsOf(c)} points right in front of ${one ? 'it' : 'them'}.`,
      head: () => 'draw trumps from below',
      think: (c) => [
        `${areOut(p.trumpsOut.length)}, among them ${cards(above)}.`,
        run.length > 0
          ? `${t(run[0]!)} is my way back on lead, so the pulling is done by ${t(c)}.`
          : `I cannot win every round anyway, so I pull with ${t(c)}, not with a full.`,
      ],
    }
  },
}

const forceJack: Maxim = {
  id: 'force-the-jack',
  rule: 'Use your next jack to force out the one that beats it.',
  level: 'kreuz',
  look(p) {
    if (!leads(p) || !foesMayTrump(p)) return null
    const jacks = p.trumps.filter(isJack)
    if (jacks.length === 0) return null
    const above = higherOut(p, jacks[0]!)
    // With fewer than five trumps the tempo is worth more than the jack.
    if (above.length === 0 || above.length > 2 || p.trumps.length < 5) return null
    const pro = jacks.filter((c) => higherOut(p, c).length === above.length)
    const fulls = p.trumps.filter(isFull)
    // Only one of them falls at a time. My fulls are safe afterwards if nothing else that is out beats them.
    const safe =
      above.length === 1 && fulls.every((f) => higherOut(p, f).every((x) => x === above[0]))
    return {
      pro,
      weight: 0.45,
      why: (c) =>
        `${t(c)} forces out ${cards(above, 'or')}. ${
          jacks.length > above.length
            ? 'After that the highest trumps are yours.'
            : fulls.length > 0
              ? `It costs you 2 points, ${safe ? `and ${cards(fulls)} ${fulls.length === 1 ? 'stays' : 'stay'} out of danger` : `not the ${pointsOf(fulls[0]!)} of ${t(fulls[0]!)}`}.`
              : 'It costs you 2 points and moves your other trumps up.'
        }`,
      head: () => `force out ${cards(above, 'or')}`,
      think: (c) => [
        `Only ${cards(above)} ${above.length === 1 ? 'beats' : 'beat'} my ${t(c)}.`,
        fulls.length > 0
          ? `Better ${above.length === 1 ? 'it falls' : 'one of them falls'} on a jack worth 2 points than on ${cards(fulls, 'or')} later.`
          : `${above.length === 1 ? 'It has' : 'They have'} to come out some time. Better now, while I still have trumps behind it.`,
      ],
    }
  },
}

const stopDrawing: Maxim = {
  id: 'stop-drawing',
  rule: 'Stop drawing when the defenders are out of trumps, or when only the boss is left.',
  level: 'kreuz',
  look(p) {
    if (!leads(p) || p.trumps.length === 0 || sidesOf(p).length === 0) return null
    const out = p.trumpsOut
    const none = !foesMayTrump(p)
    const bossOnly =
      !none &&
      out.length <= 2 &&
      out.every((x) => p.trumps.every((c) => higherOut(p, c).includes(x)))
    if (!none && !bossOnly) return null
    const one = out.length === 1
    return {
      pro: sidesOf(p),
      con: p.trumps,
      weight: 0.45,
      why: () =>
        none
          ? `The defenders have no trumps left. Keep yours: ${p.trumps.length === 1 ? 'it brings' : 'they bring'} you back on lead when you need it.`
          : `Only ${cards(out)} ${one ? 'is' : 'are'} out and will make ${one ? 'its trick' : 'their tricks'} anyway. Stop drawing and play your side cards.`,
      but: () =>
        none
          ? 'The defenders had no trumps left, so there was nothing to draw. A trump in hand is your way back on lead.'
          : `Only ${cards(out)} ${one ? 'was' : 'were'} out, and ${one ? 'that makes its trick' : 'those make their tricks'} whatever you do.`,
      head: () => 'no more trumps',
      think: () => [
        none
          ? 'Trumps out: none. No reason to lead another one.'
          : `Trumps out: ${cards(out)}, higher than mine. Drawing would only cost me one.`,
      ],
    }
  },
}

/** Highest cards of my side suits that are worth cashing while trumps are out. */
const sideTops = (p: Pos): Card[] =>
  held(p)
    .map((s) => s.mine[0]!)
    .filter(
      (c) =>
        isFull(c) &&
        isBoss(p, c) &&
        foes(p).every((f) => !isVoid(p.k, f, suitOf(c)) || !mayHold(p, f, TRUMP)) &&
        // An ace that is trumped more often than not is no reason to cash it.
        foeTakes(p, c) < 0.45,
    )
/** From five trumps on, trumps come first, as a rule. */
const fewTrumps = (p: Pos): boolean => isSuitGame(p) && p.trumps.length <= 4

const sideAce = (weak: boolean): Maxim['look'] =>
  function look(p) {
    if (!leads(p) || !foesMayTrump(p) || fewTrumps(p) !== weak) return null
    const pro = sideTops(p)
    if (pro.length === 0) return null
    const out = p.trumpsOut.length
    const short = weak && out > p.trumps.length
    return {
      pro,
      also: (c) => !isTrumpCard(p, c) && isFull(c) && isBoss(p, c),
      weight: weak ? 0.62 : 0.3,
      why(c) {
        const name = suitName(suitOf(c))
        const top = rankOf(c) === RA ? '' : `${t(c)} is the highest ${suitOne(suitOf(c))} left. `
        const dry = foes(p).find((f) => isVoid(p.k, f, suitOf(c)))
        if (dry !== undefined)
          return `${top}Cash ${top ? 'it' : t(c)}: ${who(p, dry)} is out of ${name}, but out of trumps as well.`
        const it = top ? 'it' : t(c)
        const r = goesRound(p, suitOf(c))
        // Few hearts are left outside. Then it is not the suit that goes round, but the trumps that are few.
        if (r !== null && r < 0.5)
          return `${top}Take ${it} now. Somebody can ${howOften(foeTakes(p, c), 'trump', 'it', onlyOdds(foeTakes(p, c), 0.3))}.`
        const both =
          r === null || r >= 0.995 ? '' : ` Both have to follow in ${pct(r)} of the cases.`
        if (!short) return `${top}Take ${it} now, while ${name} still go round.${both}`
        if (p.trumps.length === 0)
          return `${top}The defenders still have ${count(out, 'trump')} and you have none. Take ${it} now, while ${name} still go round.${both}`
        return vary(p, 'vi', [
          `${top}Your ${count(p.trumps.length, 'trump')} cannot pull ${out === 2 ? 'both of theirs' : `all ${num(out)}`} and still be there afterwards, so cash ${it} before anybody throws ${name} away.${both}`,
          `${top}${cap(count(out, 'trump'))} are against your ${num(p.trumps.length)}: take ${it} early, while ${name} still go round.${both}`,
        ])
      },
      head: (c) => (rankOf(c) === RA ? 'the side ace first' : 'while it goes round'),
      think: (c) => [
        short
          ? `${cap(count(p.trumps.length, 'trump'))} in my hand, ${num(out)} against me. If I draw them all, I have none left.`
          : `${cap(count(out, 'trump'))} out. Do I need to draw before I cash?`,
        `${t(c)} is safest early. ${cap(count(lineOf(p, c).out.length, suitOne(suitOf(c))))} ${lineOf(p, c).out.length === 1 ? 'is' : 'are'} still out.`,
      ],
    }
  }
const villages: Maxim = {
  id: 'villages',
  rule: 'With four trumps or fewer, cash your side aces first.',
  level: 'kreuz',
  saying: 'doerfer',
  look: sideAce(true),
}
/** With more trumps the ace may still be the better card, so it keeps its reason. */
const aceOnTheWay: Maxim = {
  id: 'side-ace-in-time',
  rule: 'Cash a side ace while everybody still has to follow.',
  level: 'kreuz',
  look: sideAce(false),
}

const longSuit: Maxim = {
  id: 'run-the-long-suit',
  rule: 'In a Grand, run your long suit from the top.',
  level: 'grand',
  look(p) {
    if (!leads(p) || !isGrand(p)) return null
    const long = held(p).filter(
      (s) => s.mine.length >= 3 && s.out.length > 0 && isBoss(p, s.mine[0]!),
    )
    if (long.length === 0) return null
    const max = Math.max(...long.map((s) => s.mine.length))
    const pro = long
      .filter((s) => s.mine.length === max)
      .flatMap((s) => s.mine.filter((c) => isBoss(p, c)))
    return {
      pro,
      weight: 0.6,
      why: (c) => {
        const s = lineOf(p, c)
        return s.mine.every((x) => isBoss(p, x))
          ? `Run ${suitName(s.suit)}: nothing out there beats them, and ${foesMayTrump(p) ? 'only a jack can stop you' : 'nobody has a jack left'}.`
          : `Run ${suitName(s.suit)} from the top. ${areOut(s.out.length, suitOne(s.suit))}, and once ${s.out.length === 1 ? 'it has' : 'they have'} fallen your small ones win too.`
      },
      head: () => 'run the long suit',
      think: (c) => [
        `My tricks come from ${suitName(suitOf(c))}: ${cards(lineOf(p, c).mine)}. ${areOut(lineOf(p, c).out.length, suitOne(suitOf(c)))}.`,
        'From the top, every round pulls up to two of them.',
      ],
    }
  },
}

/** The declarer has to lose a trick in this suit anyway: better a cheap one, while the trumps are there. */
const develop: Maxim = {
  id: 'develop-a-suit',
  rule: 'With a ten or a long king but no ace, lead low, so that the ace comes out cheaply.',
  level: 'ouvert',
  look(p) {
    if (!leads(p) || p.trumps.length < 3) return null
    const good = held(p).filter((s) => {
      const top = s.mine[0]!
      if (isBoss(p, top) || s.out.length < 2) return false
      // Ten and king together: there the king does the job, see force-out-the-ace.
      const king = s.mine.some((c) => rankOf(c) === RK)
      const strong = rankOf(top) === R10 ? !king : king && s.mine.length >= 3
      return strong && s.mine.some(isDud)
    })
    const pro = good.flatMap((s) => s.mine.filter(isDud))
    if (pro.length === 0 || pro.length === p.legal.length) return null
    return {
      pro,
      weight: 0.45,
      why: (c) => {
        const s = lineOf(p, c)
        const top = s.mine[0]!
        const above = higherOut(p, top)
        return `You have to lose a ${suitOne(s.suit)} trick anyway. Lead ${t(c)} now: ${cards(above.slice(0, 2))} ${above.length === 1 ? 'has' : 'have'} to come out some day, and then ${t(top)} is the highest.`
      },
      head: (c) => `set up ${t(lineOf(p, c).mine[0]!)}`,
      think: (c) => {
        const s = lineOf(p, c)
        return [
          `What do I do with ${t(s.mine[0]!)}? As long as ${t(higherOut(p, s.mine[0]!)[0]!)} is out, it wins nothing.`,
          `So I give up a round cheaply while I have ${count(p.trumps.length, 'trump')} to come back.`,
        ]
      },
    }
  },
}

/** In a Grand the last high card against a long suit costs one trick, and then the rest of the suit is good. */
const driveOut: Maxim = {
  id: 'drive-out-the-last',
  rule: 'In a Grand, drive out the last high card against your long suit, as cheaply as you can.',
  level: 'grand',
  look(p) {
    if (!leads(p) || !isGrand(p)) return null
    const comesBack = (s: Suit): boolean =>
      p.trumps.length > 0 || held(p).some((x) => x.suit !== s && isBoss(p, x.mine[0]!))
    const pro = held(p).flatMap((s) => {
      const [top] = s.mine
      // Once it has fallen everything else has to win, so I need at least as many cards as they have.
      if (s.mine.length < 3 || s.mine.length < s.out.length || higherOut(p, top!).length !== 1)
        return []
      // Ten and king: there the king does the job, see force-out-the-ace.
      if (rankOf(top!) === R10 && s.mine.some((c) => rankOf(c) === RK)) return []
      const bait = s.mine.filter((c) => higherOut(p, c).length === 1)
      const least = Math.min(...bait.map(pointsOf))
      return least <= 4 && comesBack(s.suit) ? bait.filter((c) => pointsOf(c) === least) : []
    })
    if (pro.length === 0 || pro.length === p.legal.length) return null
    const last = (c: Card): string => t(higherOut(p, c)[0]!)
    return {
      pro,
      also: (c) =>
        !isTrumpCard(p, c) && higherOut(p, c).length === 1 && lineOf(p, c).mine.length >= 3,
      weight: 0.55,
      why: (c) => `${t(c)} drives out ${last(c)}, and then your ${suitName(suitOf(c))} run.`,
      head: (c) => `drive out ${last(c)}`,
      think: (c) => [
        `What still beats my ${suitName(suitOf(c))}? Only ${last(c)}.`,
        `It has to come out once. ${t(c)} is the cheapest way, and I can get back in.`,
      ],
    }
  },
}

const giveUpLoser: Maxim = {
  id: 'give-up-a-loser',
  rule: 'Give up a loser while you still have trumps to come back.',
  level: 'kreuz',
  look(p) {
    if (!leads(p) || p.trumps.length < 5) return null
    const pro = held(p)
      .filter(
        (s) =>
          s.mine.length === 1 &&
          !isBoss(p, s.mine[0]!) &&
          pointsOf(s.mine[0]!) <= 4 &&
          s.out.length > 0,
      )
      .map((s) => s.mine[0]!)
    if (pro.length === 0) return null
    return {
      pro,
      also: (c) => !isTrumpCard(p, c) && !isBoss(p, c) && pointsOf(c) <= 4,
      weight: 0.25,
      why: (c) =>
        `${t(c)} is a loser and your only ${suitOne(suitOf(c))}. Give it up while you still have ${count(p.trumps.length, 'trump')}, and trump every ${suitOne(suitOf(c))} after that.`,
      head: () => 'get the loser out of the way',
      think: (c) => [
        `Which trick do I have to lose anyway? The one with ${t(c)}.`,
        'Better now, with trumps in hand to get back in, than at the end.',
      ],
    }
  },
}

const oldMan: Maxim = {
  id: 'keep-the-old-man',
  rule: 'Keep ♣J for the end if it is your only jack.',
  level: 'kreuz',
  saying: 'der-alte',
  look(p) {
    if (!leads(p) || !foesMayTrump(p) || !p.trumps.includes(CJ)) return null
    const above = p.trumpsOut.filter(isJack)
    if (p.trumps.filter(isJack).length > 1 || p.trumps.length < 2 || above.length === 0) return null
    return {
      pro: [],
      con: [CJ],
      weight: 0.25,
      why: () => '',
      but: () =>
        `${t(CJ)} is the one card that always gets you back on lead. With ${cards(above)} still out, a lower trump could have done the pulling.`,
    }
  },
}

const fullIntoJack: Maxim = {
  id: 'no-full-into-a-jack',
  rule: 'Do not lead the trump ace or ten into a jack that is still out.',
  level: 'kreuz',
  look(p) {
    if (!leads(p) || !foesMayTrump(p)) return null
    const con = p.trumps.filter((c) => isFull(c) && !isBoss(p, c))
    if (con.length === 0 || con.length === p.legal.length) return null
    return {
      pro: [],
      con,
      weight: 0.55,
      why: () => '',
      but: (c) =>
        `${t(c)} runs into ${cards(higherOut(p, c).slice(0, 3), 'or')}. That is ${pointsOf(c)} points for the defenders on a silver plate.`,
    }
  },
}

// ---------------------------------------------------------------------------------------------------------
// Following

const throwLoser: Maxim = {
  id: 'throw-a-loser',
  rule: 'Let a thin trick go and throw a loser on it.',
  level: 'kreuz',
  look(p) {
    if (!follows(p) || p.mustFollow || p.ours || p.pot > 5 || p.trumps.length === 0) return null
    const losers = sidesOf(p).filter((c) => !isBoss(p, c) && pointsOf(c) <= 4)
    const single = losers.filter((c) => lineOf(p, c).mine.length === 1)
    const pro = single.length > 0 ? single : losers.filter((c) => pointsOf(c) === 0)
    if (pro.length === 0) return null
    return {
      pro,
      also: (c) => losers.includes(c),
      weight: single.length > 0 ? 0.6 : 0.4,
      why: (c) =>
        `${p.pot ? `Only ${pts(p.pot)} on the table` : 'No points on the table yet'}: throw ${t(c)} and keep your trump.${single.includes(c) ? ` That was your last ${suitOne(suitOf(c))}, so you can trump the suit from now on.` : ''}`,
      head: () => 'throw a loser',
      think: (c) => [
        `${cap(pts(p.pot))} on the table. Is that worth a trump? No.`,
        `${t(c)} would lose a trick later, probably a fat one. It goes now.`,
      ],
    }
  },
}

const ruffFat: Maxim = {
  id: 'trump-the-fat-one',
  rule: 'Trump the fat tricks, let the thin ones go.',
  level: 'kreuz',
  saying: 'einen-mitnehmen',
  look(p) {
    if (!follows(p) || p.mustFollow || p.ours || p.pot < 10) return null
    const pro = winnersOf(p)
    if (pro.length === 0 || pro.length === p.legal.length) return null
    return {
      pro,
      con: p.legal.filter((c) => !pro.includes(c)),
      weight: 0.7,
      why: () => `${p.pot} points are on the table and you are out of ${ledName(p)}: trump it.`,
      but: () => `${p.pot} points were on the table, and you could have trumped them.`,
      head: () => 'trump it',
      think: () => [`${p.pot} points on the table. That is worth a trump.`],
    }
  },
}

/** Trumping with a defender still behind me: high enough, but not dearer than necessary. */
const trumpIn: Maxim = {
  id: 'trump-high-enough',
  rule: 'With a defender still behind you, trump with a card that is hard to beat and that you can spare.',
  level: 'kreuz',
  look(p) {
    if (!follows(p) || p.turn !== 1 || p.mustFollow || p.lead === TRUMP) return null
    const winners = winnersOf(p)
    if (winners.length === 0) return null
    const risk = new Map(winners.map((c) => [c, foeTakes(p, c)]))
    // What I lose if they go over it, plus what the card would be worth later.
    const price = (c: Card): number =>
      risk.get(c)! * (p.pot + pointsOf(c) + 8) +
      (isJack(c) ? 2.5 : 0) +
      (isBoss(p, c) ? 2 : 0) +
      (isFull(c) ? 0 : 1)
    const best = Math.min(...winners.map(price))
    const pro = winners.filter((c) => price(c) <= best + 0.8)
    const least = Math.min(...risk.values())
    const con = winners.filter(
      (c) =>
        !pro.includes(c) && (risk.get(c)! >= least + 0.25 || (isFull(c) && risk.get(c)! >= 0.2)),
    )
    if (pro.length === p.legal.length) return null
    const suit = ledName(p)
    const of = (c: Card): number => risk.get(c) ?? foeTakes(p, c)
    /** The player behind me has already failed to follow in this suit. */
    const out = isVoid(p.k, p.foesAfter[0]!, p.lead!)
    return {
      pro,
      con,
      also: (c) => winners.includes(c) && !isFull(c) && !isJack(c) && risk.get(c)! <= 0.12,
      weight: con.length > 0 ? 0.55 : p.pot >= 3 ? 0.45 : 0.3,
      why: (c) => {
        const h = higherOut(p, c)
        const pot = p.pot ? `${cap(pts(p.pot))} on the table. ` : ''
        const beats =
          h.length <= 4
            ? `Only ${cards(h, 'or')} could beat ${t(c)}.`
            : `${cap(num(h.length))} trumps could beat ${t(c)}.`
        return h.length === 0
          ? `${pot}${t(c)} takes the trick, and nothing out there beats it.`
          : out
            ? `${pot}${behind(p)} is out of ${suit} too. ${beats}`
            : of(c) <= 0.12
              ? `${pot}${behind(p)} probably still has ${suit}, so ${t(c)} will do.`
              : `${pot}${behind(p)} may be out of ${suit} too. ${beats}`
      },
      but: (c) =>
        `${behind(p)} still had to play and could go over ${t(c)}. That ${howOften(of(c), 'happens')}${isFull(c) ? `, and then ${pointsOf(c)} points of your own are gone` : ''}.`,
      head: (c) => (higherOut(p, c).length > 0 && of(c) > 0.12 ? 'trump high enough' : 'trump it'),
      think: (c) => [
        higherOut(p, c).length > 0
          ? `One defender still plays behind me${out ? ` and is out of ${suit} as well.` : `. Out of ${suit} as well?`} ${t(c)} ${howOften(of(c), 'gets', 'beaten')}.`
          : `One defender still plays behind me, but nothing that is out beats ${t(c)}.`,
      ],
    }
  },
}

const finesse: Maxim = {
  id: 'finesse',
  rule: 'Playing last with ace and king, take the trick with the king if the ten has not shown up.',
  level: 'kreuz',
  look(p) {
    if (!follows(p) || !p.mustFollow || p.ours || p.lead === null) return null
    const mine = mineOf(p, p.lead)
    const boss = mine[0]!
    if (!isBoss(p, boss) || rankOf(boss) !== RA) return null
    const ten = outOf(p, p.lead).find((c) => rankOf(c) === R10)
    if (ten === undefined) return null
    const pro = mine.filter((c) => after(p, c).mine && rankOf(c) === RK)
    if (pro.length === 0) return null
    return {
      pro,
      con: p.last ? [boss] : [],
      weight: p.last ? 0.7 : 0.35,
      why: (c) =>
        p.last
          ? `${t(ten)} is not in this trick, so ${t(c)} is enough. ${t(boss)} stays to catch the ten later.`
          : `If ${who(p, p.foesAfter[0]!)} does not have ${t(ten)}, ${t(c)} wins and ${t(boss)} catches the ten later.`,
      but: () =>
        `${t(pro[0]!)} would have won this one too, and ${t(boss)} could have caught ${t(ten)} next time.`,
      head: () => (p.last ? 'the king is enough' : 'the finesse'),
      think: (c) => [
        `Where is ${t(ten)}? Not in this trick.`,
        p.last
          ? `I play last, so ${t(c)} wins. The ace waits for the ten.`
          : 'I am in the middle, so this is a gamble.',
      ],
    }
  },
}

const takeInSuit: Maxim = {
  id: 'take-in-the-suit',
  rule: 'Take a side-suit trick while nobody has trumped it.',
  level: 'kreuz',
  look(p) {
    if (!follows(p) || !p.mustFollow || p.ours || p.lead === TRUMP) return null
    const winners = winnersOf(p)
    if (winners.length === 0) return null
    const risk = new Map(p.legal.map((c) => [c, after(p, c).mine ? foeTakes(p, c) : 1]))
    const danger = (c: Card): number => risk.get(c) ?? foeTakes(p, c)
    const least = Math.min(...risk.values())
    if (least > 0.45) return null
    return {
      pro: winners.filter((c) => risk.get(c)! <= least + 0.05),
      con: p.legal.filter((c) => !after(p, c).mine),
      also: (c) => after(p, c).mine,
      weight: p.last ? 0.6 : 0.55,
      why: (c) =>
        p.last
          ? `You play last and ${t(c)} takes it: ${p.pot + pointsOf(c)} points.`
          : `${t(c)} takes it now. ${behind(p)} can ${howOften(danger(c), 'stop', 'it', onlyOdds(danger(c)))}.`,
      but: () =>
        `${cards(
          winners.filter((c) => risk.get(c)! <= least + 0.05),
          'or',
        )} would ${p.last ? 'have taken' : 'probably have taken'} this trick.`,
      head: () => 'take it',
      think: (c) => [
        p.last
          ? `I play last and can win. ${cap(pts(p.pot))} on the table plus ${pointsOf(c)} of mine.`
          : `I am in the middle. Does ${t(c)} hold? ${danger(c) <= 0.02 ? 'Nearly always.' : `Somebody beats or trumps it ${odds(danger(c))}.`}`,
      ],
    }
  },
}

/** On top, but not for long. */
const holdInTheMiddle: Maxim = {
  id: 'high-enough-in-the-middle',
  rule: 'With a defender still behind you, go up with a card that is hard to beat.',
  level: 'kreuz',
  look(p) {
    if (!follows(p) || p.turn !== 1 || !p.mustFollow || p.ours || p.lead === TRUMP) return null
    const winners = winnersOf(p)
    const risk = new Map(winners.map((c) => [c, foeTakes(p, c)]))
    const [best] = [...winners].toSorted((x, y) => risk.get(x)! - risk.get(y)!)
    if (best === undefined) return null
    const con = winners.filter((c) => risk.get(c)! >= risk.get(best)! + 0.35)
    if (con.length === 0) return null
    return {
      pro: [],
      con,
      weight: 0.5,
      why: () => '',
      but: (c) =>
        `${behind(p)} still had to play and could ${howOften(risk.get(c)!, 'beat', t(c))}. ${t(best)} was much harder to beat.`,
    }
  },
}

const soloTake: Maxim = {
  id: 'take-the-trick',
  rule: 'Playing last, trump what is worth it.',
  level: 'kreuz',
  look(p) {
    if (!follows(p) || p.turn !== 2 || p.ours || (p.mustFollow && p.lead !== TRUMP)) return null
    // From ten points on trump-the-fat-one says it.
    if (!p.mustFollow && p.pot >= 10) return null
    const pro = winnersOf(p)
    if (pro.length === 0 || pro.length === p.legal.length || p.pot < 3) return null
    return {
      pro,
      weight: 0.4,
      why: (c) => `You play last and ${t(c)} takes the trick: ${p.pot + pointsOf(c)} points.`,
      head: () => 'take it',
      think: (c) => [`I play last. ${t(c)} takes ${pts(p.pot)}, and nobody can answer.`],
    }
  },
}

export const DECLARER: readonly Maxim[] = [
  drawTop,
  drawHigh,
  drawLow,
  forceJack,
  stopDrawing,
  villages,
  aceOnTheWay,
  longSuit,
  develop,
  driveOut,
  giveUpLoser,
  oldMan,
  fullIntoJack,
  throwLoser,
  ruffFat,
  trumpIn,
  finesse,
  takeInSuit,
  holdInTheMiddle,
  soloTake,
]
