/**
 * The vocabulary of the table (docs/knowledge.md, section 12), the numbers of the auction and the sentences for a
 * first evening. German nouns come with their article, because that is how you will need them.
 */
import { TABLE_QUESTIONS, TABLE_TALK } from './house.ts'

export type TermGroup = 'people' | 'cards' | 'play' | 'auction' | 'result' | 'house' | 'everyday'

export interface Term {
  de: string
  /** Other words for the same thing, as heard in other regions or on other decks. */
  also?: string
  en: string
  /** One or two short sentences; tiny markup allowed. */
  note?: string
  /** Word-for-word meaning, where it helps to remember or is fun. */
  lit?: string
  group: TermGroup
}

export const TERM_GROUPS: readonly { id: TermGroup; title: string; de: string }[] = [
  { id: 'people', title: 'People and seats', de: 'Leute und Plätze' },
  { id: 'cards', title: 'Cards', de: 'Karten' },
  { id: 'auction', title: 'Auction and announcement', de: 'Reizen und Ansage' },
  { id: 'play', title: 'Playing', de: 'Spielen' },
  { id: 'result', title: 'The result', de: 'Das Ergebnis' },
  { id: 'house', title: 'House rules', de: 'Hausregeln' },
  { id: 'everyday', title: 'Everyday German with cards in it', de: 'Karten im Alltag' },
]

