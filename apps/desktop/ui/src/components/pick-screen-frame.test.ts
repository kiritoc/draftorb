/**
 * PickScreenFrame (B-146): the pool editor sits at the same tree position in
 * every pick-screen branch, so a branch switch (loading -> ready) keeps the
 * open editor and its unsaved edits. Without a DOM test environment the
 * position is checked on the returned element tree; state preservation
 * itself is not exercised here.
 */

import { createElement, isValidElement, type ReactElement, type ReactNode } from 'react';
import { describe, expect, it } from 'vitest';

import { PickScreenFrame } from './PickScreenFrame';

const editor = createElement('dialog', { id: 'editor' });

function frame(ready: boolean): ReactElement {
  const body = createElement('p', null, ready ? 'lists' : 'Loading…');
  const element = PickScreenFrame({ ready, body, editor });
  if (!isValidElement(element)) throw new Error('PickScreenFrame returned no element');
  return element;
}

const children = (element: ReactElement): ReactNode[] => {
  const value = (element.props as { children?: ReactNode }).children;
  return Array.isArray(value) ? value : [value];
};

describe('PickScreenFrame', () => {
  it('keeps the root element type and the editor child index across branches', () => {
    const waiting = frame(false);
    const ready = frame(true);
    expect(waiting.type).toBe(ready.type);
    const waitingIndex = children(waiting).indexOf(editor);
    expect(waitingIndex).toBeGreaterThanOrEqual(0);
    expect(children(ready).indexOf(editor)).toBe(waitingIndex);
  });
});
