/**
 * What people really say at a Skat table. `en` is the literal translation, `means` what is meant.
 * `cue` tells the trainer when a computer player may say it.
 */
export type Cue =
  | 'dealing'
  | 'slow'
  | 'open-bidding'
  | 'pass'
  | 'others-bid'
  | 'take-skat'
  | 'discard'
  | 'hand-game'
  | 'game-diamonds'
  | 'game-hearts'
  | 'game-spades'
  | 'game-clubs'
  | 'game-grand'
  | 'game-null'
  | 'game-open'
  | 'draw-trump'
  | 'side-ace'
  | 'king-falls'
  | 'old-man'
  | 'smear'
  | 'big-trick'
  | 'late-big-trick'
  | 'lead-long'
  | 'lead-short'
  | 'second-hand'
  | 'fulls-gone'
  | 'weak-hand'
  | 'strong-hand'
  | 'sure-win'
  | 'tie'
  | 'schneider'
  | 'just-made-it'
  | 'lost'
  | 'score'
  /** House rules: somebody has just doubled, or doubled back. */
  | 'kontra'
  | 're'
  /** Everybody has passed and the Ramsch begins; somebody picks up a fat trick in it; somebody has to pay; or takes all ten. */
  | 'ramsch'
  | 'ramsch-trick'
  | 'ramsch-lost'
  | 'march'

export interface Saying {
  id: string
  de: string
  /** Word-for-word English. */
  en: string
  /** What it means at the table and why people say it. */
  means: string
  cues: Cue[]
  /** Vulgar, but common. */
  coarse?: boolean
  /** Real advice you can play by (true) or just table music (false). */
  advice: boolean
}

