import { describe, expect, it } from 'vitest'
import { sections } from './sections'

describe('sections data', () => {
  it('has at least one section', () => {
    expect(sections.length).toBeGreaterThan(0)
  })

  it('has unique ids', () => {
    const ids = sections.map((s) => s.id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('gives every section a label, title and body', () => {
    for (const s of sections) {
      expect(s.label).toBeTruthy()
      expect(s.title).toBeTruthy()
      expect(s.body.length).toBeGreaterThan(0)
    }
  })

  it('fills in default size and position', () => {
    for (const s of sections) {
      expect(s.size).toHaveLength(2)
      expect(s.position).toHaveLength(3)
    }
  })

  it('lays out auto-positioned platforms progressively along -z and upwards', () => {
    for (let i = 1; i < sections.length; i++) {
      expect(sections[i].position[2]).toBeLessThan(sections[i - 1].position[2])
      expect(sections[i].position[1]).toBeGreaterThan(sections[i - 1].position[1])
    }
  })
})
