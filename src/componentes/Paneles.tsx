import { memo } from 'react'
import type { Aspecto, Capa, Posicion, Posiciones } from '../core/aspectos'
import { ASPECTOS, type Astro, ASTROS, NOMBRE, NOMBRE_ASPECTO, type Punto, PUNTOS, SIGNOS } from '../core/catalogo'
import { textoGrado, textoOrbe, textoVelocidad, zodiacal } from '../core/formato'
import { casaDe } from '../core/motor'
import { type Ajustes, alternar, type Foco, focoAspecto } from '../estado'
import { GlifoAspecto, GlifoPunto, GlifoSigno, Retro } from './glifos'

export type Cambiar = (f: (a: Ajustes) => Ajustes) => void
interface PropsFoco {
  foco: Foco
  alEntrar: (f: Foco) => void
  alFijar: (f: Foco) => void
}

const sinVelocidad = (p: Punto, natal: boolean) => natal && (p === 'fortuna' || p === 'infortunio' || p === 'ac' || p === 'dc' || p === 'mc' || p === 'ic')

const EJE_COMPLETO: Partial<Record<Punto, string>> = { ac: 'Ascendente', dc: 'Descendente', mc: 'Medio Cielo', ic: 'Bajo Cielo' }

const FilaPosicion = memo(function FilaPosicion({ punto, pos, casa, natal, visible, bloqueo, activo, alternarVisible, alEntrar, alFijar }: {
  punto: Punto
  pos: Posicion | undefined
  casa: number | null
  natal: boolean
  visible: boolean
  /** Motivo por el que no se puede mostrar. */
  bloqueo: string | null
  activo: boolean
  alternarVisible: (p: Punto) => void
  alEntrar: PropsFoco['alEntrar']
  alFijar: PropsFoco['alFijar']
}) {
  const id = `${natal ? 'n' : 't'}:${punto}`
  const conVel = pos && !sinVelocidad(punto, natal)
  return (
    <tr
      className={`${visible ? '' : 'oculto'}${activo ? ' activo' : ''}`} data-posicion={id}
      onPointerEnter={() => visible && alEntrar(id)} onPointerLeave={() => alEntrar(null)}
      onClick={() => visible && alFijar(id)} title={bloqueo ?? undefined}
    >
      <td onClick={(e) => e.stopPropagation()}>
        <input type="checkbox" checked={visible} disabled={bloqueo !== null} onChange={() => alternarVisible(punto)}
          aria-label={`Mostrar ${NOMBRE[punto]} ${natal ? 'natal' : 'en tránsito'}`} />
      </td>
      <th scope="row"><GlifoPunto p={punto} /><span>{EJE_COMPLETO[punto] ?? NOMBRE[punto]}</span></th>
      <td className="num">{pos && <><GlifoSigno i={zodiacal(pos.lon).signo} titulo={SIGNOS[zodiacal(pos.lon).signo]} />{textoGrado(pos.lon, true)}</>}</td>
      <td className="retro">{conVel && pos.vel < 0 && punto !== 'fortuna' && punto !== 'infortunio' && <Retro />}</td>
      <td className="num">{casa}</td>
      <td className="num">{conVel && textoVelocidad(pos.vel)}</td>
    </tr>
  )
})

export const TablaPosiciones = memo(function TablaPosiciones({ natal, puntos, cuspides, visibles, partesActivas, cambiar, foco, alEntrar, alFijar }: PropsFoco & {
  natal: boolean
  puntos: Posiciones
  cuspides: number[]
  visibles: readonly Punto[]
  partesActivas: boolean
  cambiar: Cambiar
}) {
  const lista: readonly Punto[] = natal ? PUNTOS : ASTROS
  const alternarVisible = natal ? alternarNatal(cambiar) : alternarTransito(cambiar)
  return (
    <table className={natal ? 'posiciones natal' : 'posiciones transito'}>
      <caption><span>{natal ? 'Natal' : 'Tránsito'}</span></caption>
      <thead><tr><th aria-label="Visible" /><th scope="col">Punto</th><th scope="col">Posición</th><th aria-label="Retrógrado" /><th scope="col">Casa</th><th scope="col">°/día</th></tr></thead>
      <tbody>
        {lista.map((p) => {
          const parte = !natal && (p === 'fortuna' || p === 'infortunio')
          const bloqueo = parte && !partesActivas ? 'En tránsito solo se calcula en la escala Día' : null
          const pos = puntos[p]
          return (
            <FilaPosicion
              key={p} punto={p} pos={pos} casa={pos ? casaDe(cuspides, pos.lon) : null} natal={natal}
              visible={visibles.includes(p) && !bloqueo} bloqueo={bloqueo} activo={foco === `${natal ? 'n' : 't'}:${p}`}
              alternarVisible={alternarVisible} alEntrar={alEntrar} alFijar={alFijar}
            />
          )
        })}
      </tbody>
    </table>
  )
})
const alternarNatal = (cambiar: Cambiar) => (p: Punto) => cambiar((a) => ({ ...a, natal: alternar(a.natal, p, PUNTOS) }))
const alternarTransito = (cambiar: Cambiar) => (p: Punto) => cambiar((a) => ({ ...a, transito: alternar(a.transito, p as Astro, ASTROS) }))

