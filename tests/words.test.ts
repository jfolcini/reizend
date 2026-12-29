/** The dictionary: every form is found where it should be, and only there. */
import { describe, expect, it } from 'vitest'

import { findWords, wordsIn } from '../src/content/find-words.ts'
import { GAMES } from '../src/content/games/index.ts'
import { TERMS } from '../src/content/glossary.ts'
import { SCENARIOS } from '../src/content/scenarios/index.ts'
import { WORDS } from '../src/content/words.ts'

/** "The declarer leads" → ["declarer=Alleinspieler", "leads=spielt aus"] */
const gloss = (text: string): string[] =>
  findWords(text)
    .filter((f) => !f.word.plain)
    .map((f) => `${text.slice(f.start, f.end)}=${f.german}`)

describe('the entries', () => {
  it('have a name of their own, a respelling and at least one form', () => {
    expect(new Set(WORDS.map((w) => w.en)).size).toBe(WORDS.length)
    for (const w of WORDS) {
      expect(w.de && w.sound, w.en).toBeTruthy()
      expect(Object.keys(w.forms).length, w.en).toBeGreaterThan(0)
      expect(w.sound, w.en).not.toMatch(/[äöüß]/i)
    }
  })

  it('give nouns an article, except for the four suits', () => {
    for (const w of WORDS)
      if (/^[A-ZÄÖÜ]\S+$/.test(w.de)) expect(['Kreuz', 'Pik', 'Herz', 'Karo'], w.en).toContain(w.de)
  })

  it('agree with the glossary where both have the word', () => {
    const plain = (en: string): string => en.replace(/^(to|the) /, '')
    for (const t of TERMS) {
      const same = WORDS.filter((w) => w.de === t.de)
      if (same.length > 0)
        expect(
          same.some((w) => t.en.includes(plain(w.en))),
          `${t.de}: ${t.en}`,
        ).toBe(true)
    }
  })
})

describe('the forms', () => {
  /** The first thing a bracket allows: "(who|dealer) deals" → "who deals". */
  const example = (form: string): string =>
    form
      .replace(/ ?\(![^)]*\)/g, '')
      .replace(/\(([^)]*)\)/g, (_, inside: string) =>
        inside.split('|').find((x) => /^[a-z\d ]+$/i.test(x))!,
      )
      .replace(' … ', ' ')
      .trim()

  it('are all found, each with its own German', () => {
    for (const w of WORDS)
      for (const [form, german] of Object.entries(w.forms)) {
        const text = `So ${example(form)}, then.`
        const found = findWords(text).filter((f) => f.word === w)
        expect(
          found.map((f) => f.german),
          `${form} in "${text}"`,
        ).toContain(german)
      }
  })

  it('do not mind capitals, bold type and an ’s', () => {
    expect(gloss('Trumps out')).toEqual(['Trumps=Trümpfe'])
    expect(gloss('your **trump** ace')).toEqual(['trump** ace=Trumpf-Ass'])
    expect(gloss('the declarer’s tricks')).toEqual(['declarer’s=Alleinspieler', 'tricks=Stiche'])
  })

  it('leave a few words in between where the entry says so', () => {
    expect(gloss('He throws ♦7 away.')).toEqual(['throws ♦7 away=wirft ab'])
    expect(gloss('He puts any two away.')).toEqual(['puts any two away=drückt'])
    expect(gloss('Put it down, and go away.')).toEqual([])
  })
})

