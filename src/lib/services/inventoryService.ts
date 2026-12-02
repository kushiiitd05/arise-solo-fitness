import { supabase } from "@/lib/supabase";

export interface UserItem {
  id: string;
  user_id: string;
  item_id: string;
  equipped: boolean;
  quantity: number;
  acquired_at: string;
  items?: {
    name: string;
    description: string;
    rarity: string;
    type: string;
    effects: Record<string, number> | null;
    image_url: string | null;
  }
}

/** Fetch user's inventory */
export async function getUserInventory(userId: string): Promise<UserItem[]> {
  if (!userId || userId === "local-user") return [];
  const { data, error } = await supabase
    .from("user_inventory")
    .select(`
      *,
      items (*)
    `)
    .eq("user_id", userId);

  if (error) {
    console.error("[inventoryService] Error fetching inventory:", error);
    return [];
  }

  return data || [];
}

/** Get all system items */
export async function getSystemItems() {
  const { data, error } = await supabase
    .from("items")
    .select("*");
  
  if (error) {
    console.error("[inventoryService] Error fetching system items:", error);
    return [];
  }
  return data || [];
}

// Starter items are seeded by supabase/migrations/20261202000001_starter_items.sql
// and granted once at signup by the auth trigger (public.grant_starter_items).
