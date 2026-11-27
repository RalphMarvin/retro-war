import {CombatService} from '../combat/CombatService';
import {ShotVisuals} from '../combat/ShotVisuals';
import {PISTOL} from '../combat/WeaponCatalog';
import {WeaponController} from '../combat/WeaponController';
import {UpdatePhase, GameRuntime, type CombatSnapshot, type GameSnapshot} from '../core/GameRuntime';
import {ASSAULT, RIFLEMAN} from '../enemy/EnemyCatalog';
import {EnemyManager} from '../enemy/EnemyManager';
import {EnemyView} from '../enemy/EnemyView';
import {GameState} from '../core/GameState';
import {EMPTY_INPUT, InputStore, type InputState} from '../input/InputState';
import {createMercenary} from '../player/CharacterFactory';
import {AimAssist} from '../player/AimAssist';
import {PlayerAiming} from '../player/PlayerAiming';
import {PlayerAnimator} from '../player/PlayerAnimator';
import {PlayerMovement} from '../player/PlayerMovement';
import {PlayerState} from '../player/PlayerState';
import {CameraController, type CameraMode} from '../render/CameraController';
import {GeometryLibrary} from '../render/GeometryLibrary';
import {MaterialLibrary} from '../render/MaterialLibrary';
import {buildRoom} from '../render/RoomBuilder';
import {ThreeRenderer} from '../render/ThreeRenderer';
import {ThreeScene} from '../render/ThreeScene';
import type {Enemy} from '../enemy/Enemy';
import type {EnemySpawn} from '../enemy/EnemyManager';
import {CollisionWorld} from '../world/CollisionWorld';
import {RoomBounds} from '../world/RoomBounds';
import {createTestRoom} from '../world/RoomLayout';

const PLAYING_ONLY = [GameState.Playing] as const;

const TEST_ROOM_SPAWNS: readonly EnemySpawn[] = [
  {def: RIFLEMAN, x: -9, z: -5},
  {def: RIFLEMAN, x: 9, z: -5},
  {def: ASSAULT, x: -3, z: -6},
  {def: ASSAULT, x: 4, z: -6},
];

export interface SessionOptions {
  cameraMode?: CameraMode;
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
  private readonly weapons: WeaponController;
  private enemies!: EnemyManager;
  private currentInput: InputState = EMPTY_INPUT;
  private disposed = false;

  constructor(canvas: HTMLCanvasElement, options: SessionOptions = {}) {
    const layout = createTestRoom();
    const bounds = new RoomBounds(layout.bounds);
    const world = new CollisionWorld(layout);

    this.renderer = new ThreeRenderer(canvas, {
      onBackground: () => this.runtime.pause(),
    });
    this.runtime = new GameRuntime(
      () => this.player.toSnapshot(),
      () => this.combatSnapshot(),
    );
    this.camera = new CameraController(bounds, options.cameraMode ?? 'follow');

    this.scene.add(buildRoom(layout, this.geo, this.mats));

    const rig = createMercenary(this.geo, this.mats);
    this.scene.add(rig.root);
    const animator = new PlayerAnimator(rig);
    const movement = new PlayerMovement(world, bounds);
    const aiming = new PlayerAiming(
      new AimAssist({
        candidates: () => this.enemies.enemies.map((e) => ({id: e.id, x: e.x, z: e.z, alive: e.alive, healthFraction: e.health / e.maxHealth})),
        hasLineOfSight: (a, b) => world.hasLineOfSight(a, b),
      }),
    );
    const p = this.player;

    // Only the pistol is equipped for now; the rifle and shotgun are defined but not wired.
    this.weapons = new WeaponController([PISTOL], this.runtime.events);
    const combat = new CombatService(world.blockerBoxes, this.runtime.events);
    this.enemies = new EnemyManager(
      {
        getPlayer: () => ({x: p.x, z: p.z, radius: p.radius, alive: p.alive}),
        hasLineOfSight: (a, b) => world.hasLineOfSight(a, b),
        move: (from, dx, dz, r) => world.move(from, dx, dz, r),
        raycast: (o, dx, dz, d) => world.raycast(o, dx, dz, d),
      },
      world.blockerBoxes,
      p,
      this.runtime.events,
      combat,
    );
    this.enemies.spawn(TEST_ROOM_SPAWNS);
    const enemyViews = this.enemies.enemies.map((e) => new EnemyView(e, this.geo, this.mats));
    enemyViews.forEach((v) => this.scene.add(v.root));
    this.runtime.events.on('playerDied', () => this.runtime.setState(GameState.GameOver));
    const shotVisuals = new ShotVisuals(this.scene.scene, this.geo, this.runtime.events);

    rig.root.position.set(p.x, 0, p.z);
    rig.root.rotation.y = p.yaw;
    this.camera.snapTo(p.x, p.z);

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
        movement.update(p, this.currentInput, dt);
        aiming.update(p, this.currentInput, dt);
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
        enemyViews.forEach((v) => v.update(this.camera.camera));
        shotVisuals.update(dt);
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
        this.camera.follow(x, z, dt);
      },
    });
  }

  private combatSnapshot(): CombatSnapshot {
    const w = this.weapons;
    const e = this.targetEnemy();
    return {
      weapon: {
        name: w.weapon.displayName,
        magazine: w.magazine,
        magazineSize: w.weapon.magazineSize,
        state: w.state,
        progress: w.progress,
      },
      target: e ? {health: e.health, maxHealth: e.maxHealth, alive: e.alive} : null,
    };
  }

  /** The nearest living enemy, or the first one (shown as down) once all are dead. */
  private targetEnemy(): Enemy | undefined {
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
    this.renderer.dispose();
    this.geo.dispose();
    this.mats.dispose();
    this.runtime.dispose();
    this.input.reset();
  }
}
