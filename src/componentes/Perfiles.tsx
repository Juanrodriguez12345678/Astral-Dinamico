import { type Dispatch, type FormEvent, type SetStateAction, useEffect, useId, useMemo, useState } from 'react'
import { buscarCiudades, ciudadCercana, type Ciudad, leerCiudades } from '../core/ciudades'
import { leerDesfase, textoDesfase } from '../core/formato'
import { combinarPerfiles, exportarPerfiles, leerPerfiles, type LugarNombrado, type Perfil, resolverHora, type TipoHora } from '../core/perfil'
import { enZona } from '../tiempo'

let promesa: Promise<Ciudad[]> | null = null
function pedirCiudades(): Promise<Ciudad[]> {
  promesa ??= fetch('/ciudades.tsv').then(async (r) => {
    if (!r.ok) throw new Error('No se pudo leer la lista de ciudades.')
    const paises = new Intl.DisplayNames('es', { type: 'region' })
    return leerCiudades(await r.text(), (iso) => paises.of(iso) ?? iso)
  })
  promesa.catch(() => { promesa = null })
  return promesa
}

const ZONAS = Intl.supportedValuesOf('timeZone')
interface BorradorLugar { nombre: string; lat: string; lon: string; zona: string }
const aBorrador = (l: LugarNombrado | null): BorradorLugar =>
  l ? { nombre: l.nombre, lat: String(l.lat).replace('.', ','), lon: String(l.lon).replace('.', ','), zona: l.zona } : { nombre: '', lat: '', lon: '', zona: '' }

const numero = (t: string, max: number) => {
  const v = Number(t.trim().replace(',', '.').replace('−', '-'))
  return t.trim() !== '' && Number.isFinite(v) && Math.abs(v) <= max ? v : null
}
function aLugar(b: BorradorLugar): LugarNombrado | null {
  const lat = numero(b.lat, 90)
  const lon = numero(b.lon, 180)
  if (lat === null || lon === null || !enZona(0, b.zona).isValid || !b.zona) return null
  return { nombre: b.nombre.trim() || `${b.lat}, ${b.lon}`, lat, lon, zona: b.zona }
}

function SelectorLugar({ titulo, valor, alCambiar }: { titulo: string; valor: BorradorLugar; alCambiar: Dispatch<SetStateAction<BorradorLugar>> }) {
  const [ciudades, setCiudades] = useState<Ciudad[]>([])
  const [error, setError] = useState<string | null>(null)
  const [abierto, setAbierto] = useState(false)
  const [marcada, setMarcada] = useState(0)
  const id = useId()
  useEffect(() => {
    let vivo = true
    pedirCiudades().then((c) => vivo && setCiudades(c), (e: Error) => vivo && setError(e.message))
    return () => { vivo = false }
  }, [])
  const lista = useMemo(() => (abierto ? buscarCiudades(ciudades, valor.nombre) : []), [abierto, ciudades, valor.nombre])
  const elegir = (c: Ciudad) => {
    alCambiar(aBorrador({ nombre: [c.nombre, c.region, c.pais].filter(Boolean).join(', '), lat: c.lat, lon: c.lon, zona: c.zona }))
    setAbierto(false)
  }
  const coordenada = (k: 'lat' | 'lon', t: string) => {
    const b = { ...valor, [k]: t }
    const lat = numero(b.lat, 90)
    const lon = numero(b.lon, 180)
    alCambiar(b)
    if (lat === null || lon === null) return
    // La zona de la ciudad más cercana es una sugerencia; se puede cambiar. La lista puede estar cargando.
    pedirCiudades().then((c) => {
      const zona = ciudadCercana(c, lat, lon)?.zona
      if (zona) alCambiar((x) => (x.lat === b.lat && x.lon === b.lon ? { ...x, zona } : x))
    }, () => undefined)
  }
  return (
    <fieldset className="lugar">
      <legend>{titulo}</legend>
      <div className="buscador">
        <label>Ciudad
          <input
            type="text" role="combobox" aria-expanded={lista.length > 0} aria-controls={`${id}-lista`} autoComplete="off" placeholder="Ciudad, región o país"
            aria-activedescendant={lista.length ? `${id}-${marcada}` : undefined} value={valor.nombre}
            onChange={(e) => { alCambiar({ ...valor, nombre: e.target.value }); setAbierto(true); setMarcada(0) }}
            onBlur={() => setAbierto(false)}
            onKeyDown={(e) => {
              if (!lista.length) return
              if (e.key === 'ArrowDown') setMarcada((marcada + 1) % lista.length)
              else if (e.key === 'ArrowUp') setMarcada((marcada + lista.length - 1) % lista.length)
              else if (e.key === 'Enter') elegir(lista[marcada]!)
              else if (e.key === 'Escape') setAbierto(false)
              else return
              e.preventDefault()
            }}
          />
        </label>
        {lista.length > 0 && (
          <ul id={`${id}-lista`} role="listbox">
            {lista.map((c, i) => (
              <li key={`${c.nombre}${c.lat}${c.lon}`} id={`${id}-${i}`} role="option" aria-selected={i === marcada} onPointerDown={(e) => { e.preventDefault(); elegir(c) }}>
                {c.nombre}<small>{[c.region, c.pais].filter(Boolean).join(', ')}</small>
              </li>
            ))}
          </ul>
        )}
      </div>
      <label>Latitud<input type="text" inputMode="decimal" value={valor.lat} placeholder="norte +" onChange={(e) => coordenada('lat', e.target.value)} /></label>
      <label>Longitud<input type="text" inputMode="decimal" value={valor.lon} placeholder="este +" onChange={(e) => coordenada('lon', e.target.value)} /></label>
      <label className="ancho">Zona horaria<input type="text" list={`${id}-zonas`} value={valor.zona} placeholder="America/Bogota" onChange={(e) => alCambiar({ ...valor, zona: e.target.value })} /></label>
      <datalist id={`${id}-zonas`}>{ZONAS.map((z) => <option key={z} value={z} />)}</datalist>
      {error && <p className="error">{error} Escribe las coordenadas y la zona.</p>}
    </fieldset>
  )
}

