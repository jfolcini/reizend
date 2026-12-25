/** Full games against Renate and Jupp, with a coach. The logic is in table.ts, the picture in TableView.tsx. */
import './styles.css';
import { Component, type ComponentChildren, Fragment, type JSX } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { GameState } from '../../engine/index.ts';
import type { Wish } from './state.ts';
import { puzzleTable, theTable } from './store.ts';
import { TableView } from './TableView.tsx';
import type { Table } from './table.ts';

export interface PlayScreenProps {
  /** Start from this position (a puzzle played out) instead of a fresh deal. Seat 0 is the learner. */
  from?: GameState;
  /** What the next deal should be good for. A deal that is still running is not put away for it. */
  wish?: Wish | undefined;
  /** The wish has been taken down. Asked for a second time it would put away a result, or overrule a choice at the table. */
  onWished?: () => void;
  /** Called when the learner leaves the table. */
  onLeave?: () => void;
}

function useTable(from: GameState | undefined): Table {
  const table = useMemo(() => (from ? puzzleTable(from) : theTable()), [from]);
  const [, tick] = useState(0);
  useEffect(() => {
    const off = table.subscribe(() => tick((n) => n + 1));
    table.wake();
    return () => {
      off();
      table.sleep();
    };
  }, [table]);
  return table;
}

/**
 * A deal kept by an older version, or damaged in the store, must not lock anybody out of the table: on the first error
 * the cards are put away and the screen starts again. A second error goes on to the app.
 */
class Guard extends Component<{ table: Table; children: ComponentChildren }, { failed: number }> {
  override state = { failed: 0 };
  override componentDidCatch(error: Error): void {
    if (this.state.failed > 0 || !this.props.table.state.deal) throw error;
    // biome-ignore lint/suspicious/noConsole: the only trace of what was wrong with them
    console.warn('The cards on the table could not be shown and were put away.', error);
    this.props.table.leave();
    this.setState({ failed: 1 });
  }
  override render(): JSX.Element {
    return <Fragment key={this.state.failed}>{this.props.children}</Fragment>;
  }
}

export function PlayScreen({ from, wish, onWished, onLeave }: PlayScreenProps) {
  const table = useTable(from);
  const wished = useRef(onWished);
  wished.current = onWished;
  useEffect(() => {
    if (!wish) return;
    table.setPrefs({ wish });
    if (table.over) table.leave();
    wished.current?.();
  }, [table, wish]);
  return (
    <Guard table={table}>
      <TableView table={table} onLeave={onLeave} />
    </Guard>
  );
}
