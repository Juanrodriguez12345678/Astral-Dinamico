import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { buscarExacta } from './buscador'
import { type Movimiento, useChat } from './chat'
import { ControlTiempo } from './componentes/ControlTiempo'
import { Dialogo } from './componentes/Dialogo'
import { crearConsulta, LineaTiempo } from './componentes/LineaTiempo'
import { PanelAjustes } from './componentes/Ajustes'
import { type Cambiar, estadoAspecto, PanelAspectos, TablaPosiciones } from './componentes/Paneles'
import { PanelChat } from './componentes/PanelChat'
import { FormularioPerfil, GestorPerfiles, ImportarPerfiles } from './componentes/Perfiles'
import { Rueda } from './componentes/Rueda'
import { aspectosNatales, aspectosTransito, aspectosTransitoNatal } from './core/aspectos'
import { type Astro, NOMBRE, NOMBRE_ASPECTO, type Punto, PUNTOS } from './core/catalogo'
import { textoDesfase, textoLongitud, textoOrbe } from './core/formato'
import { casaDe, cartaNatal, limitarMs, type Swe, transito as calcularTransito } from './core/motor'
import { lugarDeTransito, msInicial, type Perfil, resolverHora } from './core/perfil'
import { textoTransitos } from './core/texto'
import { elegir, enOrbe, type Vista } from './core/vista'
import { type Ajustes, cargarAjustes, cargarPerfiles, type Escala, type Foco, focoAspecto, guardarAjustes, guardarPerfiles, MITAD, type Panel } from './estado'
import { enZona, pasoTeclado } from './tiempo'

const PANELES: [Panel, string][] = [['posiciones', 'Posiciones'], ['aspectos', 'Aspectos'], ['linea', 'Línea de tiempo'], ['chat', 'Chat']]

export function App({ swe }: { swe: Swe }) {
  const [{ perfiles, actual }, setDatos] = useState(() => {
    const c = cargarPerfiles()
    return { perfiles: c.perfiles, actual: c.perfiles.find((p) => p.id === c.ultimo)?.id ?? c.perfiles[0]?.id ?? null }
  })
  const [ajustes, setAjustes] = useState(cargarAjustes)
  useEffect(() => guardarAjustes(ajustes), [ajustes])
  useEffect(() => { document.documentElement.dataset.tema = ajustes.tema }, [ajustes.tema])

  const guardar = (lista: Perfil[], id: string | null) => {
    const valido = lista.find((p) => p.id === id)?.id ?? lista[0]?.id ?? null
    guardarPerfiles(lista, valido)
    setDatos({ perfiles: lista, actual: valido })
  }
  const perfil = perfiles.find((p) => p.id === actual)
  if (!perfil) {
    return (
      <main className="bienvenida">
        <h1>Carta astral dinámica</h1>
        <p>Crea un perfil con los datos de nacimiento. Se guardan solo en este navegador. Si usas el chat, se envían a Claude las posiciones de la carta, sin tu nombre ni tu lugar de nacimiento.</p>
        <FormularioPerfil inicial={null} alGuardar={(p) => guardar([p], p.id)} />
        <div className="acciones"><ImportarPerfiles perfiles={[]} alImportar={(l) => guardar(l, null)} /></div>
      </main>
    )
  }
  return (
    <Explorador
      // Al cambiar de perfil o editarlo, el tiempo vuelve a su fecha inicial.
      key={JSON.stringify(perfil)} swe={swe} perfil={perfil} perfiles={perfiles} guardar={guardar} ajustes={ajustes} cambiar={setAjustes}
    />
  )
}

