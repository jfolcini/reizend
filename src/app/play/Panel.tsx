/** A sheet that comes up from the edge of the table. On wide screens it docks at the side. */
import type { ComponentChildren } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { Both } from '../../ui/both.tsx';
import { Scope } from '../../ui/gloss.tsx';
import { Icon } from './icons.tsx';

export function Panel({
  title,
  de,
  onClose,
  children,
  foot,
}: {
  title: string;
  /** The title in German, unless it is a name. */
  de?: string;
  onClose: () => void;
  children: ComponentChildren;
  /** Stays visible below the scrolling part. */
  foot?: ComponentChildren;
}) {
  const box = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    box.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') close.current();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      before?.focus?.({ preventScroll: true });
    };
  }, []);
  return (
    <>
      <button type="button" class="pl-shade" aria-label="Close" tabIndex={-1} onClick={onClose} />
      <div class="pl-panel" role="dialog" aria-label={title} ref={box} tabIndex={-1}>
        <header>
          <h2>{de ? <Both side en={title} de={de} /> : title}</h2>
          <button type="button" class="iconbtn" aria-label="Close" onClick={onClose}>
            <Icon name="close" />
          </button>
        </header>
        <Scope class="pl-panelbody">{children}</Scope>
        {foot && <footer>{foot}</footer>}
      </div>
    </>
  );
}