describe('words with more than one sense', () => {
  // Every line was wrong at some time, or could easily be.
  const cases: readonly (readonly [string, readonly string[]])[] = [
    ['Ten cards each, ten tricks, ten points.', ['tricks=Stiche', 'points=Augen']],
    ['The ten beats the king.', ['ten=Zehn', 'beats the king=sticht den König']],
    ['The ten beats any king.', ['ten=Zehn', 'beats=sticht', 'king=König']],
    [
      'Lead the seven, not a bare ten.',
      ['Lead=ausspielen', 'seven=Sieben', 'bare ten=blanke Zehn'],
    ],
    ['Seven and a half or eight is a gamble.', []],
    ['Six trumps with ♣J on top.', ['trumps=Trümpfe']],
    ['The declarer trumps with ♦J.', ['declarer=Alleinspieler', 'trumps=sticht']],
    ['Then ♥10 trumps ♦10.', ['trumps=sticht']],
    ['Whoever cannot follow may trump it.', ['follow=bedienen', 'trump=stechen']],
    ['Your trumps ♣J, ♠J and ♦8 take two tricks.', ['trumps=Trümpfe', 'tricks=Stiche']],
    ['With four trumps or fewer', ['trumps=Trümpfe']],
    [
      'Make the declarer trump: a trump is gone.',
      ['declarer=Alleinspieler', 'trump=stechen', 'trump=Trumpf'],
    ],
    [
      'Trump the fat tricks, with a trump they can spare.',
      ['Trump=stechen', 'tricks=Stiche', 'trump=Trumpf'],
    ],
    ['♣9 and ♣8 follow each other.', []],
    ['Two more exchanges follow.', []],
    ['That points to strength in clubs.', ['clubs=Kreuz']],
    ['Expect the other seven on one side.', []],
    ['Ten points that are off your hands', ['points=Augen']],
    ['Hearts are trumps.', ['Hearts=Herz', 'are trumps=ist Trumpf']],
    ['Only the jacks are trumps.', ['jacks=Buben', 'are trumps=sind Trumpf']],
    ['You hand the declarer eleven points.', ['declarer=Alleinspieler', 'points=Augen']],
    ['A good hand, but no hand game.', ['hand=Blatt', 'hand game=Handspiel']],
    ['It stays in your hand.', ['in your hand=auf der Hand']],
    ['The dealer deals.', ['dealer=Geber', 'deals=gibt']],
    ['In one deal out of six', ['deal=Spiel']],
    ['The lead is yours, so you lead.', ['lead=Ausspiel', 'lead=ausspielen']],
    ['In simulated deals the lead shrinks.', ['deals=Spiele']],
    ['A quiet lead: do not lead a queen.', ['lead=Ausspiel', 'lead=ausspielen', 'queen=Dame']],
    ['A bid is a promise. You bid 20.', ['bid=Gebot', 'bid=reizen']],
    ['It covers a bid of 23, the next bid is 24.', ['bid=Reizwert', 'bid=Reizwert']],
    [
      'Hearts with one, or without one.',
      ['Hearts=Herz', 'with one=mit einem', 'without one=ohne einen'],
    ],
    ['A trainer with two computer players', []],
    ['Forehand held 20.', ['Forehand=Vorhand', 'held=gehalten']],
    ['The tens hold 84 of the points.', ['tens=Zehnen', 'points=Augen']],
    ['A club, says the club player.', ['club=Kreuz']],
    ['A full on a full mat', ['full=Volle']],
    ['You can follow a game.', ['game=Spiel']],
    ['Say *Hand*, not *hand game*.', []],
    ['Follow an annotated game.', ['game=Spiel']],
    ['Often a round of Ramsch follows.', []],
    [
      'She looks at the skat and hands two cards on, or hands it on unseen.',
      ['hands two cards on=gibt weiter', 'hands it on=gibt weiter'],
    ],
    [
      'Hand on what hurts. The ones you handed on are gone.',
      ['Hand on=weitergeben', 'handed on=weitergegeben'],
    ],
    ['The hand depends on the jacks.', ['hand=Blatt', 'jacks=Buben']],
    ['The hand step counts from the start.', []],
    ['On lead or off lead?', ['On lead=am Spiel', 'off lead=nicht am Spiel']],
    ['The trump lead has its own test.', ['trump=Trumpf', 'lead=Ausspiel']],
    ['Bids, leads and discards; what each card leads to.', ['leads=Ausspiele']],
    [
      'In the last round of trumps your partner could not follow.',
      ['trumps=Trümpfe', 'follow=bedienen'],
    ],
    ['You may only trump when you must. Your only trump is ♣J.', ['trump=stechen', 'trump=Trumpf']],
    ['Make him trump, and let it trump once.', ['trump=stechen', 'trump=stechen']],
    ['After a plain deal you deal again.', ['deal=Spiel', 'deal=geben']],
    ['Deal. Clockwise, three cards each.', ['Deal=geben', 'Clockwise=im Uhrzeigersinn']],
    ['The deal moves one seat on.', ['The deal=das Geben']],
    ['Two trumps fewer to deal with them', ['trumps=Trümpfe']],
    ['It costs 14 points per deal.', ['points per deal=Punkte pro Spiel']],
    ['The ace alone is worth 11 points.', ['ace=Ass', 'points=Augen']],
    ['Random hands, each bid by the computer', ['hands=Blätter']],
    [
      'Everybody passed. The deal was passed in.',
      ['passed=gepasst', 'deal=Spiel', 'passed in=eingepasst'],
    ],
  ]
  it.each(cases)('%s', (text, expected) => {
    expect(gloss(text)).toEqual(expected)
  })
})

