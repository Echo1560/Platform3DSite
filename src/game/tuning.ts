/** Gameplay tuning constants (metres, seconds). */
export const WALK_SPEED = 4.2
export const RUN_SPEED = 8
export const GROUND_ACCEL = 48
export const GROUND_BRAKE = 60
/** Air control is weak so jumps keep their momentum (inertia). */
export const AIR_ACCEL = 14
export const AIR_BRAKE = 3

export const JUMP_SPEED = 10
/** Fraction of upward speed kept when jump is released early (variable height). */
export const JUMP_CUT = 0.45
export const COYOTE_TIME = 0.12
export const JUMP_BUFFER = 0.12

export const GLIDE_FALL_SPEED = 2.4
export const GLIDE_SPEED = 6.5
export const GLIDE_ACCEL = 10

/** Land animation plays this long after touching down. */
export const LAND_TIME = 0.28
export const ANIM_FADE = 0.2

/** Optional stamina (drains while running/gliding). Disabled by default. */
export const STAMINA_ENABLED = false
export const STAMINA_RUN_DRAIN = 0.18
export const STAMINA_GLIDE_DRAIN = 0.22
export const STAMINA_REGEN = 0.45

/** Orbit camera. */
export const CAM_DIST = 14
export const CAM_DIST_MIN = 7
export const CAM_DIST_MAX = 22
export const CAM_PITCH = 0.5
export const CAM_PITCH_MIN = 0.12
export const CAM_PITCH_MAX = 1.2
export const CAM_RECENTER_DELAY = 2
export const CAM_RECENTER_RATE = 1.6
