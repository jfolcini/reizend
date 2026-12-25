/** A sheet that comes up from the edge of the table. On wide screens it docks at the side. */
import type { ComponentChildren, RefObject } from 'preact';
import { useEffect, useLayoutEffect, useRef } from 'preact/hooks';
import { Both } from '../../ui/both.tsx';
import { Scope } from '../../ui/gloss.tsx';
import { Icon } from './icons.tsx';

/**
 * What lies under the shade cannot be reached with the keyboard either. On a wide screen the panel stands beside the table and
 * there is no shade.
 */
function useCovered(box: RefObject<HTMLElement | null>): void {
  // Before the panel takes the focus, and after it has given it back, nothing may stand in the way.
  useLayoutEffect(() => {
    const panel = box.current;
    const shade = panel?.previousElementSibling;
    const table = panel?.parentElement;
    if (!panel || !shade || !table) return;
    const rest = [...table.children].filter(
      (e): e is HTMLElement =>
        e instanceof HTMLElement && e !== panel && e !== shade && !e.hasAttribute('aria-live'),
    );
    const cover = (on: boolean): void => {
      for (const e of rest) e.inert = on;
    };
    const look = (): void => cover(getComputedStyle(shade).display !== 'none');
    look();
    addEventListener('resize', look);
    return () => {
      removeEventListener('resize', look);
      cover(false);
    };
  }, [box]);
}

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
  useCovered(box);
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
