import {CombatService} from '../combat/CombatService';
import {ImpactEffects} from '../combat/ImpactEffects';
import {ShotVisuals} from '../combat/ShotVisuals';
import {buildLoadout} from '../combat/Loadout';
import {music} from '../audio/MusicPlayer';
import {SoundEffects} from '../audio/SoundEffects';
import {WeaponController} from '../combat/WeaponController';
import {UpdatePhase, GameRuntime, type CombatSnapshot, type GameSnapshot, type MissionSnapshot} from '../core/GameRuntime';
import {EnemyManager} from '../enemy/EnemyManager';
import {GameConfig} from '../core/GameConfig';
import {GameState} from '../core/GameState';
import {EMPTY_INPUT, InputStore, type InputState} from '../input/InputState';
import {createMercenary} from '../player/CharacterFactory';
import {AutoAimController, type LockPhase} from '../player/AutoAim';
import {PlayerAiming} from '../player/PlayerAiming';
import {PlayerAbilities, type AbilitySlotSnapshot} from '../player/PlayerAbilities';
import {PlayerAnimator} from '../player/PlayerAnimator';
import {PlayerMovement} from '../player/PlayerMovement';
import {PlayerState} from '../player/PlayerState';
import {AbilityVisuals} from '../render/AbilityVisuals';
import {WeaponModelSet} from '../render/WeaponModelFactory';
import {MissionProgressTracker, type MissionPayout} from '../progression/MissionProgressTracker';
import {computeAttributes, toWeaponUpgrades} from '../progression/PlayerAttributes';
import type {PlayerProgress} from '../progression/PlayerProgress';
import type {AimMode, GameSettings} from '../save/GameSettings';
import type {SaveService} from '../save/SaveService';
import {Upgrades} from '../progression/Upgrades';
import {CameraController, type CameraMode, type ScreenProjection} from '../render/CameraController';
import {GeometryLibrary} from '../render/GeometryLibrary';
import {MaterialLibrary} from '../render/MaterialLibrary';
import {RoomPresenter} from '../render/RoomPresenter';
import {ThreeRenderer} from '../render/ThreeRenderer';
import {ThreeScene} from '../render/ThreeScene';
import type {Enemy} from '../enemy/Enemy';
import {DEFAULT_MISSION_ID} from '../mission/MissionCatalog';
import {MissionLoader} from '../mission/MissionLoader';
import type {MissionResults, MissionRuntime} from '../mission/MissionRuntime';
import {RoomRuntime, RoomState} from '../room/RoomRuntime';
import {CollisionWorld} from '../world/CollisionWorld';
import {RoomBounds} from '../world/RoomBounds';

const PLAYING_ONLY = [GameState.Playing] as const;

export interface SessionOptions {
  cameraMode?: CameraMode;
  missionId?: string;
  /** Where persistent progress and settings are loaded from and saved to. */
  save: SaveService;
}

/** Owns every per-screen resource. `dispose()` releases all of it. */
export class GameSession {
  readonly input = new InputStore();
  readonly runtime: GameRuntime;
  private readonly renderer: ThreeRenderer;
  private readonly scene = new ThreeScene();
  private readonly geo = new GeometryLibrary();
  private readonly mats = new MaterialLibrary();
  private readonly camera: CameraController;
  private readonly player = new PlayerState();
  private readonly autoAim: AutoAimController<Enemy>;
  private readonly aiming: PlayerAiming<Enemy>;
  private aimMode: AimMode;
  private readonly weapons: WeaponController;
  private enemies!: EnemyManager;
  private mission!: MissionRuntime;
  /** Persistent progression, kept apart from mission runtime state. */
  readonly progress: PlayerProgress;
  readonly upgrades: Upgrades;
  private readonly abilities: PlayerAbilities;
  private readonly abilityVisuals: AbilityVisuals;
  private tracker!: MissionProgressTracker;
  private room!: RoomRuntime;
  private readonly sound: SoundEffects;
  private impacts!: ImpactEffects;
  private readonly feedbackOffs: (() => void)[] = [];
  private readonly presenter: RoomPresenter;
  private currentInput: InputState = EMPTY_INPUT;
  private readonly offSettings: () => void;
  private readonly projection: ScreenProjection = {x: 0, y: 0, visible: false};
  private activeAimTargetId: string | null = null;
  private lastAimTargetId: string | null = null;
  private lastAimPhase: LockPhase = 'none';
  private disposed = false;

