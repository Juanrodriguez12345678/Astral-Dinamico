import { mkdirSync } from 'node:fs'
import { createSdkMcpServer, deleteSession, query, type SdkMcpToolDefinition, tool } from '@anthropic-ai/claude-agent-sdk'
import { Muestras } from '../../src/core/busqueda'
import type { Swe } from '../../src/core/motor'
import type { Vista } from '../../src/core/vista'
import { contexto, crearHerramientas, DESCRIPCIONES, ENTRADAS, ErrorHerramienta, type Mover } from './herramientas'
import { INSTRUCCIONES } from './instrucciones'

export type Evento =
  | { t: 'texto'; v: string }
  | { t: 'herramienta'; nombre: string }
  | { t: 'mover'; ms: number; clave: string | null }
export interface Turno {
  /** Conversación del SDK que se continúa. */
  previa: string | null
  natalPrevio: string | null
  mensaje: string
  vista: Vista
  corte: AbortController
  emitir: (e: Evento) => void
}
export interface Agente {
  responder: (t: Turno) => Promise<{ conversacion: string; natal: string }>
  olvidar: (conversacion: string) => Promise<void>
}
/** Mensaje que se puede mostrar a la persona. */
export class ErrorAgente extends Error {}

const MOTIVOS: Record<string, string> = {
  authentication_failed: 'El token de la suscripción no es válido o venció. Genera otro con «claude setup-token».',
  oauth_org_not_allowed: 'La cuenta de Claude no permite este uso.',
  billing_error: 'La cuenta de Claude tiene un problema de facturación.',
  rate_limit: 'Se alcanzó el límite de uso de la suscripción. Prueba más tarde.',
  overloaded: 'Claude está saturado. Prueba de nuevo en un momento.',
  model_not_found: 'El modelo configurado no existe o la suscripción no lo incluye.',
}

export function crearAgente(swe: Swe, o: { token: string; modelo: string; esfuerzo: 'low' | 'medium' | 'high'; carpeta: string; api?: string }): Agente {
  const muestras = new Muestras(swe)
  // Las conversaciones viven aquí mientras duran; en el contenedor es memoria, no disco.
  mkdirSync(o.carpeta, { recursive: true })
  process.env.CLAUDE_CONFIG_DIR = o.carpeta
  const env = {
    PATH: process.env.PATH, HOME: o.carpeta, CLAUDE_CONFIG_DIR: o.carpeta, CLAUDE_CODE_OAUTH_TOKEN: o.token,
    CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1', CLAUDE_CODE_DISABLE_AUTO_MEMORY: '1',
    // Solo en pruebas: una API falsa en vez de la de Claude.
    ...(o.api ? { ANTHROPIC_BASE_URL: o.api } : {}),
  }
  return {
    async responder(t) {
      const c = contexto(swe, t.vista, t.natalPrevio, Date.now())
      const h = crearHerramientas(swe, muestras, t.vista, (m: Mover) => t.emitir({ t: 'mover', ...m }))
      const definir = <K extends keyof typeof ENTRADAS>(nombre: K): SdkMcpToolDefinition<(typeof ENTRADAS)[K]> =>
        tool(nombre, DESCRIPCIONES[nombre], ENTRADAS[nombre], async (e) => {
          t.emitir({ t: 'herramienta', nombre })
          try {
            return { content: [{ type: 'text', text: (h[nombre] as (x: typeof e) => string)(e) }] }
          } catch (err) {
            if (!(err instanceof ErrorHerramienta)) console.error(`Falló ${nombre}:`, err)
            return { isError: true, content: [{ type: 'text', text: err instanceof ErrorHerramienta ? err.message : 'La herramienta falló.' }] }
          }
        }, { alwaysLoad: true })
      const nombres = Object.keys(ENTRADAS) as (keyof typeof ENTRADAS)[]
      const q = query({
        prompt: `<pantalla>\n${c.texto}\n</pantalla>\n\n${t.mensaje}`,
        options: {
          abortController: t.corte, cwd: o.carpeta, env, model: o.modelo, effort: o.esfuerzo, systemPrompt: INSTRUCCIONES,
          // Solo existen las cuatro herramientas de la carta: ni archivos, ni terminal, ni web.
          tools: [], allowedTools: nombres.map((n) => `mcp__carta__${n}`), permissionMode: 'dontAsk',
          mcpServers: { carta: createSdkMcpServer({ name: 'carta', tools: nombres.map((n) => definir(n)) }) },
          strictMcpConfig: true, settingSources: [], skills: [], maxTurns: 14, includePartialMessages: true,
          ...(t.previa ? { resume: t.previa } : {}),
        },
      })
      let conversacion = t.previa
      let escrito = false
      let motivo: string | undefined
      try {
        for await (const m of q) {
          if (m.type === 'system' && m.subtype === 'init') conversacion = m.session_id
          else if (m.type === 'stream_event' && !m.parent_tool_use_id) {
            const e = m.event
            if (e.type === 'content_block_start' && e.content_block.type === 'text' && escrito) t.emitir({ t: 'texto', v: '\n\n' })
            if (e.type === 'content_block_delta' && e.delta.type === 'text_delta' && e.delta.text) {
              escrito = true
              t.emitir({ t: 'texto', v: e.delta.text })
            }
          } else if (m.type === 'assistant' && m.error) motivo = m.error
          else if (m.type === 'result') {
            if (m.is_error || m.subtype !== 'success') {
              console.error('El agente terminó con error:', m.subtype, motivo ?? '')
              throw new ErrorAgente((motivo && MOTIVOS[motivo]) || (m.subtype === 'error_max_turns' ? 'La pregunta necesitó demasiados pasos. Prueba con algo más concreto.' : 'Claude no pudo responder.'))
            }
            if (m.stop_reason === 'refusal') throw new ErrorAgente('Claude prefirió no responder a eso.')
          }
        }
      } catch (e) {
        // Una conversación que no llegó a empezar no se continúa: que no quede rastro.
        if (!t.previa && conversacion) await deleteSession(conversacion).catch(() => undefined)
        throw e
      }
      if (!conversacion) throw new ErrorAgente('Claude no pudo iniciar la conversación.')
      return { conversacion, natal: c.natal }
    },
    olvidar: (id) => deleteSession(id).catch(() => undefined),
  }
}
