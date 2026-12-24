import type { Consulta, Fila } from './core/busqueda'
import type { Peticion, Respuesta } from './trabajador'
import Trabajador from './trabajador?worker'

const trabajador = new Trabajador()
let ultimo = 0
const espera = new Map<number, { listo: (r: Respuesta) => void; falla: (e: Error) => void }>()

trabajador.addEventListener('message', (ev: MessageEvent<Respuesta>) => {
  const r = ev.data
  const e = espera.get(r.id)
  espera.delete(r.id)
  if ('error' in r) e?.falla(new Error(r.error))
  else e?.listo(r)
})
trabajador.addEventListener('error', () => {
  for (const e of espera.values()) e.falla(new Error('No se pudo iniciar el cálculo en segundo plano.'))
  espera.clear()
})

/** Al abortar, el trabajador abandona la búsqueda y la promesa queda sin resolver. */
function pedir(p: Peticion, senal: AbortSignal): Promise<Respuesta> {
  return new Promise((listo, falla) => {
    espera.set(p.id, { listo, falla })
    senal.addEventListener('abort', () => {
      if (espera.delete(p.id)) trabajador.postMessage({ tipo: 'cancelar', id: p.id } satisfies Peticion)
    })
    trabajador.postMessage(p)
  })
}

export async function buscarFilas(consulta: Consulta, desde: number, hasta: number, senal: AbortSignal): Promise<Fila[]> {
  const r = await pedir({ tipo: 'filas', id: ++ultimo, consulta, desde, hasta }, senal)
  return 'filas' in r ? r.filas : []
}

export async function buscarExacta(consulta: Consulta, desde: number, dir: 1 | -1, senal: AbortSignal) {
  const r = await pedir({ tipo: 'exacta', id: ++ultimo, consulta, desde, dir }, senal)
  return 'exacta' in r ? r.exacta : null
}
