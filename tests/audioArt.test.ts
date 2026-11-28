import {Box3, Vector3} from 'three';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {audioLevels, resetAudioForTests, runningContext, unlockAudio} from '../src/audio/AudioHub';
import {MusicPlayer} from '../src/audio/MusicPlayer';
import {SoundEffects} from '../src/audio/SoundEffects';
import {CUES, CUE_NAMES, type CueName} from '../src/audio/SoundCues';
import {TRACKS, stepNotes, stepSeconds} from '../src/audio/tracks';
import {installUiSounds} from '../src/audio/UiSounds';
import {ImpactEffects} from '../src/combat/ImpactEffects';
import {GameConfig} from '../src/core/GameConfig';
import {GameEvents} from '../src/core/GameEvents';
import {ASSAULT, BOSS, HEAVY, RIFLEMAN} from '../src/enemy/EnemyCatalog';
import {createEnemyModel} from '../src/enemy/EnemyModelFactory';
import {PlayerAnimator} from '../src/player/PlayerAnimator';
import {CameraController} from '../src/render/CameraController';
import {GeometryLibrary} from '../src/render/GeometryLibrary';
import {MaterialLibrary} from '../src/render/MaterialLibrary';
import {RoomBounds} from '../src/world/RoomBounds';

/** Records every oscillator started, enough to assert which cues played. */
class FakeContext {
  state = 'running';
  currentTime = 0;
  sampleRate = 100;
  destination = {};
  oscillators: {freq: number; start: number}[] = [];
  gains: number[] = [];
  pans: number[] = [];
  resume() {
    this.state = 'running';
    return Promise.resolve();
  }
  createGain() {
    const g = {gain: {value: 1, setValueAtTime: (v: number) => this.gains.push(v), exponentialRampToValueAtTime: () => undefined}, connect: () => undefined, disconnect: () => undefined};
    return g;
  }
  createStereoPanner() {
    const self = this;
    return {
      pan: {
        set value(v: number) {
          self.pans.push(v);
        },
      },
      connect: () => undefined,
    };
  }
  createOscillator() {
    const rec = {freq: 0, start: 0};
    this.oscillators.push(rec);
    return {
      type: 'sine',
      frequency: {setValueAtTime: (f: number) => (rec.freq = f), exponentialRampToValueAtTime: () => undefined},
      connect: () => undefined,
      start: (t: number) => (rec.start = t),
      stop: () => undefined,
    };
  }
  createBuffer() {
    return {getChannelData: () => new Float32Array(100)};
  }
  createBufferSource() {
    return {buffer: null, connect: () => undefined, start: () => undefined, stop: () => undefined};
  }
}

let ctx: FakeContext;
beforeEach(() => {
  ctx = new FakeContext();
  resetAudioForTests(() => ctx as unknown as AudioContext);
  unlockAudio();
});
afterEach(() => resetAudioForTests());

