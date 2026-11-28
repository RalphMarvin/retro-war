import {type BufferGeometry, type Camera, Group, Mesh, MeshBasicMaterial, PlaneGeometry, RingGeometry} from 'three';
import type {GeometryLibrary} from '../render/GeometryLibrary';
import type {MaterialLibrary} from '../render/MaterialLibrary';
import type {Enemy} from './Enemy';
import {type EnemyModel, createEnemyModel} from './EnemyModelFactory';

const BAR_W = 1;
const BOSS_BAR_W = 2.4;
const BAR_H = 0.12;
const FALL_TIME = 0.35;
const MARKER_Y = 0.05;
const HIT_TIME = 0.14;
const KNOCKBACK = 0.18;

/** Enemy model, health bar and attack telegraph. Reads state from `Enemy`; owns no game logic. */
export class EnemyView {
  readonly root = new Group();
  private readonly model: EnemyModel;
  private readonly bar = new Group();
  private readonly fill: Mesh;
  private readonly marker: Mesh;
  private readonly disc: BufferGeometry;
  private readonly lane: BufferGeometry;
  private readonly fillMat = new MeshBasicMaterial({color: 0x34d399, depthTest: false});
  private readonly backMat = new MeshBasicMaterial({color: 0x111827, depthTest: false});
  private readonly markerMat = new MeshBasicMaterial({color: 0xff2d2d, transparent: true, opacity: 0.55, depthWrite: false});
  private readonly barGeo = new PlaneGeometry(1, 1);
  private readonly barW: number;
  private readonly ring: Mesh | null = null;
  private readonly ringGeo: RingGeometry | null = null;

  constructor(
    private readonly enemy: Enemy,
    geo: GeometryLibrary,
    mats: MaterialLibrary,
  ) {
    this.barW = enemy.isBoss ? BOSS_BAR_W : BAR_W;
    this.model = createEnemyModel(enemy.def, geo, mats);
    this.model.body.rotation.order = 'YXZ';
    this.root.add(this.model.body);

    // Ground marker: a lane toward the locked aim for ranged enemies, a reach disc for melee.
    this.disc = geo.unitCylinder();
    this.lane = geo.unitBox();
    this.marker = new Mesh(enemy.def.style === 'melee' ? this.disc : this.lane, this.markerMat);
    this.marker.visible = false;
    this.root.add(this.marker);

    const wave = enemy.def.boss?.patterns.find((p) => p.kind === 'shockwave');
    if (wave) {
      this.ringGeo = new RingGeometry((wave.innerRadius ?? 0) / wave.radius, 1, 48);
      this.ring = new Mesh(this.ringGeo, this.markerMat);
      this.ring.rotation.x = -Math.PI / 2;
      this.ring.visible = false;
      this.root.add(this.ring);
    }

    const back = new Mesh(this.barGeo, this.backMat);
    back.scale.set(this.barW + 0.06, BAR_H + 0.06, 1);
    this.fill = new Mesh(this.barGeo, this.fillMat);
    this.fill.scale.set(this.barW, BAR_H, 1);
    this.fill.position.z = 0.001;
    back.renderOrder = 10;
    this.fill.renderOrder = 11;
    this.bar.add(back, this.fill);
    this.bar.position.y = this.model.height + 0.25;
    this.root.add(this.bar);

    this.root.position.set(enemy.x, 0, enemy.z);
  }

