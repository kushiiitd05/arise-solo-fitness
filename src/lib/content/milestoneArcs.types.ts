/** Shapes for the original "Held Evening" storyline. */

/** A static CSS shape standing in for boss artwork. */
export type BossEmblem = "ring" | "spire" | "crescent" | "bars" | "shard";

export interface ArcBoss {
  readonly name: string;
  readonly title: string;
  readonly description: string;
  /** Six-digit lowercase hex colour used to tint the emblem. */
  readonly tint: string;
  readonly emblem: BossEmblem;
}

/** What a writer supplies. Position and milestone follow from catalogue order. */
export interface ArcScript {
  readonly id: string;
  readonly title: string;
  readonly story: string;
  readonly boss: ArcBoss;
  readonly shadowLore: string;
  readonly epilogue: string;
}

export interface MilestoneArc extends ArcScript {
  readonly number: number;
  /** Earned chapter rewards at which this arc opens. */
  readonly milestone: number;
}
