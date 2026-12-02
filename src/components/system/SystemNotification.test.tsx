// @vitest-environment jsdom
import React from "react";
import { afterEach, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import SystemNotification from "./SystemNotification";
import type { Notification } from "@/lib/gameReducer";
vi.mock("framer-motion",async()=>{
 const React=await import("react");const cache=new Map();const motion=new Proxy({},{get:(_,tag:string)=>{if(!cache.has(tag))cache.set(tag,React.forwardRef<HTMLElement,Record<string,unknown>>(function Motion(props,ref){const{initial,animate,exit,transition,whileHover,whileTap,layout,...rest}=props;return React.createElement(tag,{...rest,ref});}));return cache.get(tag);}});return{motion,AnimatePresence:({children}:{children:React.ReactNode})=><>{children}</>};
});
afterEach(()=>{cleanup();vi.useRealTimers();});
it("expires on its original deadline even when the parent replaces its dismiss callback",()=>{
 vi.useFakeTimers();const notification:Notification={id:"saved",type:"SYSTEM",title:"Progress saved",body:"",icon:"",read:false,createdAt:""};const first=vi.fn(),latest=vi.fn();const view=render(<SystemNotification notifications={[notification]} onDismiss={first}/>);act(()=>vi.advanceTimersByTime(3000));view.rerender(<SystemNotification notifications={[notification]} onDismiss={latest}/>);act(()=>vi.advanceTimersByTime(2000));expect(first).not.toHaveBeenCalled();expect(latest).toHaveBeenCalledExactlyOnceWith("saved");
});

const levelUp:Notification={id:"lvl",type:"LEVELUP",title:"LEVEL UP! -> 2",body:"3 stat points awarded.",icon:"",read:false,createdAt:""};
it("keeps a polite live region mounted before any toast arrives and stacks above game dialogs",()=>{
 const view=render(<SystemNotification notifications={[]} onDismiss={vi.fn()}/>);const region=view.getByRole("region",{name:"System notifications"});expect(region.getAttribute("aria-live")).toBe("polite");expect(region.className).toContain("z-[1100]");view.rerender(<SystemNotification notifications={[levelUp]} onDismiss={vi.fn()}/>);expect(view.getByRole("region",{name:"System notifications"})).toBe(region);expect(region.textContent).toContain("LEVEL UP! -> 2");
});
it("offers a labelled dismiss button that does not pull focus out of an open dialog",()=>{
 const dismiss=vi.fn();const view=render(<SystemNotification notifications={[levelUp]} onDismiss={dismiss}/>);const button=view.getByRole("button",{name:"Dismiss notification: LEVEL UP! -> 2"});expect(fireEvent.mouseDown(button)).toBe(false);fireEvent.click(button);expect(dismiss).toHaveBeenCalledExactlyOnceWith("lvl");
});
