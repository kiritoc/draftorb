/**
 * What an item's wiki `req` field says about how it is obtained (B-195). The
 * module has no structured field for quest rewards; the free text reads
 * "Requires completion of the {{tip|Midlane Quest}} to obtain." on items a
 * quest upgrades for free. The same field also holds level, Smite, augment
 * and currency requirements, which are not quests.
 */

import { renderMarkup } from './wiki-markup';

const QUEST_TO_OBTAIN = /^requires completion of the [^.]*?\bquest to obtain\b/;

/** The item is obtained by completing a quest, not bought. */
export function obtainedByQuest(req: string | undefined): boolean {
  if (req === undefined) return false;
  return QUEST_TO_OBTAIN.test(renderMarkup(req, 'melee').text.toLowerCase());
}
