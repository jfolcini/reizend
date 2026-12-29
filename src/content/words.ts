/**
 * English words of the game and what Germans say for them. Lessons, puzzles and exercises are written in English;
 * ui/gloss.tsx looks their words up here and puts the German beside the first one of each kind.
 *
 * A form is what stands in the text, with the German that fits it there. Brackets hold what has to stand beside it for
 * the sense to be certain, without being part of the word:
 *
 *   'trick'                 the word alone, however it is capitalized
 *   '(who|dealer) deals'    only after "who" or "dealer"
 *   'hand (!game|over)'     not before "game" or "over"
 *   'throws … away'         with a few words in between
 *
 * The longest form that fits wins; of two equally long ones the one with brackets, then the one that stands first in this
 * file. A word whose sense its neighbors do not settle has no business here: leave it out, or write the German into the text
 * by hand (*Stich*).
 */
import type { LevelId } from './levels.ts'

export interface Word {
  /** The word as a list shows it: "trick", "to trump". No two entries have the same. */
  en: string
  /** Its German, nouns with their article. If the glossary has an entry of this name, that one explains it. */
  de: string
  /** A rough respelling for English mouths: "kh" as in Scottish loch, "ch" as in huge, "ow" as in cow. */
  sound: string
  /** The lesson that has it in its list: where it is explained, or else where it comes up first. */
  level: LevelId
  forms: Readonly<Record<string, string>>
  /** More German that says the same, for labels and texts that choose their own words. */
  also?: readonly string[]
  /** Too plain to interrupt a sentence for, or the same in both languages: such words are in the lists only. */
  plain?: boolean
}

/** Words after which "bid" or "trump" is something somebody does. */
const DOES =
  'to|can|cannot|could|may|might|must|will|would|should|not|never|nobody can|you|they|I|we|both|or|then|people|players|defenders|computer'
const CARD = '[♦♥♠♣][\\dJQKA]+'
const WHO = `he|she|it|who|whoever|which|somebody|anybody|nobody|everybody|declarer|partner|player|defender|opponent|beginner|${CARD}`
/** Words after which "lead", "bid" or "deal" is a thing. */
const THE =
  "the|a|an|this|that|these|those|every|each|one|two|four|no|any|your|my|his|their|her|its|own|first|last|next|same|other|only|good|whole|per|\\w+[’']s"
/** Words after which "lead" is a card or a right, not what somebody does, and the same for "leads". */
const LEAD = `${THE}|opening|trump|quiet`
const LEADS = 'two|four|both|bids,'
/** What makes "deal" an order at the start of a sentence. */
const DEAL_THEM = 'the cards|the next|again|\\. Clockwise'
const SUIT = 'clubs|spades|hearts|diamonds'
/** What is counted and makes "ten" a number: ten tricks. */
const COUNTED =
  'more|dealt|unknown|other|cards?|tricks?|points?|trumps?|games?|hands?|deals?|fulls?|hearts|spades|clubs|diamonds|seconds|minutes|percent|of|out|times|in|a|on one side'
/** Words after which "trumps" is a number of cards, not what somebody does. */
const HAVE =
  "the|your|my|his|her|their|its|our|these|those|all|both|no|more|few|fewer|many|other|last|sure|small|high|highest|of|two|three|four|five|six|seven|eight|nine|ten|eleven|\\w+[’']s"

/** What may follow "with two" when jacks are counted: no jacks, no cards, no suits. */
const COUNT_ENDS = '$|[,.:;?”]|and|are|cannot|cover|do|is|it|no|or without|takes|would|makes'

/** "jack of clubs" → "Kreuz-Bube". */
const inSuits = (en: string, de: string): Record<string, string> => ({
  [`${en} of clubs`]: `Kreuz-${de}`,
  [`${en} of spades`]: `Pik-${de}`,
  [`${en} of hearts`]: `Herz-${de}`,
  [`${en} of diamonds`]: `Karo-${de}`,
})

