import { memo, useEffect, useMemo, useState } from 'react'
import { DateTime } from 'luxon'
import { buscarFilas } from '../buscador'
import type { Modos } from '../core/ajustes'
import { cabeEnRango, type Consulta, type Fila, type Objetivo } from '../core/busqueda'
import { ASPECTOS, type Astro, ASTROS, ASTROS_BUSCABLES, NOMBRE, NOMBRE_ASPECTO, type Punto, PUNTOS } from '../core/catalogo'
import { limitarMs, MS_MAX, MS_MIN } from '../core/motor'
import { type Ajustes, alternar, type Foco, focoAspecto } from '../estado'
import { enZona, marcas, textoFecha } from '../tiempo'
import { GlifoAspecto, GlifoPunto } from './glifos'
import type { Cambiar } from './Paneles'

const DIA = 86_400_000
type Rango = '3m' | '1a' | '5a' | '10a' | 'personal'
const RANGOS: [Rango, string][] = [['3m', '3 meses'], ['1a', '1 año'], ['5a', '5 años'], ['10a', '10 años'], ['personal', 'Personalizado']]

/** Filtros de la línea de tiempo combinados con lo que está visible en la rueda. */
export function crearConsulta(a: Ajustes, natal: Objetivo[], modos: Modos): Consulta {
  return {
    astros: a.filtro.astros.filter((x) => a.transito.includes(x)),
    aspectos: a.filtro.aspectos.filter((x) => a.orbes.aspectos[x].activo),
    natal: natal.filter((o) => a.natal.includes(o.punto) && a.filtro.puntos.includes(o.punto)),
    ajustes: a.orbes, modos,
  }
}

const FilaTiempo = memo(function FilaTiempo({ f, desde, hasta, zona, activa, irA, alEntrar }: {
  f: Fila
  desde: number
  hasta: number
  zona: string
  activa: boolean
  irA: (ms: number, clave: string) => void
  alEntrar: (f: Foco) => void
}) {
  const x = (ms: number) => ((ms - desde) / (hasta - desde)) * 100
  const nombre = `${NOMBRE[f.astro]} ${NOMBRE_ASPECTO[f.tipo]} ${NOMBRE[f.punto]}`
  return (
    <div className={`fila-tiempo asp-${f.tipo}${activa ? ' activa' : ''}`} data-transito={f.clave}
      onPointerEnter={() => alEntrar(focoAspecto(f.clave))} onPointerLeave={() => alEntrar(null)}>
      <div className="rotulo" title={nombre}>
        <span className="marca-transito"><GlifoPunto p={f.astro} /></span><span className="tipo"><GlifoAspecto a={f.tipo} /></span><span><GlifoPunto p={f.punto} /></span>
        <span className="nombres">{NOMBRE[f.astro]} – {NOMBRE[f.punto]}</span>
      </div>
      <div className="pista">
        {f.tramos.map((t) => (
          <span
            key={t.inicio} className={`barra${t.abiertoInicio ? ' sigue-antes' : ''}${t.abiertoFin ? ' sigue-despues' : ''}`}
            style={{ left: `${x(t.inicio)}%`, width: `${x(t.fin) - x(t.inicio)}%` }}
            title={`${nombre}\n${t.abiertoInicio ? 'Empieza antes del rango' : `Entra ${textoFecha(t.inicio, zona)}`}\n${t.abiertoFin ? 'Termina después del rango' : `Sale ${textoFecha(t.fin, zona)}`}${f.exactas.length ? '' : '\nNo llega a ser exacto en el rango'}`}
          />
        ))}
        {f.exactas.map((e) => (
          <button key={e} type="button" className="exacta" style={{ left: `${x(e)}%` }} data-ms={e}
            title={`Exacto ${textoFecha(e, zona)}`} aria-label={`${nombre}, exacto ${textoFecha(e, zona)}`} onClick={() => irA(e, f.clave)} />
        ))}
      </div>
    </div>
  )
})

const Filas = memo(function Filas({ filas, desde, hasta, zona, foco, irA, alEntrar }: {
  filas: Fila[]
  desde: number
  hasta: number
  zona: string
  foco: Foco
  irA: (ms: number, clave: string) => void
  alEntrar: (f: Foco) => void
}) {
  return filas.map((f) => (
    <FilaTiempo key={f.clave} f={f} desde={desde} hasta={hasta} zona={zona} activa={foco === focoAspecto(f.clave)} irA={irA} alEntrar={alEntrar} />
  ))
})