export const TERMS: readonly Term[] = [
  // People and seats
  {
    de: 'der Alleinspieler',
    en: 'declarer',
    note: 'Won the auction, owns the skat, plays against the other two.',
    lit: 'the one who plays alone',
    group: 'people',
  },
  {
    de: 'die Gegenspieler',
    en: 'defenders',
    note: 'The two others. They count their points together.',
    lit: 'the players against',
    group: 'people',
  },
  {
    de: 'der Geber',
    en: 'dealer',
    note: 'With four at the table the dealer sits out.',
    lit: 'the giver',
    group: 'people',
  },
  {
    de: 'die Vorhand',
    en: 'forehand',
    note: 'Left of the dealer. Listens first in the auction and leads to the first trick.',
    group: 'people',
  },
  {
    de: 'die Mittelhand',
    en: 'middlehand',
    note: 'Sits next to forehand and speaks first: a number, or *weg*.',
    group: 'people',
  },
  {
    de: 'die Hinterhand',
    en: 'rearhand',
    note: 'Plays last to the first trick. With three players this is the dealer.',
    lit: 'the hand at the back',
    group: 'people',
  },
  {
    de: 'der Kiebitz',
    en: 'onlooker',
    note: 'May look, may not talk.',
    lit: 'lapwing, a bird. English made “kibitzer” out of it',
    group: 'people',
  },

  // Cards
  {
    de: 'das Blatt',
    en: 'your hand of cards',
    note: '*Ein gutes Blatt* is a good hand.',
    lit: 'the leaf, the sheet',
    group: 'cards',
  },
  { de: 'die Farbe', en: 'suit', lit: 'the color', group: 'cards' },
  {
    de: 'der Trumpf',
    en: 'trump',
    note: 'In a suit game there are eleven, in a Grand only the four jacks.',
    group: 'cards',
  },
  {
    de: 'die Augen',
    en: 'card points',
    note: 'The deck has 120. The declarer needs **61**.',
    lit: 'the eyes',
    group: 'cards',
  },
  {
    de: 'die Vollen',
    en: 'fulls: aces and tens',
    note: 'One of them is *eine Volle*. Eight cards that hold 84 of the 120 points.',
    lit: 'the full ones',
    group: 'cards',
  },
  { de: 'die Bilder', en: 'pictures: king, queen, jack', group: 'cards' },
  {
    de: 'die Luschen',
    en: 'duds: seven, eight, nine',
    note: 'Worth nothing, and useful when the others win the trick.',
    group: 'cards',
  },
  {
    de: 'der Bube',
    also: 'Bauer, Unter, Wenzel',
    en: 'jack',
    note: 'Printed as B. The four of them are the highest trumps.',
    lit: 'the lad. *Bauer* is a farmer',
    group: 'cards',
  },
  {
    de: 'der Alte',
    en: '♣J, the highest trump',
    lit: 'the old man',
    group: 'cards',
  },
  {
    de: 'die Dame',
    also: 'Ober',
    en: 'queen',
    note: 'Printed as D.',
    lit: 'the lady',
    group: 'cards',
  },
  { de: 'der König', en: 'king', group: 'cards' },
  { de: 'das Ass', also: 'Daus', en: 'ace', group: 'cards' },
  {
    de: 'Kreuz',
    also: 'Eichel',
    en: 'clubs ♣',
    lit: 'cross; *Eichel* is an acorn',
    group: 'cards',
  },
  {
    de: 'Pik',
    also: 'Grün',
    en: 'spades ♠',
    lit: '*Grün* is green, for the leaves',
    group: 'cards',
  },
  { de: 'Herz', also: 'Rot', en: 'hearts ♥', lit: 'heart; *Rot* is red', group: 'cards' },
  { de: 'Karo', also: 'Schellen', en: 'diamonds ♦', lit: '*Schellen* are bells', group: 'cards' },
  {
    de: 'blank',
    en: 'bare: the only card of its suit',
    note: '*Die Zehn ist blank*: the ten stands alone. But *blank in Herz* means no hearts at all.',
    group: 'cards',
  },
  {
    de: 'die Flöte',
    en: 'a long suit from the top',
    note: 'In a Grand it wins games by itself.',
    lit: 'the flute',
    group: 'cards',
  },
  {
    de: 'die Spitzen',
    en: 'matadors',
    note: 'The unbroken run of top trumps from ♣J down that you hold (*mit*) or miss (*ohne*).',
    lit: 'the tips',
    group: 'cards',
  },

  // Auction and announcement
  { de: 'reizen', en: 'to bid', lit: 'to provoke, to tempt', group: 'auction' },
  {
    de: 'hören',
    en: 'to listen: answer the numbers',
    note: 'The listener says *ja* or passes.',
    group: 'auction',
  },
  { de: 'sagen', en: 'to speak: call the numbers', group: 'auction' },
  { de: 'passen', also: 'weg', en: 'to pass', lit: '*weg* is “gone”', group: 'auction' },
  {
    de: 'einpassen',
    en: 'everybody passes',
    note: 'The cards are thrown in, or your table plays Ramsch.',
    group: 'auction',
  },
  {
    de: 'der Skat',
    en: 'the skat: two cards face down in the middle',
    note: 'They belong to the declarer and count at the end.',
    group: 'auction',
  },
  {
    de: 'drücken',
    en: 'to put two cards away, into the skat',
    lit: 'to press',
    group: 'auction',
  },
  {
    de: 'mit, ohne',
    en: 'with, without',
    note: '*Mit zwei*: you hold ♣J and ♠J, but not ♥J. *Ohne zwei*: those two are missing, and ♥J is yours.',
    group: 'auction',
  },
  {
    de: 'Hand',
    en: 'a game played without looking at the skat',
    note: 'Worth one step more.',
    group: 'auction',
  },
  {
    de: 'ansagen',
    en: 'to announce: the game, or Schneider and Schwarz',
    note: 'Schneider and Schwarz only in a hand game, before the first card.',
    group: 'auction',
  },
  {
    de: 'ouvert',
    en: 'open: the declarer’s cards lie on the table',
    lit: 'French for “open”',
    group: 'auction',
  },
  {
    de: 'überreizt',
    en: 'overbid',
    note: 'In the end the game is worth less than the number you said. Then 61 points do not help. Only Schneider, 90 points, can still lift it by one step.',
    group: 'auction',
  },

  // Playing
  { de: 'der Stich', en: 'trick', lit: 'the stab, the sting', group: 'play' },
  { de: 'stechen', en: 'to trump', lit: 'to stab', group: 'play' },
  {
    de: 'bedienen',
    en: 'to follow suit',
    note: 'Whoever could follow and does not has lost the game for their side.',
    lit: 'to serve',
    group: 'play',
  },
  {
    de: 'abwerfen',
    en: 'to throw away, to discard',
    note: 'You cannot follow and do not want to trump.',
    lit: 'to throw off',
    group: 'play',
  },
  {
    de: 'rauskommen',
    en: 'to lead to the first trick',
    lit: 'to come out',
    group: 'play',
  },
  {
    de: 'schmieren',
    also: 'buttern, wimmeln',
    en: 'to smear: put points on your partner’s trick',
    lit: 'to grease, to butter, to teem',
    group: 'play',
  },
  {
    de: 'schneiden',
    en: 'to finesse',
    note: 'Take the trick with the king although the ten is still out, and keep the ace to catch it.',
    lit: 'to cut',
    group: 'play',
  },
  {
    de: 'die Gegenfarbe',
    en: 'the other suit of the same color',
    note: '♣ and ♠, ♥ and ♦. In a Grand your first discard asks for it, at tables that play this way.',
    lit: 'the counter-suit',
    group: 'play',
  },

  // The result
  {
    de: 'Schneider',
    en: '30 points or fewer',
    note: 'With 31 you are out of it. Each side can end up there.',
    lit: 'tailor',
    group: 'result',
  },
  { de: 'schwarz', en: 'without a single trick', lit: 'black', group: 'result' },

  // House rules
  {
    de: 'Kontra, Re',
    en: 'double, redouble',
    note: 'A defender does not believe the declarer; the declarer may answer. Whoever says it *gibt Kontra*.',
    group: 'house',
  },
  {
    de: 'der Ramsch',
    en: 'everybody plays alone when all have passed',
    note: 'Only jacks are trumps, and whoever takes the most points loses.',
    lit: 'junk',
    group: 'house',
  },
  {
    de: 'der Schieberamsch',
    en: 'Ramsch in which the skat goes round first',
    note: 'Everybody in turn may exchange two cards with it. Jacks stay in the hand.',
    lit: 'pushing Ramsch',
    group: 'house',
  },
  {
    de: 'schieben',
    en: 'to hand the skat on unseen',
    note: 'Unseen it doubles the deal: *Ich schiebe.* The two cards you hand on after looking are *geschoben* too: *Buben darf man nicht schieben.*',
    lit: 'to push',
    group: 'house',
  },
  {
    de: 'die Jungfrau',
    en: 'a player without a single trick in Ramsch',
    note: 'Whoever loses then pays double.',
    lit: 'the maiden',
    group: 'house',
  },
  {
    de: 'der Durchmarsch',
    en: 'all ten tricks in Ramsch',
    note: 'Plus 120, and nobody pays.',
    lit: 'the march through',
    group: 'house',
  },
  {
    de: 'vom Spiel kommen',
    en: 'to get off lead',
    note: 'In a Ramsch, with a small card that somebody else has to go over. Keep one for the end. The opposite is *ans Spiel kommen*.',
    lit: 'to come off the game',
    group: 'house',
  },
  {
    de: 'die Bockrunde',
    en: 'a round that counts double',
    note: 'Played after certain events, for example 60 to 60. Ask which ones.',
    group: 'house',
  },

  // Everyday German
  {
    de: 'reizend',
    en: 'charming',
    note: 'The pun in our title: *reizen* also means to bid. The everyday word is older than the game.',
    group: 'everyday',
  },
  {
    de: 'ausgereizt',
    en: 'maxed out',
    note: 'Nothing more can be got out of it.',
    lit: 'bid to the limit',
    group: 'everyday',
  },
  {
    de: 'aus dem Schneider sein',
    en: 'to be out of the woods',
    lit: 'to be out of the tailor',
    group: 'everyday',
  },
  {
    de: 'mauern',
    en: 'to stonewall',
    note: 'At the table: to pass with a good hand. Not a compliment.',
    lit: 'to build a wall',
    group: 'everyday',
  },
  { de: 'einen Trumpf ausspielen', en: 'to play your trump card', group: 'everyday' },
  {
    de: 'Da muss ich passen.',
    en: 'I don’t know that one.',
    note: 'Said when a question is too hard.',
    lit: 'there I have to pass',
    group: 'everyday',
  },
]

