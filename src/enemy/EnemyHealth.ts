/** Health, armor and death bookkeeping. No AI, no rendering. */
export class EnemyHealth {
  health: number;
  /** Seconds since death; 0 while alive. */
  deadFor = 0;
  /** Seconds since the last hit; used for hit feedback. */
  sinceHit = Infinity;

  constructor(
    readonly maxHealth: number,
    readonly armor = 0,
  ) {
    this.health = maxHealth;
  }

  get alive(): boolean {
    return this.health > 0;
  }

  applyDamage(amount: number): void {
    if (!this.alive || amount <= 0) return;
    this.health = Math.max(0, this.health - amount);
    this.sinceHit = 0;
  }

  update(dt: number): void {
    this.sinceHit += dt;
    if (!this.alive) this.deadFor += dt;
  }

  reset(): void {
    this.health = this.maxHealth;
    this.deadFor = 0;
    this.sinceHit = Infinity;
  }
}
