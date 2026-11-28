# Asset register

Every third-party asset must be recorded here before it is merged (spec §29.5). "Free" is not the same as "free for commercial use", so the commercial-use column is mandatory.

| Asset name | Type | Source | License | Commercial use |
|------------|------|--------|---------|----------------|
| *(none yet)* | | | | |

## Original and procedural content (no third-party licence)

| Content | How it is made | Where |
|---------|----------------|-------|
| Characters, enemies, boss, props, rooms | Three.js primitive geometry composed in code | `src/player/CharacterFactory.ts`, `src/enemy/EnemyModelFactory.ts`, `src/render/PropFactory.ts`, `src/render/RoomFactory.ts` |
| Room layouts and missions | Original JSON | `src/world/layouts/`, `src/mission/missions/` |
| Sound effects, stingers, UI sounds | WebAudio oscillators and noise, synthesised at runtime from tone tables | `src/audio/SoundCues.ts`, `src/audio/tonePlayer.ts` |
| Music (menu, combat, boss) | WebAudio step sequencer playing original 16-step patterns | `src/audio/tracks.ts`, `src/audio/MusicPlayer.ts` |
| Visual effects (tracers, flashes, impacts, explosions) | Pooled primitive meshes | `src/combat/ShotVisuals.ts`, `src/combat/ImpactEffects.ts`, `src/render/RoomPresenter.ts` |

## Replacing visuals later (§29.4)

Future GLB/glTF models replace the factories above (`createEnemyModel`, `createMercenary`, `PropFactory`). Combat, mission and progression code only reads state and never touches model internals, so no logic changes are needed. Add each imported model to the table at the top.