  constructor(canvas: HTMLCanvasElement, options: SessionOptions) {
    const world = new CollisionWorld();
    const bounds = new RoomBounds({minX: 0, maxX: 0, minZ: 0, maxZ: 0});

    this.renderer = new ThreeRenderer(canvas, {
      onBackground: () => this.runtime.pause(),
    });
    this.runtime = new GameRuntime(
      () => this.player.toSnapshot(),
      () => this.combatSnapshot(),
      () => (this.mission ? this.missionSnapshot() : null),
    );
    this.camera = new CameraController(bounds, options.cameraMode ?? 'follow');

    this.sound = new SoundEffects(this.runtime.events);
    this.presenter = new RoomPresenter(this.scene, this.geo, this.mats, this.runtime.events);

    const rig = createMercenary(this.geo, this.mats);
    this.scene.add(rig.root);
    const animator = new PlayerAnimator(rig);
    this.wireFeedback(animator);
    const movement = new PlayerMovement(world, bounds);
    const settings = options.save.settings;
    this.aimMode = settings.aimMode;
    this.autoAim = new AutoAimController<Enemy>({
      candidates: () => this.enemies.enemies,
      hasLineOfSight: (a, b) => world.hasLineOfSight(a, b),
      isOnScreen: (target) => this.camera.projectToScreen(target.x, 1, target.z, this.projection).visible,
    });
    this.aiming = new PlayerAiming(this.autoAim);
    this.aiming.setMode(this.aimMode);
    const p = this.player;

    const store = options.save;
    this.progress = store.load();
    this.upgrades = new Upgrades(this.progress, store);
    const attributes = computeAttributes(this.progress);
    p.applyAttributes(attributes);
    this.abilities = new PlayerAbilities(p, this.runtime.events);
    this.abilities.setLevel(this.progress.level);
    this.abilityVisuals = new AbilityVisuals(rig, this.geo, this.runtime.events);

    const loader = new MissionLoader();
    const def = loader.loadDefinition(options.missionId ?? DEFAULT_MISSION_ID);
    this.weapons = new WeaponController(buildLoadout(this.progress.level, def.startingWeapon, settings.loadout), this.runtime.events, toWeaponUpgrades(attributes));
    const weaponModels = new WeaponModelSet(rig.weaponMount, this.geo, this.mats);
    weaponModels.show(this.weapons.weapon.id);
    this.runtime.events.on('weaponSwitched', ({to}) => weaponModels.show(to));
    const combat = new CombatService(world.blockerBoxes, this.runtime.events);
    this.enemies = new EnemyManager(
      {
        getPlayer: () => ({x: p.x, z: p.z, radius: p.radius, alive: p.alive, detectionMultiplier: p.detectionMultiplier}),
        hasLineOfSight: (a, b) => world.hasLineOfSight(a, b),
        move: (from, dx, dz, r) => world.move(from, dx, dz, r),
        raycast: (o, dx, dz, d) => world.raycast(o, dx, dz, d),
      },
      world.blockerBoxes,
      p,
      this.runtime.events,
      combat,
    );
    const room = new RoomRuntime({world, enemies: this.enemies, combat, events: this.runtime.events, visuals: this.presenter});
    this.room = room;
    this.runtime.events.on('playerDied', () => {
      this.abilities.end();
      this.runtime.setState(GameState.GameOver);
    });
    const shotVisuals = new ShotVisuals(this.scene.scene, this.geo, this.runtime.events);
    this.impacts = new ImpactEffects(this.scene.scene, this.geo, this.runtime.events);

    this.runtime.events.on('missionCompleted', () => this.runtime.setState(GameState.Completed));

    const placePlayer = (x: number, z: number) => {
      bounds.setArea(room.compiled!.layout.bounds);
      p.x = p.prevX = x;
      p.z = p.prevZ = z;
      p.yaw = Math.PI;
      rig.root.position.set(x, 0, z);
      rig.root.rotation.y = p.yaw;
      this.camera.snapTo(x, z);
      this.input.reset();
    };
    this.mission = loader.load(def.id, {
      events: this.runtime.events,
      room,
      placePlayer,
      now: () => this.runtime.clock.elapsed,
      isPlayerAlive: () => p.alive,
    });

    this.sound.volume = settings.sfxVolume;
    this.offSettings = options.save.subscribe(() => this.applySettings(options.save.settings));

    this.tracker = new MissionProgressTracker(this.runtime.events, this.progress, store, {
      missionId: def.id,
      experience: def.rewards.experience,
      currency: def.rewards.currency,
    });

    this.runtime.registerSystem({
      id: 'input',
      phase: UpdatePhase.Input,
      activeIn: PLAYING_ONLY,
      fixedUpdate: () => {
        this.currentInput = this.input.snapshot();
      },
    });
    this.runtime.registerSystem({
      id: 'player',
      phase: UpdatePhase.Player,
      activeIn: PLAYING_ONLY,
      fixedUpdate: (dt) => {
        if (p.alive) {
          const actions = this.currentInput.actions;
          if (actions.includes('ability1')) this.abilities.activate(0);
          if (actions.includes('ability2')) this.abilities.activate(1);
        }
        this.abilities.update(dt);
        movement.update(p, this.currentInput, dt);
        this.aiming.update(p, this.currentInput, dt);
        this.updateAimFeedback();
        const {entered, exited} = world.updateTriggers({x: p.x, z: p.z, r: p.radius});
        entered.forEach((id) => this.runtime.events.emit('triggerEntered', {id}));
        exited.forEach((id) => this.runtime.events.emit('triggerExited', {id}));
      },
    });
    this.runtime.registerSystem({
      id: 'combat',
      phase: UpdatePhase.Collision,
      activeIn: PLAYING_ONLY,
      fixedUpdate: (dt) => {
        const input = this.currentInput;
        if (input.actions.includes('reload')) this.weapons.reload();
        if (input.actions.includes('swap')) this.weapons.switchNext();
        const fired = this.weapons.update(dt, input.fire);
        if (fired) {
          combat.fire({
            weapon: fired,
            originX: p.x,
            originZ: p.z,
            aimX: Math.sin(p.yaw),
            aimZ: Math.cos(p.yaw),
          });
        }
      },
    });
    this.runtime.registerSystem({
      id: 'enemies',
      phase: UpdatePhase.World,
      activeIn: PLAYING_ONLY,
      fixedUpdate: (dt) => {
        this.enemies.update(dt);
      },
    });
    this.runtime.registerSystem({
      id: 'combat-view',
      phase: UpdatePhase.Camera,
      activeIn: PLAYING_ONLY,
      frameUpdate: (dt) => {
        this.presenter.update(dt, this.camera.camera);
        this.abilityVisuals.update(dt);
        shotVisuals.update(dt);
        this.impacts.update(dt);
        this.updateMusic();
      },
    });
    this.runtime.registerSystem({
      id: 'player-view',
      phase: UpdatePhase.Camera,
      activeIn: PLAYING_ONLY,
      frameUpdate: (dt, alpha) => {
        const x = p.prevX + (p.x - p.prevX) * alpha;
        const z = p.prevZ + (p.z - p.prevZ) * alpha;
        rig.root.position.set(x, 0, z);
        rig.root.rotation.y = p.yaw;
        animator.update(dt, p);
        this.sound.setListener(x, z);
        this.camera.follow(x, z, dt);
      },
    });
  }