describe('audio cues (§13)', () => {
  const REQUIRED: Record<string, CueName> = {
    'weapon firing': 'shoot',
    reloading: 'reload',
    'bullet impact': 'impact',
    'enemy hit': 'enemyHit',
    'enemy death': 'enemyDeath',
    explosion: 'explosion',
    'ability activation': 'abilityOn',
    'UI interaction': 'uiClick',
    'mission completion': 'missionComplete',
    'mission failure': 'missionFail',
  };

  it.each(Object.entries(REQUIRED))('has a cue for %s', (_label, cue) => {
    expect(CUES[cue].length).toBeGreaterThan(0);
  });

  it('every cue is well formed', () => {
    for (const name of CUE_NAMES) for (const t of CUES[name]) {
      expect(t.freq, name).toBeGreaterThan(0);
      expect(t.dur, name).toBeGreaterThan(0);
      expect(t.gain ?? 0.1, name).toBeLessThanOrEqual(0.3);
    }
  });

  it('plays the right cue for each game event', () => {
    const events = new GameEvents();
    const sfx = new SoundEffects(events);
    const played = (fn: () => void) => {
      ctx.oscillators.length = 0;
      ctx.currentTime += 1;
      fn();
      return ctx.oscillators.map((o) => o.freq);
    };
    const first = (c: CueName) => CUES[c][0].freq;
    expect(played(() => events.emit('weaponFired', {weaponId: 'p', magazine: 1, magazineSize: 2}))).toContain(first('shoot'));
    expect(played(() => events.emit('weaponReloadStarted', {weaponId: 'p', duration: 1}))).toContain(first('reload'));
    expect(played(() => events.emit('weaponReloaded', {weaponId: 'p', magazine: 2}))).toContain(first('reloadDone'));
    expect(played(() => events.emit('shotResolved', {weaponId: 'p', originX: 0, originZ: 0, rays: [{endX: 1, endZ: 1, hit: 'wall'}]}))).toContain(first('impact'));
    expect(played(() => events.emit('damageApplied', {targetId: 'e', amount: 1, health: 1, maxHealth: 2, critical: false, x: 0, z: 0}))).toContain(first('enemyHit'));
    expect(played(() => events.emit('enemyDefeated', {id: 'e', enemyType: 'rifleman', x: 0, z: 0}))).toContain(first('enemyDeath'));
    expect(played(() => events.emit('enemyDefeated', {id: 'b', enemyType: 'boss', boss: true, x: 0, z: 0}))).toContain(first('bossDeath'));
    expect(played(() => events.emit('abilityActivated', {id: 'shield', duration: 3}))).toContain(first('abilityOn'));
    expect(played(() => events.emit('explosion', {x: 0, z: 0, radius: 2}))).toContain(first('explosion'));
    expect(played(() => events.emit('missionCompleted', {missionId: 'm'}))).toContain(first('missionComplete'));
    expect(played(() => events.emit('missionFailed', {missionId: 'm'}))).toContain(first('missionFail'));
    expect(played(() => events.emit('enemyTelegraphStarted', {enemyId: 'b', enemyType: 'boss', kind: 'slam', x: 0, z: 0}))).toContain(first('bossWarning'));
    expect(played(() => events.emit('enemyTelegraphStarted', {enemyId: 'r', enemyType: 'rifleman', kind: 'shot', x: 0, z: 0}))).toEqual([]);
    sfx.dispose();
    expect(played(() => events.emit('explosion', {x: 0, z: 0, radius: 2}))).toEqual([]);
  });

  it('plays enemy gunfire positionally, panned and quieter with distance', () => {
    const events = new GameEvents();
    const sfx = new SoundEffects(events);
    sfx.setListener(0, 0);
    events.emit('shotResolved', {weaponId: 'enemy-rifleman', originX: 10, originZ: 0, rays: []});
    expect(ctx.pans.at(-1)).toBeGreaterThan(0);
    ctx.currentTime += 1;
    events.emit('shotResolved', {weaponId: 'enemy-rifleman', originX: -10, originZ: 0, rays: []});
    expect(ctx.pans.at(-1)).toBeLessThan(0);
    const near = ctx.gains.length;
    ctx.currentTime += 1;
    sfx.cue('explosion', 1, 0);
    const nearGain = ctx.gains[near];
    sfx.cue('explosion', 20, 0);
    expect(ctx.gains[near + 1]).toBeLessThan(nearGain);
  });

  it('respects the sfx volume, independent of music volume', () => {
    const sfx = new SoundEffects(new GameEvents());
    sfx.volume = 0;
    sfx.cue('shoot');
    expect(ctx.oscillators).toHaveLength(0);
    audioLevels.music = 0;
    sfx.volume = 1;
    ctx.currentTime += 1;
    sfx.cue('shoot');
    expect(ctx.oscillators.length).toBeGreaterThan(0);
    expect(sfx.volume).toBe(1);
  });

  it('does nothing before audio is unlocked', () => {
    resetAudioForTests(() => ctx as unknown as AudioContext);
    expect(runningContext()).toBeNull();
    const sfx = new SoundEffects(new GameEvents());
    sfx.cue('shoot');
    expect(ctx.oscillators).toHaveLength(0);
  });

  it('plays a click for button presses only', () => {
    const handlers: ((e: Event) => void)[] = [];
    const doc = {addEventListener: (_: string, h: (e: Event) => void) => handlers.push(h), removeEventListener: () => undefined};
    installUiSounds(doc as unknown as Document);
    const press = (closest: unknown) => handlers[0]({target: {closest: () => closest}} as unknown as Event);
    press(null);
    expect(ctx.oscillators).toHaveLength(0);
    press({});
    expect(ctx.oscillators).toHaveLength(CUES.uiClick.length);
  });
});

