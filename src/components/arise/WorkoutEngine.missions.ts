import type { Exercise } from "@/lib/services/exerciseService";

// Standard missions. Burpee, lunge and plank also back the matching daily quests.
export const STANDARD_MISSIONS: readonly Exercise[] = [
  {id:"pushup",name:"Push-Ups",icon:"💪",type:"PUSHUP",muscle:"Chest / Triceps",xpPerRep:10,description:"Controlled bodyweight push-ups."},
  {id:"squat",name:"Squats",icon:"🦵",type:"SQUAT",muscle:"Legs / Glutes",xpPerRep:12,description:"Controlled bodyweight squats."},
  {id:"situp",name:"Sit-Ups",icon:"🔥",type:"SITUP",muscle:"Core",xpPerRep:15,description:"Controlled bodyweight sit-ups."},
  {id:"burpee",name:"Burpees",icon:"⚡",type:"BURPEE",muscle:"Full Body",xpPerRep:20,description:"Controlled burpees at your own pace."},
  {id:"lunge",name:"Lunges",icon:"🦿",type:"LUNGE",muscle:"Legs",xpPerRep:18,description:"Alternating bodyweight lunges."},
  {id:"plank",name:"Plank Hold",icon:"🛡️",type:"PLANK",muscle:"Core",xpPerRep:3,description:"Hold a straight-body plank; the timer counts seconds while running."},
];
