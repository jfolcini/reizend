/** Things that lie on the table in more than one exercise. */
import type { VNodeChild } from 'vue'

import { type LabelText, SEAT_NAME } from '../../content/labels.ts'
import {
  type Card,
  type Game,
  GRAND,
  NULL,
  type Seat,
  type Suit,
  type Trick,
  type View,
} from '../../engine/index.ts'
import { Both, Label, SuitName, TrumpIs } from '../../ui/both.tsx'
import { CardFace, CardRef, SuitIcon, useCardName } from '../../ui/cards.tsx'
import { component } from '../../ui/component.ts'
import { glossed } from '../../ui/gloss.tsx'
import { Player } from '../../ui/TrickTable.tsx'
import { NoneLeft } from '../seen.tsx'
import { Choices } from './frame.tsx'
import { gameWord } from './gen/common.ts'

/** What is played, on a white tag: "hearts are trumps", or in the words that are said when a game is announced. */
export const GameChip = ({
  game,
  said,
}: {
  game: Game
  said?: { en: string; de: string } | undefined
}) => (
  <span class="d-chip on-card">
    {game >= 4 && <b>{gameWord(game)}</b>}
    {said ? (
      <>
        {game < 4 && <SuitIcon suit={game as Suit} />}
        <Both {...said} />
      </>
    ) : (
      <TrumpIs game={game} />
    )}
  </span>
)

const GAMES: readonly Game[] = [3, 2, 1, 0, GRAND, NULL]

/** The six games as buttons. */
export const GameChoices = component(
  (props: { onPick: (g: Game) => void }) => () => {
    const { onPick } = props
    return (
      <Choices
        cols={3}
        label="Games"
        items={GAMES.map((g) => ({
          key: g,
          label: g < 4 ? <SuitName suit={g as Suit} /> : gameWord(g),
        }))}
        onPick={(i) => onPick(GAMES[i]!)}
      />
    )
  },
  ['onPick'],
)

export type CardMark = 'yes' | 'no' | 'also'

export interface CardRowsProps {
  cards: readonly Card[]
  /** Cards per row; found from the number of cards if left out. */
  cols?: number
  onTap?: ((c: Card) => void) | undefined
  picked?: readonly Card[]
  marks?: ReadonlyMap<Card, CardMark>
  /** Small tags on the corner of a card, e.g. what it costs. */
  tags?: ReadonlyMap<Card, string>
  dim?: ((c: Card) => boolean) | undefined
  glow?: ((c: Card) => boolean) | undefined
  disabled?: boolean
  label?: string
}

const COLS: Record<number, number> = {
  1: 1,
  2: 2,
  3: 3,
  4: 4,
  5: 5,
  6: 3,
  7: 4,
  8: 4,
  9: 5,
  10: 5,
  11: 6,
  12: 6,
}
const MARK: Record<CardMark, string> = { yes: 'right', no: 'wrong', also: 'missed' }

/** Cards in rows instead of a fan: every one is wide enough for a thumb. The second row covers the first a little. */
export const CardRows = component(
  (props: CardRowsProps) => () => {
    const {
      cards,
      cols = COLS[cards.length] ?? 6,
      onTap,
      picked = [],
      marks,
      tags,
      dim,
      glow,
      disabled,
      label = 'your hand',
    } = props
    const nameOf = useCardName()
    const rows: Card[][] = []
    for (let i = 0; i < cards.length; i += cols) rows.push(cards.slice(i, i + cols))
    const one = (c: Card) => {
      const mark = marks?.get(c)
      const tag = tags?.get(c)
      const cls = [
        'd-card',
        picked.includes(c) && 'up',
        dim?.(c) && 'dim',
        glow?.(c) && 'glow',
        mark && `m-${mark}`,
      ]
        .filter(Boolean)
        .join(' ')
      const name = `${nameOf(c)}${mark ? `, ${MARK[mark]}` : ''}${tag ? `, ${tag}` : ''}`
      const inside = (
        <>
          <CardFace c={c} />
          {mark && (
            <svg class="d-cardmark" viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="12" cy="12" r="11" />
              <path
                d={
                  mark === 'no'
                    ? 'M7.500 7.500l9 9m0-9l-9 9'
                    : mark === 'yes'
                      ? 'M6.500 12.500l3.700 3.700 7.300-8'
                      : 'M12 6.500v11M6.500 12h11'
                }
              />
            </svg>
          )}
          {tag && (
            <span class="d-cardtag num" aria-hidden="true">
              {tag}
            </span>
          )}
        </>
      )
      return onTap && !disabled ? (
        <button
          type="button"
          key={c}
          class={cls}
          aria-label={name}
          aria-pressed={picked.includes(c)}
          onClick={() => onTap(c)}
        >
          {inside}
        </button>
      ) : (
        <span key={c} class={cls} role="img" aria-label={name}>
          {inside}
        </span>
      )
    }
    return (
      <div class="d-rows" style={{ '--cols': cols }} role="group" aria-label={label}>
        {rows.map((row) => (
          <div key={row[0]}>{row.map(one)}</div>
        ))}
      </div>
    )
  },
  ['cards', 'cols', 'onTap', 'picked', 'marks', 'tags', 'dim', 'glow', 'disabled', 'label'],
)

