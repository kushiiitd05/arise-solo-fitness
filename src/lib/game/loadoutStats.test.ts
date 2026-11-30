import { describe, expect, it } from "vitest";
import { initialState } from "@/lib/gameReducer";
import type { UserItem } from "@/lib/services/inventoryService";
import { composeLoadoutStats } from "./loadoutStats";
const badge: UserItem = { id:"badge",user_id:"hunter",item_id:"badge",equipped:true,quantity:1,acquired_at:"",items:{name:"Badge",description:"",rarity:"COMMON",type:"EQUIPMENT",effects:{strength:5},image_url:null} };
const igris="a1b2c3d4-0001-0000-0000-000000000001";
describe("loadout recomposition",()=>{
 it("applies item bonuses before shadow multipliers without changing raw stats",()=>{ const base={...initialState.stats};expect(composeLoadoutStats(base,[badge],[igris]).strength).toBe(17);expect(base.strength).toBe(10); });
 it("repeated refreshes do not compound item or shadow bonuses",()=>{ const base={...initialState.stats};expect(composeLoadoutStats(base,[badge],[igris])).toEqual(composeLoadoutStats(base,[badge],[igris])); });
 it("unequipping preserves shadow buffs on the raw base",()=>{ expect(composeLoadoutStats(initialState.stats,[{...badge,equipped:false}],[igris]).strength).toBe(11); });
});
