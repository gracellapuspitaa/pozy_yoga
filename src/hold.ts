export const MAX_FRAME_GAP = 500

export type Hold = { remaining: number; previous: number | null }

export function advanceHold(hold: Hold, matched: boolean, timestamp: number): Hold {
  if (!matched) return { ...hold, previous: null }
  if (hold.previous === null) return { ...hold, previous: timestamp }
  const elapsed = timestamp - hold.previous
  if (elapsed <= 0 || elapsed > MAX_FRAME_GAP) return { ...hold, previous: timestamp }
  return { remaining: Math.max(0, hold.remaining - elapsed), previous: timestamp }
}