/** Seven to ten are cards only where "the", "bare" or another card stands before them and nothing that is counted behind. */
const pip = (en: string, de: string): Record<string, string> => ({
  [`(the|a|an|your|my|his|their|its|no|any|another|every|sharp|guarded|this|that|small|lone|lonely|single|ace,|ace and|king,|king and|jack,|nine,|seven,|eight,|whose|ace or|jack or|ten or|the other) ${en} (!${COUNTED})`]:
    de,
  [`bare ${en}`]: `blanke ${de}`,
  [`trump ${en}`]: `Trumpf-${de}`,
  [`${en} of trumps`]: `Trumpf-${de}`,
  [`(!by) ${en}s`]: `${de}en`,
  ...inSuits(en, de),
})

const PLAYERS: readonly Word[] = [
  {
    en: 'declarer',
    de: 'der Alleinspieler',
    sound: 'uh-LINE-shpee-ler',
    level: 'karo',
    forms: { declarer: 'Alleinspieler' },
    also: ['des Alleinspielers'],
  },
  {
    en: 'to play alone',
    de: 'allein spielen',
    sound: 'uh-LINE SHPEE-len',
    level: 'karo',
    forms: {
      'play … alone': 'allein spielen',
      'plays … alone': 'spielt allein',
      'plays alone against the other two': 'spielt allein gegen die beiden anderen',
      'playing … alone': 'allein spielen',
      'played … alone': 'allein gespielt',
    },
    also: ['spiele allein', 'spielst allein'],
  },
  {
    en: 'defenders',
    de: 'die Gegenspieler',
    sound: 'GAY-gen-shpee-ler',
    level: 'karo',
    forms: {
      defender: 'Gegenspieler',
      defenders: 'Gegenspieler',
      defending: 'Gegenspiel',
      defense: 'Gegenspiel',
    },
  },
  {
    en: 'to defend',
    de: 'Gegenspieler sein',
    sound: 'GAY-gen-shpee-ler zyn',
    level: 'kontra',
    forms: {
      defend: 'Gegenspieler sein',
      '(I) defend': 'bin Gegenspieler',
      '(you) defend': 'bist Gegenspieler',
    },
    also: ['Gegenspieler'],
  },
  {
    en: 'opponent',
    de: 'der Gegner',
    sound: 'GAYG-ner',
    level: 'herz',
    forms: { opponent: 'Gegner', opponents: 'Gegner' },
  },
  {
    en: 'partner',
    de: 'der Partner',
    sound: 'PART-ner',
    level: 'karo',
    forms: { partner: 'Partner', partners: 'Partner' },
    plain: true,
  },
  {
    en: 'player',
    de: 'der Spieler',
    sound: 'SHPEE-ler',
    level: 'karo',
    forms: { player: 'Spieler', players: 'Spieler' },
    plain: true,
  },
  { en: 'dealer', de: 'der Geber', sound: 'GAY-ber', level: 'karo', forms: { dealer: 'Geber' } },
  {
    en: 'forehand',
    de: 'die Vorhand',
    sound: 'FOR-hahnt',
    level: 'karo',
    forms: { forehand: 'Vorhand' },
  },
  {
    en: 'middlehand',
    de: 'die Mittelhand',
    sound: 'MIT-tel-hahnt',
    level: 'karo',
    forms: { middlehand: 'Mittelhand' },
  },
  {
    en: 'rearhand',
    de: 'die Hinterhand',
    sound: 'HIN-ter-hahnt',
    level: 'karo',
    forms: { rearhand: 'Hinterhand' },
  },
]