describe('music', () => {
  it('defines menu, combat and boss loops of 16 steps with real notes', () => {
    for (const id of ['menu', 'combat', 'boss'] as const) {
      const t = TRACKS[id];
      for (const lane of [t.bass, t.lead, t.kick, t.hat]) expect(lane).toHaveLength(16);
      expect(t.bass.some((n) => n !== null)).toBe(true);
      expect(stepNotes(t, 0).kick).toBe(true);
      expect(stepNotes(t, 16)).toEqual(stepNotes(t, 0));
    }
    expect(TRACKS.boss.bpm).toBeGreaterThan(TRACKS.combat.bpm);
    expect(stepNotes(TRACKS.combat, 0).bass).toBeCloseTo(TRACKS.combat.root);
    expect(stepNotes({...TRACKS.combat, bass: [12, ...Array(15).fill(null)]}, 0).bass).toBeCloseTo(TRACKS.combat.root * 2);
  });

  it('starts once audio is unlocked and keeps scheduling until stopped', async () => {
    vi.useFakeTimers();
    try {
      resetAudioForTests(() => ctx as unknown as AudioContext);
      const player = new MusicPlayer();
      player.play('combat');
      expect(ctx.oscillators).toHaveLength(0);
      unlockAudio();
      await Promise.resolve();
      {
        expect(ctx.oscillators.length).toBeGreaterThan(0);
        const before = ctx.oscillators.length;
        ctx.currentTime += 1;
        vi.advanceTimersByTime(100);
        expect(ctx.oscillators.length).toBeGreaterThan(before);
        expect(stepSeconds(TRACKS.combat)).toBeCloseTo(60 / 132 / 4);
        player.stop();
        expect(player.current).toBeNull();
        const stopped = ctx.oscillators.length;
        ctx.currentTime += 1;
        vi.advanceTimersByTime(500);
        expect(ctx.oscillators.length).toBe(stopped);
      }
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('combat feedback', () => {
  it('shakes the camera, caps it and lets it fade', () => {
    const cam = new CameraController(new RoomBounds({minX: -50, maxX: 50, minZ: -50, maxZ: 50}), 'follow');
    cam.snapTo(0, 0);
    const rest = cam.camera.position.clone();
    cam.shake(100);
    cam.follow(0, 0, 0.016);
    const moved = cam.camera.position.distanceTo(rest);
    expect(moved).toBeGreaterThan(0);
    expect(moved).toBeLessThanOrEqual(GameConfig.camera.shakeMax * 2);
    for (let i = 0; i < 200; i++) cam.follow(0, 0, 0.016);
    expect(cam.camera.position.distanceTo(rest)).toBeLessThan(1e-6);
  });

  it('keeps impact effects inside a fixed pool and releases them', () => {
    const scene = {add: vi.fn(), remove: vi.fn()};
    const geo = new GeometryLibrary();
    const events = new GameEvents();
    const fx = new ImpactEffects(scene as never, geo, events);
    for (let i = 0; i < 100; i++) events.emit('shotResolved', {weaponId: 'p', originX: 0, originZ: 0, rays: [{endX: i, endZ: 0, hit: 'actor'}]});
    expect(fx.activeCount).toBeLessThanOrEqual(fx.poolSize);
    expect(fx.activeCount).toBe(fx.poolSize);
    fx.update(GameConfig.effects.impactTime + 0.01);
    expect(fx.activeCount).toBe(0);
    events.emit('shotResolved', {weaponId: 'p', originX: 0, originZ: 0, rays: [{endX: 1, endZ: 0, hit: 'none'}]});
    expect(fx.activeCount).toBe(0);
    fx.dispose();
    geo.dispose();
  });

  it('kicks the weapon arms on fire and dips them on reload', () => {
    const arm = {rotation: {x: 0, z: 0}};
    const rig = {body: {position: {y: 0}, rotation: {x: 0}}, torso: {scale: {y: 0}}, leftArm: arm, rightArm: {rotation: {x: 0, z: 0}}, leftLeg: {rotation: {x: 0}}, rightLeg: {rotation: {x: 0}}};
    const anim = new PlayerAnimator(rig as never);
    for (let i = 0; i < 100; i++) anim.update(0.05, {speed01: 0, aiming: true});
    const rest = arm.rotation.x;
    anim.kick();
    anim.update(0.001, {speed01: 0, aiming: true});
    expect(arm.rotation.x).toBeGreaterThan(rest);
    for (let i = 0; i < 20; i++) anim.update(0.05, {speed01: 0, aiming: true});
    expect(arm.rotation.x).toBeCloseTo(rest, 1);
    anim.startReload(1);
    anim.update(0.5, {speed01: 0, aiming: true});
    expect(arm.rotation.x).toBeGreaterThan(rest + 0.5);
  });
});

describe('enemy silhouettes (§29.3)', () => {
  const geo = new GeometryLibrary();
  const mats = new MaterialLibrary();
  const measure = (def: typeof RIFLEMAN) => {
    const {body, height} = createEnemyModel(def, geo, mats);
    body.updateMatrixWorld(true);
    const size = new Box3().setFromObject(body).getSize(new Vector3());
    return {w: size.x, h: size.y, d: size.z, parts: body.children.length + body.children.reduce((n, c) => n + c.children.length, 0), height};
  };
  const shapes = [RIFLEMAN, ASSAULT, HEAVY, BOSS].map((d) => ({id: d.id, ...measure(d)}));

  it('differ in proportions, not just colour', () => {
    const aspect = shapes.map((s) => s.w / s.h);
    for (let i = 0; i < shapes.length; i++) {
      for (let j = i + 1; j < shapes.length; j++) {
        const a = shapes[i];
        const b = shapes[j];
        const sizeGap = Math.abs(a.h - b.h) / Math.max(a.h, b.h);
        const aspectGap = Math.abs(aspect[i] - aspect[j]) / Math.max(aspect[i], aspect[j]);
        expect(Math.max(sizeGap, aspectGap), `${a.id} vs ${b.id}`).toBeGreaterThan(0.1);
      }
    }
  });

  it('scale up from rifleman to heavy to boss, and the boss towers over everyone', () => {
    const by = Object.fromEntries(shapes.map((s) => [s.id, s]));
    expect(by.heavy.w).toBeGreaterThan(by.rifleman.w * 1.5);
    expect(by.boss.h).toBeGreaterThan(by.heavy.h * 1.2);
    expect(by.boss.w).toBeGreaterThan(by.heavy.w);
    expect(by.assault.w).toBeGreaterThan(by.rifleman.w);
  });

  it('give each type its own equipment count', () => {
    expect(new Set(shapes.map((s) => s.parts)).size).toBe(shapes.length);
  });
});
