import { expect, type Page } from '@playwright/test'

/** Perfil de la carta de referencia, inventada. */
export const PERFIL = {
  id: 'ref', nombre: 'Referencia', fecha: '1986-01-01', hora: '00:00:00', tipoHora: 'local', desfaseManual: null,
  lugar: { nombre: 'Bogotá, Colombia', lat: 4.61, lon: -74.08, zona: 'America/Bogota' },
  inicioTransito: '2027-01-01T00:00', lugarTransito: null,
}
export type Capas = { tn: boolean; tt: boolean; nn: boolean }

export async function abrir(page: Page, perfil: object = {}, ajustes: object | null = null) {
  await page.addInitScript(([p, a]) => {
    if (localStorage.getItem('carta-astral:perfiles')) return
    localStorage.setItem('carta-astral:perfiles', JSON.stringify({ formato: 'carta-astral', version: 1, perfiles: [p] }))
    if (a) localStorage.setItem('carta-astral:ajustes:2', JSON.stringify(a))
  }, [{ ...PERFIL, ...perfil }, ajustes] as const)
  await page.goto('/')
  await listo(page)
}
/** Con cuatro navegadores a la vez, arrancar el motor puede pasar de 5 s en un servidor pequeño. */
export const listo = (page: Page) => expect(page.locator('.linea-tiempo')).toHaveAttribute('data-listo', 'true', { timeout: 15_000 })
export const TODAS: Capas = { tn: true, tt: true, nn: true }
