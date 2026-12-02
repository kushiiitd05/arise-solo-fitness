/** Act two, the high country: arcs 8 to 14 (rewards 80 to 140). Original fiction written for ARISE. */
import type { ArcScript } from "./milestoneArcs.types";

export const ACT_TWO: readonly ArcScript[] = [
  {
    id: "switchback-stair",
    title: "The Switchback Stair",
    story: "The lift ends at a stair cut zigzag into bare rock. A grey ram as large as a cart blocks the third turning and charges whoever arrives breathless. Pell sprints at it twice and is politely rolled back down. Oda, who has pushed a ferry for decades, sets a pace slow enough to talk at, and stops on every landing whether anyone needs it or not. You follow her lead. The ram watches three unhurried travellers reach the third turning, sniffs, and finds nothing to charge. Then she walks ahead and shows you where the spring is.",
    boss: { name: "Cragmother Ysk", title: "Ram of the Thin Air", description: "An old mountain guardian who butts the hurried back down and walks the patient up.", tint: "#b3b9c4", emblem: "spire" },
    shadowLore: "A shadow cannot be outrun, and it has never asked you to try.",
    epilogue: "Ysk rests her chin on the summit cairn and lets the three of you pass as friends.",
  },
  {
    id: "house-of-coats",
    title: "A House That Keeps Every Coat",
    story: "A waystation stands on the saddle, warm and golden, its walls crowded with coats. Their owners doze in deep armchairs, meaning to set out presently. The porter is kind. The rest he offers is real, and your legs are glad of it. What he removes, while you sleep, is the memory that you were going anywhere. Your shadow tugs at your sleeve when you wake. You thank him, finish your soup, and take your coat down while you still know which one is yours. Then you prop the front door open so the sleepers can see the road.",
    boss: { name: "Mister Lingerlow", title: "Porter of the Deepest Chair", description: "A gentle host who offers good rest and quietly pockets the reason you were travelling.", tint: "#d6b45f", emblem: "crescent" },
    shadowLore: "Rest belongs to the journey, and your shadow rests with you without losing the road.",
    epilogue: "Some sleepers leave, some nap a little longer, and every one of them now knows the door.",
  },
  {
    id: "glass-tarn",
    title: "The Glass Tarn",
    story: "Halfway up the mountain lies water so flat that it holds a second you. This one has never missed a morning, spilled a bucket or sat down in the road. It steps out and lists the difference in a pleasant voice. You cannot argue with the list, because most of it is true. But your shadow steps between you, ragged at the edges from every real mile, and the double has no shadow at all. It has never been anywhere. You offer it a place by the fire anyway. The offer is the one thing it cannot reflect.",
    boss: { name: "Speculine", title: "The Unblemished Double", description: "A spotless copy of you that has never stumbled because it has never set out.", tint: "#9fd8e8", emblem: "shard" },
    shadowLore: "Only things that have really stood in the light are given shadows.",
    epilogue: "The double cracks into bright water, and your shadow speaks its first word: onward.",
  },
  {
    id: "snowbound-letters",
    title: "Letters in the Snowfield",
    story: "Snow on the north face is littered with envelopes, each sealed with the half-risen sun. Rimewell the postmistress gathers them and delivers none, since news that never arrives can never hurt. You read the one that blew against your boot. Ilvar Quell writes to his daughter Liss, who meant to sail at sunrise to study far across the sea. He had built a great lens to watch the stars. On her last night he turned it on the sun instead and caught it. Oda is quiet a long while. She once promised that girl a ferry crossing.",
    boss: { name: "Rimewell", title: "Keeper of Unsent Mail", description: "A frost-bound postmistress who holds back every message that might change something.", tint: "#c6dcf2", emblem: "bars" },
    shadowLore: "Shadows carry no letters, but they lean toward whoever is waiting for one.",
    epilogue: "The satchel bursts, and nine winters of mail go skating down to the people they were meant for.",
  },
  {
    id: "quarrelling-winds",
    title: "The Windmills That Argue",
    story: "On the high plateau two winds fight over one row of windmills. Harrow says you should have started up this mountain years ago. Humm says you should not have started at all. Between them the sails shudder and the rope bridge ahead swings wildly. Pell tries answering each in turn and grows hoarse. You notice that neither wind has a suggestion about the next plank. So you ask that question aloud, take the plank, and ask it again. The winds keep talking, but the sails settle into whichever breeze is useful, and the bridge hangs still enough to cross.",
    boss: { name: "Harrow and Humm", title: "The Quarrelling Winds", description: "A pair of gusts, one scolding the past and one dreading the future, with nothing to say about now.", tint: "#86c4a2", emblem: "ring" },
    shadowLore: "A shadow lives only in the present light and finds it quite enough to stand in.",
    epilogue: "Out of breath at last, the two winds agree on something and turn the millstones together.",
  },
  {
    id: "echo-quarry",
    title: "The Quarry of Echoes",
    story: "The path cuts through a quarry where a stonemason carves whatever is said twice. Worries repeat most, so the walls are crowded with them, life size and very convincing. Pell mutters that the fifth clapper was luck, and within the hour there is a statue of it. You do not try to smash anything. Instead you each say what actually happened, plainly, with its date. The bell rang. The wheel turned. The ferry landed. The mason chisels dutifully, and these carvings stand upright where the others lean, making a clear passage between them wide enough for three and their shadows.",
    boss: { name: "Mason Dunnock", title: "Carver of Second Guesses", description: "A deaf, diligent sculptor who turns repeated doubts into very solid-looking walls.", tint: "#c2c0b4", emblem: "spire" },
    shadowLore: "A shadow takes its shape from what stood there, not from what was said about it.",
    epilogue: "Dunnock signs his best work ever, a plain stone bell, and sits down to admire it.",
  },
  {
    id: "noonless-pass",
    title: "The Drawbridge at Noonless Pass",
    story: "The last pass is shut by a drawbridge and a knight who will lower it only when conditions are ideal. A woman of about thirty has camped beside him with a sea trunk. She is Liss Quell. She packed at twenty-one and has been politely waiting ever since. Pell asks the knight to name one ideal condition he has ever seen. He consults a long scroll, which is blank. Liss stands, takes the other winch handle, and nods to you. Four people turn it in short, shared pulls, and the bridge comes down on a perfectly ordinary evening.",
    boss: { name: "Sir Latchmere", title: "Knight of Not Yet", description: "A courteous guard in spotless armour who is waiting for the perfect moment on your behalf.", tint: "#d18b8b", emblem: "bars" },
    shadowLore: "Shadows never wait for better light before they begin to follow.",
    epilogue: "Latchmere takes off his helmet, admits that today will do, and holds the bridge for you.",
  },
];
