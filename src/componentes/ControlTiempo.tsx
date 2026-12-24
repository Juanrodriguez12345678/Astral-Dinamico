import { memo, useMemo, useState } from 'react'
import { DateTime } from 'luxon'
import { MS_MAX, MS_MIN } from '../core/motor'
import { textoDesfase } from '../core/formato'
import { type Escala, MITAD } from '../estado'
import { enZona, marcas } from '../tiempo'

export const VELOCIDADES = [
  { texto: '1 hora/s', ms: 3_600_000 }, { texto: '6 horas/s', ms: 21_600_000 }, { texto: '1 día/s', ms: 86_400_000 },
  { texto: '5 días/s', ms: 432_000_000 }, { texto: '1 mes/s', ms: 2_629_800_000 }, { texto: '6 meses/s', ms: 15_778_800_000 },
]
const ESCALAS: [Escala, string][] = [['dia', 'Día'], ['mes', 'Mes'], ['anio', 'Año'], ['decada', '10 años']]

const Regla = memo(function Regla({ desde, hasta, zona }: { desde: number; hasta: number; zona: string }) {
  const lista = useMemo(() => marcas(desde, hasta, zona), [desde, hasta, zona])
  return (
    <div className="regla" aria-hidden="true">
      {lista.map((m) => (
        <span key={m.ms} className={m.texto ? 'con-texto' : ''} style={{ left: `${((m.ms - desde) / (hasta - desde)) * 100}%` }}>{m.texto}</span>
      ))}
    </div>
  )
})

/** Se puede escribir libremente; la fecha se aplica en cuanto es completa y válida. */
function CampoFecha({ ms, zona, alCambiar }: { ms: number; zona: string; alCambiar: (ms: number) => void }) {
  const d = enZona(ms, zona)
  const [borrador, setBorrador] = useState<{ fecha: string; hora: string } | null>(null)
  const fecha = borrador?.fecha ?? d.toFormat('yyyy-MM-dd')
  const hora = borrador?.hora ?? d.toFormat('HH:mm')
  const cambiar = (f: string, h: string) => {
    setBorrador({ fecha: f, hora: h })
    const n = DateTime.fromISO(`${f}T${h}`, { zone: zona })
    if (f && h && n.isValid && n.toMillis() >= MS_MIN && n.toMillis() <= MS_MAX) alCambiar(n.toMillis())
  }
  return (
    <div className="campo-fecha" onBlur={() => setBorrador(null)}>
      <input type="date" aria-label="Fecha del tránsito" value={fecha} min="1200-01-11" max="2399-12-19" onChange={(e) => cambiar(e.target.value, hora)} />
      <input type="time" aria-label="Hora del tránsito" value={hora} onChange={(e) => cambiar(fecha, e.target.value)} />
    </div>
  )
}

export interface PropsControl {
  ms: number
  centro: number
  escala: Escala
  zona: string
  lugar: string
  /** Sentido de la reproducción; 0 en pausa. */
  marcha: -1 | 0 | 1
  velocidad: number
  buscando: boolean
  aviso: string | null
  deslizar: (ms: number) => void
  recentrar: () => void
  irA: (ms: number) => void
  ponerEscala: (e: Escala) => void
  ponerMarcha: (m: -1 | 0 | 1) => void
  ponerVelocidad: (v: number) => void
  irAInicio: () => void
  saltarExacta: (dir: 1 | -1) => void
}

export function ControlTiempo(p: PropsControl) {
  const mitad = MITAD[p.escala]
  const mover = (d: { hours?: number; days?: number; months?: number }) => p.irA(enZona(p.ms, p.zona).plus(d).toMillis())
  const soltar = () => {
    if (Math.abs(p.ms - p.centro) >= mitad * 0.985) p.recentrar()
  }
  return (
    <section className="control" aria-label="Control de tiempo">
      <div className="fila">
        <CampoFecha ms={p.ms} zona={p.zona} alCambiar={p.irA} />
        <span className="zona" title={`Hora de ${p.lugar}`}>{p.lugar} · UTC{textoDesfase(enZona(p.ms, p.zona).offset)}</span>
        <span className="estira" />
        <button type="button" disabled={p.buscando} onClick={() => p.saltarExacta(-1)}>← Exacto anterior</button>
        <button type="button" disabled={p.buscando} onClick={() => p.saltarExacta(1)}>Exacto siguiente →</button>
      </div>
      <div className="deslizador">
        <Regla desde={p.centro - mitad} hasta={p.centro + mitad} zona={p.zona} />
        <input
          type="range" aria-label="Tiempo del tránsito" aria-valuetext={enZona(p.ms, p.zona).toFormat('d LLLL yyyy, HH:mm')}
          min={-mitad} max={mitad} step="any" value={p.ms - p.centro}
          onChange={(e) => p.deslizar(p.centro + Number(e.target.value))} onPointerUp={soltar}
        />
      </div>
      <div className="fila">
        <div className="grupo">
          <button type="button" aria-label="Reproducir hacia atrás" aria-pressed={p.marcha === -1} onClick={() => p.ponerMarcha(p.marcha === -1 ? 0 : -1)}>
            <svg className="icono" viewBox="0 0 24 24" aria-hidden="true"><path className="relleno" d={p.marcha === -1 ? 'M6 5h4v14H6zM14 5h4v14h-4z' : 'M18 5v14L6 12z'} /></svg>
          </button>
          <button type="button" aria-label="Reproducir" aria-pressed={p.marcha === 1} onClick={() => p.ponerMarcha(p.marcha === 1 ? 0 : 1)}>
            <svg className="icono" viewBox="0 0 24 24" aria-hidden="true"><path className="relleno" d={p.marcha === 1 ? 'M6 5h4v14H6zM14 5h4v14h-4z' : 'M6 5v14l12-7z'} /></svg>
          </button>
          <select aria-label="Velocidad" value={p.velocidad} onChange={(e) => p.ponerVelocidad(Number(e.target.value))}>
            {VELOCIDADES.map((v) => <option key={v.ms} value={v.ms}>{v.texto}</option>)}
          </select>
        </div>
        <div className="grupo pasos">
          <button type="button" aria-label="Retroceder 1 mes" onClick={() => mover({ months: -1 })}>−1 mes</button>
          <button type="button" aria-label="Retroceder 1 día" onClick={() => mover({ days: -1 })}>−1 d</button>
          <button type="button" aria-label="Retroceder 1 hora" onClick={() => mover({ hours: -1 })}>−1 h</button>
          <button type="button" aria-label="Avanzar 1 hora" onClick={() => mover({ hours: 1 })}>+1 h</button>
          <button type="button" aria-label="Avanzar 1 día" onClick={() => mover({ days: 1 })}>+1 d</button>
          <button type="button" aria-label="Avanzar 1 mes" onClick={() => mover({ months: 1 })}>+1 mes</button>
        </div>
        <div className="grupo">
          <button type="button" onClick={() => p.irA(Date.now())}>Ahora</button>
          <button type="button" aria-label="Fecha inicial" title="Fecha inicial del tránsito" onClick={p.irAInicio}>Inicial</button>
        </div>
        <div className="grupo" role="group" aria-label="Escala del slider">
          {ESCALAS.map(([e, t]) => <button key={e} type="button" aria-pressed={p.escala === e} onClick={() => p.ponerEscala(e)}>{t}</button>)}
        </div>
      </div>
      <p className="aviso-control" role="status">{p.aviso}</p>
    </section>
  )
}
