// @vitest-environment jsdom
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { initialState } from "@/lib/gameReducer";
import RankTrialEngine from "./RankTrialEngine";
vi.mock("@/lib/supabase",()=>({supabase:{auth:{getSession:vi.fn(async()=>({data:{session:{access_token:"test-token"}}}))}}}));
vi.mock("@/lib/game/xpEngine",async importOriginal=>{
 const original=await importOriginal<typeof import("@/lib/game/xpEngine")>();
 return {...original,generateDailyQuestTargets:()=>[["PUSHUP","Pushups"],["SQUAT","Squats"],["SITUP","Situps"],["CARDIO","Run"]].map(([type,name])=>({type,name,icon:"",target:.5,xp:1}))};
});
const state={...initialState,user:{...initialState.user,id:"hunter",level:10,jobClass:"FIGHTER"}};
function mount(){const onTrialPass=vi.fn(),dispatch=vi.fn(),onClose=vi.fn();render(<RankTrialEngine state={state} dispatch={dispatch} onClose={onClose} onTrialPass={onTrialPass}/>);return{onTrialPass,dispatch,onClose};}
const begin=()=>fireEvent.click(screen.getByRole("button",{name:"BEGIN TRIAL"}));
const logRep=()=>fireEvent.click(screen.getByRole("button",{name:"+1 REP"}));
const endRest=()=>fireEvent.click(screen.getByRole("button",{name:/start next exercise/i}));
function finishExercises(){begin();logRep();endRest();logRep();endRest();logRep();}
afterEach(()=>{cleanup();vi.unstubAllGlobals();});
describe("completed rank trial persistence",()=>{
 it("retries a network failure without recording a failed-trial cooldown",async()=>{
  const fetch=vi.fn().mockRejectedValueOnce(new Error("Connection lost")).mockResolvedValueOnce({ok:true,json:async()=>({success:true,newRank:"D",newLevel:10,newXp:500,xpBonus:1000,statPoints:5})});vi.stubGlobal("fetch",fetch);
  const callbacks=mount();finishExercises();
  await screen.findByRole("button",{name:"Retry saving rank"});
  expect(screen.queryByText("TRIAL FAILED")).toBeNull();expect(callbacks.onTrialPass).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button",{name:"Retry saving rank"}));
  await waitFor(()=>expect(callbacks.onTrialPass).toHaveBeenCalledOnce());
  expect(fetch).toHaveBeenCalledTimes(2);
  for(const [,options]of fetch.mock.calls)expect(JSON.parse(options.body)).toEqual({trialPassed:true,expectedRank:"E"});
 });
 it("keeps server rejection separate from a physical trial failure",async()=>{
  const fetch=vi.fn().mockResolvedValue({ok:false,json:async()=>({error:"Profile changed; reload your hunter"})});vi.stubGlobal("fetch",fetch);mount();finishExercises();
  await screen.findByRole("button",{name:"Retry saving rank"});expect(screen.getByRole("alert").textContent).toContain("Profile changed");expect(fetch).toHaveBeenCalledTimes(1);expect(JSON.parse(fetch.mock.calls[0][1].body).trialPassed).toBe(true);
 });
 it("still records an explicitly abandoned trial",async()=>{
  const fetch=vi.fn().mockResolvedValue({ok:true});vi.stubGlobal("fetch",fetch);const callbacks=mount();begin();fireEvent.click(screen.getByRole("button",{name:"Abandon Trial"}));fireEvent.click(screen.getByRole("button",{name:"CONFIRM ABANDON"}));
  await waitFor(()=>expect(callbacks.onClose).toHaveBeenCalledOnce());expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({trialPassed:false,expectedRank:"E"});
 });
});
describe("trial safety",()=>{
 it("asks only for exercise the app can log, and says it is self-reported",()=>{
  mount();expect(screen.queryByText("Run")).toBeNull();expect(document.body.textContent).not.toMatch(/\bkm\b/i);expect(document.body.textContent).toMatch(/self-reported/i);
 });
 it("rests between exercises and lets the hunter decide when to continue",()=>{
  vi.useFakeTimers();
  try{mount();begin();logRep();
   expect(screen.getByRole("heading",{name:"Rest"})).toBeTruthy();expect(screen.queryByRole("button",{name:"+1 REP"})).toBeNull();
   act(()=>{vi.advanceTimersByTime(1000);});expect(document.body.textContent).toContain("00:59");
   act(()=>{vi.advanceTimersByTime(120_000);});expect(document.body.textContent).toContain("00:00");expect(screen.queryByRole("button",{name:"+1 REP"})).toBeNull();
   endRest();expect(screen.getByRole("button",{name:"+1 REP"})).toBeTruthy();
  }finally{vi.useRealTimers();}
 });
 it.each([["during an exercise",()=>begin()],["during rest",()=>{begin();logRep();}],["from the abandon prompt",()=>{begin();fireEvent.click(screen.getByRole("button",{name:"Abandon Trial"}));}]])(
  "stops for safety %s without recording a failure or cooldown",(_,reach)=>{
   const fetch=vi.fn();vi.stubGlobal("fetch",fetch);const callbacks=mount();reach();
   fireEvent.click(screen.getAllByRole("button",{name:/stop for safety/i}).at(-1)!);
   expect(callbacks.onClose).toHaveBeenCalledOnce();expect(fetch).not.toHaveBeenCalled();expect(callbacks.dispatch).not.toHaveBeenCalled();expect(screen.queryByText("TRIAL FAILED")).toBeNull();
  });
 it("closes without any record before the trial has begun",()=>{
  const fetch=vi.fn();vi.stubGlobal("fetch",fetch);const callbacks=mount();fireEvent.click(screen.getByRole("button",{name:"Close trial"}));
  expect(callbacks.onClose).toHaveBeenCalledOnce();expect(fetch).not.toHaveBeenCalled();
 });
});
