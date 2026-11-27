import {type Camera, Group, Mesh, MeshBasicMaterial, PlaneGeometry} from 'three';
import type {GeometryLibrary} from '../render/GeometryLibrary';
import type {MaterialLibrary} from '../render/MaterialLibrary';
import type {Enemy} from './Enemy';
import {type EnemyModel, createEnemyModel} from './EnemyModelFactory';

const BAR_W = 1;
const BAR_H = 0.12;
const FALL_TIME = 0.35;
const MARKER_Y = 0.05;

/** Enemy model, health bar and attack telegraph. Reads state from `Enemy`; owns no game logic. */
export class EnemyView {
  readonly root = new Group();
  private readonly model: EnemyModel;
  private readonly bar = new Group();
  private readonly fill: Mesh;
  private readonly marker: Mesh;
  private readonly fillMat = new MeshBasicMaterial({color: 0x34d399, depthTest: false});
  private readonly backMat = new MeshBasicMaterial({color: 0x111827, depthTest: false});
  private readonly markerMat = new MeshBasicMaterial({color: 0xff2d2d, transparent: true, opacity: 0.55, depthWrite: false});
  private readonly barGeo = new PlaneGeometry(1, 1);

  constructor(
    private readonly enemy: Enemy,
    geo: GeometryLibrary,
    mats: MaterialLibrary,
  ) {
    this.model = createEnemyModel(enemy.def, geo, mats);
    this.model.body.rotation.order = 'YXZ';
    this.root.add(this.model.body);

    // Ground marker: a lane toward the locked aim for ranged enemies, a reach disc for melee.
    this.marker = new Mesh(enemy.def.style === 'melee' ? geo.unitCylinder() : geo.unitBox(), this.markerMat);
    this.marker.visible = false;
    this.root.add(this.marker);

    const back = new Mesh(this.barGeo, this.backMat);
    back.scale.set(BAR_W + 0.06, BAR_H + 0.06, 1);
    this.fill = new Mesh(this.barGeo, this.fillMat);
    this.fill.scale.set(BAR_W, BAR_H, 1);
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
    this.fill.scale.x = Math.max(BAR_W * frac, 1e-4);
    this.fill.position.x = -(BAR_W * (1 - frac)) / 2;
    this.fillMat.color.setHex(frac > 0.5 ? 0x34d399 : frac > 0.25 ? 0xfbbf24 : 0xef4444);

    const {body, weapon, weaponRest, weaponRaised} = this.model;
    const telegraph = e.alive ? s.telegraph : 0;
    body.rotation.y = s.facing;
    weapon.rotation.x = weaponRest + (weaponRaised - weaponRest) * telegraph;
    // Quick lean-in on melee wind-up so the attack reads even without the marker.
    body.scale.setScalar(1 + (e.def.style === 'melee' ? telegraph * 0.12 : 0));

    this.updateMarker(telegraph);

    // Topple backwards on death.
    const fall = e.alive ? 0 : Math.min(e.vitals.deadFor / FALL_TIME, 1);
    body.rotation.x = -fall * (Math.PI / 2);
    body.position.y = fall * 0.25;
  }

  private updateMarker(telegraph: number): void {
    const s = this.enemy.state;
    const m = this.marker;
    m.visible = telegraph > 0;
    if (!m.visible) return;
    this.markerMat.opacity = 0.25 + 0.45 * telegraph;
    if (s.def.style === 'melee') {
      const r = s.def.attackRange * 2 * telegraph;
      m.scale.set(r, 0.02, r);
      m.position.set(0, MARKER_Y, 0);
      m.rotation.y = 0;
    } else {
      const len = s.def.attackRange;
      m.scale.set(0.06 + 0.1 * telegraph, 0.02, len);
      m.position.set(s.aimX * (len / 2), 1.1, s.aimZ * (len / 2));
      m.rotation.y = Math.atan2(s.aimX, s.aimZ);
    }
  }

  dispose(): void {
    this.barGeo.dispose();
    this.fillMat.dispose();
    this.backMat.dispose();
    this.markerMat.dispose();
  }
}