const CARDS: readonly Word[] = [
  {
    en: 'card',
    de: 'die Karte',
    sound: 'KAR-tuh',
    level: 'karo',
    forms: { card: 'Karte', cards: 'Karten' },
    plain: true,
  },
  {
    en: 'deck',
    de: 'das Kartenspiel',
    sound: 'KAR-ten-shpeel',
    level: 'karo',
    forms: { deck: 'Kartenspiel' },
  },
  {
    en: 'hand of cards',
    de: 'das Blatt',
    sound: 'blaht',
    level: 'karo',
    forms: {
      'in your hand': 'auf der Hand',
      'in my hand': 'auf der Hand',
      'in his hand': 'auf der Hand',
      '(the|a|this|your|my|his|that|whole|weak|good|sound|single|ten-card|trump|first|third|open|half) hand (!game|games|step|over|high|\\d)':
        'Blatt',
      '(!off your) hands (!the|them|him|you)': 'Blätter',
    },
  },
  {
    en: 'suit',
    de: 'die Farbe',
    sound: 'FAR-buh',
    level: 'karo',
    forms: { suit: 'Farbe', suits: 'Farben', 'trump suit': 'Trumpffarbe' },
  },
  {
    en: 'long suit',
    de: 'die lange Farbe',
    sound: 'LAHNG-uh FAR-buh',
    level: 'pik',
    forms: {
      'long suit': 'lange Farbe',
      'long suits': 'lange Farben',
      'equally long suits': 'gleich lange Farben',
      'longest suit': 'längste Farbe',
    },
  },
  {
    en: 'short suit',
    de: 'die kurze Farbe',
    sound: 'KOOR-tsuh FAR-buh',
    level: 'kreuz',
    forms: {
      'short suit': 'kurze Farbe',
      'short suits': 'kurze Farben',
      'shortest suit': 'kürzeste Farbe',
    },
  },
  {
    en: 'trump',
    de: 'der Trumpf',
    sound: 'troompf',
    level: 'karo',
    forms: {
      trump: 'Trumpf',
      trumps: 'Trümpfe',
      [`(${SUIT}) are trumps`]: 'ist Trumpf',
      'are trumps': 'sind Trumpf',
      'is trump': 'ist Trumpf',
      'as trumps': 'als Trumpf',
      'trump trick': 'Trumpfstich',
      'trump tricks': 'Trumpfstiche',
    },
  },
  {
    en: 'jack',
    de: 'der Bube',
    sound: 'BOO-buh',
    level: 'karo',
    forms: {
      jack: 'Bube',
      jacks: 'Buben',
      'black jacks': 'schwarze Buben',
      'red jacks': 'rote Buben',
      ...inSuits('jack', 'Bube'),
    },
  },
  {
    en: 'ace',
    de: 'das Ass',
    sound: 'ahss',
    level: 'karo',
    forms: {
      ace: 'Ass',
      aces: 'Asse',
      'bare ace': 'blankes Ass',
      'trump ace': 'Trumpf-Ass',
      'ace of trumps': 'Trumpf-Ass',
      ...inSuits('ace', 'Ass'),
    },
    // How the plural sounds in a saying.
    also: ['Ässe'],
  },
  { en: 'ten', de: 'die Zehn', sound: 'tsayn', level: 'karo', forms: pip('ten', 'Zehn') },
  {
    en: 'king',
    de: 'der König',
    sound: 'KER-nich',
    level: 'karo',
    forms: { king: 'König', kings: 'Könige', ...inSuits('king', 'König') },
  },
  {
    en: 'queen',
    de: 'die Dame',
    sound: 'DAH-muh',
    level: 'karo',
    forms: { queen: 'Dame', queens: 'Damen', ...inSuits('queen', 'Dame') },
  },
  { en: 'nine', de: 'die Neun', sound: 'noyn', level: 'karo', forms: pip('nine', 'Neun') },
  { en: 'eight', de: 'die Acht', sound: 'ahkht', level: 'karo', forms: pip('eight', 'Acht') },
  { en: 'seven', de: 'die Sieben', sound: 'ZEE-ben', level: 'karo', forms: pip('seven', 'Sieben') },
  {
    en: 'clubs',
    de: 'Kreuz',
    sound: 'kroyts',
    level: 'karo',
    forms: {
      clubs: 'Kreuz',
      '(a|the|that|this|no|one|single|small|low|lone|next|any|highest|every|another) club (!count|players?|teachers?|convention|game)':
        'Kreuz',
      'club game': 'Kreuzspiel',
    },
  },
  {
    en: 'spades',
    de: 'Pik',
    sound: 'peek',
    level: 'karo',
    forms: { spades: 'Pik', spade: 'Pik', 'spade game': 'Pikspiel' },
  },
  {
    en: 'hearts',
    de: 'Herz',
    sound: 'hairts',
    level: 'karo',
    forms: { hearts: 'Herz', heart: 'Herz', 'heart game': 'Herzspiel' },
  },
  {
    en: 'diamonds',
    de: 'Karo',
    sound: 'KAH-roh',
    level: 'karo',
    forms: { diamonds: 'Karo', diamond: 'Karo', 'diamond game': 'Karospiel' },
  },
  {
    en: 'points on the score sheet',
    de: 'die Punkte',
    sound: 'POONK-tuh',
    level: 'karo',
    forms: {
      'points (on the sheet|on your own sheet)': 'Punkte',
      '(win brings 50) points': 'Punkte',
      '(what a) point': 'Punkt',
      'points per deal': 'Punkte pro Spiel',
    },
  },
  {
    en: 'card points',
    de: 'die Augen',
    sound: 'OW-gen',
    level: 'karo',
    forms: {
      '(!that|it) points': 'Augen',
      'card points': 'Augen',
      '(one|a|another|every|each|no|single) point': 'Auge',
    },
  },
  {
    en: 'fulls',
    de: 'die Vollen',
    sound: 'FOLL-en',
    level: 'karo',
    forms: {
      fulls: 'Volle',
      'full ones': 'Volle',
      'full cards': 'Volle',
      '(a|another|which|every|no|his|your|the) full (!of|mat|game|games|auction|annotated)':
        'Volle',
    },
  },
  {
    en: 'duds',
    de: 'die Luschen',
    sound: 'LOOSH-en',
    level: 'karo',
    forms: { duds: 'Luschen', dud: 'Lusche' },
  },
  {
    en: 'pictures',
    de: 'die Bilder',
    sound: 'BIL-der',
    level: 'pik',
    forms: { pictures: 'Bilder' },
  },
  {
    en: 'bare',
    de: 'blank',
    sound: 'blahnk',
    level: 'kreuz',
    forms: {
      bare: 'blank',
      singleton: 'blanke Karte',
      'single card': 'blanke Karte',
      'lone eight': 'blanke Acht',
      'lone nine': 'blanke Neun',
    },
  },
  {
    en: 'matadors',
    de: 'die Spitzen',
    sound: 'SHPIT-sen',
    level: 'herz',
    forms: { matadors: 'Spitzen', matador: 'Spitze' },
  },
  {
    en: 'the skat',
    de: 'der Skat',
    sound: 'skaht',
    level: 'karo',
    forms: { 'the skat': 'der Skat' },
    plain: true,
  },
]