export function FormularioPerfil({ inicial, alGuardar, alCancelar }: { inicial: Perfil | null; alGuardar: (p: Perfil) => void; alCancelar?: () => void }) {
  const [nombre, setNombre] = useState(inicial?.nombre ?? '')
  const [fecha, setFecha] = useState(inicial?.fecha ?? '')
  const [hora, setHora] = useState(inicial?.hora ?? '')
  const [tipoHora, setTipoHora] = useState<TipoHora>(inicial?.tipoHora ?? 'local')
  const [lugar, setLugar] = useState(() => aBorrador(inicial?.lugar ?? null))
  const [corregido, setCorregido] = useState(inicial?.desfaseManual != null ? textoDesfase(inicial.desfaseManual) : '')
  const [inicio, setInicio] = useState(inicial?.inicioTransito ?? '')
  const [otroLugar, setOtroLugar] = useState(inicial?.lugarTransito != null)
  const [lugarT, setLugarT] = useState(() => aBorrador(inicial?.lugarTransito ?? null))
  const [error, setError] = useState<string | null>(null)

  const l = aLugar(lugar)
  const manual = tipoHora === 'local' && corregido.trim() ? leerDesfase(corregido) : null
  const malDesfase = tipoHora === 'local' && corregido.trim() !== '' && manual === null
  const resuelta = l && fecha && hora ? resolverHora({ fecha, hora, tipoHora, desfaseManual: manual, lugar: l }) : null

  const enviar = (e: FormEvent) => {
    e.preventDefault()
    const lt = otroLugar ? aLugar(lugarT) : null
    if (!l) return setError('Elige una ciudad de la lista, o escribe latitud, longitud y zona horaria válidas.')
    if (malDesfase) return setError('El desfase corregido debe tener la forma −05:00.')
    if (!resuelta) return setError('La fecha u hora de nacimiento no es válida. Se admiten años entre 1200 y 2399.')
    if (otroLugar && !lt) return setError('El lugar del tránsito no es válido.')
    alGuardar({
      id: inicial?.id ?? crypto.randomUUID(), nombre: nombre.trim(), fecha, hora, tipoHora, desfaseManual: manual, lugar: l,
      inicioTransito: inicio || null, lugarTransito: lt,
    })
  }

  return (
    <form className="perfil" onSubmit={enviar}>
      <label className="ancho">Nombre<input type="text" required value={nombre} onChange={(e) => setNombre(e.target.value)} /></label>
      <label>Fecha de nacimiento<input type="date" required min="1200-01-11" max="2399-12-19" value={fecha} onChange={(e) => setFecha(e.target.value)} /></label>
      <label>Hora<input type="time" step={1} required value={hora} onChange={(e) => setHora(e.target.value)} /></label>
      <SelectorLugar titulo="Lugar de nacimiento" valor={lugar} alCambiar={setLugar} />
      <label>Tipo de hora
        <select value={tipoHora} onChange={(e) => setTipoHora(e.target.value as TipoHora)}>
          <option value="local">Local</option><option value="ut">UT</option><option value="lmt">LMT (hora media local)</option>
        </select>
      </label>
      {tipoHora === 'local' && (
        <label>Corregir desfase UTC<input type="text" value={corregido} placeholder={resuelta ? textoDesfase(resuelta.desfase) : '−05:00'} onChange={(e) => setCorregido(e.target.value)} /></label>
      )}
      <p className="ancho desfase" role="status">
        {resuelta ? <>Desfase aplicado: <b>UTC{textoDesfase(resuelta.desfase)}</b>. En UTC: {enZona(resuelta.ms, 'utc').toFormat('d LLL yyyy, HH:mm:ss')}.</> : 'El desfase aparecerá al completar fecha, hora y lugar.'}
      </p>
      {resuelta?.aviso && (
        <div className="ancho advertencia" role="alert">
          <p>{resuelta.aviso === 'ambigua'
            ? 'Esa hora ocurrió dos veces por un cambio de horario. Elige el desfase que corresponde:'
            : 'Esa hora no existió: los relojes la saltaron por un cambio de horario. Revisa la hora o elige un desfase:'}</p>
          <div className="grupo">{resuelta.opciones.map((o) => <button key={o} type="button" aria-pressed={resuelta.desfase === o} onClick={() => setCorregido(textoDesfase(o))}>UTC{textoDesfase(o)}</button>)}</div>
        </div>
      )}
      <label className="ancho">Fecha inicial del tránsito<input type="datetime-local" value={inicio} min="1200-01-11T00:00" max="2399-12-19T00:00" onChange={(e) => setInicio(e.target.value)} /><small>Vacía: el momento actual.</small></label>
      <label className="ancho casilla"><input type="checkbox" checked={otroLugar} onChange={(e) => setOtroLugar(e.target.checked)} />Usar otro lugar para el tránsito</label>
      {otroLugar && <SelectorLugar titulo="Lugar del tránsito" valor={lugarT} alCambiar={setLugarT} />}
      {error && <p className="ancho error" role="alert">{error}</p>}
      <div className="ancho acciones">
        <button type="submit" className="principal">{inicial ? 'Guardar cambios' : 'Crear perfil'}</button>
        {alCancelar && <button type="button" onClick={alCancelar}>Cancelar</button>}
      </div>
    </form>
  )
}

