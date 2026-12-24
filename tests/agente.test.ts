import { existsSync, mkdtempSync, readdirSync } from 'node:fs'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, expect, test } from 'vitest'
import { ASPECTOS, type Astro, ASTROS_BUSCABLES, PUNTOS } from '../src/core/catalogo'
import type { Vista } from '../src/core/vista'
import { type Agente, crearAgente, type Evento } from '../servidor/src/agente'
import { aj, carta, modos, swe } from './referencia'

/*
 * El SDK real y su programa contra una API falsa: comprueba, sin llamar a Claude, que las herramientas
 * se ofrecen y se ejecutan, que la conversación continúa y que no queda nada al borrarla.
 */
type Pedido = { stream?: boolean; model: string; tools?: { name: string }[]; system: unknown; messages: { role: string; content: unknown }[] }
const pedidos: Pedido[] = []
const SAT = 'tn:saturno:sextil:jupiter'
const api = createServer(async (req, res) => {
  const trozos: Buffer[] = []
  for await (const t of req as AsyncIterable<Buffer>) trozos.push(t)
  if (!req.url?.startsWith('/v1/messages') || req.url.includes('count_tokens')) return void res.writeHead(404).end('{}')
  const p = JSON.parse(Buffer.concat(trozos).toString()) as Pedido
  pedidos.push(p)
  const historia = JSON.stringify(p.messages)
  const mover = historia.includes('LLÉVAME') && !historia.includes('tool_result')
  const bloque = mover
    ? [{ type: 'tool_use', id: `toolu_${pedidos.length}`, name: 'mcp__carta__mover_carta', input: {} }, { type: 'input_json_delta', partial_json: JSON.stringify({ fecha: '2027-04-12T17:24', aspecto: SAT }) }]
    : [{ type: 'text', text: '' }, { type: 'text_delta', text: 'Listo.' }]
  const uso = { input_tokens: 1, output_tokens: 1, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 }
  res.writeHead(200, { 'Content-Type': 'text/event-stream' })
  for (const e of [
    { type: 'message_start', message: { id: `msg_${pedidos.length}`, type: 'message', role: 'assistant', model: p.model, content: [], stop_reason: null, stop_sequence: null, usage: uso } },
    { type: 'content_block_start', index: 0, content_block: bloque[0] }, { type: 'content_block_delta', index: 0, delta: bloque[1] }, { type: 'content_block_stop', index: 0 },
    { type: 'message_delta', delta: { stop_reason: mover ? 'tool_use' : 'end_turn', stop_sequence: null }, usage: uso }, { type: 'message_stop' },
  ]) res.write(`event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`)
  res.end()
})

const carpeta = mkdtempSync(join(tmpdir(), 'astral-chat-'))
const rastros = () => (existsSync(join(carpeta, 'projects')) ? readdirSync(join(carpeta, 'projects'), { recursive: true }).filter((x) => String(x).endsWith('.jsonl')) : [])
let agente: Agente
beforeAll(async () => {
  await new Promise<void>((r) => api.listen(0, '127.0.0.1', r))
  agente = crearAgente(swe, { token: 'falso', modelo: 'claude-opus-5-6', esfuerzo: 'medium', carpeta, api: `http://127.0.0.1:${(api.address() as AddressInfo).port}` })
})
afterAll(() => { api.close() })

const vista = (): Vista => {
  const c = carta()
  return {
    ms: Date.UTC(2027, 0, 1), zona: 'UTC', natal: c.puntos, cuspides: c.casas.cuspides, modos, orbes: aj,
    capas: { tn: true, tt: false, nn: false }, visibles: { natal: [...PUNTOS], transito: [...ASTROS_BUSCABLES] as Astro[] },
    filtro: { astros: ['saturno'], aspectos: [...ASPECTOS], puntos: [...PUNTOS] }, partes: {}, foco: null,
  }
}

test('el agente mueve la carta, continúa la conversación y la olvida', async () => {
  const turno = async (mensaje: string, previa: string | null, natalPrevio: string | null) => {
    const eventos: Evento[] = []
    const r = await agente.responder({ previa, natalPrevio, mensaje, vista: vista(), corte: new AbortController(), emitir: (e) => eventos.push(e) })
    return { ...r, eventos }
  }
  const a = await turno('LLÉVAME a Saturno', null, null)
  expect(a.eventos).toEqual([
    { t: 'herramienta', nombre: 'mover_carta' }, { t: 'mover', ms: Date.UTC(2027, 3, 12, 17, 24), clave: SAT }, { t: 'texto', v: 'Listo.' },
  ])
  const primero = pedidos.find((p) => p.tools?.length)!
  // Ni terminal, ni archivos, ni web. El SDK añade un relleno sin efecto.
  expect(primero.tools!.map((t) => t.name).filter((n) => n !== 'DeferredToolPlaceholder').sort()).toEqual(['buscar_transitos', 'consultar_fecha', 'mover_carta', 'proximo_exacto'].map((n) => `mcp__carta__${n}`))
  expect(JSON.stringify(primero.system)).toContain('Eres un astrólogo')
  expect(JSON.stringify(pedidos.at(-1)!.messages)).toContain('La carta quedó en 2027-04-12T17:24')

  const b = await turno('¿Y qué significa?', a.conversacion, a.natal)
  expect(b.conversacion).toBe(a.conversacion)
  expect(b.eventos).toEqual([{ t: 'texto', v: 'Listo.' }])
  const historia = JSON.stringify(pedidos.at(-1)!.messages)
  expect(historia).toContain('LLÉVAME a Saturno')
  expect(historia.split('CARTA NATAL')).toHaveLength(2)

  expect(rastros()).toHaveLength(1)
  await agente.olvidar(a.conversacion)
  expect(rastros()).toEqual([])
}, 40_000)
