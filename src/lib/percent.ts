/** Percent change from `before` to `now`, one decimal (null when there is nothing to compare with). */
export function percentChange(now: bigint, before: bigint): number | null {
  if (before === 0n) return null
  const diff = now - before
  const abs = diff < 0n ? -diff : diff
  const base = before < 0n ? -before : before
  const value = Number((abs * 1000n) / base) / 10
  return diff < 0n ? -value : value
}
