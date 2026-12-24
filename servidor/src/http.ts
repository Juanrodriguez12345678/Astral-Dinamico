import { createHash, randomUUID, timingSafeEqual } from 'node:crypto'
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import { type Agente, ErrorAgente, type Evento } from './agente'
import { esquemaPeticion } from './esquema'

const MAX_CUERPO = 64 * 1024
const CADUCA = 6 * 3_600_000
const FALLOS = { max: 8, ventana: 15 * 60_000 }
const LIMITE_HORA = 60

interface Sesion {
  conversacion: string | null
  natal: string | null
  uso: number
  corte: AbortController | null
}
export type Respuesta = Evento | { t: 'sesion'; id: string } | { t: 'fin' } | { t: 'error'; v: string }

const hash = (s: string) => createHash('sha256').update(s).digest()

async function leerCuerpo(req: IncomingMessage): Promise<unknown> {
  const trozos: Buffer[] = []
  let n = 0
  for await (const t of req as AsyncIterable<Buffer>) {
    n += t.length
    if (n > MAX_CUERPO) throw new RangeError('grande')
    trozos.push(t)
  }
  return JSON.parse(Buffer.concat(trozos).toString('utf8'))
}

/** Sin clave no hay servicio: el sitio es público y esto gasta la suscripción de su dueño. */
export function crearServidor(o: { agente: Agente | null; clave: string; esperaMs?: number }): Server {
  const abierto = o.agente !== null && o.clave.length >= 12
  const esperada = hash(o.clave)
  const sesiones = new Map<string, Sesion>()
  const fallos = new Map<string, { n: number; desde: number }>()
  let recientes: number[] = []

  const borrar = (id: string) => {
    const s = sesiones.get(id)
    if (!s) return
    sesiones.delete(id)
    s.corte?.abort()
    if (s.conversacion) void o.agente?.olvidar(s.conversacion)
  }
  const barrido = setInterval(() => {
    const ahora = Date.now()
    for (const [id, s] of sesiones) if (!s.corte && ahora - s.uso > CADUCA) borrar(id)
    for (const [ip, f] of fallos) if (ahora - f.desde > FALLOS.ventana) fallos.delete(ip)
  }, 10 * 60_000)
  barrido.unref()

  const json = (res: ServerResponse, codigo: number, error?: string) => {
    res.writeHead(codigo, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
    res.end(error ? JSON.stringify({ error }) : '{}')
  }

  async function chat(req: IncomingMessage, res: ServerResponse) {
    let cuerpo: unknown
    try {
      cuerpo = await leerCuerpo(req)
    } catch (e) {
      return json(res, e instanceof RangeError ? 413 : 400, 'La petición no es válida.')
    }
    const p = esquemaPeticion.safeParse(cuerpo)
    if (!p.success) return json(res, 400, 'La petición no es válida.')
    const { mensaje, vista } = p.data
    const id = p.data.sesion ?? randomUUID()
    if (p.data.sesion && !sesiones.has(id)) return json(res, 410, 'Esta conversación ya se borró. Empieza una nueva.')
    const s: Sesion = sesiones.get(id) ?? { conversacion: null, natal: null, uso: 0, corte: null }
    if (s.corte) return json(res, 409, 'Todavía estoy respondiendo el mensaje anterior.')
    const ahora = Date.now()
    recientes = recientes.filter((x) => ahora - x < 3_600_000)
    if (recientes.length >= LIMITE_HORA) return json(res, 429, 'Demasiados mensajes en la última hora. Prueba más tarde.')
    recientes.push(ahora)

    const corte = new AbortController()
    s.corte = corte
    s.uso = ahora
    sesiones.set(id, s)
    res.writeHead(200, { 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no' })
    const enviar = (r: Respuesta) => { if (!res.writableEnded && !res.destroyed) res.write(`${JSON.stringify(r)}\n`) }
    let vencido = false
    const limite = setTimeout(() => {
      vencido = true
      corte.abort()
    }, o.esperaMs ?? 180_000)
    res.on('close', () => {
      if (res.writableEnded) return
      corte.abort()
      // La persona detuvo la respuesta: puede escribir de nuevo sin esperar a que el agente termine de cerrar.
      if (s.corte === corte) s.corte = null
    })
    enviar({ t: 'sesion', id })
    try {
      const r = await o.agente!.responder({ previa: s.conversacion, natalPrevio: s.natal, mensaje, vista, corte, emitir: enviar })
      s.conversacion = r.conversacion
      s.natal = r.natal
      if (!sesiones.has(id)) void o.agente!.olvidar(r.conversacion)
      enviar({ t: 'fin' })
    } catch (e) {
      if (!corte.signal.aborted && !(e instanceof ErrorAgente)) console.error('Falló un turno:', e)
      enviar({ t: 'error', v: e instanceof ErrorAgente ? e.message : vencido ? 'La respuesta tardó demasiado.' : 'No se pudo completar la respuesta.' })
    } finally {
      clearTimeout(limite)
      if (s.corte === corte) s.corte = null
      s.uso = Date.now()
      res.end()
    }
  }

  const servidor = createServer((req, res) => {
    const ruta = (req.url ?? '').split('?')[0]!
    if (req.method === 'GET' && ruta === '/api/salud') return json(res, 200)
    if (!abierto) return json(res, 503, 'El chat no está configurado en el servidor.')
    // Detrás del tunnel, la dirección real llega en esta cabecera.
    const ip = String(req.headers['cf-connecting-ip'] ?? req.socket.remoteAddress)
    const f = fallos.get(ip)
    const bloqueada = f && f.n >= FALLOS.max && Date.now() - f.desde < FALLOS.ventana
    if (bloqueada) return json(res, 429, 'Demasiados intentos. Espera unos minutos.')
    const dada = /^Bearer (.+)$/.exec(req.headers.authorization ?? '')?.[1]
    if (!dada || !timingSafeEqual(hash(decodeURIComponentSeguro(dada)), esperada)) {
      if (dada) fallos.set(ip, f && Date.now() - f.desde < FALLOS.ventana ? { ...f, n: f.n + 1 } : { n: 1, desde: Date.now() })
      return json(res, 401, 'Clave incorrecta.')
    }
    if (req.method === 'POST' && ruta === '/api/entrar') return json(res, 200)
    if (req.method === 'POST' && ruta === '/api/chat') return void chat(req, res)
    const borrada = req.method === 'DELETE' && /^\/api\/chat\/([0-9a-f-]{36})$/.exec(ruta)
    if (borrada) {
      borrar(borrada[1]!)
      return json(res, 200)
    }
    return json(res, 404, 'No existe.')
  })
  servidor.on('close', () => clearInterval(barrido))
  return servidor
}

/** La clave viaja codificada: una cabecera no admite tildes. */
function decodeURIComponentSeguro(s: string): string {
  try {
    return decodeURIComponent(s)
  } catch {
    return s
  }
}
