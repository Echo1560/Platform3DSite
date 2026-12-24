/** Adaptive quality levels (pure logic; consumed by Scene, Platforms and Grass). */
export type QualityLevel = 'low' | 'medium' | 'high'

export interface QualitySettings {
  /** [min, max] device pixel ratio passed to the Canvas. */
  dpr: [number, number]
  /** Grass blades per 100 m² of island top. */
  grassDensity: number
  shadows: boolean
  shadowMapSize: number
  clouds: number
}

export const QUALITY: Record<QualityLevel, QualitySettings> = {
  low: { dpr: [0.75, 1], grassDensity: 6, shadows: false, shadowMapSize: 512, clouds: 4 },
  medium: { dpr: [1, 1.25], grassDensity: 18, shadows: true, shadowMapSize: 1024, clouds: 7 },
  high: { dpr: [1, 1.75], grassDensity: 40, shadows: true, shadowMapSize: 2048, clouds: 10 },
}

const ORDER: QualityLevel[] = ['low', 'medium', 'high']

export interface DeviceInfo {
  /** `pointer: coarse` (touch device). */
  coarse: boolean
  cores?: number
  /** `navigator.deviceMemory` in GB, when exposed. */
  memory?: number
}

/** Starting level: touch devices start at low/medium, desktops at medium/high. */
export function initialLevel({ coarse, cores = 4, memory = 4 }: DeviceInfo): QualityLevel {
  const weak = cores <= 4 || memory <= 2
  if (coarse) return weak ? 'low' : 'medium'
  return weak ? 'medium' : 'high'
}

export function lowerLevel(level: QualityLevel): QualityLevel {
  return ORDER[Math.max(0, ORDER.indexOf(level) - 1)]
}

export function raiseLevel(level: QualityLevel): QualityLevel {
  return ORDER[Math.min(ORDER.length - 1, ORDER.indexOf(level) + 1)]
}

/** Level to use after a PerformanceMonitor report: drop on low fps, keep otherwise. */
export function levelForFps(level: QualityLevel, fps: number, minFps = 30): QualityLevel {
  return fps < minFps ? lowerLevel(level) : level
}

export function detectDevice(): DeviceInfo {
  const nav = navigator as Navigator & { deviceMemory?: number }
  return {
    coarse: window.matchMedia('(pointer: coarse)').matches,
    cores: nav.hardwareConcurrency,
    memory: nav.deviceMemory,
  }
}