function Explorador({ swe, perfil, perfiles, guardar, ajustes, cambiar }: {
  swe: Swe
  perfil: Perfil
  perfiles: Perfil[]
  guardar: (l: Perfil[], id: string | null) => void
  ajustes: Ajustes
  cambiar: Cambiar
}) {
  const lugarT = lugarDeTransito(perfil)
  const zona = lugarT.zona
  const [inicio] = useState(() => msInicial(perfil, Date.now()))
  const [{ ms, centro, escala }, setTiempo] = useState<{ ms: number; centro: number; escala: Escala }>({ ms: inicio, centro: inicio, escala: 'anio' })
  const [marcha, setMarcha] = useState<-1 | 0 | 1>(0)
  const [velocidad, setVelocidad] = useState(86_400_000)
  const [encima, setEncima] = useState<Foco>(null)
  const [fijo, setFijo] = useState<Foco>(null)
  const [dialogo, setDialogo] = useState<'perfiles' | 'ajustes' | null>(null)
  const [buscando, setBuscando] = useState(false)
  const [aviso, setAviso] = useState<string | null>(null)
  const [copiado, setCopiado] = useState<string | null>(null)
  const foco = encima ?? fijo

  const { modos } = ajustes
  const nacimiento = useMemo(() => resolverHora(perfil)!, [perfil])
  const carta = useMemo(() => cartaNatal(swe, nacimiento.ms, perfil.lugar, modos), [swe, nacimiento, perfil, modos])
  const natal = useMemo(() => elegir(carta.puntos, ajustes.natal), [carta, ajustes.natal])
  const partesActivas = escala === 'dia'
  const todos = useMemo(() => calcularTransito(swe, ms, modos, partesActivas ? lugarT : null), [swe, ms, modos, partesActivas, lugarT])
  const transito = useMemo(() => elegir<Astro>(todos, ajustes.transito), [todos, ajustes.transito])
  const fijos = useMemo(() => (ajustes.capas.nn ? aspectosNatales(natal, ajustes.orbes) : []), [ajustes.capas.nn, ajustes.orbes, natal])
  const aspectos = useMemo(() => [
    ...(ajustes.capas.tn ? aspectosTransitoNatal(transito, natal, ajustes.orbes) : []),
    ...(ajustes.capas.tt ? aspectosTransito(transito, ajustes.orbes) : []),
    ...fijos,
  ].sort((a, b) => a.orbe - b.orbe), [transito, natal, ajustes.orbes, ajustes.capas.tn, ajustes.capas.tt, fijos])
  const objetivos = useMemo(() => PUNTOS.map((punto) => ({ punto, lon: carta.puntos[punto].lon })), [carta])

  const irA = useCallback((m: number) => {
    const n = limitarMs(m)
    setAviso(null)
    setTiempo((t) => ({ ...t, ms: n, centro: n }))
  }, [])
  const deslizar = useCallback((m: number) => {
    setMarcha(0)
    setAviso(null)
    setTiempo((t) => ({ ...t, ms: limitarMs(Math.round(m / 60_000) * 60_000) }))
  }, [])
  const irAExacta = useCallback((m: number, clave: string) => {
    setMarcha(0)
    setFijo(focoAspecto(clave))
    cambiar((a) => (a.capas.tn ? a : { ...a, capas: { ...a.capas, tn: true } }))
    irA(m)
  }, [irA, cambiar])
  const mostrar = useCallback((m: Movimiento) => {
    if (m.clave) irAExacta(m.ms, m.clave)
    else {
      setMarcha(0)
      irA(m.ms)
    }
  }, [irA, irAExacta])
  const valida = useCallback(({ ms, clave }: Movimiento) =>
    ms === limitarMs(ms) && (clave === null || enOrbe(swe, { natal: carta.puntos, modos, orbes: ajustes.orbes }, clave, ms)), [swe, carta, modos, ajustes.orbes])
  const chat = useChat((): Vista => ({
    ms, zona, natal: carta.puntos, cuspides: carta.casas.cuspides, modos, orbes: ajustes.orbes, capas: ajustes.capas,
    visibles: { natal: ajustes.natal, transito: partesActivas ? ajustes.transito : ajustes.transito.filter((p) => p !== 'fortuna' && p !== 'infortunio') },
    filtro: ajustes.filtro, partes: elegir<'fortuna' | 'infortunio'>(todos, ['fortuna', 'infortunio']), foco: fijo,
  }), mostrar)
  const fijar = useCallback((f: Foco) => setFijo((x) => (x === f ? null : f)), [])

  useEffect(() => {
    if (!marcha) return
    let previo = performance.now()
    let id = requestAnimationFrame(function paso(t) {
      const dt = Math.min(100, Math.max(0, t - previo))
      previo = t
      setTiempo((e) => {
        const n = limitarMs(e.ms + (marcha * dt * velocidad) / 1000)
        return { ...e, ms: n, centro: Math.abs(n - e.centro) > MITAD[e.escala] ? n : e.centro }
      })
      id = requestAnimationFrame(paso)
    })
    return () => cancelAnimationFrame(id)
  }, [marcha, velocidad])

  const conRaton = useRef(false)
  useEffect(() => {
    // Un botón pulsado con el ratón conserva el foco; ahí el espacio debe reproducir, no repetir el botón.
    const puntero = () => { conRaton.current = true }
    const tecla = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement
      if (e.key === 'Tab') conRaton.current = false
      if (dialogo || e.ctrlKey || e.metaKey || e.altKey) return
      const rango = el instanceof HTMLInputElement && (el.type === 'range' || el.type === 'checkbox')
      if (el.matches('input, select, textarea') && !rango) return
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        const dir = e.key === 'ArrowRight' ? 1 : -1
        setMarcha(0)
        setAviso(null)
        setTiempo((t) => {
          const n = limitarMs(pasoTeclado(t.ms, t.escala, dir, zona))
          return { ...t, ms: n, centro: n }
        })
      } else if (e.key === ' ') {
        if (!conRaton.current && el.matches('button, input[type=checkbox]')) return
        setMarcha((m) => (m ? 0 : 1))
      } else if (e.key === 'Escape') {
        setFijo(null)
        return
      } else return
      e.preventDefault()
    }
    const soltar = (e: KeyboardEvent) => {
      if (e.key === ' ' && !dialogo && conRaton.current && (e.target as HTMLElement).matches('button, input[type=checkbox]')) e.preventDefault()
    }
    addEventListener('pointerdown', puntero)
    addEventListener('keydown', tecla)
    addEventListener('keyup', soltar)
    return () => {
      removeEventListener('pointerdown', puntero)
      removeEventListener('keydown', tecla)
      removeEventListener('keyup', soltar)
    }
  }, [dialogo, zona])

  const corte = useRef<AbortController | null>(null)
  useEffect(() => () => corte.current?.abort(), [])
  const saltarExacta = (dir: 1 | -1) => {
    corte.current?.abort()
    corte.current = new AbortController()
    setMarcha(0)
    setAviso(null)
    setBuscando(true)
    buscarExacta(crearConsulta(ajustes, objetivos, modos), ms, dir, corte.current.signal).then((r) => {
      setBuscando(false)
      if (r) irAExacta(r.ms, r.clave)
      else setAviso(`No hay aspectos exactos en los 10 años ${dir > 0 ? 'siguientes' : 'anteriores'} con los filtros actuales.`)
    }, (e: Error) => {
      setBuscando(false)
      setAviso(e.message)
    })
  }

  const copiar = () => {
    const texto = textoTransitos({
      nombre: perfil.nombre, carta, natal, transito, aspectos,
      nacimiento: `${enZona(nacimiento.ms, 'utc').toFormat('yyyy-MM-dd HH:mm:ss')} UTC, ${perfil.lugar.nombre}`,
      fecha: `${enZona(ms, zona).toFormat('yyyy-MM-dd HH:mm')} UTC${textoDesfase(enZona(ms, zona).offset)}`, lugar: lugarT.nombre,
    })
    navigator.clipboard.writeText(texto).then(() => setCopiado('Copiado'), () => setCopiado('No se pudo copiar')).then(() => setTimeout(() => setCopiado(null), 1800))
  }

  const detalle = () => {
    if (!foco) return <span className="tenue">Pasa por un astro o un aspecto para ver su detalle. Un clic lo deja fijo.</span>
    if (foco.startsWith('a:')) {
      const a = aspectos.find((x) => focoAspecto(x.clave) === foco)
      if (!a) {
        const [, , x, t, y] = foco.split(':') as [string, string, Punto, keyof typeof NOMBRE_ASPECTO, Punto]
        return <><b>{NOMBRE[x]} {NOMBRE_ASPECTO[t]} {NOMBRE[y]}</b> fuera de orbe en esta fecha</>
      }
      const lado = { tn: ['en tránsito', 'natal'], tt: ['en tránsito', 'en tránsito'], nn: ['natal', 'natal'] }[a.capa]
      return <><b>{NOMBRE[a.a]} {lado[0]} {NOMBRE_ASPECTO[a.tipo]} {NOMBRE[a.b]} {lado[1]}</b> orbe {textoOrbe(a.orbe)} de {textoOrbe(a.orbeMax)}{a.estado && `, ${estadoAspecto(a)}`}</>
    }
    const esNatal = foco.startsWith('n:')
    const p = foco.slice(2) as Punto
    const pos = esNatal ? natal[p] : transito[p as Astro]
    if (!pos) return null
    const n = aspectos.filter((a) => (esNatal ? (a.capa !== 'tt' && a.b === p) || (a.capa === 'nn' && a.a === p) : (a.capa !== 'nn' && a.a === p) || (a.capa === 'tt' && a.b === p))).length
    return <><b>{NOMBRE[p]} {esNatal ? 'natal' : 'en tránsito'}</b> {textoLongitud(pos.lon, true)}, casa {casaDe(carta.casas.cuspides, pos.lon)}, {n === 1 ? '1 aspecto' : `${n} aspectos`}</>
  }

  return (
    <div className="app">
      <header className="barra-superior">
        <h1>{perfil.nombre}</h1>
        <span className="tenue">{enZona(nacimiento.ms + nacimiento.desfase * 60_000, 'utc').toFormat('d LLL yyyy, HH:mm')} · {perfil.lugar.nombre}</span>
        {carta.casas.porfirio && <span className="advertencia" role="alert">Placidus no existe en esta latitud: se usan casas Porfirio.</span>}
        <span className="estira" />
        <div className="grupo" role="group" aria-label="Paneles">
          {PANELES.map(([p, t]) => (
            <button key={p} type="button" aria-pressed={ajustes.paneles[p]} title={`${ajustes.paneles[p] ? 'Ocultar' : 'Mostrar'} ${t.toLowerCase()}`}
              onClick={() => cambiar((a) => ({ ...a, paneles: { ...a.paneles, [p]: !a.paneles[p] } }))}>{t}</button>
          ))}
        </div>
        <button type="button" onClick={copiar}>{copiado ?? 'Copiar tránsitos'}</button>
        <button type="button" onClick={() => setDialogo('ajustes')}>Ajustes</button>
        <button type="button" onClick={() => setDialogo('perfiles')}>Perfiles</button>
        <button type="button" onClick={() => cambiar((a) => ({ ...a, tema: a.tema === 'oscuro' ? 'claro' : 'oscuro' }))}>{ajustes.tema === 'oscuro' ? 'Tema claro' : 'Tema oscuro'}</button>
      </header>
      <main className="tablero">
        {ajustes.paneles.posiciones && <section className="panel panel-posiciones" aria-label="Posiciones">
          <div className="desplaza">
            <TablaPosiciones natal={false} puntos={todos} cuspides={carta.casas.cuspides} visibles={ajustes.transito} partesActivas={partesActivas} cambiar={cambiar} foco={foco} alEntrar={setEncima} alFijar={fijar} />
            <TablaPosiciones natal puntos={carta.puntos} cuspides={carta.casas.cuspides} visibles={ajustes.natal} partesActivas={partesActivas} cambiar={cambiar} foco={foco} alEntrar={setEncima} alFijar={fijar} />
          </div>
        </section>}
        <div className="centro">
          <Rueda casas={carta.casas} natal={natal} transito={transito} aspectos={aspectos} foco={foco} alEntrar={setEncima} alFijar={fijar} />
          <p className="detalle" data-prueba="detalle">{detalle()}</p>
          <ControlTiempo
            ms={ms} centro={centro} escala={escala} zona={zona} lugar={lugarT.nombre.split(',')[0]!} marcha={marcha} velocidad={velocidad} buscando={buscando} aviso={aviso}
            deslizar={deslizar} recentrar={() => setTiempo((t) => ({ ...t, centro: t.ms }))} irA={irA}
            ponerEscala={(e) => setTiempo((t) => ({ ...t, escala: e, centro: t.ms }))} ponerMarcha={setMarcha} ponerVelocidad={setVelocidad}
            irAInicio={() => irA(inicio)} saltarExacta={saltarExacta}
          />
        </div>
        {ajustes.paneles.aspectos && <section className="panel panel-aspectos" aria-label="Aspectos activos">
          <h2>Aspectos activos</h2>
          <div className="desplaza"><PanelAspectos aspectos={aspectos} ajustes={ajustes} cambiar={cambiar} foco={foco} alEntrar={setEncima} alFijar={fijar} /></div>
        </section>}
        {ajustes.paneles.chat && <PanelChat chat={chat} zona={zona} valida={valida} irA={mostrar} />}
      </main>
      {/* Oculta, no desmontada: conserva el rango elegido. */}
      <div hidden={!ajustes.paneles.linea}><LineaTiempo natal={objetivos} ajustes={ajustes} cambiar={cambiar} zona={zona} inicio={inicio} foco={foco} irA={irAExacta} alEntrar={setEncima} ms={ms} /></div>
      <footer>Efemérides: Swiss Ephemeris, © Astrodienst AG (AGPL). Ciudades: GeoNames (CC BY 4.0).</footer>
      {dialogo === 'ajustes' && <Dialogo titulo="Ajustes" alCerrar={() => setDialogo(null)}><PanelAjustes ajustes={ajustes} cambiar={cambiar} /></Dialogo>}
      {dialogo === 'perfiles' && (
        <Dialogo titulo="Perfiles" alCerrar={() => setDialogo(null)}>
          <GestorPerfiles perfiles={perfiles} actual={perfil.id} alElegir={(id) => guardar(perfiles, id)} alCambiar={(l, id) => guardar(l, id ?? perfil.id)} />
        </Dialogo>
      )}
    </div>
  )
}
