import initSwe3 from 'swe3wasm'
import { crearAgente } from './agente'
import { crearServidor } from './http'

const { CLAUDE_CODE_OAUTH_TOKEN: token = '', CHAT_CLAVE: clave = '', CLAUDE_MODEL: modelo, CLAUDE_EFFORT: esfuerzo } = process.env
if (!token) console.warn('Falta CLAUDE_CODE_OAUTH_TOKEN: el chat queda desactivado.')
if (clave.length < 12) console.warn('CHAT_CLAVE falta o tiene menos de 12 caracteres: el chat queda desactivado.')

const agente = token
  ? crearAgente(await initSwe3(), {
    token, modelo: modelo || 'claude-opus-5-6', esfuerzo: esfuerzo === 'low' || esfuerzo === 'high' ? esfuerzo : 'medium',
    carpeta: process.env.CARPETA_SESIONES || '/tmp/astral-chat',
  })
  : null
const servidor = crearServidor({ agente, clave })
servidor.listen(Number(process.env.PUERTO || 8787), process.env.DIRECCION || '127.0.0.1', () => console.log('Chat escuchando.'))
for (const s of ['SIGTERM', 'SIGINT'] as const) process.on(s, () => process.exit(0))
