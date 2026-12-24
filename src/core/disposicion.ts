import { norm360 } from './angulos'

/**
 * Separa etiquetas amontonadas en un círculo: conserva el orden, garantiza `hueco` grados entre vecinas y
 * desplaza lo mínimo (regresión isotónica). Devuelve el desplazamiento de cada una respecto a su grado real.
 */
export function separar<K extends string>(items: { id: K; lon: number }[], hueco: number): Record<K, number> {
  const res = {} as Record<K, number>
  const n = items.length
  if (n === 0) return res
  const orden = [...items].sort((a, b) => a.lon - b.lon)
  // El círculo se abre por el mayor espacio libre.
  let corte = 0
  let mayor = -1
  for (let i = 0; i < n; i++) {
    const g = n === 1 ? 360 : norm360(orden[i]!.lon - orden[(i + n - 1) % n]!.lon)
    if (g > mayor) [mayor, corte] = [g, i]
  }
  const origen = orden[corte]!.lon
  const bloques: { suma: number; n: number }[] = []
  const reales: number[] = []
  for (let i = 0; i < n; i++) {
    const x = norm360(orden[(corte + i) % n]!.lon - origen)
    reales.push(x)
    bloques.push({ suma: x - i * hueco, n: 1 })
    while (bloques.length > 1) {
      const b = bloques.at(-1)!
      const a = bloques.at(-2)!
      if (a.suma / a.n <= b.suma / b.n) break
      bloques.pop()
      a.suma += b.suma
      a.n += b.n
    }
  }
  let i = 0
  for (const b of bloques) {
    for (let k = 0; k < b.n; k++, i++) res[orden[(corte + i) % n]!.id] = b.suma / b.n + i * hueco - reales[i]!
  }
  return res
}
