/** A label in both languages: English to read, German to learn. */
import type { ComponentChildren } from 'preact';

export interface BothProps {
  en: ComponentChildren;
  de: string;
  /** On one line, where there is width but no height. Otherwise the German stands below. */
  side?: boolean;
}

export const Both = ({ en, de, side }: BothProps) => (
  <span class={side ? 'duo is-side' : 'duo'}>
    <span>{en}</span>{' '}
    <span class="duo-de" lang="de">
      {de}
    </span>
  </span>
);
