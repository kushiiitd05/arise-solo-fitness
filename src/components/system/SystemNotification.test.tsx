// @vitest-environment jsdom
import React from "react";
import { afterEach, expect, it, vi } from "vitest";
import { act, cleanup, render } from "@testing-library/react";
import SystemNotification from "./SystemNotification";
import type { Notification } from "@/lib/gameReducer";
vi.mock("framer-motion",async()=>{
 const React=await import("react");const cache=new Map();const motion=new Proxy({},{get:(_,tag:string)=>{if(!cache.has(tag))cache.set(tag,React.forwardRef<HTMLElement,Record<string,unknown>>(function Motion(props,ref){const{initial,animate,exit,transition,whileHover,whileTap,layout,...rest}=props;return React.createElement(tag,{...rest,ref});}));return cache.get(tag);}});return{motion,AnimatePresence:({children}:{children:React.ReactNode})=><>{children}</>};
});
afterEach(()=>{cleanup();vi.useRealTimers();});
it("expires on its original deadline even when the parent replaces its dismiss callback",()=>{
 vi.useFakeTimers();const notification:Notification={id:"saved",type:"SYSTEM",title:"Progress saved",body:"",icon:"",read:false,createdAt:""};const first=vi.fn(),latest=vi.fn();const view=render(<SystemNotification notifications={[notification]} onDismiss={first}/>);act(()=>vi.advanceTimersByTime(3000));view.rerender(<SystemNotification notifications={[notification]} onDismiss={latest}/>);act(()=>vi.advanceTimersByTime(2000));expect(first).not.toHaveBeenCalled();expect(latest).toHaveBeenCalledExactlyOnceWith("saved");
});
