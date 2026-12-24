import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Vista } from './core/vista'
import type { Respuesta } from '../servidor/src/http'

export interface Movimiento {
  ms: number
  clave: string | null
}
export interface Mensaje {
  id: number
  de: 'persona' | 'agente'
  texto: string
  movimientos: Movimiento[]
  error: string | null
}
export interface Chat {
  mensajes: Mensaje[]
  /** Qué está haciendo, mientras responde. */
  actividad: string | null
  respondiendo: boolean
  pideClave: boolean
  errorClave: string | null
  enviar: (texto: string) => void
  detener: () => void
  nuevo: () => void
  entrar: (clave: string) => void
}

const CLAVE = 'carta-astral:chat-clave'
const ACTIVIDAD: Record<string, string> = {
  consultar_fecha: 'Consultando otra fecha…', buscar_transitos: 'Buscando tránsitos…',
  proximo_exacto: 'Buscando la fecha exacta…', mover_carta: 'Moviendo la carta…',
}
const SIN_RED = 'No se pudo conectar con el chat. El resto de la app sigue funcionando.'

const cabeceras = (clave = localStorage.getItem(CLAVE) ?? '') => ({
  'Content-Type': 'application/json', Authorization: `Bearer ${encodeURIComponent(clave)}`,
})
const motivo = async (r: Response) => ((await r.json().catch(() => null)) as { error?: string } | null)?.error ?? SIN_RED

async function* lineas(r: Response): AsyncGenerator<Respuesta> {
  const lector = r.body!.pipeThrough(new TextDecoderStream()).getReader()
  let resto = ''
  for (;;) {
    const { done, value } = await lector.read()
    if (done) return
    resto += value
    const partes = resto.split('\n')
    resto = partes.pop()!
    for (const p of partes) if (p) yield JSON.parse(p) as Respuesta
  }
}

/** Conversación en memoria: se borra al recargar, al cambiar de perfil o con «Nuevo chat». */
export function useChat(vista: () => Vista, mover: (m: Movimiento) => void): Chat {
  const [mensajes, setMensajes] = useState<Mensaje[]>([])
  const [actividad, setActividad] = useState<string | null>(null)
  const [respondiendo, setRespondiendo] = useState(false)
  const [pideClave, setPideClave] = useState(() => !localStorage.getItem(CLAVE))
  const [errorClave, setErrorClave] = useState<string | null>(null)
  const sesion = useRef<string | null>(null)
  const corte = useRef<AbortController | null>(null)
  const contador = useRef(0)
  const alDia = useRef({ vista, mover })
  useEffect(() => { alDia.current = { vista, mover } })

  const olvidar = useCallback(() => {
    corte.current?.abort()
    corte.current = null
    const id = sesion.current
    sesion.current = null
    if (id) void fetch(`/api/chat/${id}`, { method: 'DELETE', headers: cabeceras(), keepalive: true }).catch(() => undefined)
  }, [])
  useEffect(() => {
    addEventListener('pagehide', olvidar)
    return () => {
      removeEventListener('pagehide', olvidar)
      olvidar()
    }
  }, [olvidar])

  const enviar = useCallback((texto: string) => {
    if (corte.current) return
    const control = new AbortController()
    corte.current = control
    const id = ++contador.current
    const cambiar = (f: (m: Mensaje) => Partial<Mensaje>) =>
      setMensajes((l) => l.map((m) => (m.id === id && m.de === 'agente' ? { ...m, ...f(m) } : m)))
    const quitar = () => setMensajes((l) => l.filter((m) => m.id !== id))
    setMensajes((l) => [...l, { id, de: 'persona', texto, movimientos: [], error: null }, { id, de: 'agente', texto: '', movimientos: [], error: null }])
    setActividad('Pensando…')
    setRespondiendo(true)
    const conversar = async () => {
      const r = await fetch('/api/chat', {
        method: 'POST', headers: cabeceras(), signal: control.signal,
        body: JSON.stringify({ sesion: sesion.current, mensaje: texto, vista: alDia.current.vista() }),
      })
      if (r.status === 401) {
        localStorage.removeItem(CLAVE)
        setPideClave(true)
        setErrorClave(await motivo(r))
        quitar()
        return
      }
      if (!r.ok) throw new Error(await motivo(r))
      let completo = false
      for await (const e of lineas(r)) {
        if (control.signal.aborted) return
        if (e.t === 'sesion') sesion.current = e.id
        else if (e.t === 'texto') {
          setActividad(null)
          cambiar((m) => ({ texto: m.texto + e.v }))
        } else if (e.t === 'herramienta') setActividad(ACTIVIDAD[e.nombre] ?? 'Consultando…')
        else if (e.t === 'mover') {
          alDia.current.mover(e)
          cambiar((m) => ({ movimientos: [...m.movimientos, { ms: e.ms, clave: e.clave }] }))
        } else if (e.t === 'error') throw new Error(e.v)
        else completo = true
      }
      if (!completo) throw new Error('La respuesta se cortó.')
    }
    conversar().catch((e: unknown) => {
      if (control.signal.aborted) return
      const texto = e instanceof TypeError ? SIN_RED : e instanceof Error ? e.message : SIN_RED
      cambiar(() => ({ error: texto }))
    }).finally(() => {
      if (corte.current !== control) return
      corte.current = null
      setActividad(null)
      setRespondiendo(false)
    })
  }, [])

  const detener = useCallback(() => {
    corte.current?.abort()
    corte.current = null
    setActividad(null)
    setRespondiendo(false)
    setMensajes((l) => l.map((m, i) => (i === l.length - 1 ? { ...m, error: 'Respuesta detenida.' } : m)))
  }, [])
  const nuevo = useCallback(() => {
    olvidar()
    setActividad(null)
    setRespondiendo(false)
    setMensajes([])
  }, [olvidar])
  const entrar = useCallback((clave: string) => {
    setErrorClave(null)
    fetch('/api/entrar', { method: 'POST', headers: cabeceras(clave) }).then(async (r) => {
      if (!r.ok) return setErrorClave(await motivo(r))
      localStorage.setItem(CLAVE, clave)
      setPideClave(false)
    }).catch(() => setErrorClave(SIN_RED))
  }, [])
  // Estable entre cuadros: mover el slider no debe volver a dibujar el chat.
  return useMemo(() => ({ mensajes, actividad, respondiendo, pideClave, errorClave, enviar, detener, nuevo, entrar }),
    [mensajes, actividad, respondiendo, pideClave, errorClave, enviar, detener, nuevo, entrar])
}