const AUCTION: readonly Word[] = [
  {
    en: 'auction',
    de: 'das Reizen',
    sound: 'RY-tsen',
    level: 'karo',
    forms: { auction: 'Reizen', auctions: 'Reizen', bidding: 'Reizen' },
  },
  {
    en: 'to bid',
    de: 'reizen',
    sound: 'RY-tsen',
    level: 'karo',
    forms: {
      [`(${DOES}) bid`]: 'reizen',
      '(who|somebody|nobody|everybody|else|he|coach) bids': 'reizt',
      '(have|has|had) bid': 'gereizt',
      'been bidding': 'gereizt',
    },
  },
  {
    en: 'bid',
    de: 'der Reizwert',
    sound: 'RITES-vairt',
    level: 'herz',
    forms: {
      '(a) bid (of)': 'Reizwert',
      '(a) bid': 'Gebot',
      [`(${THE}|lowest|highest|legal|sound) bid (!by)`]: 'Reizwert',
      [`(${THE}|legal) bids`]: 'Reizwerte',
    },
    also: ['das Reizen'],
  },
  {
    en: 'to pass',
    de: 'passen',
    sound: 'PAHSS-en',
    level: 'karo',
    forms: {
      pass: 'passen',
      '(I) pass': 'passe',
      'passes (!over)': 'passt',
      passed: 'gepasst',
      'passed in': 'eingepasst',
    },
    also: ['weg'],
  },
  {
    en: 'to listen',
    de: 'hören',
    sound: 'HER-en',
    level: 'karo',
    forms: { 'listen (!and throw)': 'hören', listens: 'hört', listener: 'wer hört' },
  },
  {
    en: 'to hand on',
    de: 'weitergeben',
    sound: 'VY-ter-gay-ben',
    level: 'ramsch',
    forms: {
      [`(${DOES}|and) hand … on (!the table)`]: 'weitergeben',
      'hand on (what|the two|these|those)': 'weitergeben',
      '(and|or|forehand|middlehand|dealer|player|who|she|he) hands … on': 'gibt weiter',
      'handed … on': 'weitergegeben',
      'handing … on': 'weitergeben',
    },
  },
  {
    en: 'to call the numbers',
    de: 'sagen',
    sound: 'ZAH-gen',
    level: 'herz',
    forms: {
      caller: 'wer sagt',
      '(middlehand|he|right|left|rearhand) calls': 'sagt',
      '(middlehand|he|right|left|rearhand) speaks': 'sagt',
      '(you|to|and) speak (to)': 'sagen',
      'speak first': 'zuerst sagen',
      'speaks first': 'sagt zuerst',
    },
  },
  {
    en: 'to hold a number',
    de: 'halten',
    sound: 'HAHL-ten',
    level: 'herz',
    forms: { 'hold (18|[234]\\d)': 'halten', 'held (18|[234]\\d)': 'gehalten' },
  },
  {
    en: 'to pick up the skat',
    de: 'den Skat aufnehmen',
    sound: 'skaht OWF-nay-men',
    level: 'karo',
    forms: {
      'pick up (!their|them)': 'aufnehmen',
      'picks up (!their|them)': 'nimmt auf',
      'picked up': 'aufgenommen',
      'picking up': 'Aufnehmen',
      'pick up the skat': 'den Skat aufnehmen',
      'picks up the skat': 'nimmt den Skat auf',
      'picks up the two cards': 'nimmt den Skat auf',
      'picked up the skat': 'den Skat aufgenommen',
      'picking up the skat': 'den Skat aufnehmen',
    },
    also: ['nimmst auf', 'nehme auf'],
  },
  {
    en: 'to put two cards away',
    de: 'drücken',
    sound: 'DRICK-en, round lips',
    level: 'karo',
    forms: {
      'put … away': 'drücken',
      'puts … away': 'drückt',
      'putting … away': 'drücken',
      '(have|had|has|are|is) put … away': 'gedrückt',
      [`(skat|${CARD}) put away`]: 'gedrückt',
      'two away': 'drücken',
    },
    also: ['drückst'],
  },
  {
    en: 'with, without',
    de: 'mit, ohne',
    sound: 'mit, OH-nuh',
    level: 'herz',
    forms: {
      [`with one (${COUNT_ENDS})`]: 'mit einem',
      [`with two (${COUNT_ENDS})`]: 'mit zwei',
      [`with three (${COUNT_ENDS})`]: 'mit drei',
      [`(!even) with five (${COUNT_ENDS})`]: 'mit fünf',
      [`without one (${COUNT_ENDS})`]: 'ohne einen',
      [`without two (${COUNT_ENDS})`]: 'ohne zwei',
      [`without three (${COUNT_ENDS})`]: 'ohne drei',
    },
  },
  {
    en: 'hand game',
    de: 'das Handspiel',
    sound: 'HAHNT-shpeel',
    level: 'herz',
    forms: {
      'hand game': 'Handspiel',
      'hand games': 'Handspiele',
      'from the hand': 'aus der Hand',
    },
    also: ['Kreuz Hand', 'Pik Hand', 'Herz Hand', 'Karo Hand', 'Grand Hand', 'Null Hand'],
  },
  {
    en: 'to announce',
    de: 'ansagen',
    sound: 'AHN-zah-gen',
    level: 'karo',
    forms: {
      announce: 'ansagen',
      announces: 'sagt an',
      announced: 'angesagt',
      announcement: 'Ansage',
      'names the trump suit': 'sagt Trumpf an',
      'names his game': 'sagt sein Spiel an',
      '(and|declarer) names the game': 'sagt das Spiel an',
    },
  },
  {
    en: 'open cards',
    de: 'offene Karten',
    sound: 'OFF-en-uh KAR-ten',
    level: 'herz',
    forms: { 'with open cards': 'mit offenen Karten', 'open cards': 'offene Karten' },
  },
  {
    en: 'open',
    de: 'ouvert',
    sound: 'oo-VAIR',
    level: 'grand',
    forms: { 'null open': 'Null ouvert', 'open null': 'Null ouvert', '(an) open one': 'ouvert' },
  },
  {
    en: 'overbid',
    de: 'überreizt',
    sound: 'ee-ber-RYTST, round lips',
    level: 'herz',
    forms: { overbid: 'überreizt' },
  },
  {
    en: 'base value',
    de: 'der Grundwert',
    sound: 'GROONT-vairt',
    level: 'herz',
    forms: {
      'base value': 'Grundwert',
      'base values': 'Grundwerte',
      'base value of hearts': 'Grundwert von Herz',
    },
  },
  {
    en: 'value of a game',
    de: 'der Spielwert',
    sound: 'SHPEEL-vairt',
    level: 'herz',
    forms: { value: 'Spielwert', values: 'Spielwerte', 'value of … game': 'Spielwert' },
  },
]

