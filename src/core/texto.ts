import type { Aspecto, Posiciones } from './aspectos'
import { type Astro, ASTROS, EJES, NOMBRE, NOMBRE_ASPECTO, type Punto, PUNTOS } from './catalogo'
import { textoLongitud, textoOrbe } from './formato'
import { casaDe, type Carta } from './motor'

const TITULO = { tn: 'Tránsito → natal', tt: 'Tránsito ↔ tránsito', nn: 'Natal ↔ natal' }

/** Resumen en texto plano para pegar en un chat. */
export function textoTransitos(d: {
  nombre: string
  nacimiento: string
  fecha: string
  lugar: string
  carta: Carta
  natal: Posiciones
  transito: Posiciones<Astro>
  aspectos: Aspecto[]
}): string {
  const linea = (p: Punto, x: { lon: number; vel: number }, eje: boolean) =>
    `- ${NOMBRE[p]}: ${textoLongitud(x.lon)}${!eje && x.vel < 0 ? ' ℞' : ''}${eje ? '' : `, casa ${casaDe(d.carta.casas.cuspides, x.lon)}`}`
  const res = [
    `Tránsitos de ${d.nombre}`, `Fecha: ${d.fecha} (${d.lugar})`, `Nacimiento: ${d.nacimiento}`, '',
    'Posiciones natales',
    ...PUNTOS.filter((p) => d.natal[p]).map((p) => linea(p, d.natal[p]!, (EJES as readonly Punto[]).includes(p))),
    '', 'Posiciones en tránsito (casas natales)',
    ...ASTROS.filter((p) => d.transito[p]).map((p) => linea(p, d.transito[p]!, false)),
  ]
  for (const capa of ['tn', 'tt', 'nn'] as const) {
    const lista = d.aspectos.filter((a) => a.capa === capa)
    if (!lista.length) continue
    res.push('', `Aspectos ${TITULO[capa]}`)
    for (const a of lista) {
      res.push(`- ${NOMBRE[a.a]} ${NOMBRE_ASPECTO[a.tipo]} ${NOMBRE[a.b]}: orbe ${textoOrbe(a.orbe)}${a.estado ? `, ${a.estado}` : ''}`)
    }
  }
  if (!d.aspectos.length) res.push('', 'Sin aspectos activos.')
  return res.join('\n')
}
