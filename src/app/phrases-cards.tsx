/** The cards by name: what is printed on them, what Germans call them, and any card read aloud. */

import { shallowRef, type VNodeChild } from 'vue'

import { TERMS } from '../content/glossary.ts'
import { WORDS, type Word } from '../content/words.ts'
import {
  type Card,
  cardName,
  cardNameDe,
  type Game,
  parseCard,
  pointsOf,
  RANK_LABEL,
  RANK_LABEL_DE,
  RANK_NAME,
  rankOf,
  SUIT_NAME,
  SUITS,
  sortHand,
} from '../engine/index.ts'
import { Both } from '../ui/both.tsx'
import { Hand, PlayingCard, SuitIcon } from '../ui/cards.tsx'
import { component } from '../ui/component.ts'
import { Plain, Scope } from '../ui/gloss.tsx'
import { SpeakButton } from '../ui/speak.tsx'
import { text } from './shell-text.tsx'

/** The entry of the dictionary for a suit or a rank: "hearts", "ten". */
function wordFor(en: string): Word {
  const word = WORDS.find((w) => w.en === en)
  if (!word) throw new Error(`The dictionary has no "${en}".`)
  return word
}

/** From ♣ down to ♦, and from the ace down to the seven: the order in which they are worth something. */
const SUITS_DOWN = [...SUITS].toReversed()
const RANKS_DOWN = ['HA', 'H10', 'HK', 'HQ', 'HJ', 'H9', 'H8', 'H7'].map(parseCard)

/** "Printed J, on a German deck B. Worth 2 points." */
function onTheCard(c: Card): string {
  const [en, de] = [RANK_LABEL[rankOf(c)], RANK_LABEL_DE[rankOf(c)]]
  const points = pointsOf(c)
  return `Printed ${en}${en === de ? '' : `, on a German deck ${de}`}. Worth ${points || 'no'} points.`
}

interface NameProps {
  word: Word
  picture: VNodeChild
  /** What is printed on the card. */
  print?: string
}
function Name({ word, picture, print }: NameProps) {
  // The glossary knows the names of other regions and other decks.
  const term = TERMS.find((t) => t.de === word.de)
  return (
    <li class="ph is-card">
      <span class="ph-pic" aria-hidden="true">
        {picture}
      </span>
      <div>
        <p class="ph-de">
          <span lang="de">{word.de}</span>
          {term?.also && (
            <small>
              also <span lang="de">{term.also}</span>
            </small>
          )}
        </p>
        <p class="ph-en">
          <Plain>{word.en}</Plain> <small>{word.sound}</small>
        </p>
        <p class="ph-note">
          <Plain>{print ?? (term?.lit && text(`Literally: ${term.lit}.`))}</Plain>
        </p>
      </div>
      <SpeakButton text={word.de} />
    </li>
  )
}

/** Tap a card and hear how it is called. */
const AnyCard = component(() => {
  const c = shallowRef(parseCard('H10'))
  return () => (
    <div class="any-card">
      <p class="any-card-name" aria-live="polite">
        <b lang="de">{cardNameDe(c.value)}</b> <span>{cardName(c.value)}</span>
        <SpeakButton text={cardNameDe(c.value)} />
      </p>
      {SUITS_DOWN.map((s) => (
        <Hand
          key={s}
          cards={sortHand(
            Array.from({ length: 8 }, (_, rank) => s * 8 + rank),
            s as Game,
          )}
          size="clamp(54px, 15vw, 72px)"
          align="left"
          onPick={(next) => {
            c.value = next
          }}
          picked={[c.value]}
          label={SUIT_NAME[s]!}
        />
      ))}
    </div>
  )
})

export const CardNames = () => (
  <>
    <Scope as="section">
      <h2 class="a-h">
        <Both en="The four suits" de="Die vier Farben" side />
      </h2>
      <ul class="phs">
        {SUITS_DOWN.map((s) => (
          <Name key={s} word={wordFor(SUIT_NAME[s]!)} picture={<SuitIcon suit={s} />} />
        ))}
      </ul>
    </Scope>
    <Scope as="section">
      <h2 class="a-h">
        <Both en="The eight ranks" de="Die acht Werte" side />
      </h2>
      <ul class="phs">
        {RANKS_DOWN.map((c) => (
          <Name
            key={c}
            word={wordFor(RANK_NAME[rankOf(c)]!)}
            picture={<PlayingCard c={c} />}
            print={onTheCard(c)}
          />
        ))}
      </ul>
    </Scope>
    <Scope as="section">
      <h2 class="a-h">
        <Both en="Suit first, then rank" de="Erst die Farbe, dann der Wert" side />
      </h2>
      <p class="a-p">The ten of hearts is one word in German. Tap any card.</p>
      <AnyCard />
    </Scope>
  </>
)