export function ImportarPerfiles({ perfiles, alImportar }: { perfiles: Perfil[]; alImportar: (p: Perfil[]) => void }) {
  const [mensaje, setMensaje] = useState<string | null>(null)
  return (
    <>
      <label className="boton-archivo">Importar JSON
        <input
          type="file" accept="application/json,.json"
          onChange={(e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            f?.text().then((t) => {
              const nuevos = leerPerfiles(t)
              const total = combinarPerfiles(perfiles, nuevos, () => crypto.randomUUID())
              setMensaje(`Perfiles nuevos: ${total.length - perfiles.length}.`)
              alImportar(total)
            }).catch((x: Error) => setMensaje(x.message))
          }}
        />
      </label>
      {mensaje && <span role="status">{mensaje}</span>}
    </>
  )
}

export function GestorPerfiles({ perfiles, actual, alElegir, alCambiar }: {
  perfiles: Perfil[]
  actual: string
  alElegir: (id: string) => void
  alCambiar: (p: Perfil[], actual?: string) => void
}) {
  const [editando, setEditando] = useState<Perfil | 'nuevo' | null>(null)
  const [borrando, setBorrando] = useState<string | null>(null)
  if (editando) {
    return (
      <FormularioPerfil
        inicial={editando === 'nuevo' ? null : editando} alCancelar={() => setEditando(null)}
        alGuardar={(p) => {
          alCambiar(perfiles.some((x) => x.id === p.id) ? perfiles.map((x) => (x.id === p.id ? p : x)) : [...perfiles, p], p.id)
          setEditando(null)
        }}
      />
    )
  }
  const exportar = () => {
    const url = URL.createObjectURL(new Blob([exportarPerfiles(perfiles)], { type: 'application/json' }))
    const a = document.createElement('a')
    a.href = url
    a.download = 'perfiles-carta-astral.json'
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  return (
    <div className="gestor">
      <ul>
        {perfiles.map((p) => (
          <li key={p.id} className={p.id === actual ? 'actual' : ''}>
            <div><b>{p.nombre}</b><small>{p.fecha}, {p.hora} · {p.lugar.nombre}</small></div>
            {borrando === p.id ? (
              <div className="grupo">
                <button type="button" className="peligro" onClick={() => { alCambiar(perfiles.filter((x) => x.id !== p.id)); setBorrando(null) }}>Borrar definitivamente</button>
                <button type="button" onClick={() => setBorrando(null)}>No</button>
              </div>
            ) : (
              <div className="grupo">
                {p.id !== actual && <button type="button" onClick={() => alElegir(p.id)}>Abrir</button>}
                <button type="button" aria-label={`Editar ${p.nombre}`} onClick={() => setEditando(p)}>Editar</button>
                <button type="button" aria-label={`Borrar ${p.nombre}`} onClick={() => setBorrando(p.id)}>Borrar</button>
              </div>
            )}
          </li>
        ))}
      </ul>
      <div className="acciones">
        <button type="button" className="principal" onClick={() => setEditando('nuevo')}>Nuevo perfil</button>
        <button type="button" onClick={exportar}>Exportar JSON</button>
        <ImportarPerfiles perfiles={perfiles} alImportar={(p) => alCambiar(p)} />
      </div>
    </div>
  )
}