const PLAYING: readonly Word[] = [
  {
    en: 'game',
    de: 'das Spiel',
    sound: 'shpeel',
    level: 'karo',
    forms: { game: 'Spiel', games: 'Spiele' },
  },
  {
    en: 'suit game',
    de: 'das Farbspiel',
    sound: 'FARP-shpeel',
    level: 'karo',
    forms: { 'suit game': 'Farbspiel', 'suit games': 'Farbspiele' },
  },
  {
    en: 'deal',
    de: 'das Spiel',
    sound: 'shpeel',
    level: 'karo',
    forms: { [`(!${DOES}|and) deal (!with|number|moves|${DEAL_THEM})`]: 'Spiel', deals: 'Spiele' },
  },
  {
    en: 'to deal',
    de: 'geben',
    sound: 'GAY-ben',
    level: 'karo',
    forms: {
      [`(${DOES}|and) deal (!with)`]: 'geben',
      [`deal (${DEAL_THEM})`]: 'geben',
      'the deal (moves)': 'das Geben',
      '(dealer|who|player|he) deals': 'gibt',
      '(been|were|was|has) dealt': 'gegeben',
    },
  },
  {
    en: 'to cut the cards',
    de: 'abheben',
    sound: 'AHP-hay-ben',
    level: 'karo',
    forms: { '(right) cuts first': 'hebt ab' },
  },
  {
    en: 'clockwise',
    de: 'im Uhrzeigersinn',
    sound: 'im OOR-tsy-ger-zin',
    level: 'karo',
    forms: { clockwise: 'im Uhrzeigersinn' },
  },
  {
    en: 'face down',
    de: 'verdeckt',
    sound: 'fair-DECKT',
    level: 'karo',
    forms: { 'face down': 'verdeckt', 'face down in the middle': 'verdeckt in der Mitte' },
    also: ['verdeckte'],
  },
  {
    en: 'trick',
    de: 'der Stich',
    sound: 'shtich',
    level: 'karo',
    forms: { trick: 'Stich', tricks: 'Stiche' },
    also: ['Stichen'],
  },
  {
    en: 'to take a trick',
    de: 'einen Stich machen',
    sound: 'INE-en shtich MAH-khen',
    level: 'karo',
    forms: {
      'take a trick': 'einen Stich machen',
      'takes a trick': 'macht einen Stich',
      'win a trick': 'einen Stich machen',
      'wins a trick': 'macht einen Stich',
      'take the trick': 'den Stich machen',
      'takes the trick': 'macht den Stich',
      'win the trick': 'den Stich machen',
      'wins the trick': 'macht den Stich',
    },
  },
  {
    en: 'to give up a trick',
    de: 'einen Stich abgeben',
    sound: 'INE-en shtich AHP-gay-ben',
    level: 'kreuz',
    forms: {
      'give up a trick': 'einen Stich abgeben',
      'give away a trick': 'einen Stich abgeben',
      'gives up a trick': 'gibt einen Stich ab',
      'giving up a trick': 'einen Stich abgeben',
    },
  },
  {
    en: 'to lead',
    de: 'ausspielen',
    sound: 'OWSS-shpee-len',
    level: 'karo',
    forms: {
      [`(!${LEAD}) lead`]: 'ausspielen',
      [`(!each card|${LEADS}) leads`]: 'spielt aus',
      led: 'ausgespielt',
      leading: 'ausspielen',
      'opens with': 'spielt aus',
      'lead to the first trick': 'zum ersten Stich ausspielen',
      'leads to the first trick': 'spielt zum ersten Stich aus',
      'leads to the first one': 'spielt zum ersten Stich aus',
      'leads to the next trick': 'spielt zum nächsten Stich aus',
    },
    also: ['spielst aus', 'spiele aus', 'spielen aus', 'kommt raus', 'kommst raus', 'rauskommen'],
  },
  {
    en: 'lead',
    de: 'das Ausspiel',
    sound: 'OWSS-shpeel',
    level: 'pik',
    forms: {
      [`(${LEAD}) lead (!shrinks)`]: 'Ausspiel',
      [`(${LEADS}) leads`]: 'Ausspiele',
    },
  },
  {
    en: 'on lead',
    de: 'am Spiel',
    sound: 'ahm shpeel',
    level: 'pik',
    forms: { 'on lead': 'am Spiel', 'off lead': 'nicht am Spiel' },
  },
  {
    en: 'to follow suit',
    de: 'bedienen',
    sound: 'buh-DEE-nen',
    level: 'karo',
    forms: {
      'follow suit': 'bedienen',
      '(!exchanges) follow (!a game|an annotated game|what|one suit|each other)': 'bedienen',
      '(!Ramsch) follows (!them)': 'bedient',
      followed: 'bedient',
    },
  },
  {
    en: 'to trump',
    de: 'stechen',
    sound: 'SHTECH-en',
    level: 'karo',
    forms: {
      [`(${DOES}|and|by|declarer|me|him|let it|may only|still) trump`]: 'stechen',
      '(!a|an|the|your|my|his|their|one|no) trump (it|the|a trick|fat|what|with|every)': 'stechen',
      [`(${WHO}) trumps`]: 'sticht',
      [`(!${HAVE}) trumps (it|them|my|your|${CARD})`]: 'sticht',
      trumped: 'gestochen',
      '(by|lives on|on) trumping': 'stechen',
      ruff: 'Stechen',
    },
  },
  {
    en: 'to overtrump',
    de: 'überstechen',
    sound: 'ee-ber-SHTECH-en',
    level: 'kreuz',
    forms: { overtrump: 'überstechen', overtrumps: 'übersticht', overtrumped: 'überstochen' },
  },
  {
    en: 'to beat a card',
    de: 'stechen',
    sound: 'SHTECH-en',
    level: 'karo',
    forms: {
      'beats (the|any|every|it|your|all|both|two|mine|my|that)': 'sticht',
      'beats the king': 'sticht den König',
      '(can|could|cannot|never have to|to) beat (it|anything|the ace|the king|the ten|this|what|that)':
        'stechen',
    },
  },
  {
    en: 'to throw away',
    de: 'abwerfen',
    sound: 'AHP-vair-fen',
    level: 'karo',
    forms: {
      'throw … away': 'abwerfen',
      'throws … away': 'wirft ab',
      'threw … away': 'abgeworfen',
      'thrown … away': 'abgeworfen',
      [`throw (a|any|cards|it|something|what|duds|${SUIT}|${CARD})`]: 'abwerfen',
      [`throws (a|an|something|${SUIT}|${CARD})`]: 'wirft ab',
      [`threw (a|the|${CARD})`]: 'abgeworfen',
      '(what do you|first suit you|first card you) throw': 'abwerfen',
    },
  },
  {
    en: 'to draw trumps',
    de: 'Trumpf ziehen',
    sound: 'troompf TSEE-en',
    level: 'pik',
    forms: {
      'draw trumps': 'Trumpf ziehen',
      'draws trumps': 'zieht Trumpf',
      'drawing trumps': 'Trumpf ziehen',
      'pull trumps': 'Trumpf ziehen',
      'pulls trumps': 'zieht Trumpf',
      'pulling trumps': 'Trumpf ziehen',
    },
  },
  {
    en: 'to smear',
    de: 'schmieren',
    sound: 'SHMEE-ren',
    level: 'kontra',
    forms: { smear: 'schmieren', smears: 'schmiert', smeared: 'geschmiert', smearing: 'schmieren' },
  },
  {
    en: 'your turn',
    de: 'du bist dran',
    sound: 'doo bist drahn',
    level: 'karo',
    forms: { 'your turn': 'du bist dran' },
  },
  {
    en: 'to count double',
    de: 'doppelt zählen',
    sound: 'DOP-pelt TSAY-len',
    level: 'herz',
    forms: { 'counts double': 'zählt doppelt', 'count double': 'doppelt zählen' },
  },
]