  update(camera: Camera): void {
    const e = this.enemy;
    const s = e.state;
    this.root.position.set(s.x, 0, s.z);
    this.bar.visible = e.alive;
    this.bar.quaternion.copy(camera.quaternion);
    this.bar.position.y = this.model.height + 0.25;

    const frac = Math.max(0, e.health / e.maxHealth);
    this.fill.scale.x = Math.max(this.barW * frac, 1e-4);
    this.fill.position.x = -(this.barW * (1 - frac)) / 2;
    this.fillMat.color.setHex(frac > 0.5 ? 0x34d399 : frac > 0.25 ? 0xfbbf24 : 0xef4444);

    const {body, weapon, weaponRest, weaponRaised} = this.model;
    const telegraph = e.alive ? s.telegraph : 0;
    body.rotation.y = s.facing;
    weapon.rotation.x = weaponRest + (weaponRaised - weaponRest) * telegraph;
    // Quick lean-in on melee wind-up so the attack reads even without the marker.
    // Brief squash and knockback on every hit, purely visual.
    const hit = e.alive ? Math.max(0, 1 - e.vitals.sinceHit / HIT_TIME) : 0;
    body.scale.setScalar((1 + (e.def.style === 'melee' ? telegraph * 0.12 : 0)) * (1 - 0.08 * hit));
    body.position.x = -Math.sin(s.facing) * KNOCKBACK * hit;
    body.position.z = -Math.cos(s.facing) * KNOCKBACK * hit;

    this.updateMarker(telegraph);
    this.updateCore();

    // Topple backwards on death.
    const fall = e.alive ? 0 : Math.min(e.vitals.deadFor / FALL_TIME, 1);
    body.rotation.x = -fall * (Math.PI / 2);
    body.position.y = fall * 0.25;
  }

  private updateMarker(telegraph: number): void {
    const s = this.enemy.state;
    const plan = s.plan;
    const m = this.marker;
    const showRing = telegraph > 0 && plan.kind === 'shockwave' && this.ring !== null;
    if (this.ring) {
      this.ring.visible = showRing;
      if (showRing) {
        this.ring.scale.set(plan.radius, plan.radius, 1);
        this.ring.position.set(0, MARKER_Y, 0);
      }
    }
    m.visible = telegraph > 0 && plan.kind !== 'shockwave';
    if (telegraph <= 0) return;
    // Major attacks flash faster and brighter so they read as "get out of the way".
    const pulse = plan.major ? 0.15 * Math.sin(s.stateTime * 18) : 0;
    this.markerMat.opacity = 0.25 + 0.45 * telegraph + pulse;
    if (!m.visible) return;
    m.rotation.y = 0;
    if (plan.kind === 'melee') {
      const r = plan.radius * 2 * telegraph;
      m.geometry = this.disc;
      m.scale.set(r, 0.02, r);
      m.position.set(0, MARKER_Y, 0);
    } else if (plan.kind === 'slam') {
      m.geometry = this.disc;
      m.scale.set(plan.radius * 2, 0.02, plan.radius * 2);
      m.position.set(s.targetX - s.x, MARKER_Y, s.targetZ - s.z);
    } else {
      const len = Math.min(plan.radius, s.def.attackRange);
      m.geometry = this.lane;
      m.scale.set(0.06 + 0.1 * telegraph, 0.02, len);
      m.position.set(s.aimX * (len / 2), 1.1, s.aimZ * (len / 2));
      m.rotation.y = Math.atan2(s.aimX, s.aimZ);
    }
  }

  /** Pulses the weak point while the boss is vulnerable; dim and small otherwise. */
  private updateCore(): void {
    const core = this.model.core;
    if (!core) return;
    const s = this.enemy.state;
    const open = this.enemy.alive && s.vulnerable;
    (core.material as MeshBasicMaterial).color.setHex(open ? (Math.sin(s.stateTime * 14) > 0 ? 0xfef08a : 0xf97316) : 0x7c3aed);
    core.scale.setScalar(open ? 0.7 + 0.1 * Math.sin(s.stateTime * 14) : 0.45);
  }

  dispose(): void {
    this.barGeo.dispose();
    this.fillMat.dispose();
    this.backMat.dispose();
    this.markerMat.dispose();
    this.ringGeo?.dispose();
    (this.model.core?.material as MeshBasicMaterial | undefined)?.dispose();
  }
}