/** What usually stands behind a number at which somebody stops (docs/knowledge.md, section 2). */
export const BID_MEANS: Readonly<Record<number, string>> = {
  18: '♦ with/without 1',
  20: '♥ with/without 1',
  22: '♠ with/without 1',
  23: 'Null',
  24: '♣ with/without 1',
  27: '♦ with/without 2',
  30: '♥ with/without 2',
  33: '♠ with/without 2',
  35: 'Null Hand',
  36: '♣ with/without 2, or ♦ with/without 3',
  40: '♥ with/without 3',
  44: '♠ with/without 3',
  46: 'Null ouvert',
  48: 'Grand with/without 1, or ♣ with/without 3',
  59: 'Null ouvert Hand',
}

/** The spoken numbers for English mouths, roughly: "kh" as in Scottish loch, "ch" as in huge. */
export const SOUNDS: Readonly<Record<string, string>> = {
  achtzehn: 'AHKH-tsayn',
  zwanzig: 'TSVAHN-tsich',
  zwo: 'tsvoh',
  null: 'nool, short',
  drei: 'dry',
  vier: 'feer',
  fünf: 'feenf, round lips',
  sechs: 'zeks',
  sieben: 'ZEE-ben',
  acht: 'ahkht',
  neun: 'noyn',
  dreißig: 'DRY-sich',
  vierzig: 'FEER-tsich',
  fünfzig: 'FEENF-tsich',
  sechzig: 'ZECH-tsich',
  dreiundsechzig: 'dry-oont-ZECH-tsich',
  sechsundsechzig: 'zeks-oont-ZECH-tsich',
  siebzig: 'ZEEP-tsich',
  zweiundsiebzig: 'tsvy-oont-ZEEP-tsich',
}