  private combatSnapshot(): CombatSnapshot {
    const w = this.weapons;
    const e = this.targetEnemy();
    const locked = this.aimMode === 'auto' ? this.autoAim.target : null;
    const aimTarget = locked
      ? (() => {
          const point = this.camera.projectToScreen(locked.x, 1.6, locked.z, this.projection);
          return {
            id: locked.id,
            name: locked.def.displayName,
            health: locked.health,
            maxHealth: locked.maxHealth,
            alive: locked.alive,
            screenX: point.x,
            screenY: point.y,
          };
        })()
      : null;
    return {
      weapon: {
        name: w.weapon.displayName,
        magazine: w.magazine,
        magazineSize: w.weapon.magazineSize,
        state: w.state,
        progress: w.progress,
      },
      target: e ? {health: e.health, maxHealth: e.maxHealth, alive: e.alive} : null,
      aim: {mode: this.aimMode, phase: this.aimMode === 'auto' ? this.autoAim.phase : 'none', target: aimTarget},
    };
  }

  /** The nearest living enemy, or the first one (shown as down) once all are dead. */
  private targetEnemy(): Enemy | undefined {
    if (this.aimMode === 'auto' && this.autoAim.target) return this.autoAim.target;
    const p = this.player;
    let best: Enemy | undefined;
    let bestD = Infinity;
    for (const e of this.enemies.enemies) {
      if (!e.alive) continue;
      const d = Math.hypot(e.x - p.x, e.z - p.z);
      if (d < bestD) {
        bestD = d;
        best = e;
      }
    }
    return best ?? this.enemies.enemies[0];
  }

