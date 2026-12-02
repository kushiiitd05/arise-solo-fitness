/** Act one, the valley: arcs 1 to 7 (rewards 10 to 70). Original fiction written for ARISE. */
import type { ArcScript } from "./milestoneArcs.types";

export const ACT_ONE: readonly ArcScript[] = [
  {
    id: "unlit-lamp",
    title: "The Lamp That Would Not Catch",
    story: "For nine years the sun has rested on the western ridge of Tessary and refused to set. Nobody lights a lamp in an evening that never darkens, so nobody remembers how. You arrive with a tin of matches and a road-worn coat, and you try the post beside the well. The wick sputters. A fat grey moth beats it out, again and again. You do not hurry. You trim, shelter and strike once more, until a small flame stands up on its own and your shadow, long idle, turns its head to look.",
    boss: { name: "Gutterwick", title: "Moth of Spent Matches", description: "A dusty, soft-winged pest that fans out any flame before it learns to stand.", tint: "#c9a56b", emblem: "crescent" },
    shadowLore: "A shadow wakes when someone nearby finishes what they began.",
    epilogue: "The first lamp in nine years burns, and Gutterwick settles beside it, content to be warm.",
  },
  {
    id: "far-bank",
    title: "A Ferry With No Far Bank",
    story: "Oda Sennet has poled the same ferry into the same fog since the evening stopped. She has never once reached the other side, and she has never stopped keeping the planks dry. The toll-taker in the mist asks every passenger how far is left, then doubles whatever they guess. You offer to count something else: the strokes already behind you. Oda likes that. Stroke by stroke you call them out, resting the pole when your arms ask, and the grey water grows shallow enough to show reeds, then stones, then a landing with a rope still tied to it.",
    boss: { name: "Sallow Gimble", title: "Toll-Taker of the Grey Water", description: "A lanky figure of river fog who charges travellers in doubt about the distance left.", tint: "#8fb7b0", emblem: "ring" },
    shadowLore: "Shadows measure distance from where you started, never from where you are not yet.",
    epilogue: "The fog pays Oda back nine years of fares and drifts off downstream.",
  },
  {
    id: "unfinished-ladders",
    title: "The Orchard of Unfinished Ladders",
    story: "Past the landing lies an orchard where every tree has a ladder leaning on it, and every ladder stops three rungs short. The fruit above has hung ripe for nine years. A bramble bailiff patrols the rows, insisting that a ladder must be built all at once or not at all. Oda hands you a saw. You cut one rung, fit it, and sit down for bread. Tomorrow means nothing under a fixed sun, so you invent it: sleep, then another rung. Your shadow holds the nails and seems pleased to be asked.",
    boss: { name: "Bailiff Thornaby", title: "Warden of the Unpicked", description: "A thicket in a magistrate's sash who fines anyone for building a thing in pieces.", tint: "#a8bd6f", emblem: "bars" },
    shadowLore: "Your shadow keeps every rung you have fitted, including the ones fitted slowly.",
    epilogue: "An apple drops into your palm, and the whole orchard hears something finally happen.",
  },
  {
    id: "tongueless-bell",
    title: "Bell Without a Tongue",
    story: "Pell Arrowby is sixteen, was seven when the evening stopped, and has cast four clappers for the town bell in secret. Each one vanished into velvet before it could strike. Dame Mufflewen sits in the tower, wrapping every new sound until it seems it was never worth making. Pell is ready to melt the mould down. You ask to hear about the four attempts instead. By the end of the telling Pell has noticed what the fourth did better than the first, and the fifth clapper is already cooling on the sill while you both sleep.",
    boss: { name: "Dame Mufflewen", title: "Collector of Unrung Hours", description: "A tall woman swaddled in velvet who smothers new sounds before anyone can answer them.", tint: "#a88bb5", emblem: "spire" },
    shadowLore: "An attempt casts a shadow too, and the next attempt stands on it.",
    epilogue: "The bell strikes once, and on the western ridge the sun trembles for the first time.",
  },
  {
    id: "folded-road",
    title: "The Road That Folded Back",
    story: "When the sun trembled, a northern road appeared. It runs boldly out of Tessary, bends with great politeness, and returns you to your own doorstep. Ambry Loop waits at the bend with tea and a reasonable manner, suggesting that you begin again some better week. You drink the tea. Then you tie a strip of cloth to the farthest post you reached and walk home without complaint. Next time you start from your own kitchen, pass the cloth, and tie another. The road cannot fold a stretch you have marked, and its loops grow wider until one of them simply forgets to close.",
    boss: { name: "Ambry Loop", title: "The Courteous Detour", description: "A smiling usher who turns every road into a circle and apologises for the inconvenience.", tint: "#d19a7a", emblem: "ring" },
    shadowLore: "Going home is not going backwards when your shadow remembers the way.",
    epilogue: "The road lies straight at last, pointing to a dark observatory on the northern peak.",
  },
  {
    id: "salted-sills",
    title: "Salt on the Windowsills",
    story: "The village of Cray keeps its shutters closed and salts every sill. A magpie magistrate has been collecting the small proofs people leave about: a first loaf, a mended net, a child's drawing of a boat. Without them the villagers cannot recall ever having managed anything. Pell wants to storm the nest. Oda suggests an inventory. House by house you help people name one thing they once made, and each name loosens a keepsake from the hoard. Near the bottom lies an unopened letter bearing a seal like a half-risen sun, signed Ilvar Quell, astronomer.",
    boss: { name: "Skerrit Vane", title: "Magpie Magistrate of Cray", description: "A glossy, self-appointed judge who files other people's proudest small things in his nest.", tint: "#6f9fd1", emblem: "shard" },
    shadowLore: "What you have done stays yours even when you cannot find it just now.",
    epilogue: "Shutters bang open all over Cray, and the magistrate is sentenced to return every spoon.",
  },
  {
    id: "stopped-wheel",
    title: "The Millwheel's Long Pause",
    story: "Above Cray the great millwheel stands locked in nine years of silt, and without it the northern lift cannot carry anyone into the hills. A giant of mud lies along the race, heavy and half asleep. It cannot be shoved. Oda reads the water, Pell rigs a sluice, and you clear one bucket at a time, trading places so that nobody digs past tiredness. The trickle you free does some of the work for you. Then it does more. By the time the wheel groans, three people and a stream are plainly stronger than any one heap of mud.",
    boss: { name: "Old Mawsilt", title: "Giant of the Choked Race", description: "A slumbering bank of mud whose whole strength is that nothing near it has moved lately.", tint: "#a78a6d", emblem: "bars" },
    shadowLore: "Shadows that rest side by side lend one another their length.",
    epilogue: "The wheel turns, the lift creaks upward, and Oda and Pell climb in beside you.",
  },
];
