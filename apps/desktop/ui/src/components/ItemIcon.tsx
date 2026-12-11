import { useState } from 'react';

import type { ItemIconInfo } from '../data/items';
import { itemIconUrl } from '../data/items';

export interface ItemIconProps {
  info: ItemIconInfo;
  /** Resolved Data Dragon version for CDN icons; null falls back to an initial. */
  iconVersion: string | null;
  /** Tailwind size classes; defaults to 28 px. */
  sizeClass?: string;
}

/** Item icon with an initial fallback (no version, offline or load error). */
export function ItemIcon({ info, iconVersion, sizeClass = 'h-7 w-7' }: ItemIconProps) {
  const [failed, setFailed] = useState(false);
  const url = itemIconUrl(iconVersion, info.icon);
  if (url === null || failed) {
    return (
      <span
        role="img"
        aria-label={info.name}
        className={`flex ${sizeClass} shrink-0 items-center justify-center rounded bg-slate-200 text-[10px] font-bold text-slate-600 dark:bg-slate-700 dark:text-slate-300`}
        title={info.name}
      >
        {info.name.charAt(0)}
      </span>
    );
  }
  return (
    <img
      src={url}
      alt={info.name}
      title={info.name}
      loading="lazy"
      onError={() => setFailed(true)}
      className={`${sizeClass} shrink-0 rounded object-cover`}
    />
  );
}