  private missionSnapshot(): MissionSnapshot {
    const def = this.mission.def;
    const exitOpen = this.room.state === RoomState.Completed;
    return {
      name: def.name,
      roomIndex: this.mission.state.currentRoomIndex,
      roomCount: def.rooms.length,
      objectives: this.room.objectiveStates.map((o) => ({
        id: o.id,
        description: o.description,
        current: o.currentProgress,
        required: o.requiredProgress,
        completed: o.completed,
      })),
      exitOpen,
      extraction: this.mission.extractionActive,
    };
  }

  get results(): MissionResults {
    return this.mission.results;
  }

  /** XP/currency actually banked into persistent progress; null unless the mission was completed. */
  get payout(): MissionPayout | null {
    return this.tracker.payout;
  }

  abilitySlots(): AbilitySlotSnapshot[] {
    return this.abilities.slots();
  }

  /** Loadout for the HUD: names plus which one is equipped. */
  weaponSlots(): {name: string; active: boolean}[] {
    const w = this.weapons;
    return Array.from({length: w.weaponCount}, (_, i) => ({name: w.nameOf(i), active: i === w.weaponIndex}));
  }

  /** Live settings changes (e.g. from the in-game pause menu). Loadout applies from the next mission. */
  applySettings(settings: GameSettings): void {
    if (settings.aimMode !== this.aimMode) {
      this.aimMode = settings.aimMode;
      this.input.reset();
      this.aiming.setMode(this.aimMode);
      this.activeAimTargetId = null;
      this.lastAimTargetId = null;
      this.lastAimPhase = 'none';
    }
    this.sound.volume = settings.sfxVolume;
  }

  private updateAimFeedback(): void {
    const targetId = this.aimMode === 'auto' ? this.autoAim.target?.id ?? null : null;
    if (targetId !== this.activeAimTargetId) {
      if (targetId && this.lastAimTargetId && targetId !== this.lastAimTargetId) {
        this.runtime.events.emit('aimTargetSwitched', {from: this.lastAimTargetId, to: targetId});
      }
      this.activeAimTargetId = targetId;
      if (targetId) this.lastAimTargetId = targetId;
      this.lastAimPhase = 'none';
    }
    if (targetId && this.autoAim.phase === 'locked' && this.lastAimPhase !== 'locked') {
      this.runtime.events.emit('aimLockAcquired', {targetId});
    }
    this.lastAimPhase = targetId ? this.autoAim.phase : 'none';
  }

  /** Camera shake, weapon animation and music cues driven by gameplay events. */
  private wireFeedback(animator: PlayerAnimator): void {
    const ev = this.runtime.events;
    const shake = GameConfig.effects.shake;
    this.feedbackOffs.push(
      ev.on('weaponFired', () => {
        animator.kick();
        this.camera.shake(shake.fire);
      }),
      ev.on('weaponReloadStarted', (e) => animator.startReload(e.duration)),
      ev.on('weaponReloaded', () => animator.endReload()),
      ev.on('weaponSwitched', () => animator.endReload()),
      ev.on('playerDamaged', () => this.camera.shake(shake.playerHit)),
      ev.on('explosion', () => this.camera.shake(shake.explosion)),
      ev.on('enemyDefeated', (e) => e.boss && this.camera.shake(shake.bossDeath)),
      ev.on('enemyAreaAttack', (e) => e.enemyType === 'boss' && this.camera.shake(shake.bossAttack)),
      ev.on('missionCompleted', () => music.stop()),
      ev.on('playerDied', () => music.stop()),
    );
  }

  /** Combat theme normally; the boss theme while a boss is alive. */
  private updateMusic(): void {
    const boss = this.enemies.enemies.some((e) => e.isBoss && e.alive);
    const track = boss ? 'boss' : 'combat';
    if (music.current !== track) music.play(track);
  }

  /** Browsers need a user gesture before audio can play. */
  unlockAudio(): void {
    this.sound.unlock();
  }

  get snapshot(): GameSnapshot {
    return this.runtime.getSnapshot();
  }

  start(): void {
    if (this.disposed) return;
    this.renderer.setView(this.scene, this.camera.camera);
    this.runtime.start();
    this.renderer.start((dt) => this.runtime.update(dt));
  }

  resize(width: number, height: number): void {
    this.renderer.resize(width, height);
    this.camera.setViewport(width, height);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.offSettings();
    this.tracker.dispose();
    this.abilityVisuals.dispose();
    this.mission.dispose();
    this.presenter.destroy();
    this.sound.dispose();
    this.feedbackOffs.forEach((o) => o());
    this.impacts.dispose();
    music.stop();
    this.renderer.dispose();
    this.geo.dispose();
    this.mats.dispose();
    this.runtime.dispose();
    this.input.reset();
  }
}
