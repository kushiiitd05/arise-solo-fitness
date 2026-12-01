# Artwork to an animated NPC

## Pick the representation from the motion requirement

| Representation | Appropriate use | Limitation |
| --- | --- | --- |
| Pose sprites | Distinct attacks, expressive faces, strongly drawn silhouettes | Each genuinely new pose needs artwork |
| Layered 2D skeleton | Idle, breathing, leaning, arm/weapon motion, limited side movement | Missing/occluded body parts need completion; excessive bending exposes seams |
| 2.5D scene | Illustrated characters with depth layers, particles, lights and camera movement | Parallax is not a full 3D model |
| Rigged 3D | Free camera rotation, complex locomotion, full-body combat | Requires geometry, topology, UVs, textures, skeleton and animation assets |

An encoder produces features; a captioning model produces descriptions. Neither supplies a production rig, collision mesh, reliable hidden anatomy or every angle of a character.

## Asset preparation

Inspect the supplied source at native resolution. Keep the original unchanged. Identify head, torso, pelvis, upper/lower limbs, hands, weapons, hair/clothing and foreground effects only where splitting helps the requested motion. Preserve overlap beneath joints. Complete newly exposed areas with original or authorized work, with uncertainty recorded rather than presented as extracted detail.

For each layer, store its source crop, local pivot, parent, draw order and bounds. Root translation belongs to the character; limbs rotate about joints. Feet and body centres must share the same coordinate convention across states. Separate the hit shape from visual effects and swinging cloth.

Reuse source art when appropriate. If new raster creation or editing is needed, use the available image-generation/editing workflow; code-native SVG/canvas assets may be built directly. Respect the user's preference for existing art versus generated material. Do not copy panels from an unrelated source merely because they resemble the character.

## Runtime asset contract

Adapt to the existing project schema. Useful fields are:

- Stable NPC ID, source references, attribution and permitted uses.
- Representation, asset revision, view/direction coverage and missing views.
- Layers/frames, canvas size, root anchor, pivots, bounds and collision shape.
- Animation clips with duration, loop setting, cosmetic event markers and interruption rules.
- Behaviour ID and game-specific stats, separate from source/canonical descriptions.
- A static/reduced-motion pose and any licensed audio references.

Keep image sprites, manifests and behaviour definitions independently replaceable. A source-image change should invalidate its derived assets through revision/hash metadata, not silently change a different character's identity.

## Motion quality

Design anticipation → action → response → recovery. Keep an attack silhouette readable before adding trails, particles or camera movement. Avoid moving every layer continuously. A brief weight shift, breath and one purposeful gesture can be more convincing than rotating the entire image.

A strike/footstep marker requests a presentation cue. It does not authorize a gameplay hit or reward. The simulation supplies the hit result independently.

For skeletal art, inspect maximum joint rotation and overlap during the actual clip. For sprite art, check consistent scale and ground contact. Test the final size on screen; attractive large art may become unreadable at gameplay scale.

## Reuse

Prefer reusable locomotion/behaviour with character-specific poses and timing where appropriate. Share humanoid rigs only when proportions and joints permit it; quadrupeds, serpents and flying creatures need suitable rigs. Distinct enemies should differ in telegraph, range, recovery or support behaviour, not only colour and HP.
