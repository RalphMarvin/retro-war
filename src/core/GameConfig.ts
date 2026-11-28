// Placeholder values until the spec numbers are confirmed.
export const GameConfig = {
  loop: {
    fixedStep: 1 / 60,
    maxFrameDelta: 0.05,
    maxStepsPerFrame: 5,
  },
  player: {
    // Starting attributes; upgrades build on these.
    maxHealth: 100,
    armor: 0,
    damageMultiplier: 1,
    reloadMultiplier: 1,
    magazineMultiplier: 1,
    /** 0..1 spread reduction. */
    accuracy: 0,
    critChance: 0.05,
    moveSpeed: 4.5,
    radius: 0.4,
    turnRate: 14,
    spawn: {x: 0, z: 3},
  },
  input: {
    moveDeadzone: 0.12,
    moveSensitivity: 1,
    aimDeadzone: 0.2,
    aimSensitivity: 1,
    stickRadiusPx: 56,
  },
  room: {
    width: 24,
    depth: 16,
    wallHeight: 2.6,
    wallThickness: 0.6,
  },
  camera: {
    pitchDeg: 55,
    followViewHeight: 9,
    followSmoothing: 8,
    fitMargin: 1.04,
    /** Upper bound on accumulated shake (world units) and how fast it fades per second. */
    shakeMax: 0.35,
    shakeDecay: 1.6,
  },
  // Placeholder feedback tuning. Colours are cartoon pops, not gore; swap them to restyle impacts.
  effects: {
    impactPoolSize: 24,
    impactTime: 0.2,
    wallImpactColor: 0xe5e7eb,
    actorImpactColor: 0xffd24a,
    deathBurstColor: 0xff7a59,
    deathBurstScale: 1.6,
    shake: {fire: 0.012, playerHit: 0.12, explosion: 0.28, bossAttack: 0.18, bossDeath: 0.35},
  },
  // Placeholder combat tuning until spec numbers are confirmed.
  combat: {
    muzzleHeight: 1.15,
    muzzleOffset: 0.85,
    muzzleFlashTime: 0.05,
    tracerTime: 0.07,
    tracerPoolSize: 24,
  },
  enemy: {
    /** Perception rate for enemy AI; movement and timers still run every fixed step. */
    aiTickHz: 10,
  },
  // Placeholder aim-assist tuning. Strength 0 disables it entirely.
  aimAssist: {
    strength: 0.6,
    range: 14,
    coneDeg: 18,
    stickyConeDeg: 28,
    switchMargin: 0.2,
    /** Extra preference (0..1) for low-health targets; 0 ignores health. */
    healthPriority: 0.1,
    /** Stick turning faster than this (rad/s) counts as a deliberate override. */
    overrideRate: 6,
    overrideRecovery: 0.25,
  },
} as const;

export type GameConfigType = typeof GameConfig;