/** A card named on a white tag: ♣J. */
export const CardTag = component(
  (props: { c: Card; class?: string }) => () => {
    const { c, class: k = '' } = props
    return (
      <span class={`d-tag on-card ${k}`}>
        <CardRef c={c} />
      </span>
    )
  },
  ['c', 'class'],
)

/**
 * The cards of a trick in progress, side by side, with who played them and what they are. With `seen` also who has shown to
 * be out of what, and an empty place for a player who comes after you.
 */
export const OnTable = ({
  cards,
  leader,
  roles,
  seen,
}: {
  cards: readonly Card[]
  leader: Seat
  /** A word under the name, by seat: "declarer", "partner". */
  roles?: readonly LabelText[]
  seen?: View
}) => {
  const seats = [0, 1, 2].map((i) => ((leader + i) % 3) as Seat).filter((s) => s !== 0)
  return (
    <div class="d-lead is-mid">
      {seats.map((seat) => {
        const at = (seat - leader + 3) % 3
        const c = cards[at]
        if (c === undefined && !seen) return null
        return (
          <figure key={seat}>
            {c === undefined ? (
              <span class="d-empty" />
            ) : (
              <CardRows cards={[c]} label={SEAT_NAME[seat]} />
            )}
            <figcaption>
              <Player
                seat={seat}
                tags={[
                  at === 0 && 'led',
                  c === undefined && <Both en="plays after you" de="nach dir" side />,
                  roles?.[seat] ?? false,
                ]}
              />
              {seen && <NoneLeft v={seen} seat={seat} />}
            </figcaption>
          </figure>
        )
      })}
    </div>
  )
}

export interface TrickLine {
  /** What stands at the end of the line: the running number after this trick. */
  after?: VNodeChild
  /** Something small before it: "+17". */
  change?: VNodeChild
  /** Tricks that do not count are pale. */
  pale?: boolean
}

/**
 * All tricks of a question on one sheet, one column per player. The card that was led carries a small arrow. The last
 * column has room for the running number a player keeps in mind.
 */
export function TrickList({
  tricks,
  lines = [],
  strong,
  head,
  start,
  declarer,
}: {
  tricks: readonly Trick[]
  lines?: readonly TrickLine[]
  /** Cards to point out. */
  strong?: ((c: Card, seat: Seat, trick: number) => boolean) | undefined
  /** Heading of the last column; without one the column is left out. */
  head?: { en: string; de: string } | undefined
  /** Number before the first trick, with a word on where it comes from. */
  start?: { text: VNodeChild; value: VNodeChild }
  declarer: Seat
}) {
  return glossed(
    <table class="d-list num">
      <thead>
        <tr>
          <th scope="col">
            <span class="vh">
              <Both en="Trick" de="Stich" />
            </span>
          </th>
          {SEAT_NAME.map((n, s) => (
            <th scope="col" key={n}>
              {s === declarer ? (
                <b>
                  <Label en={n} />
                </b>
              ) : (
                <Label en={n} />
              )}
            </th>
          ))}
          {head !== undefined && (
            <th scope="col" class="r">
              <Both {...head} />
            </th>
          )}
        </tr>
      </thead>
      <tbody>
        {start && (
          <tr>
            <td />
            <td colspan={3}>{start.text}</td>
            <td class="r">
              <b>{start.value}</b>
            </td>
          </tr>
        )}
        {tricks.map((t, i) => (
          <tr key={i} class={lines[i]?.pale ? 'pale' : undefined}>
            <td>{i + 1}</td>
            {([0, 1, 2] as Seat[]).map((seat) => {
              const c = t.cards[(seat - t.leader + 3) % 3]!
              const cls = `d-tag on-card${strong?.(c, seat, i) ? ' strong' : ''}`
              return (
                <td key={seat} class={seat === t.leader ? 'led' : undefined}>
                  <span class={cls}>
                    <CardRef c={c} />
                    {seat === t.leader && <span class="vh"> led</span>}
                  </span>
                </td>
              )
            })}
            {head !== undefined && (
              <td class="r">
                {lines[i]?.change && <small>{lines[i].change} </small>}
                <b>{lines[i]?.after}</b>
              </td>
            )}
          </tr>
        ))}
      </tbody>
    </table>,
  )
}

/** A small bill on a beer mat: what counts, line by line, and the total. */
export function Bill({
  rows,
  total,
  title,
}: {
  rows: readonly { text: VNodeChild; value: VNodeChild; key?: string }[]
  total?: { text: VNodeChild; value: VNodeChild }
  title?: VNodeChild
}) {
  return glossed(
    <div class="d-bill">
      {title && <p class="d-billhead">{title}</p>}
      <dl class="num">
        {rows.map((x, i) => (
          <div key={x.key ?? i}>
            <dt>{x.text}</dt>
            <dd>{x.value}</dd>
          </div>
        ))}
        {total && (
          <div class="sum">
            <dt>{total.text}</dt>
            <dd>{total.value}</dd>
          </div>
        )}
      </dl>
    </div>,
  )
}