export const SAYINGS: readonly Saying[] = [
  // Dealing and table manners
  {
    id: 'geben-hoeren-sagen',
    de: 'Geben, Hören, Sagen.',
    en: 'Deal, listen, speak.',
    means:
      'The order round the table before every game: dealer deals, forehand listens, middlehand names the first number.',
    cues: ['dealing', 'open-bidding'],
    advice: true,
  },
  {
    id: 'wer-schreibt',
    de: 'Wer schreibt, der bleibt.',
    en: 'He who writes, stays.',
    means:
      'The one who keeps the score sheet does well. Half a joke about honesty, half a compliment for paying attention.',
    cues: ['score'],
    advice: false,
  },
  {
    id: 'totgemischt',
    de: 'In Köln hat sich mal einer totgemischt.',
    en: 'Somebody in Cologne once shuffled himself to death.',
    means: 'The cards are shuffled enough. Deal.',
    cues: ['dealing'],
    advice: false,
  },
  {
    id: 'stueck-holz',
    de: 'Karte oder ein Stück Holz!',
    en: 'A card or a piece of wood!',
    means: 'Play something. Anything. You have been thinking for a while.',
    cues: ['slow'],
    advice: false,
  },
  {
    id: 'was-liegt',
    de: 'Was liegt, liegt.',
    en: 'What is down is down.',
    means: 'A card on the table cannot be taken back.',
    cues: [],
    advice: true,
  },
  // Bidding
  {
    id: 'fahrradklingel',
    de: "Siebzehneinhalb und 'ne Fahrradklingel.",
    en: 'Seventeen and a half and a bicycle bell.',
    means: 'I pass. The lowest bid is eighteen, and this hand does not reach it.',
    cues: ['pass', 'weak-hand'],
    advice: false,
  },
  {
    id: 'nicht-auf-den-skat',
    de: 'Man reizt nicht auf den Skat.',
    en: 'You do not bid on the skat.',
    means:
      'Do not bid a hand that only works if the right two cards are lying there. Everybody says it, and everybody sometimes does it.',
    cues: ['take-skat'],
    advice: true,
  },
  {
    id: 'keine-drei-spiele',
    de: 'Es gibt keine drei Spiele.',
    en: 'There are no three games.',
    means:
      'Not in one deal. If the other two have both been bidding, your own hand is worth less than it looks: trumps will split badly and aces will be trumped.',
    cues: ['others-bid'],
    advice: true,
  },
  {
    id: 'hand-allerhand',
    de: 'Hand hat allerhand.',
    en: 'Hand has all sorts going for it.',
    means:
      'A hand game, played without looking at the skat, is worth a step more, and it impresses people. "Allerhand" also means "that is quite something".',
    cues: ['hand-game'],
    advice: false,
  },
  {
    id: 'von-jedem-dorf',
    de: 'Von jedem Dorf ein Köter.',
    en: 'A mutt from every village.',
    means: 'A hand with a bit of every suit and nothing worth having.',
    cues: ['weak-hand', 'pass'],
    advice: false,
  },
  {
    id: 'bunter-hund',
    de: 'Ein bunter Hund.',
    en: 'A motley dog.',
    means: 'A hand with at least two cards of every suit. No long suit, no void, no fun.',
    cues: ['weak-hand', 'pass'],
    advice: false,
  },
  {
    id: 'oma-blatt',
    de: 'Ein Oma-Blatt.',
    en: "A grandma's hand.",
    means:
      'So strong that even your grandmother would win with it. The upgrade is "Oma mit Hund und Tasche", grandma with dog and handbag.',
    cues: ['strong-hand', 'sure-win'],
    advice: false,
  },
  {
    id: 'soldat',
    de: 'Der eine wird Soldat, der andere sein Kamerad.',
    en: 'One becomes a soldier, the other his comrade.',
    means: 'Said while putting two cards into the skat.',
    cues: ['discard'],
    advice: false,
  },
  {
    id: 'goldene-ohren',
    de: 'Oha, zwei goldene Ohren.',
    en: 'Oh my, two golden ears.',
    means:
      'Said on looking into the skat, because it sounds like something and gives nothing away.',
    cues: ['take-skat'],
    advice: false,
  },
  // Naming the game
  {
    id: 'wer-nicht-weiss',
    de: 'Wer nicht weiß, wie und wo, der spielt Karo.',
    en: 'He who does not know how or where plays diamonds.',
    means: 'Teasing, when somebody ends up in the cheapest suit. It rhymes in German.',
    cues: ['game-diamonds'],
    advice: false,
  },
  {
    id: 'herz-hat-jeder',
    de: 'Ein Herz hat jeder.',
    en: 'Everybody has a heart.',
    means:
      'Said when hearts are trumps or hearts are led, in the hope that everybody has to follow.',
    cues: ['game-hearts'],
    advice: false,
  },
  {
    id: 'waldspecht',
    de: 'Pikus, der Waldspecht!',
    en: 'Pikus the woodpecker!',
    means: 'Spades are trumps. "Pik" means spades, and Picus is the woodpecker.',
    cues: ['game-spades'],
    advice: false,
  },
  {
    id: 'keller',
    de: 'Aus dem Keller klingt es dumpf: Pik ist Trumpf.',
    en: 'A hollow sound comes from the cellar: spades are trumps.',
    means:
      'Another way to announce spades. "Dumpf" and "Trumpf" rhyme, which is all the reason it needs.',
    cues: ['game-spades'],
    advice: false,
  },
  {
    id: 'kreuz-hat-jeder',
    de: 'Ein Kreuz hat jeder.',
    en: 'Everybody has a cross.',
    means: 'Clubs are "Kreuz", which also means cross, as in a cross to bear.',
    cues: ['game-clubs'],
    advice: false,
  },
  {
    id: 'null-ist-gut',
    de: 'Null ist gut, wenn man ihn gewinnen tut.',
    en: 'Null is good if you do win it.',
    means: 'Dry comment when somebody announces Null.',
    cues: ['game-null'],
    advice: false,
  },
  {
    id: 'mauer',
    de: "Sieben, Neun und Bauer steh'n wie eine Mauer.",
    en: 'Seven, nine and jack stand like a wall.',
    means:
      'In Null, seven, nine and jack of a suit are watertight: whatever is led, you can play a lower card.',
    cues: ['game-null'],
    advice: true,
  },
  {
    id: 'acht-alleine',
    de: 'Steht die Acht beim Null alleine, spiel nur aus Vorhand dich ins Reine.',
    en: 'If the eight stands alone in Null, play yourself clear from forehand only.',
    means:
      'A lone eight is the classic hole in a Null. If you lead to the first trick, lead it at once and the hole is gone.',
    cues: ['game-null'],
    advice: true,
  },
  {
    id: 'hosen-runter',
    de: 'Hosen runter!',
    en: 'Pants down!',
    means: 'Show your cards. For open games, or when somebody claims the rest.',
    cues: ['game-open'],
    advice: false,
  },
  // Declarer
  {
    id: 'trumpf-seele',
    de: 'Trumpf ist die Seele vom Spiel.',
    en: 'Trump is the soul of the game.',
    means:
      'As declarer, draw trumps. Each of yours pulls two of theirs, and then your aces are safe.',
    cues: ['draw-trump'],
    advice: true,
  },
  {
    id: 'doerfer',
    de: 'Der geht über die Dörfer.',
    en: 'He is going by way of the villages.',
    means:
      'The declarer cashes side aces instead of drawing trumps, usually because the trumps are weak.',
    cues: ['side-ace'],
    advice: true,
  },
  {
    id: 'koenig-gewoehnlich',
    de: "Kommt der König, geht's gewöhnlich.",
    en: 'If the king comes, it usually works.',
    means:
      'The declarer leads an ace and a king drops on it. That defender is probably out of the suit or close to it, and the points are welcome.',
    cues: ['king-falls'],
    advice: false,
  },
  {
    id: 'grosse-kleine',
    de: 'Die Großen holen die Kleinen.',
    en: 'The big ones fetch the little ones.',
    means: 'Said while pulling trumps from the top.',
    cues: ['draw-trump'],
    advice: false,
  },
  {
    id: 'der-alte',
    de: 'Der Alte.',
    en: 'The old man.',
    means: 'The jack of clubs, highest trump in every game except Null.',
    cues: ['old-man'],
    advice: false,
  },
  {
    id: 'einen-mitnehmen',
    de: 'Wenn man einen kann, soll man einen mitnehmen.',
    en: 'If you can [get] one, you should take one along.',
    means:
      'Take the trick while you can. The verb is missing in the first half, and nobody misses it. Good advice for fat tricks, bad advice for empty ones.',
    cues: ['big-trick'],
    advice: true,
  },
  {
    id: 'gewonnen-verloren',
    de: 'Mache nie aus einem gewonnenen Spiel ein verlorenes.',
    en: 'Never turn a won game into a lost one.',
    means: 'Once 61 is safe, stop reaching for more. It is the most expensive kind of greed.',
    cues: ['sure-win'],
    advice: true,
  },
  {
    id: 'gutes-pferd',
    de: 'Ein gutes Pferd springt nur so hoch, wie es muss.',
    en: 'A good horse jumps only as high as it must.',
    means: 'A general proverb that fits a win with 61 or 62 points perfectly.',
    cues: ['just-made-it'],
    advice: false,
  },
  // Defenders
  {
    id: 'freunde-kurz',
    de: 'Dem Freunde kurz, dem Feinde lang.',
    en: 'Short to the friend, long to the foe.',
    means:
      'Opening lead for defenders. If your partner plays next, lead your short suit. If the declarer plays next, lead your long one.',
    cues: ['lead-long', 'lead-short'],
    advice: true,
  },
  {
    id: 'kurzer-weg',
    de: 'Kurzer Weg, lange Farbe. Langer Weg, kurze Farbe.',
    en: 'Short way, long suit. Long way, short suit.',
    means: 'The same rule from the seat: the "way" is how many places it is to the declarer.',
    cues: ['lead-long', 'lead-short'],
    advice: true,
  },
  {
    id: 'zweiter-mann',
    de: 'Der zweite Mann, so hoch er kann.',
    en: 'The second man, as high as he can.',
    means:
      'Playing second, go high: you make the last player pay, or you own the trick and your partner can put points on it.',
    cues: ['second-hand'],
    advice: true,
  },
  {
    id: 'ass-und-zehn',
    de: 'Hast du Ass und Zehn gesehen, musst du von der Farbe gehen.',
    en: 'Once you have seen the ace and the ten, you must leave the suit.',
    means:
      'With ace and ten gone there are few points left in a suit. Lead it again and the declarer throws a loser on it for free.',
    cues: ['fulls-gone'],
    advice: true,
  },
  {
    id: 'grand-aesse',
    de: 'Beim Grand spielt man Ässe oder hält die Fresse.',
    en: 'Against a Grand you lead aces, or you shut your trap.',
    means:
      'Defending a Grand, cash your aces at once. Later the declarer runs a long suit and you never get in.',
    cues: ['game-grand'],
    coarse: true,
    advice: true,
  },
  {
    id: 'neun-aufmachen',
    de: 'Neun aufmachen bringt nie was.',
    en: 'Opening with a nine never gets you anything.',
    means: 'Do not start a new suit with a nine just because you do not know what else to do.',
    cues: [],
    advice: true,
  },
  {
    id: 'gut-schmiert',
    de: 'Wer gut schmiert, der gut fährt.',
    en: 'He who greases well rides well.',
    means:
      'A proverb about cart wheels (and bribes). At the table: put your points on the tricks your partner wins.',
    cues: ['smear'],
    advice: true,
  },
  {
    id: 'langsam-lang',
    de: 'Langsam gleich lang, schnell gleich blank.',
    en: 'Slow means long, quick means bare.',
    means:
      'A tell. Whoever hesitates before following has a choice; whoever plays at once had only one card. Keep your own rhythm even.',
    cues: [],
    advice: true,
  },
  {
    id: 'enten-fett',
    de: 'Hinten sind die Enten fett.',
    en: 'The ducks are fat at the back.',
    means:
      'The richest tricks come at the end, when only big cards are left. Keep a trump for them.',
    cues: ['late-big-trick'],
    advice: true,
  },
  {
    id: 'ente',
    de: 'Hinten kackt die Ente.',
    en: 'The duck craps at the back.',
    means: 'It is not over until the last trick.',
    cues: ['late-big-trick', 'lost', 'ramsch-lost'],
    coarse: true,
    advice: false,
  },
  // Results
  {
    id: 'spaltarsch',
    de: 'Gespaltener Arsch!',
    en: 'Split ass!',
    means: 'Sixty points each. The declarer has lost by one point.',
    cues: ['tie'],
    coarse: true,
    advice: false,
  },
  {
    id: 'schneider-leute',
    de: 'Schneider sind auch Leute.',
    en: 'Tailors are people too.',
    means: 'Consolation for a side that stayed under 31 points. "Schneider" means tailor.',
    cues: ['schneider'],
    advice: false,
  },
  {
    id: 'wer-spielt-was',
    de: 'Wer spielt was, und warum?',
    en: 'Who is playing what, and why?',
    means: 'The question that comes up around one in the morning.',
    cues: ['slow'],
    advice: false,
  },
  {
    id: 'waldfee',
    de: 'Holla, die Waldfee!',
    en: 'Whoa, the wood fairy!',
    means: 'Surprise at a card nobody expected.',
    cues: ['big-trick', 'ramsch-trick'],
    advice: false,
  },
  // House rules. Everyday proverbs that fit the moment; the game itself has brought up few sayings about them.
  {
    id: 'wers-glaubt',
    de: "Wer's glaubt, wird selig.",
    en: 'He who believes it will be blessed.',
    means:
      'I do not believe a word of it. It goes back to the Bible and has long been an everyday remark. The shortest explanation of a Kontra.',
    cues: ['kontra'],
    advice: false,
  },
  {
    id: 'vertrauen-kontrolle',
    de: 'Vertrauen ist gut, Kontrolle ist besser.',
    en: 'Trust is good, checking is better.',
    means:
      'A proverb for people who want to see for themselves. Fits whoever has just doubled your game.',
    cues: ['kontra'],
    advice: false,
  },
  {
    id: 'nicht-wagt',
    de: 'Wer nicht wagt, der nicht gewinnt.',
    en: 'He who does not dare does not win.',
    means:
      'Nothing ventured, nothing gained. For a bold Kontra, or for somebody who tries to take all ten tricks.',
    cues: ['kontra', 'march'],
    advice: false,
  },
  {
    id: 'jetzt-erst-recht',
    de: 'Jetzt erst recht!',
    en: 'Now all the more!',
    means:
      'You are against it, so I do it even more. What many declarers feel when they say Re. It is not a reason.',
    cues: ['re'],
    advice: false,
  },
  {
    id: 'hochmut',
    de: 'Hochmut kommt vor dem Fall.',
    en: 'Pride comes before the fall.',
    means:
      'The same proverb as in English. A game lost after Kontra and Re costs eight times its value.',
    cues: ['re'],
    advice: true,
  },
  {
    id: 'rette-sich',
    de: 'Rette sich, wer kann!',
    en: 'Save yourself if you can!',
    means: 'Everybody looks after number one. A Ramsch in four words.',
    cues: ['ramsch'],
    advice: false,
  },
  {
    id: 'augen-zu',
    de: 'Augen zu und durch.',
    en: 'Eyes shut and through.',
    means:
      'Get it over with. For a Ramsch with a terrible hand, and for most other things you would rather not look at.',
    cues: ['ramsch'],
    advice: false,
  },
  {
    id: 'letzten-hunde',
    de: 'Den Letzten beißen die Hunde.',
    en: 'The last one gets bitten by the dogs.',
    means:
      'A general proverb, and the best advice for a Ramsch: the last trick is the fattest, and the skat comes on top.',
    cues: ['ramsch', 'ramsch-lost'],
    advice: true,
  },
  {
    id: 'wer-hat-dem',
    de: 'Wer hat, dem wird gegeben.',
    en: 'To him who has, more is given.',
    means:
      'Another line from the Bible. In a Ramsch for the player who has the most points already and gets the next fat trick as well.',
    cues: ['ramsch-trick'],
    advice: false,
  },
  {
    id: 'einer-muss',
    de: 'Einer muss es ja machen.',
    en: 'Somebody has to do it.',
    means: 'Dry comment on a trick nobody wanted.',
    cues: ['ramsch-trick'],
    advice: false,
  },
  {
    id: 'schaden-spott',
    de: 'Wer den Schaden hat, braucht für den Spott nicht zu sorgen.',
    en: 'He who has the damage need not provide the mockery.',
    means: 'The mockery comes by itself: from the two who do not have to pay.',
    cues: ['ramsch-lost'],
    advice: false,
  },
  {
    id: 'pech-im-spiel',
    de: 'Pech im Spiel, Glück in der Liebe.',
    en: 'Bad luck at play, good luck in love.',
    means: 'The usual consolation for whoever loses at cards.',
    cues: ['lost', 'ramsch-lost'],
    advice: false,
  },
  {
    id: 'frechheit',
    de: 'Frechheit siegt.',
    en: 'Cheek wins.',
    means: 'Boldness pays. For somebody who has really taken all ten tricks.',
    cues: ['march'],
    advice: false,
  },
]

const BY_ID = new Map(SAYINGS.map((s) => [s.id, s]))

export function saying(id: string): Saying {
  const s = BY_ID.get(id)
  if (!s) throw new Error(`Unknown saying "${id}"`)
  return s
}

/** Whether there is such a saying. What a browser has kept may name one that has gone since. */
export const isSaying = (id: string | undefined): id is string => id !== undefined && BY_ID.has(id)

export const sayingsFor = (cue: Cue, coarse = true): Saying[] =>
  SAYINGS.filter((s) => s.cues.includes(cue) && (coarse || !s.coarse))
