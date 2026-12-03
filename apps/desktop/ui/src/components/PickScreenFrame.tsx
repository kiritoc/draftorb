/**
 * Root composition of the pick screen (B-146). Every branch (no role,
 * loading, error, ready) renders through this frame, so the single pool
 * editor keeps one tree position and survives a branch switch with its
 * unsaved edits. Hook-free so the position is testable without a DOM.
 */

import { Fragment, type ReactElement, type ReactNode } from 'react';

export interface PickScreenFrameProps {
  /** True once pick data is loaded (the full screen); false for the status branch. */
  ready: boolean;
  body: ReactNode;
  /** The pick screen's only `PoolEditor`. */
  editor: ReactNode;
  /** Status-branch notice rendered after the editor (the ready branch shows it in the lists). */
  notice?: ReactNode;
}

export function PickScreenFrame({
  ready,
  body,
  editor,
  notice,
}: PickScreenFrameProps): ReactElement {
  return (
    <div className={ready ? 'space-y-6' : 'space-y-4'}>
      <Fragment key={ready ? 'ready' : 'status'}>{body}</Fragment>
      {editor}
      {notice}
    </div>
  );
}
