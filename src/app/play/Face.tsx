/**
 * Card faces and portraits are by far the biggest pictures on the table, and they never change once drawn.
 * These wrappers keep a phone from comparing hundreds of lines on every move.
 */
import { Component, type ComponentChildren, type JSX } from 'preact';
import type { Card } from '../../engine/index.ts';
import { CardFace, useCardName } from '../../ui/cards.tsx';
import type { Regular } from './people.ts';
import { Bust, type Mood } from './Regulars.tsx';

/** A card face that is drawn once per card. The lettering still follows its context. */
export class Face extends Component<{ c: Card }> {
  override shouldComponentUpdate(next: { c: Card }): boolean {
    return next.c !== this.props.c;
  }
  override render(): JSX.Element {
    return <CardFace c={this.props.c} />;
  }
}

/** A portrait that is redrawn only when the mood changes. */
export class Portrait extends Component<{ seat: Regular; mood?: Mood }> {
  override shouldComponentUpdate(next: { seat: Regular; mood?: Mood }): boolean {
    return next.seat !== this.props.seat || next.mood !== this.props.mood;
  }
  override render(): JSX.Element {
    return <Bust seat={this.props.seat} mood={this.props.mood ?? 'calm'} label={false} />;
  }
}

/** A card that lies somewhere and is not a button. */
export const StillCard = ({
  c,
  class: k,
  children,
}: {
  c: Card;
  class?: string;
  children?: ComponentChildren;
}) => (
  <span class={`card${k ? ` ${k}` : ''}`} role="img" aria-label={useCardName()(c)}>
    <Face c={c} />
    {children}
  </span>
);
