import initSwe3 from 'swe3wasm'
import { type Consulta, exactaDesde, type Fila, filaAMs, filasDeAstro, Muestras } from './core/busqueda'
import { limitarMs, msAJd } from './core/motor'

export type Peticion =
  | { tipo: 'filas'; id: number; consulta: Consulta; desde: number; hasta: number }
  | { tipo: 'exacta'; id: number; consulta: Consulta; desde: number; dir: 1 | -1 }
  | { tipo: 'cancelar'; id: number }
export type Respuesta =
  | { id: number; filas: Fila[] }
  | { id: number; exacta: { clave: string; ms: number } | null }
  | { id: number; error: string }

const motor = initSwe3().then((swe) => ({ swe, muestras: new Muestras(swe) }))
const vivas = new Set<number>()

/** Cede el turno para que lleguen las cancelaciones. */
const ceder = () => new Promise<void>((r) => {
  const c = new MessageChannel()
  c.port1.onmessage = () => {
    c.port1.close()
    r()
  }
  c.port2.postMessage(0)
})

async function atender(p: Exclude<Peticion, { tipo: 'cancelar' }>): Promise<Respuesta | null> {
  const { swe, muestras } = await motor
  if (p.tipo === 'filas') {
    const jd0 = msAJd(swe, limitarMs(p.desde))
    const jd1 = msAJd(swe, limitarMs(p.hasta))
    const filas: Fila[] = []
    for (const astro of p.consulta.astros) {
      await ceder()
      if (!vivas.has(p.id)) return null
      filas.push(...filasDeAstro(swe, muestras, p.consulta, astro, jd0, jd1))
    }
    return { id: p.id, filas: filas.map((f) => filaAMs(swe, f)) }
  }
  const pasos = exactaDesde(swe, muestras, p.consulta, p.desde, p.dir)
  for (;;) {
    const r = pasos.next()
    if (r.done) return { id: p.id, exacta: r.value }
    await ceder()
    if (!vivas.has(p.id)) return null
  }
}

addEventListener('message', (ev: MessageEvent<Peticion>) => {
  const p = ev.data
  if (p.tipo === 'cancelar') {
    vivas.delete(p.id)
    return
  }
  vivas.add(p.id)
  atender(p)
    .catch((e: unknown): Respuesta => ({ id: p.id, error: e instanceof Error ? e.message : String(e) }))
    .then((r) => {
      if (r && vivas.has(p.id)) postMessage(r)
      vivas.delete(p.id)
    })
})
