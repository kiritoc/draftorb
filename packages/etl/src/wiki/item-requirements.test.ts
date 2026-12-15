import { describe, expect, it } from 'vitest';

import { obtainedByQuest } from './item-requirements';

// Verbatim `req` fields of `Module:ItemData/data` (16.24, CC BY-SA 3.0).
const MIDLANE_QUEST =
  'Requires completion of the {{tip|Midlane Quest}} to obtain. Once the quest is completed, {{ii|Gluttonous Greaves}} is upgraded into this item for free. If {{ii|Gluttonous Greaves}} is in the inventory at the time of quest completion, it is automatically upgraded into these boots.';
const LEVEL = '[[Experience (champion)|Level 9]] required to purchase.';
const SMITE = 'Can only be purchased if you have {{si|Smite}}.';
const QUEST_AUGMENT = 'Requires the {{aug|mayhem|Quest: Sneakerhead}} augment.';
const AUGMENT = 'Can only be obtained via the {{aug|ar|Multitool}} augment.';
const CURRENCY = 'Requires 500 {{ai|Silver Serpents|Gangplank}} to purchase.';
const SUPPORT_QUEST =
  "Requires completion of the support quest for {{ii|Runic Compass}}, which transforms into this item afterwards to grant you access to the ''Upgrade'' effect.";

describe('obtainedByQuest (B-195)', () => {
  it('reads "Requires completion of the ... Quest to obtain"', () => {
    expect(obtainedByQuest(MIDLANE_QUEST)).toBe(true);
  });

  // Look-alikes: level, Smite, augment (one naming a "Quest"), currency
  // requirements, and a quest that transforms an item rather than "to obtain".
  it('does not read other requirements', () => {
    for (const req of [LEVEL, SMITE, QUEST_AUGMENT, AUGMENT, CURRENCY, SUPPORT_QUEST]) {
      expect(obtainedByQuest(req), req).toBe(false);
    }
    expect(obtainedByQuest(undefined)).toBe(false);
  });
});
