import type {CharacterRig} from './CharacterFactory';

export interface AnimInput {
  speed01: number;
  aiming: boolean;
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Procedural idle / run-bob / aim pose, driven purely by player state. */
export class PlayerAnimator {
  private time = 0;
  private runPhase = 0;
  private aimBlend = 0;
  private runBlend = 0;
  /** 0..1 weapon kick, decays quickly. */
  private recoil = 0;
  private reloadTime = 0;
  private reloadLeft = 0;

  constructor(private readonly rig: CharacterRig) {}

  /** A shot just went off: kick the weapon arms up briefly. */
  kick(): void {
    this.recoil = 1;
  }

  /** Dips the weapon arms for `duration` seconds, matching the timed reload state. */
  startReload(duration: number): void {
    this.reloadTime = duration;
    this.reloadLeft = duration;
  }

  endReload(): void {
    this.reloadLeft = 0;
  }

  update(dt: number, s: AnimInput): void {
    this.time += dt;
    this.recoil = Math.max(0, this.recoil - dt * 9);
    this.reloadLeft = Math.max(0, this.reloadLeft - dt);
    const reload = this.reloadLeft > 0 && this.reloadTime > 0 ? Math.sin((1 - this.reloadLeft / this.reloadTime) * Math.PI) : 0;
    this.runBlend = lerp(this.runBlend, s.speed01, 1 - Math.exp(-12 * dt));
    this.aimBlend = lerp(this.aimBlend, s.aiming ? 1 : 0, 1 - Math.exp(-14 * dt));
    this.runPhase += dt * (7 + 5 * this.runBlend) * (this.runBlend > 0.02 ? 1 : 0);

    const swing = Math.sin(this.runPhase) * this.runBlend;
    const idle = Math.sin(this.time * 2) * (1 - this.runBlend);
    const {body, torso, leftArm, rightArm, leftLeg, rightLeg} = this.rig;

    body.position.y = Math.abs(Math.sin(this.runPhase)) * 0.09 * this.runBlend;
    torso.scale.y = 0.65 * (1 + 0.025 * idle);
    body.rotation.x = 0.12 * this.runBlend;

    leftLeg.rotation.x = swing * 0.9;
    rightLeg.rotation.x = -swing * 0.9;

    const carryLeft = -swing * 0.7 + idle * 0.04;
    const carryRight = swing * 0.7 - idle * 0.04;
    const raised = -Math.PI / 2 + 0.1;
    const pose = this.recoil * 0.3 + reload * 0.9;
    leftArm.rotation.x = lerp(carryLeft, raised, this.aimBlend) + pose;
    rightArm.rotation.x = lerp(carryRight, raised, this.aimBlend) + pose;
    leftArm.rotation.z = lerp(0, 0.35, this.aimBlend);
    rightArm.rotation.z = lerp(0, -0.05, this.aimBlend);
  }
}