const CAPAS: [Capa, string][] = [['tn', 'Tránsito → natal'], ['tt', 'Tránsito ↔ tránsito'], ['nn', 'Natal ↔ natal']]
const MARCA: Record<Capa, [string, string]> = { tn: ['marca-transito', ''], tt: ['marca-transito', 'marca-transito'], nn: ['', ''] }

export const estadoAspecto = (a: Aspecto) => (a.estado && a.orbe < 1e-4 ? 'exacto' : a.estado)

const FilaAspecto = memo(function FilaAspecto({ clave, capa, a, b, tipo, orbe, estado, activo, alEntrar, alFijar }: {
  clave: string
  capa: Capa
  a: Punto
  b: Punto
  tipo: Aspecto['tipo']
  orbe: string
  estado: string | null
  activo: boolean
  alEntrar: PropsFoco['alEntrar']
  alFijar: PropsFoco['alFijar']
}) {
  const id = focoAspecto(clave)
  return (
    <li>
      <button
        type="button" className={`fila-aspecto asp-${tipo}`} aria-pressed={activo} data-fila={clave} title={`${NOMBRE[a]} ${NOMBRE_ASPECTO[tipo]} ${NOMBRE[b]}`}
        aria-label={`${NOMBRE[a]} ${NOMBRE_ASPECTO[tipo]} ${NOMBRE[b]}, orbe ${orbe}${estado ? `, ${estado}` : ''}`}
        onPointerEnter={() => alEntrar(id)} onPointerLeave={() => alEntrar(null)} onClick={() => alFijar(id)}
      >
        <span className={MARCA[capa][0]}><GlifoPunto p={a} /></span>
        <span className="tipo"><GlifoAspecto a={tipo} /></span>
        <span className={MARCA[capa][1]}><GlifoPunto p={b} /></span>
        <span className="nombres">{NOMBRE[a]} – {NOMBRE[b]}</span>
        <span className="num">{orbe}</span>
        <span className="estado">{estado === 'aplicativo' ? 'aplic.' : estado === 'separativo' ? 'separ.' : estado}</span>
      </button>
    </li>
  )
})

export function PanelAspectos({ aspectos, ajustes, cambiar, foco, alEntrar, alFijar }: PropsFoco & {
  aspectos: Aspecto[]
  ajustes: Ajustes
  cambiar: Cambiar
}) {
  return (
    <>
      <div className="capas" role="group" aria-label="Capas de aspectos">
        {CAPAS.map(([c, t]) => (
          <label key={c}>
            <input type="checkbox" checked={ajustes.capas[c]} onChange={() => cambiar((a) => ({ ...a, capas: { ...a.capas, [c]: !a.capas[c] } }))} />
            {t}<span className="num">{ajustes.capas[c] ? aspectos.filter((a) => a.capa === c).length : ''}</span>
          </label>
        ))}
      </div>
      <div className="grupo fichas" role="group" aria-label="Tipos de aspecto">
        {ASPECTOS.map((t) => (
          <button
            key={t} type="button" className={`asp-${t}`} title={NOMBRE_ASPECTO[t]} aria-label={NOMBRE_ASPECTO[t]} aria-pressed={ajustes.orbes.aspectos[t].activo}
            onClick={() => cambiar((a) => ({ ...a, orbes: { ...a.orbes, aspectos: { ...a.orbes.aspectos, [t]: { ...a.orbes.aspectos[t], activo: !a.orbes.aspectos[t].activo } } } }))}
          ><GlifoAspecto a={t} /></button>
        ))}
      </div>
      <ul className="lista-aspectos">
        {aspectos.map((a) => (
          <FilaAspecto
            key={a.clave} clave={a.clave} capa={a.capa} a={a.a} b={a.b} tipo={a.tipo} orbe={textoOrbe(a.orbe)} estado={estadoAspecto(a)}
            activo={foco === focoAspecto(a.clave)} alEntrar={alEntrar} alFijar={alFijar}
          />
        ))}
        {aspectos.length === 0 && <li className="vacio">Ningún aspecto en orbe con las capas y filtros actuales.</li>}
      </ul>
    </>
  )
}
