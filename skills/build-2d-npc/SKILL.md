---
name: build-2d-npc
description: Create animated 2D or 2.5D NPCs from reference artwork, including layered rigs, animation states, behaviour and runtime integration. Use for turning character art into an interactive NPC or building fitness-driven automatic encounters; ordinary image captioning alone does not need this skill.
---

# Build 2D NPCs

Produce a reusable character asset and a working behaviour integration that fit the user's game. Inspect the project and reference art before selecting a renderer. Preserve the chosen engine and art direction; a skill invocation does not authorize a framework rewrite, model download, deployment or bulk content archive.

## Choose the relevant path

- For artwork, rigging and runtime asset structure, read [asset-pipeline.md](references/asset-pipeline.md).
- When exercise performance controls the encounter, read [fitness-encounters.md](references/fitness-encounters.md). Fitness events drive combat automatically; do not introduce manual attack/dodge gameplay unless requested.
- When discovering NPCs or story facts from a chapter collection, read [story-ingestion.md](references/story-ingestion.md). Use it only for the corpus the user is authorized to process.
- For OCR, visual descriptions, embeddings or model selection, read [model-selection.md](references/model-selection.md). Recommendations are candidates for a corpus-specific pilot, not universal rankings.

## Establish the character contract

Determine the NPC's role, available source art, visible directions, required actions and destination runtime from project evidence. Ask only for missing choices that materially affect the result. Use the existing character/encounter schema where present.

Record asset provenance and distinguish canonical/source facts, observed native-game evidence, proposed game rules and unknowns. Promotional character portraits do not establish native combat stats or supply a rig. Static catalogue names do not establish runtime timing or AI behaviour.

A flat reference omits hidden body parts and other viewing angles. Choose deliberate layered 2D motion, redraw missing parts using authorized/original material, or commission/create a model. Do not promise a complete rigged 3D character from a single panel or a working macOS port from a Windows executable.

## Build assets and behaviour separately

Keep consistent anchors, scale and floor contact across poses. Separate body parts at joints where the intended motion needs them. Verify alpha edges and occlusion during movement, not just in a neutral pose. Export only the directions and actions the game needs; do not invent a fixed sprite-sheet requirement for every NPC.

Define a small state machine with legal transitions and interruption rules. Typical encounter states are idle, approach, telegraph, attack, recover, stagger and defeated; a support NPC may need a different set. A summoned shadow additionally needs an entry and dismiss path when used. Specify animation events and durations as original choices unless measured from an available source.

The simulation owns health, cooldowns, eligibility and rewards. The renderer reads committed events and plays animation/audio/VFX. An animation callback must not grant XP, unlock a chapter or consume an extraction token. Pausing, replaying, skipping or reducing motion must not change the outcome.

In a web project, prefer the existing SVG/canvas/sprite/Three.js facilities that suit the asset. For a Unity source project, use the available Unity development guidance for the project's actual version. Inspect platform support before promising that browser, WebView and desktop-camera behaviour are equivalent.

## Validate a complete loop

Exercise the requested input → simulation update → visible action → outcome loop. For fitness games, include ordinary reps, duplicate events, interrupted sessions and reward reconciliation. Verify deterministic outcome even when presentation is skipped or interrupted.

Inspect actual animation frames for joint seams, clipped effects, sliding feet and unreadable silhouettes. Check the relevant phone/desktop sizes, reduced motion and offscreen pause. Use meaningful runtime checks appropriate to the change; do not write tests that merely reproduce the manifest or instructions.

Deliver the runtime assets, anchors/state definitions, source credits, integration changes and actual validation results. State any missing views, unverified identities, placeholder art or untested platforms plainly. Do not describe an archive of character images as a roster of playable NPCs.