export interface Sentence {
  de: string
  en: string
  /** When you need it, if that is not obvious. */
  when?: string
}

/** Enough German for an evening at the table, in the order the evening goes. */
export const SENTENCES: readonly { title: string; de: string; list: readonly Sentence[] }[] = [
  {
    title: 'Before the first deal',
    de: 'Vor dem ersten Spiel',
    list: [
      {
        de: 'Ich lerne noch.',
        en: 'I am still learning.',
        when: 'Say it early. It buys patience.',
      },
      {
        de: 'Spielt ihr mit Kontra, Ramsch und Bock?',
        en: 'Do you play with Kontra, Ramsch and Bock?',
        when: 'The one question about house rules that matters.',
      },
      { de: 'Wer gibt?', en: 'Who deals?' },
      { de: 'Du gibst.', en: 'You deal.' },
    ],
  },
  {
    title: 'House rules, before the first deal',
    de: 'Hausregeln, vor dem ersten Spiel',
    list: TABLE_QUESTIONS.map(({ de, en }) => ({ de, en })),
  },
  {
    title: 'In the auction',
    de: 'Beim Reizen',
    list: [
      { de: 'Ich höre.', en: 'I am listening.', when: 'In forehand, to get middlehand going.' },
      { de: 'Ich passe.', en: 'I pass.', when: 'A plain *weg* does it too.' },
      { de: 'Ich spiele Kreuz.', en: 'I am playing clubs.', when: 'After putting two cards away.' },
    ],
  },
  {
    title: 'While you play',
    de: 'Beim Spielen',
    list: [
      { de: 'Wer kommt raus?', en: 'Who leads?' },
      { de: 'Du kommst raus.', en: 'You lead.' },
      { de: 'Was ist Trumpf?', en: 'What is trump?' },
      { de: 'Wer ist dran?', en: 'Whose turn is it?' },
      { de: 'Moment, ich überlege noch.', en: 'One moment, I am still thinking.' },
      {
        de: 'Zeig noch mal den letzten Stich, bitte.',
        en: 'Show me the last trick again, please.',
        when: 'At most tables allowed until the next card is played.',
      },
    ],
  },
  {
    title: 'When Kontra and Ramsch are played',
    de: 'Bei Kontra und Ramsch',
    list: TABLE_TALK.map(([de, en]) => ({ de, en })),
  },
  {
    title: 'Afterwards',
    de: 'Danach',
    list: [
      { de: 'Gut gespielt.', en: 'Well played.' },
      {
        de: 'Was hätte ich spielen sollen?',
        en: 'What should I have played?',
        when: 'Best question of the evening. After the deal, never during it.',
      },
      { de: 'Warum hast du nicht Herz gespielt?', en: 'Why did you not play hearts?' },
      { de: 'Ich hatte kein Herz mehr.', en: 'I had no hearts left.' },
      { de: 'Ich dachte, du hast das Ass.', en: 'I thought you had the ace.' },
      {
        de: 'Das war mein Fehler.',
        en: 'That was my mistake.',
        when: 'Your partner will remember it kindly.',
      },
      { de: 'Noch eine Runde?', en: 'One more round?', when: 'Works for cards and for beer.' },
    ],
  },
]
