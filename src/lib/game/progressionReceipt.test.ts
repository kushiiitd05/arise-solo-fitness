import { describe, expect, it } from "vitest";
import { initialState, gameReducer, type GameState } from "@/lib/gameReducer";
import { xpForLevel, totalXpForLevel } from "./xpEngine";
import { createProgressionReceipt, snapshotProgression, MAX_VISIBLE_XP_FILLS, type ProgressionSnapshot } from "./progressionReceipt";
const base = (): ProgressionSnapshot => snapshotProgression(structuredClone(initialState));
const options = (workoutXp:number,questXp=0) => ({id:"workout-1",workoutXp,questXp});
function stateAt(xp:number):GameState {const state=structuredClone(initialState);state.user.currentXp=xp;state.user.stats.totalXpEarned=xp;state.stats={...state.user.stats};return state;}

describe("progression presentation receipts",()=>{
 it("captures detached immutable snapshots without changing game state",()=>{
  const state=stateAt(100);const saved=snapshotProgression(state);state.user.currentXp=200;expect(saved.currentXp).toBe(100);expect(Object.isFrozen(saved)).toBe(true);expect(state.dailyQuests.map(q=>q.id)).toEqual(initialState.dailyQuests.map(q=>q.id));
 });
 it("fills the current XP bar for an ordinary reward",()=>{
  const before=snapshotProgression(stateAt(100));const after=snapshotProgression(gameReducer(stateAt(100),{type:"ADD_XP",payload:150}));const receipt=createProgressionReceipt(before,after,options(150));
  expect(receipt.fills).toEqual([{level:1,fromXp:100,toXp:250,required:1000,completed:false}]);expect(receipt.xpEarned).toBe(150);expect(receipt.levelsGained).toBe(0);expect(receipt.newTrialRank).toBeNull();
 });
 it("shows an exact-threshold crossing and keeps the new empty level visible",()=>{
  const state=stateAt(900);const receipt=createProgressionReceipt(snapshotProgression(state),snapshotProgression(gameReducer(state,{type:"ADD_XP",payload:100})),options(100));
  expect(receipt.fills).toEqual([{level:1,fromXp:900,toXp:1000,required:1000,completed:true},{level:2,fromXp:0,toXp:0,required:xpForLevel(2),completed:false}]);expect(receipt.levelsGained).toBe(1);expect(receipt.statPointsGained).toBe(3);
 });
 it("uses each crossed level's own XP requirement",()=>{
  const state=stateAt(900);const amount=100+xpForLevel(2)+xpForLevel(3)+25;const after=gameReducer(state,{type:"ADD_XP",payload:amount});const receipt=createProgressionReceipt(snapshotProgression(state),snapshotProgression(after),options(amount));
  expect(receipt.fills.map(s=>[s.level,s.fromXp,s.toXp,s.completed])).toEqual([[1,900,1000,true],[2,0,xpForLevel(2),true],[3,0,xpForLevel(3),true],[4,0,25,false]]);expect(receipt.levelsGained).toBe(3);expect(receipt.statPointsGained).toBe(9);
 });
 it("includes a quest-only level-up and clears a daily bundle once",()=>{
  const state=stateAt(900);state.dailyQuests=[{id:"daily",name:"Push-ups",icon:"",target:1,current:0,xp:200,completed:false,type:"PUSHUP"}];const after=gameReducer(state,{type:"UPDATE_QUEST",payload:{questId:"daily",increment:1}});const receipt=createProgressionReceipt(snapshotProgression(state),snapshotProgression(after),options(0,200));
  expect(receipt.dailyCleared).toBe(true);expect(receipt.levelsGained).toBe(1);expect(receipt.xpEarned).toBe(200);expect(receipt.questXp).toBe(200);expect(receipt.fills.at(-1)?.toXp).toBe(100);
  expect(createProgressionReceipt(snapshotProgression(after),snapshotProgression(after),options(0)).dailyCleared).toBe(false);
 });
 it("recognizes the new daily bundle rather than reusing yesterday's completed flag",()=>{
  const before={...base(),dailyQuestCount:1,dailyQuestsCompleted:1,dailyQuestKey:'["yesterday"]'};const after={...before,dailyQuestKey:'["today"]'};expect(createProgressionReceipt(before,after,options(0)).dailyCleared).toBe(true);
 });
 it("requires both rank gates and reports only a new eligibility transition",()=>{
  const before={...base(),level:9,totalXpEarned:5000};const crossing={...before,level:10,totalXpEarned:5000+xpForLevel(9)};
  const receipt=createProgressionReceipt(before,crossing,options(xpForLevel(9)));expect(receipt.newTrialRank).toBe("D");expect(receipt.after.rank).toBe("E");
  const belowXp={...base(),level:10,totalXpEarned:4999};const eligible={...belowXp,currentXp:1,totalXpEarned:5000};
  expect(createProgressionReceipt(belowXp,eligible,options(1)).newTrialRank).toBe("D");
  expect(createProgressionReceipt(eligible,{...eligible,currentXp:2,totalXpEarned:5001},options(1)).newTrialRank).toBeNull();
  expect(createProgressionReceipt({...base(),level:9,totalXpEarned:4999},{...base(),level:9,currentXp:1,totalXpEarned:5000},options(1)).newTrialRank).toBeNull();
 });
 it("does not offer another trial above NATIONAL rank",()=>{
  const before={...base(),rank:"NATIONAL" as const,level:90,totalXpEarned:1_000_000};expect(createProgressionReceipt(before,{...before,currentXp:1,totalXpEarned:1_000_001},options(1)).newTrialRank).toBeNull();
 });
 it("uses actual point changes and an absolute server chapter count",()=>{
  const before={...base(),availablePoints:5,chaptersUnlocked:1};const after={...before,availablePoints:2};const receipt=createProgressionReceipt(before,after,{...options(0),chaptersUnlocked:3});expect(receipt.statPointsGained).toBe(0);expect(receipt.chaptersGained).toBe(2);expect(receipt.after.chaptersUnlocked).toBe(3);expect(after.chaptersUnlocked).toBe(1);
 });
 it("bounds a large multi-level presentation and retains its final saved balance",()=>{
  const before=base();const after={...before,level:1000,currentXp:123,totalXpEarned:totalXpForLevel(1000)+123,availablePoints:2997};const receipt=createProgressionReceipt(before,after,options(after.totalXpEarned));expect(receipt.fills).toHaveLength(MAX_VISIBLE_XP_FILLS);expect(receipt.fills[0].level).toBe(1);expect(receipt.fills.at(-1)).toMatchObject({level:1000,fromXp:0,toXp:123,completed:false});expect(receipt.omittedLevels).toBe(992);expect(receipt.levelsGained).toBe(999);
 });
 it("rejects XP totals that disagree with bar traversal",()=>{
  expect(()=>createProgressionReceipt(base(),{...base(),level:2,totalXpEarned:1},options(1))).toThrow(RangeError);
  expect(()=>createProgressionReceipt(base(),{...base(),currentXp:10,totalXpEarned:20},options(10))).toThrow(RangeError);
 });
 it("does not invent a bar animation when progress did not move",()=>{
  const before=base();const receipt=createProgressionReceipt(before,before,options(0));expect(receipt.fills).toEqual([]);expect(receipt.levelsGained).toBe(0);expect(receipt.statPointsGained).toBe(0);expect(receipt.dailyCleared).toBe(false);
 });
 it.each([
  {level:0},{currentXp:NaN},{totalXpEarned:Infinity},{availablePoints:-1},{currentXp:1000,totalXpEarned:1000},{rank:"UNKNOWN"},{dailyQuestsCompleted:99},{chaptersUnlocked:-1},
 ])("rejects an invalid snapshot: %j",patch=>{
  expect(()=>createProgressionReceipt(base(),{...base(),...patch} as ProgressionSnapshot,options(0))).toThrow(RangeError);
 });
 it.each([
  [{...base(),level:2,totalXpEarned:1000},base()],
  [{...base(),totalXpEarned:10},{...base(),totalXpEarned:9}],
  [{...base(),currentXp:10,totalXpEarned:100},{...base(),currentXp:9,totalXpEarned:110}],
 ])("rejects stale/decreasing progression",(before,after)=>{expect(()=>createProgressionReceipt(before,after,options(0))).toThrow(RangeError);});
 it("rejects overstated or invalid rewards and duplicate quest IDs",()=>{
  expect(()=>createProgressionReceipt(base(),base(),options(10))).toThrow(RangeError);expect(()=>createProgressionReceipt(base(),base(),options(-1))).toThrow(RangeError);expect(()=>createProgressionReceipt(base(),base(),{...options(0),id:" "})).toThrow(RangeError);const state=structuredClone(initialState);state.dailyQuests.push({...state.dailyQuests[0]});expect(()=>snapshotProgression(state)).toThrow(RangeError);
 });
});
