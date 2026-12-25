/** A label in both languages: English to read, German to say. */
import type { ComponentChildren } from 'preact';

export const Both = ({ en, de }: { en: ComponentChildren; de: string }) => (
  <span class="both-words">
    <span>{en}</span>{' '}
    <span class="de" lang="de">
      {de}
    </span>
  </span>
);