describe('the German of a word', () => {
  /** The text with a bar wherever German may stand. */
  const places = (text: string): string => {
    let marked = text
    for (const { word, place } of findWords(text).toReversed())
      if (!word.plain && place !== undefined)
        marked = `${marked.slice(0, place)}|${marked.slice(place)}`
    return marked
  }

  it.each([
    // right behind a noun
    ['The trick is yours, and a jack wins it.', 'The trick| is yours, and a jack| wins it.'],
    ['Hearts are trumps and clubs run.', 'Hearts| are trumps| and clubs| run.'],
    // behind the phrase of a verb, where that ends
    ['You have to lead.', 'You have to lead|.'],
    ['Can he follow?', 'Can he follow|?'],
    ['**Follow suit**, if you can.', '**Follow suit|**, if you can.'],
    ['You have to follow suit although it hurts.', 'You have to follow suit| although it hurts.'],
    ['Keep a small card to follow with.', 'Keep a small card to follow with|.'],
    ['It is hard to get off lead with', 'It is hard to get off lead with|'],
    ['Whoever is out may trump it, or not.', 'Whoever is out may trump it|, or not.'],
    ['The jack wins a trick by itself.', 'The jack| wins a trick by itself|.'],
    ['Your ten is bare.', 'Your ten| is bare|.'],
  ])('stands behind the word and what belongs to it: %s', (text, expected) => {
    expect(places(text)).toBe(expected)
  })

  it.each([
    // before the rest of the verb, before its object, in the middle of what somebody does
    ['Do not trump in with a jack.', 'Do not trump in with a jack|.'],
    ['You lead ♣J.', 'You lead ♣J.'],
    ['Now you have to lead again.', 'Now you have to lead again.'],
    ['When you play alone and hear it', 'When you play alone and hear it'],
    ['He throws one away before anybody looks.', 'He throws one away before anybody looks.'],
    [
      'You need one to get off lead with afterwards.',
      'You need one to get off lead with afterwards.',
    ],
    ['It is bare now.', 'It is bare now.'],
    // before the rest of a noun
    ['The ace of it', 'The ace of it'],
    ['The declarer’s own jack', 'The declarer’s own jack|'],
    ['Trick 5', 'Trick 5'],
    ['Middlehand has held 20, an open one 46.', 'Middlehand| has held 20, an open one 46.'],
    ['Two points each', 'Two points each'],
    ['One jack trick', 'One jack trick|'],
  ])('is left out where it would tear the phrase apart: %s', (text, expected) => {
    expect(places(text)).toBe(expected)
  })
})

describe('any text of the course', () => {
  const texts: string[] = []
  const collect = (x: unknown): void => {
    if (typeof x === 'string') texts.push(x)
    else if (x && typeof x === 'object') for (const v of Object.values(x)) collect(v)
  }
  collect(SCENARIOS)
  collect(GAMES)

  it('yields words from left to right that never overlap and never reach into German', () => {
    expect(texts.length).toBeGreaterThan(1000)
    for (const text of texts) {
      let last = 0
      for (const { start, end } of findWords(text)) {
        expect(start).toBeGreaterThanOrEqual(last)
        expect(end).toBeGreaterThan(start)
        expect(text.slice(start, end)).toMatch(/^\p{L}[^.;:!?]*[\p{L}\d’']$/u)
        // An odd number of single stars before it would mean that it stands inside of them.
        expect((text.slice(0, start).replaceAll('**', '').match(/\*/g) ?? []).length % 2).toBe(0)
        last = end
      }
    }
  })
})

describe('German text', () => {
  const said = (german: string): string[] => [...wordsIn(german)].map((w) => w.en).toSorted()
  it('is recognized with or without its article, in any form, alone or in a sentence', () => {
    expect(said('Stich')).toContain('trick')
    expect(said('der Stich')).toContain('trick')
    expect(said('Noch zwei Stiche.')).toContain('trick')
    expect(said('bedienen')).toEqual(['to follow suit'])
    expect(said('Wer kommt raus?')).toEqual(['to lead'])
    expect(said('Mach hin!')).toEqual([])
  })
  it('does not see words inside of others', () => {
    expect(said('Farbspiel')).toEqual(['suit game'])
    expect(said('Trumpffarbe')).toEqual(['suit'])
  })
})
