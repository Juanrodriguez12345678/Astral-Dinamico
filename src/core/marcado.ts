/** Lo que el agente puede escribir: párrafos, listas, negrita y enlaces a fechas. Lo demás queda como texto. */
export type Trozo =
  | { t: 'texto'; v: string }
  | { t: 'fuerte'; v: Trozo[] }
  | { t: 'fecha'; v: string; fecha: string; clave: string | null }
export type Bloque = { t: 'parrafo'; v: Trozo[] } | { t: 'lista'; v: Trozo[][] }

const PATRON = /\*\*(.+?)\*\*|\[([^\]]+)\]\(ir:(\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2})?)(?:\|([a-zA-Z:]+))?\)/g

function trozos(s: string): Trozo[] {
  const res: Trozo[] = []
  let i = 0
  for (const m of s.matchAll(PATRON)) {
    if (m.index > i) res.push({ t: 'texto', v: s.slice(i, m.index) })
    if (m[1] !== undefined) res.push({ t: 'fuerte', v: trozos(m[1]) })
    else res.push({ t: 'fecha', v: m[2]!.replaceAll('**', ''), fecha: m[3]!, clave: m[4] ?? null })
    i = m.index + m[0].length
  }
  if (i < s.length) res.push({ t: 'texto', v: s.slice(i) })
  return res
}

export function leerMarcado(texto: string): Bloque[] {
  // Mientras llega el texto, un enlace a medias no se muestra.
  const s = texto.replace(/\[[^\]\n]*(?:\](?:\([^)\n]*)?)?$/, '')
  const res: Bloque[] = []
  let abierto: Bloque | null = null
  for (const cruda of s.split('\n')) {
    const l = cruda.trim()
    if (!l) {
      abierto = null
      continue
    }
    const punto = /^(?:[-*•]|\d+\.)\s+(.+)$/.exec(l)
    if (punto) {
      if (abierto?.t !== 'lista') res.push(abierto = { t: 'lista', v: [] })
      abierto.v.push(trozos(punto[1]!))
    } else {
      const v = trozos(l.replace(/^#{1,6}\s+/, ''))
      if (abierto?.t === 'parrafo') abierto.v.push({ t: 'texto', v: ' ' }, ...v)
      else res.push(abierto = { t: 'parrafo', v })
    }
  }
  return res
}