const Eje = memo(function Eje({ desde, hasta, zona }: { desde: number; hasta: number; zona: string }) {
  const lista = useMemo(() => marcas(desde, hasta, zona), [desde, hasta, zona])
  return <div className="eje-tiempo"><div className="pista">{lista.map((m) => <span key={m.ms} className={m.texto ? 'con-texto' : ''} style={{ left: `${((m.ms - desde) / (hasta - desde)) * 100}%` }}>{m.texto}</span>)}</div></div>
})

function Fichas<T extends string>({ titulo, lista, activos, bloqueados, nombre, glifo, alternar: alt }: {
  titulo: string
  lista: readonly T[]
  activos: readonly T[]
  /** Ocultos en la rueda: no cuentan aunque estén marcados. */
  bloqueados: (x: T) => string | null
  nombre: (x: T) => string
  glifo: (x: T) => React.ReactNode
  alternar: (x: T) => void
}) {
  return (
    <div className="grupo fichas" role="group" aria-label={titulo}>
      <span className="titulo-fichas">{titulo}</span>
      {lista.map((x) => {
        const motivo = bloqueados(x)
        return (
          <button key={x} type="button" aria-pressed={activos.includes(x)} aria-label={nombre(x)} title={motivo ? `${nombre(x)}: ${motivo}` : nombre(x)}
            className={motivo ? 'sin-efecto' : ''} onClick={() => alt(x)}>{glifo(x)}</button>
        )
      })}
    </div>
  )
}

function Aguja({ ms, desde, hasta }: { ms: number; desde: number; hasta: number }) {
  if (ms < desde || ms > hasta) return null
  return <div className="capa-aguja"><div className="pista"><i className="aguja" style={{ left: `${((ms - desde) / (hasta - desde)) * 100}%` }} /></div></div>
}

