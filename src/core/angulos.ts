/** Lleva un ángulo a [0°, 360°). */
export function norm360(x: number): number {
  const r = x % 360
  const y = r < 0 ? r + 360 : r
  return y >= 360 ? 0 : y
}

/** Lleva una diferencia angular a [−180°, 180°). */
export function norm180(x: number): number {
  return norm360(x + 180) - 180
}
