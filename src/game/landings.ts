const pending: [number, number, number][] = []

export function emitLanding(x: number, y: number, z: number) {
  if (pending.length < 8) pending.push([x, y, z])
}

export function drainLandings() {
  return pending.splice(0)
}
