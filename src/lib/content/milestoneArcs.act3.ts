/** Act three, the observatory: arcs 15 to 20 (rewards 150 to 200). Original fiction written for ARISE. */
import type { ArcScript } from "./milestoneArcs.types";

export const ACT_THREE: readonly ArcScript[] = [
  {
    id: "clipped-garden",
    title: "The Clockmaker's Garden",
    story: "Ilvar Quell's garden is clipped into the exact shapes it held on the last night. A hedge hound bounds along the paths, biting off any new shoot. Liss stops beside a bench she barely recognises, because she remembers it larger. She is not the girl who left it, and she says so without sorrow. Your companions have changed too: Pell's voice has settled, Oda walks easier, your shadow stands taller. You plant a seed from Thornaby's orchard in plain view. When the hound arrives, Liss scratches its leafy ears until it forgets its orders and lets the green thing be.",
    boss: { name: "Bristlequill", title: "Hound of the Clipped Hedge", description: "A loyal topiary beast trained to trim away anything that looks like growth.", tint: "#7fb383", emblem: "shard" },
    shadowLore: "A shadow grows by such small amounts that only an old friend remarks on it.",
    epilogue: "Bristlequill curls around the seedling and appoints himself its guard.",
  },
  {
    id: "rehearsed-goodbyes",
    title: "The Hall of Rehearsed Goodbyes",
    story: "The observatory's long hall holds a stage where wax figures practise a farewell. Each time a line comes out imperfectly, a prompter in the floor sends everyone back to the beginning. They have been rehearsing since the night Liss was to sail. She watches a wax copy of herself and winces. The real words, she says, would have been clumsy. Oda climbs up and delivers a goodbye full of coughs and wrong turns, to nobody in particular, and finishes it. The curtain, which has waited nine years for an ending of any quality, comes down at once.",
    boss: { name: "Orsolo Hush", title: "Prompter of Rehearsed Goodbyes", description: "A whisperer under the stage who restarts every farewell until it can be said without a flaw.", tint: "#c78fa8", emblem: "crescent" },
    shadowLore: "No shadow has a rehearsed edge, and every one of them is complete.",
    epilogue: "The prompter closes his book, applauds the cough, and goes home to supper.",
  },
  {
    id: "orrery-stair",
    title: "The Orrery Stair",
    story: "The way to the lens winds up through a vast brass model of the heavens. Every sphere turns except the little sun, and a brass moon swings across the steps to knock climbers off schedule. It keeps a flawless timetable for a sky that stopped. Pell studies the gears while you rest on the broad ring of Saturn. The moon cannot adjust for anyone who pauses, doubles back or changes their route. So you climb the way you have learned to: reading your own breath, waiting when it is wise, moving when there is room. The brass sails past each time.",
    boss: { name: "Ferrule", title: "The Brass Moon", description: "A clockwork satellite that strikes at anyone following a rigid timetable instead of their own pace.", tint: "#d9c07a", emblem: "ring" },
    shadowLore: "The moon borrows its light, but your shadow keeps its own time.",
    epilogue: "Ferrule slows, listens to your footsteps, and begins keeping time with them.",
  },
  {
    id: "locked-night",
    title: "The Night He Locked Away",
    story: "Under the dome sits an iron chest, cold to the touch and ticking with crickets. Quell did not only hold the sun; he shut the following night in here, with its stars, its sleep and its dreams. A rope of living dusk is wound about the lid. Pull against it and it tightens. Nobody has slept properly in nine years, and you feel all of that at once. So you lie down on the floor beside the chest and close your eyes. The jailer, unopposed and suddenly very drowsy, loosens one coil, then another, until the lid lifts.",
    boss: { name: "Umbrel Knot", title: "Jailer of the Stars", description: "A coil of stale dusk that tightens when strained against and slackens in honest rest.", tint: "#7e86c9", emblem: "crescent" },
    shadowLore: "At night every shadow goes home to the dark and comes back mended.",
    epilogue: "Stars pour up through the dome, though the stubborn sun still sits upon the ridge.",
  },
  {
    id: "keeper-at-lens",
    title: "The Keeper at the Lens",
    story: "Ilvar Quell stands with both hands on the great lens, thinner than his portrait, still holding. If he lets the evening end, he says, his daughter leaves. Liss tells him she has been gone nine years regardless, sitting at a bridge, and neither of them got to enjoy it. He has no answer. He looks at your shadow, then at the lamp-soot on your fingers, and asks how someone begins again after so long. You tell him what the valley taught you: one small true thing, then rest, then another. Slowly, he lifts one hand away.",
    boss: { name: "Ilvar Quell", title: "Keeper of the Held Evening", description: "A grieving astronomer who stopped the sky so that nothing he loved could ever leave.", tint: "#e0a15a", emblem: "spire" },
    shadowLore: "A shadow held still too long forgets that following is a way of staying close.",
    epilogue: "Quell lets go and embraces his daughter, but the lens keeps holding without him.",
  },
  {
    id: "first-morning",
    title: "Morning, at Last",
    story: "Nine years of holding have given the evening a will. The Stillhour rises from the lens, golden and gentle, promising that nothing need ever end. You think of the lamp, the landing, the apple, the bell. Every one was an ending. You do not fight. All the shadows you woke stretch up the mountain from Tessary and Cray, and you simply sit down among your friends, work finished, and let the day be over. The sun slides behind the ridge. Night comes, deep and kind. Then, in the east, where nobody has looked for years, the sky begins to pale.",
    boss: { name: "The Stillhour", title: "The Moment That Would Not End", description: "The held evening itself, wearing warm light and offering a day with no close and no tomorrow.", tint: "#f0d79a", emblem: "ring" },
    shadowLore: "A shadow that is allowed to vanish at dusk is never lost, only due again with the sun.",
    epilogue: "Liss sails at sunrise, Pell rings the morning in, and your shadow settles at your feet, home.",
  },
];