export const LineaTiempo = memo(function LineaTiempo({ natal, ajustes, cambiar, zona, inicio, foco, irA, alEntrar, ms }: {
  natal: Objetivo[]
  ajustes: Ajustes
  cambiar: Cambiar
  zona: string
  /** Comienzo por defecto del rango. */
  inicio: number
  foco: Foco
  irA: (ms: number, clave: string) => void
  alEntrar: (f: Foco) => void
  ms: number
}) {
  const hoy = (m: number) => enZona(m, zona).startOf('day')
  const [rango, setRango] = useState<Rango>('1a')
  const [origen, setOrigen] = useState(() => hoy(inicio).toMillis())
  const [personal, setPersonal] = useState(() => ({ desde: hoy(inicio).toISODate()!, hasta: hoy(inicio).plus({ years: 2 }).toISODate()! }))

  let desde = limitarMs(origen)
  let hasta: number
  let mal: string | null = null
  if (rango === 'personal') {
    const a = DateTime.fromISO(personal.desde, { zone: zona }).toMillis()
    const b = DateTime.fromISO(personal.hasta, { zone: zona }).toMillis()
    if (!(a < b)) mal = 'La fecha final debe ser posterior a la inicial.'
    else if (b - a > 11_000 * DIA) mal = 'El rango personalizado admite hasta 30 años.'
    else if (a < MS_MIN || b > MS_MAX) mal = 'Las efemérides cubren de 1200 a 2399.'
    if (!mal) desde = a
    hasta = mal ? desde + 365 * DIA : b
  } else {
    hasta = limitarMs(enZona(desde, zona).plus({ '3m': { months: 3 }, '1a': { years: 1 }, '5a': { years: 5 }, '10a': { years: 10 } }[rango]).toMillis())
  }
  const dias = (hasta - desde) / DIA

  const consulta = useMemo(() => {
    const q = crearConsulta(ajustes, natal, ajustes.modos)
    return { ...q, astros: q.astros.filter((a) => cabeEnRango(a, dias)) }
  }, [ajustes, natal, dias])
  // Cambiar el tema o las capas no debe repetir la búsqueda.
  const huella = useMemo(() => JSON.stringify([consulta, desde, hasta]), [consulta, desde, hasta])
  const [res, setRes] = useState<{ filas: Fila[]; desde: number; hasta: number; huella: string } | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    const [q, a, b] = JSON.parse(huella) as [Consulta, number, number]
    const corte = new AbortController()
    performance.mark('linea-inicio')
    buscarFilas(q, a, b, corte.signal).then((filas) => {
      performance.measure('linea-de-tiempo', 'linea-inicio')
      setError(null)
      setRes({ filas, desde: a, hasta: b, huella })
    }, (e: Error) => setError(e.message))
    return () => corte.abort()
  }, [huella])

  const filas = useMemo(() => {
    const fecha = (f: Fila) => f.exactas[0] ?? f.tramos[0]!.inicio
    return [...(res?.filas ?? [])].sort((a, b) =>
      (ajustes.orden === 'astro' ? ASTROS.indexOf(a.astro) - ASTROS.indexOf(b.astro) : 0) || fecha(a) - fecha(b))
  }, [res, ajustes.orden])

  const fuera = ajustes.filtro.astros.filter((a) => !cabeEnRango(a, dias))
  const filtro = (f: (x: Ajustes['filtro']) => Partial<Ajustes['filtro']>) => cambiar((a) => ({ ...a, filtro: { ...a.filtro, ...f(a.filtro) } }))
  return (
    <section className="linea-tiempo" aria-label="Línea de tiempo" data-listo={res?.huella === huella}>
      <header>
        <h2>Línea de tiempo</h2>
        <div className="grupo" role="group" aria-label="Rango">
          {RANGOS.map(([r, t]) => <button key={r} type="button" aria-pressed={rango === r} onClick={() => setRango(r)}>{t}</button>)}
        </div>
        {rango === 'personal' ? (
          <>
            <input type="date" aria-label="Desde" value={personal.desde} onChange={(e) => setPersonal({ ...personal, desde: e.target.value })} />
            <input type="date" aria-label="Hasta" value={personal.hasta} onChange={(e) => setPersonal({ ...personal, hasta: e.target.value })} />
          </>
        ) : (
          <button type="button" onClick={() => setOrigen(hoy(ms).toMillis())}>Empezar en la fecha de la rueda</button>
        )}
        <span className="estira" />
        <div className="grupo" role="group" aria-label="Orden">
          {(['fecha', 'astro'] as const).map((o) => <button key={o} type="button" aria-pressed={ajustes.orden === o} onClick={() => cambiar((a) => ({ ...a, orden: o }))}>Por {o}</button>)}
        </div>
      </header>
      <div className="filtros">
        <Fichas<Astro> titulo="Astro" lista={ASTROS_BUSCABLES} activos={ajustes.filtro.astros} nombre={(x) => NOMBRE[x]} glifo={(x) => <GlifoPunto p={x} />}
          bloqueados={(x) => (!ajustes.transito.includes(x) ? 'oculto en la rueda' : !cabeEnRango(x, dias) ? 'no disponible en este rango' : null)}
          alternar={(x) => filtro((f) => ({ astros: alternar(f.astros, x, ASTROS) }))} />
        <Fichas titulo="Aspecto" lista={ASPECTOS} activos={ajustes.filtro.aspectos} nombre={(x) => NOMBRE_ASPECTO[x]} glifo={(x) => <GlifoAspecto a={x} />}
          bloqueados={(x) => (ajustes.orbes.aspectos[x].activo ? null : 'desactivado en la rueda')}
          alternar={(x) => filtro((f) => ({ aspectos: alternar(f.aspectos, x, ASPECTOS) }))} />
        <Fichas<Punto> titulo="Natal" lista={PUNTOS} activos={ajustes.filtro.puntos} nombre={(x) => NOMBRE[x]} glifo={(x) => <GlifoPunto p={x} />}
          bloqueados={(x) => (ajustes.natal.includes(x) ? null : 'oculto en la rueda')}
          alternar={(x) => filtro((f) => ({ puntos: alternar(f.puntos, x, PUNTOS) }))} />
      </div>
      <p className="nota" role="status">
        {error ?? mal ?? (fuera.length
          ? `Sin ${fuera.map((a) => NOMBRE[a]).join(', ')}: la Luna admite hasta 3 meses, y de Sol a Marte, hasta 2 años.`
          : res ? `${filas.length} tránsitos` : 'Calculando…')}
      </p>
      {res && (
        <div className="grafico" data-desde={res.desde} data-hasta={res.hasta}>
          <Eje desde={res.desde} hasta={res.hasta} zona={zona} />
          <div className="cuerpo-tiempo">
            <Filas filas={filas} desde={res.desde} hasta={res.hasta} zona={zona} foco={foco} irA={irA} alEntrar={alEntrar} />
            <Aguja ms={ms} desde={res.desde} hasta={res.hasta} />
            {filas.length === 0 && <p className="vacio">Ningún tránsito en orbe con estos filtros.</p>}
          </div>
        </div>
      )}
    </section>
  )
})
