import { type FormEvent, type KeyboardEvent, memo, useEffect, useMemo, useRef, useState } from 'react'
import { DateTime } from 'luxon'
import type { Chat, Mensaje, Movimiento } from '../chat'
import { leerMarcado, type Trozo } from '../core/marcado'
import { textoFecha } from '../tiempo'

interface PropsFechas {
  zona: string
  /** Comprueba con el motor que el aspecto está en orbe en esa fecha. */
  valida: (m: Movimiento) => boolean
  irA: (m: Movimiento) => void
}

function Fecha({ texto, fecha, clave, zona, valida, irA }: PropsFechas & { texto: string; fecha: string; clave: string | null }) {
  const m = useMemo(() => {
    const ms = DateTime.fromISO(fecha.includes('T') ? fecha : `${fecha}T12:00`, { zone: zona }).toMillis()
    return Number.isFinite(ms) && valida({ ms, clave }) ? { ms, clave } : null
  }, [fecha, clave, zona, valida])
  if (!m) return texto
  return <button type="button" className="enlace-fecha" title={`Llevar la carta al ${textoFecha(m.ms, zona)}`} onClick={() => irA(m)}>{texto}</button>
}

const Trozos = ({ v, ...p }: PropsFechas & { v: Trozo[] }) => v.map((x, i) =>
  x.t === 'texto' ? x.v : x.t === 'fuerte' ? <b key={i}><Trozos v={x.v} {...p} /></b> : <Fecha key={i} texto={x.v} fecha={x.fecha} clave={x.clave} {...p} />)

const Burbuja = memo(function Burbuja({ m, ...p }: PropsFechas & { m: Mensaje }) {
  const bloques = useMemo(() => (m.de === 'agente' ? leerMarcado(m.texto) : []), [m.de, m.texto])
  if (m.de === 'persona') return <li className="mensaje persona">{m.texto}</li>
  if (!m.texto && !m.error && !m.movimientos.length) return null
  return (
    <li className="mensaje agente">
      {m.movimientos.map((x, i) => (
        <button key={i} type="button" className="movimiento" title="Volver a llevar la carta a esta fecha" onClick={() => p.irA(x)}>Carta en {textoFecha(x.ms, p.zona)}</button>
      ))}
      {bloques.map((b, i) => (b.t === 'parrafo'
        ? <p key={i}><Trozos v={b.v} {...p} /></p>
        : <ul key={i}>{b.v.map((x, j) => <li key={j}><Trozos v={x} {...p} /></li>)}</ul>))}
      {m.error && <p className="advertencia">{m.error}</p>}
    </li>
  )
})

const SUGERENCIAS = ['¿Qué es lo más importante de mi carta natal?', '¿Qué significan los tránsitos de esta fecha?', '¿Qué viene en los próximos tres meses?']

function Entrada({ chat }: { chat: Chat }) {
  const [clave, setClave] = useState('')
  return (
    <form className="chat-clave" onSubmit={(e) => { e.preventDefault(); chat.entrar(clave.trim()) }}>
      <p>El chat usa tu suscripción de Claude, así que pide una clave. Se guarda en este navegador.</p>
      <label>Clave del chat<input type="password" autoComplete="current-password" value={clave} onChange={(e) => setClave(e.target.value)} /></label>
      <button type="submit" className="principal" disabled={!clave.trim()}>Entrar</button>
      {chat.errorClave && <p className="error" role="alert">{chat.errorClave}</p>}
      <p className="tenue">Al preguntar se envían a Claude las posiciones de tu carta y lo que ves en pantalla, sin tu nombre ni tu lugar de nacimiento.</p>
    </form>
  )
}

export const PanelChat = memo(function PanelChat({ chat, ...p }: PropsFechas & { chat: Chat }) {
  const [texto, setTexto] = useState('')
  const lista = useRef<HTMLDivElement>(null)
  const pegado = useRef(true)
  const ocupado = chat.respondiendo
  useEffect(() => {
    // Sigue el texto nuevo, salvo que se haya subido a leer.
    if (pegado.current && lista.current) lista.current.scrollTop = lista.current.scrollHeight
  }, [chat.mensajes, chat.actividad])
  const mandar = (t: string) => {
    if (!t.trim() || ocupado) return
    pegado.current = true
    chat.enviar(t.trim())
    setTexto('')
  }
  const tecla = (e: KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault()
      mandar(texto)
    }
  }
  return (
    <section className="panel panel-chat" aria-label="Chat">
      <div className="chat">
        <header>
          <h2>Pregúntale a tu carta</h2>
          {chat.mensajes.length > 0 && <button type="button" onClick={chat.nuevo}>Nuevo chat</button>}
        </header>
        {chat.pideClave ? <Entrada chat={chat} /> : (
          <>
            <div className="conversacion" ref={lista} onScroll={(e) => { const x = e.currentTarget; pegado.current = x.scrollHeight - x.scrollTop - x.clientHeight < 40 }}>
              {chat.mensajes.length === 0 && (
                <div className="sugerencias">
                  <p className="tenue">Ve lo mismo que tú en las tablas y puede mover la carta a otras fechas. La conversación se borra al cerrar o recargar.</p>
                  {SUGERENCIAS.map((s) => <button key={s} type="button" onClick={() => mandar(s)}>{s}</button>)}
                </div>
              )}
              <ul aria-live="polite" aria-busy={ocupado}>{chat.mensajes.map((m) => <Burbuja key={`${m.id}${m.de}`} m={m} {...p} />)}</ul>
              {chat.actividad && <p className="actividad" role="status">{chat.actividad}</p>}
            </div>
            <form className="redactar" onSubmit={(e: FormEvent) => { e.preventDefault(); mandar(texto) }}>
              <textarea aria-label="Mensaje" rows={2} maxLength={4000} placeholder="Escribe tu pregunta" value={texto} onChange={(e) => setTexto(e.target.value)} onKeyDown={tecla} />
              {ocupado
                ? <button type="button" onClick={chat.detener}>Detener</button>
                : <button type="submit" className="principal" disabled={!texto.trim()}>Enviar</button>}
            </form>
          </>
        )}
      </div>
    </section>
  )
})
