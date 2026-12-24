import { describe, expect, it } from 'vitest'
import { initialLevel, levelForFps, lowerLevel, raiseLevel } from './quality'

describe('quality', () => {
  it('starts touch devices at low/medium', () => {
    expect(initialLevel({ coarse: true, cores: 8, memory: 8 })).toBe('medium')
    expect(initialLevel({ coarse: true, cores: 4 })).toBe('low')
  })
  it('starts desktops at medium/high', () => {
    expect(initialLevel({ coarse: false, cores: 12, memory: 8 })).toBe('high')
    expect(initialLevel({ coarse: false, cores: 2 })).toBe('medium')
  })
  it('lowers and raises within bounds', () => {
    expect(lowerLevel('high')).toBe('medium')
    expect(lowerLevel('low')).toBe('low')
    expect(raiseLevel('medium')).toBe('high')
    expect(raiseLevel('high')).toBe('high')
  })
  it('drops a level only when fps is below target', () => {
    expect(levelForFps('high', 20)).toBe('medium')
    expect(levelForFps('medium', 58)).toBe('medium')
    expect(levelForFps('low', 10)).toBe('low')
  })
})
