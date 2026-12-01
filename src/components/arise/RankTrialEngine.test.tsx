// @vitest-environment jsdom
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { initialState } from "@/lib/gameReducer";
import RankTrialEngine from "./RankTrialEngine";
vi.mock("@/lib/supabase",()=>({supabase:{auth:{getSession:vi.fn(async()=>({data:{session:{access_token:"test-token"}}}))}}}));
vi.mock("@/lib/game/xpEngine",async importOriginal=>{
 const original=await importOriginal<typeof import("@/lib/game/xpEngine")>();
 return {...original,generateDailyQuestTargets:()=>["Pushups","Squats","Situps","Run"].map(name=>({name,target:.5}))};
});
const state={...initialState,user:{...initialState.user,id:"hunter",level:10,jobClass:"FIGHTER"}};
function mount(){const onTrialPass=vi.fn(),dispatch=vi.fn(),onClose=vi.fn();render(<RankTrialEngine state={state} dispatch={dispatch} onClose={onClose} onTrialPass={onTrialPass}/>);return{onTrialPass,dispatch,onClose};}
function finishExercises(){fireEvent.click(screen.getByRole("button",{name:"BEGIN TRIAL"}));for(let i=0;i<4;i++)fireEvent.click(screen.getByRole("button",{name:"+1 REP"}));}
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
  const fetch=vi.fn().mockResolvedValue({ok:true});vi.stubGlobal("fetch",fetch);const callbacks=mount();fireEvent.click(screen.getByRole("button",{name:"Abandon Trial"}));fireEvent.click(screen.getByRole("button",{name:"CONFIRM ABANDON"}));
  await waitFor(()=>expect(callbacks.onClose).toHaveBeenCalledOnce());expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({trialPassed:false,expectedRank:"E"});
 });
});
