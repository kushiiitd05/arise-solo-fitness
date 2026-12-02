// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const constructed=vi.fn(),started=vi.fn();
const master={value:0};
class FakeContext {
 currentTime=0;state="running";destination={};
 constructor(){constructed();}
 createGain(){return {gain:constructed.mock.calls.length===1&&master.value===0?master:{value:0,setValueAtTime:vi.fn(),linearRampToValueAtTime:vi.fn(),exponentialRampToValueAtTime:vi.fn()},connect:vi.fn(),disconnect:vi.fn()};}
 createOscillator(){return{type:"sine",frequency:{setValueAtTime:vi.fn()},connect:vi.fn(),disconnect:vi.fn(),start:started,stop:vi.fn(),onended:null};}
}
beforeEach(()=>{vi.resetModules();const store=new Map<string,string>();vi.stubGlobal("localStorage",{getItem:(key:string)=>store.get(key)??null,setItem:(key:string,value:string)=>{store.set(key,String(value));},clear:()=>store.clear(),removeItem:(key:string)=>store.delete(key)});master.value=0;constructed.mockClear();started.mockClear();vi.useFakeTimers();vi.stubGlobal("AudioContext",FakeContext);});
afterEach(()=>{vi.clearAllTimers();vi.useRealTimers();vi.unstubAllGlobals();vi.restoreAllMocks();});
describe("persistent system sound preference",()=>{
 it("does not initialize audio or play scheduled notes while muted",async()=>{
  const audio=await import("./audio");audio.setSystemSoundsEnabled(false);audio.systemAudio?.playClick();audio.systemAudio?.playSuccess();vi.runAllTimers();expect(localStorage.getItem(audio.SYSTEM_SOUND_STORAGE_KEY)).toBe("false");expect(constructed).not.toHaveBeenCalled();
 });
 it("immediately mutes an active master gain and restores it when enabled",async()=>{
  const audio=await import("./audio");audio.systemAudio?.playClick();expect(master.value).toBe(.3);audio.setSystemSoundsEnabled(false);expect(master.value).toBe(0);audio.systemAudio?.playClick();expect(started).toHaveBeenCalledOnce();audio.setSystemSoundsEnabled(true);expect(master.value).toBe(.3);
 });
 it("loads a saved mute preference before the first interaction",async()=>{
  localStorage.setItem("arise_system_sounds","false");const audio=await import("./audio");expect(audio.getSystemSoundsEnabled()).toBe(false);audio.systemAudio?.playDungeon();vi.runAllTimers();expect(constructed).not.toHaveBeenCalled();
 });
 it("keeps combat hit cues silent while muted and audible when enabled",async()=>{
  const audio=await import("./audio");audio.setSystemSoundsEnabled(false);audio.systemAudio?.playHit();audio.systemAudio?.playFinisher();vi.runAllTimers();expect(constructed).not.toHaveBeenCalled();
  audio.setSystemSoundsEnabled(true);audio.systemAudio?.playHit();expect(started).toHaveBeenCalledOnce();audio.systemAudio?.playFinisher();vi.runAllTimers();expect(started.mock.calls.length).toBeGreaterThan(1);
 });
 it("keeps the setting functional when browser storage cannot be written",async()=>{
  vi.spyOn(window.localStorage,"setItem").mockImplementation(()=>{throw new Error("Storage blocked");});const audio=await import("./audio");audio.setSystemSoundsEnabled(false);expect(audio.getSystemSoundsEnabled()).toBe(false);audio.systemAudio?.playMana();expect(constructed).not.toHaveBeenCalled();
 });
});
