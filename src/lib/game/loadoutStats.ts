import { initialState, type UserStats } from "@/lib/gameReducer";
import type { UserItem } from "@/lib/services/inventoryService";
import { calculateModifiedStats } from "./shadowSystem";

export const ATTRIBUTE_KEYS = ["strength", "vitality", "agility", "intelligence", "perception", "sense"] as const;

/** Always compose from persisted base attributes, never from already boosted UI stats. */
export function composeLoadoutStats(base: UserStats, items: UserItem[], shadowIds: string[]): UserStats {
  const equipped = { ...base };
  for (const item of items) {
    if (!item.equipped || !item.items?.effects) continue;
    for (const key of ATTRIBUTE_KEYS) {
      const bonus = item.items.effects[key];
      if (typeof bonus === "number" && Number.isFinite(bonus)) equipped[key] += bonus;
    }
  }
  return calculateModifiedStats({ ...initialState, stats: equipped, shadows: shadowIds });
}