const AFTERWARDS: readonly Word[] = [
  {
    en: 'score sheet',
    de: 'die Spielliste',
    sound: 'SHPEEL-liss-tuh',
    level: 'karo',
    forms: { 'score sheet': 'Spielliste', '(the) sheet': 'Liste' },
  },
  {
    en: 'tournament',
    de: 'das Turnier',
    sound: 'toor-NEER',
    level: 'karo',
    forms: { tournament: 'Turnier', tournaments: 'Turniere', 'tournament deck': 'Turnierbild' },
  },
  {
    en: 'to win',
    de: 'gewinnen',
    sound: 'guh-VIN-en',
    level: 'karo',
    forms: { win: 'gewinnen', wins: 'gewinnt', won: 'gewonnen' },
    plain: true,
  },
  {
    en: 'to lose',
    de: 'verlieren',
    sound: 'fair-LEER-en',
    level: 'karo',
    forms: { lose: 'verlieren', loses: 'verliert', lost: 'verloren' },
    plain: true,
  },
  {
    en: 'to play',
    de: 'spielen',
    sound: 'SHPEE-len',
    level: 'karo',
    forms: { play: 'spielen', plays: 'spielt', played: 'gespielt', playing: 'spielen' },
    plain: true,
  },
]

/** Pub rules. In a text these words stand in German anyway, so they are only listed, with their sound. */
const HOUSE: readonly Word[] = [
  {
    en: 'the declarer’s game counts double',
    de: 'das Kontra',
    sound: 'KON-trah',
    level: 'ramsch',
    forms: { Kontra: 'Kontra' },
    plain: true,
  },
  {
    en: 'it counts double once more',
    de: 'das Re',
    sound: 'ray',
    level: 'ramsch',
    forms: { 'say Re': 'Re' },
    plain: true,
  },
  {
    en: 'everybody plays alone when all have passed',
    de: 'der Ramsch',
    sound: 'rahmsh',
    level: 'ramsch',
    forms: { Ramsch: 'Ramsch' },
    plain: true,
  },
  {
    en: 'to hand the skat on unseen',
    de: 'schieben',
    sound: 'SHEE-ben',
    level: 'ramsch',
    forms: { 'hand the skat on unseen': 'schieben' },
    plain: true,
  },
  {
    en: 'a player without a single trick',
    de: 'die Jungfrau',
    sound: 'YOONG-frow',
    level: 'ramsch',
    forms: { maiden: 'Jungfrau' },
    plain: true,
  },
  {
    en: 'all ten tricks',
    de: 'der Durchmarsch',
    sound: 'DOORCH-marsh',
    level: 'ramsch',
    forms: { 'march through': 'Durchmarsch' },
    plain: true,
  },
  {
    en: 'a round that counts double',
    de: 'die Bockrunde',
    sound: 'BOCK-roon-deh',
    level: 'ramsch',
    forms: { 'Bock round': 'Bockrunde', 'Bock rounds': 'Bockrunden' },
    plain: true,
  },
]

/** All words, in the order of a deal. */
export const WORD_GROUPS: readonly { en: string; de: string; words: readonly Word[] }[] = [
  { en: 'Who sits at the table', de: 'Wer am Tisch sitzt', words: PLAYERS },
  { en: 'The cards', de: 'Die Karten', words: CARDS },
  { en: 'The auction', de: 'Das Reizen', words: AUCTION },
  { en: 'Playing', de: 'Das Spielen', words: PLAYING },
  { en: 'After the deal', de: 'Nach dem Spiel', words: AFTERWARDS },
  { en: 'The rules of the pub', de: 'Kneipenregeln', words: HOUSE },
]

export const WORDS: readonly Word[] = WORD_GROUPS.flatMap((g) => g.words)
