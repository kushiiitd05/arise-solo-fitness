// @vitest-environment jsdom
import React, { StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import RankUpCeremony from "./RankUpCeremony";
import Settings from "./Settings";
import { initialState } from "@/lib/gameReducer";
import { SYSTEM_SOUND_STORAGE_KEY, setSystemSoundsEnabled } from "@/lib/audio";
vi.mock("framer-motion",async()=>{
 const React=await import("react");const cache=new Map();
 const motion=new Proxy({},{get:(_,tag:string)=>{if(!cache.has(tag))cache.set(tag,React.forwardRef<HTMLElement,Record<string,unknown>>(function Motion(props,ref){const {initial,animate,exit,transition,whileHover,whileTap,layout,...rest}=props;return React.createElement(tag,{...rest,ref});}));return cache.get(tag);}});
 return{motion,MotionConfig:({children}:{children:React.ReactNode})=><>{children}</>,useReducedMotion:()=>true};
});
beforeEach(()=>{const store=new Map<string,string>();vi.stubGlobal("localStorage",{getItem:(key:string)=>store.get(key)??null,setItem:(key:string,value:string)=>{store.set(key,String(value));}});});
afterEach(()=>{cleanup();vi.restoreAllMocks();vi.unstubAllGlobals();});
describe("rank ceremony and effective preferences",()=>{
 it("announces once under StrictMode and skips canvas motion when reduced motion is enabled",()=>{
  setSystemSoundsEnabled(false);const dispatch=vi.fn();const context=vi.spyOn(HTMLCanvasElement.prototype,"getContext").mockReturnValue(null);
  render(<StrictMode><RankUpCeremony oldRank="E" newRank="D" xpBonus={1000} statPoints={5} dispatch={dispatch} onDismiss={()=>{}}/></StrictMode>);
  expect(dispatch).toHaveBeenCalledOnce();expect(context).not.toHaveBeenCalled();expect(screen.getByRole("dialog",{name:"Rank advancement"})).toBeTruthy();
 });
 it("supports Escape and returns keyboard focus to the launch control",()=>{
  vi.spyOn(HTMLElement.prototype,"getClientRects").mockReturnValue([{width:20,height:20}] as unknown as DOMRectList);const launcher=document.createElement("button");document.body.append(launcher);launcher.focus();const onDismiss=vi.fn();
  const view=render(<RankUpCeremony oldRank="E" newRank="D" xpBonus={1000} statPoints={5} dispatch={()=>{}} onDismiss={onDismiss}/>);
  expect(document.activeElement).toBe(screen.getByRole("button",{name:"ACKNOWLEDGE RANK UP"}));fireEvent.keyDown(screen.getByRole("dialog"),{key:"Escape"});expect(onDismiss).toHaveBeenCalledOnce();view.unmount();expect(document.activeElement).toBe(launcher);launcher.remove();
 });
 it("the keyboard-accessible System Sounds switch persists and survives reopening settings",()=>{
  setSystemSoundsEnabled(true);const props={state:initialState,dispatch:()=>{},onClose:()=>{}};const view=render(<Settings {...props}/>);const toggle=screen.getByRole("switch",{name:"System Sounds"});fireEvent.keyDown(toggle,{key:" "});expect(toggle.getAttribute("aria-checked")).toBe("false");expect(localStorage.getItem(SYSTEM_SOUND_STORAGE_KEY)).toBe("false");view.unmount();render(<Settings {...props}/>);expect(screen.getByRole("switch",{name:"System Sounds"}).getAttribute("aria-checked")).toBe("false");
 });
});
