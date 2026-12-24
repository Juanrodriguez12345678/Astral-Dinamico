import { useState } from 'react'
import { ASPECTOS_INICIALES, type GrupoOrbe, MODOS_INICIALES, type Modos } from '../core/ajustes'
import { ASPECTOS, NOMBRE_ASPECTO } from '../core/catalogo'
import type { Ajustes } from '../estado'
import { GlifoAspecto } from './glifos'
import type { Cambiar } from './Paneles'

function CampoOrbe({ valor, etiqueta, vacio, alCambiar }: { valor: number | null; etiqueta: string; vacio?: boolean; alCambiar: (v: number | null) => void }) {
  const [texto, setTexto] = useState<string | null>(null)
  return (
    <input
      type="number" min={0} max={15} step={0.5} aria-label={etiqueta} placeholder={vacio ? 'sin' : undefined}
      value={texto ?? valor ?? ''} onBlur={() => setTexto(null)}
      onChange={(e) => {
        setTexto(e.target.value)
        const v = e.target.valueAsNumber
        if (e.target.value === '' && vacio) alCambiar(null)
        else if (v >= 0 && v <= 15) alCambiar(v)
      }}
    />
  )
}

const GRUPOS: [GrupoOrbe, string][] = [
  ['personales', 'Sol, Mercurio, Venus y Marte'], ['lentos', 'Júpiter a Plutón'], ['puntos', 'Luna, Nodos, Lilith y Partes'],
]

function Opcion<K extends keyof Modos>({ clave, titulo, opciones, modos, poner }: {
  clave: K
  titulo: string
  opciones: [Modos[K], string][]
  modos: Modos
  poner: (m: Modos) => void
}) {
  return (
    <div className="opcion">
      <span>{titulo}</span>
      <div className="grupo" role="group" aria-label={titulo}>
        {opciones.map(([v, t]) => <button key={v} type="button" aria-pressed={modos[clave] === v} onClick={() => poner({ ...modos, [clave]: v })}>{t}</button>)}
      </div>
    </div>
  )
}

export function PanelAjustes({ ajustes, cambiar }: { ajustes: Ajustes; cambiar: Cambiar }) {
  const poner = (modos: Modos) => cambiar((a) => ({ ...a, modos }))
  return (
    <div className="ajustes">
      <h3>Puntos calculados</h3>
      <Opcion clave="nodo" titulo="Nodo Norte" modos={ajustes.modos} poner={poner} opciones={[['verdadero', 'Verdadero'], ['medio', 'Medio']]} />
      <Opcion clave="lilith" titulo="Lilith" modos={ajustes.modos} poner={poner} opciones={[['verdadera', 'Verdadera'], ['media', 'Media']]} />
      <Opcion clave="partes" titulo="Fortuna e Infortunio" modos={ajustes.modos} poner={poner} opciones={[['fija', 'Día = noche'], ['secta', 'Día ≠ noche']]} />
      <h3>Orbes por aspecto</h3>
      <table>
        <thead><tr><th scope="col">Aspecto</th><th scope="col">Natal con Sol o Luna</th><th scope="col">Natal, demás</th><th scope="col">Máximo en tránsito</th></tr></thead>
        <tbody>
          {ASPECTOS.map((t) => {
            const o = ajustes.orbes.aspectos[t]
            const campo = (k: 'natalLuz' | 'natalDemas' | 'topeTransito', texto: string) => (
              <CampoOrbe
                valor={o[k]} vacio={k === 'topeTransito'} etiqueta={`${NOMBRE_ASPECTO[t]}: ${texto}`}
                alCambiar={(v) => cambiar((a) => ({ ...a, orbes: { ...a.orbes, aspectos: { ...a.orbes.aspectos, [t]: { ...a.orbes.aspectos[t], [k]: v } } } }))}
              />
            )
            return (
              <tr key={t}>
                <th scope="row">
                  <label className={`asp-${t}`}>
                    <input type="checkbox" checked={o.activo} onChange={() => cambiar((a) => ({ ...a, orbes: { ...a.orbes, aspectos: { ...a.orbes.aspectos, [t]: { ...o, activo: !o.activo } } } }))} />
                    <GlifoAspecto a={t} />{NOMBRE_ASPECTO[t]}
                  </label>
                </th>
                <td>{campo('natalLuz', 'natal con Sol o Luna')}</td><td>{campo('natalDemas', 'natal, demás')}</td><td>{campo('topeTransito', 'máximo en tránsito')}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
      <h3>Orbes en tránsito según el astro</h3>
      {GRUPOS.map(([g, t]) => (
        <label key={g} className="opcion"><span>{t}</span>
          <CampoOrbe valor={ajustes.orbes.orbeTransito[g]} etiqueta={`Orbe en tránsito: ${t}`}
            alCambiar={(v) => cambiar((a) => ({ ...a, orbes: { ...a.orbes, orbeTransito: { ...a.orbes.orbeTransito, [g]: v ?? 0 } } }))} />
        </label>
      ))}
      <button type="button" onClick={() => cambiar((a) => ({ ...a, modos: MODOS_INICIALES, orbes: ASPECTOS_INICIALES }))}>Restaurar valores iniciales</button>
    </div>
  )
}
