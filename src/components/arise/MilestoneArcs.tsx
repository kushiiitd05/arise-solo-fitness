import { useId, type CSSProperties } from "react";
import {
  MILESTONE_STEP,
  STORYLINE_TITLE,
  storylineProgress,
  unlockedArcs,
  type ArcBoss,
  type MilestoneArc,
  type NextMilestone,
} from "@/lib/content/milestoneArcs";
import styles from "./MilestoneArcs.module.css";

export interface MilestoneArcsProps {
  /** Chapter rewards already earned. The panel only reads it. */
  earnedCount: number;
}

function Emblem({ boss }: { boss: ArcBoss }) {
  return <span className={styles.emblem} data-emblem={boss.emblem} style={{ "--tint": boss.tint } as CSSProperties} aria-hidden="true"><span /></span>;
}

function ArcEntry({ arc, newest }: { arc: MilestoneArc; newest: boolean }) {
  const { boss } = arc;
  return <li>
    <details className={styles.arc} open={newest}>
      <summary>
        <Emblem boss={boss} />
        <span className={styles.heading}>
          <span className={styles.meta}>Arc {arc.number} · {arc.milestone} rewards</span>
          <h3>{arc.title}</h3>
          <span className={styles.meta}>{boss.name} · resolved</span>
        </span>
      </summary>
      <div className={styles.body}>
        <p>{arc.story}</p>
        <div className={styles.boss} style={{ borderColor: boss.tint }}>
          <p><strong>{boss.name}</strong><span>{boss.title}</span></p>
          <p>{boss.description}</p>
        </div>
        <dl>
          <dt>Shadow lore</dt><dd>{arc.shadowLore}</dd>
          <dt>Epilogue</dt><dd>{arc.epilogue}</dd>
        </dl>
      </div>
    </details>
  </li>;
}

/** Takes only the sealed position, so no locked story text can reach the page. */
function Teaser({ next, headingId }: { next: NextMilestone; headingId: string }) {
  return <div className={styles.teaser} role="group" aria-labelledby={headingId}>
    <span className={styles.veil} aria-hidden="true">?</span>
    <div>
      <h3 id={headingId}>Next arc</h3>
      <p>Arc {next.number} opens at {next.milestone} chapter rewards. {next.remaining} to go.</p>
      <p className={styles.meta}>Its story and boss stay sealed until then.</p>
    </div>
  </div>;
}

export default function MilestoneArcs({ earnedCount }: MilestoneArcsProps) {
  const id = useId();
  const { earned, unlockedCount, total, finalMilestone, next } = storylineProgress(earnedCount);
  const arcs = unlockedArcs(earned);
  const shown = Math.min(earned, finalMilestone);

  return <section className={styles.panel} aria-labelledby={`${id}-title`}>
    <header>
      <h2 id={`${id}-title`}>{STORYLINE_TITLE}</h2>
      <p>One story arc opens for every {MILESTONE_STEP} chapter rewards you earn. Rewards already on your record count, and an open arc asks nothing more of you.</p>
      <p className={styles.count}>{unlockedCount} of {total} arcs open</p>
      <div className={styles.track} role="progressbar" aria-label="Story progress" aria-valuemin={0} aria-valuemax={finalMilestone} aria-valuenow={shown} aria-valuetext={`${earned} chapter rewards earned, ${unlockedCount} of ${total} arcs open`}>
        <span style={{ width: `${(shown / finalMilestone) * 100}%` }} />
      </div>
    </header>
    {arcs.length > 0 && <ol className={styles.list} aria-label="Unlocked story arcs">
      {arcs.map(arc => <ArcEntry key={arc.id} arc={arc} newest={arc.number === unlockedCount} />)}
    </ol>}
    {next ? <Teaser next={next} headingId={`${id}-next`} /> : <p className={styles.ending}>The story is complete.</p>}
  </section>;
}
