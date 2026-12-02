import { describe, expect, it } from "vitest";
import { nextWorkoutQuest, questExerciseType, questProgress, questUnitLabel } from "./missionProgress";
import type { DailyQuest } from "@/lib/gameReducer";
const quest = (changes: Partial<DailyQuest> = {}): DailyQuest => ({id:"q",name:"Push-ups",type:"PUSHUP",icon:"",target:20,current:0,xp:100,completed:false,...changes});
describe("daily mission guidance", () => {
  it("matches legacy singular types and database plural or punctuated names", () => {
    expect(questExerciseType(quest())).toBe("PUSHUP");
    expect(questExerciseType({name:"SIT-UPS",type:"CUSTOM"})).toBe("SITUP");
    expect(questExerciseType({name:"Squats",type:"CUSTOM"})).toBe("SQUAT");
    expect(questExerciseType({name:"Running (km)",type:"CARDIO"})).toBeNull();
  });
  it("tracks every generated rep and timed quest type", () => {
    expect(questExerciseType({name:"Burpees",type:"BURPEE"})).toBe("BURPEE");
    expect(questExerciseType({name:"Lunges",type:"LUNGE"})).toBe("LUNGE");
    expect(questExerciseType({name:"Plank (seconds)",type:"PLANK"})).toBe("PLANK");
  });
  it("labels timed holds in seconds and everything else in reps", () => {
    expect(questUnitLabel({name:"Plank (seconds)",type:"PLANK"})).toBe("sec");
    expect(questUnitLabel(quest())).toBe("reps");
  });
  it("never treats a distance quest as repetitions or recommends an already finished quest", () => {
    const next = quest({id:"next",name:"Squats",type:"SQUAT"});
    expect(nextWorkoutQuest([quest({completed:true}),quest({current:20}),quest({name:"Running",type:"CARDIO"}),next])).toBe(next);
  });
  it("keeps progress finite and within its displayed range", () => {
    expect(questProgress(quest({target:0}))).toBe(0);
    expect(questProgress(quest({current:-5}))).toBe(0);
    expect(questProgress(quest({current:25}))).toBe(100);
    expect(questProgress(quest({current:5}))).toBe(25);
  });
});
