import type { LugarNombrado } from './perfil'

export interface Ciudad extends LugarNombrado {
  region: string
  pais: string
  busqueda: string[]
}

export const sinTildes = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

/** El archivo viene ordenado por población, de mayor a menor. */
export function leerCiudades(tsv: string, nombrePais: (iso: string) => string): Ciudad[] {
  const paises = new Map<string, string>()
  return tsv.split('\n').map((l) => {
    const [nombre = '', region = '', iso = '', lat, lon, zona = '', , otros = ''] = l.split('\t')
    if (!paises.has(iso)) paises.set(iso, nombrePais(iso))
    const nombres = otros ? [nombre, ...otros.split('|')] : [nombre]
    return { nombre, region, pais: paises.get(iso)!, lat: Number(lat), lon: Number(lon), zona, busqueda: nombres.map(sinTildes) }
  })
}

/** «cali», «cali valle» o «cartagena, españa»: el nombre primero y luego región o país. */
export function buscarCiudades(ciudades: Ciudad[], consulta: string, max = 8): Ciudad[] {
  const q = sinTildes(consulta).replace(/,/g, ' ').replace(/\s+/g, ' ').trim()
  if (q.length < 2) return []
  const exactas: Ciudad[] = []
  const prefijo: Ciudad[] = []
  for (const c of ciudades) {
    let nivel = 0
    for (const n of c.busqueda) {
      if (n === q) nivel = 2
      else if (nivel < 1 && n.startsWith(q)) nivel = 1
      else if (nivel < 2 && q.startsWith(`${n} `)) {
        const resto = q.slice(n.length + 1).split(' ')
        const contexto = sinTildes(`${c.region} ${c.pais}`)
        if (resto.every((r) => contexto.includes(r))) nivel = 2
      }
      if (nivel === 2) break
    }
    if (nivel === 2) exactas.push(c)
    else if (nivel === 1 && prefijo.length < max) prefijo.push(c)
    if (exactas.length >= max) break
  }
  return [...exactas, ...prefijo].slice(0, max)
}

/** Para sugerir la zona horaria de unas coordenadas escritas a mano. */
export function ciudadCercana(ciudades: Ciudad[], lat: number, lon: number): Ciudad | null {
  let mejor: Ciudad | null = null
  let dist = Infinity
  const k = Math.cos((lat * Math.PI) / 180)
  for (const c of ciudades) {
    const dx = (((c.lon - lon + 540) % 360) - 180) * k
    const d = dx * dx + (c.lat - lat) ** 2
    if (d < dist) [mejor, dist] = [c, d]
  }
  return mejor
}
