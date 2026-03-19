import { NextRequest } from 'next/server'
import Anthropic from '@anthropic-ai/sdk'
import { supabaseAdmin } from '@/lib/supabase-server'
import { PROMPT_EDITOR, PROMPT_EDITOR_QUIRURGICO } from '@/lib/anthropic'
import { deployarWeb } from '@/lib/vercel'
import { inyectarScriptSeleccion } from '@/lib/seleccion'

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY })

type OpEdit =
  | { op: 'replace'; find: string; replace: string }
  | { op: 'rewrite' }

// Paso 1: Claude decide el tipo de operación mínima necesaria
async function clasificarCambio(html: string, instruccion: string): Promise<OpEdit> {
  const res = await client.messages.create({
    model: 'claude-sonnet-4-6',
    max_tokens: 800,
    system: PROMPT_EDITOR_QUIRURGICO,
    messages: [{
      role: 'user',
      content: `HTML:\n${html}\n\nINSTRUCCIÓN: "${instruccion}"`
    }]
  })

  const text = res.content[0].type === 'text' ? res.content[0].text.trim() : ''

  // Limpiar posible markdown
  const clean = text.replace(/^```[a-z]*\n?/i, '').replace(/```$/i, '').trim()

  try {
    const parsed = JSON.parse(clean) as OpEdit
    if (parsed.op === 'replace' && parsed.find && parsed.replace !== undefined) {
      return parsed
    }
    return { op: 'rewrite' }
  } catch {
    return { op: 'rewrite' }
  }
}

// Aplica un replace simple al HTML
function aplicarReplace(html: string, find: string, replace: string): string | null {
  if (!html.includes(find)) return null
  return html.replace(find, replace)
}

export async function POST(request: NextRequest) {
  const body = await request.json()
  const { proyectoId, instruccion } = body
  const encoder = new TextEncoder()

  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: string, data: Record<string, unknown>) => {
        controller.enqueue(
          encoder.encode(`data: ${JSON.stringify({ event, ...data })}\n\n`)
        )
      }

      try {
        const { data: proyecto } = await supabaseAdmin
          .from('proyectos')
          .select('*')
          .eq('id', proyectoId)
          .single()

        if (!proyecto?.html_actual) {
          send('error', { message: 'Proyecto sin HTML generado' })
          controller.close()
          return
        }

        // Paso 1: clasificar el cambio
        send('progress', { message: '🔍 Analizando qué hay que cambiar...' })
        const operacion = await clasificarCambio(proyecto.html_actual, instruccion)

        let htmlNuevo: string

        if (operacion.op === 'replace') {
          // Cambio quirúrgico: reemplazar texto exacto
          send('progress', { message: '✏️ Aplicando cambio puntual...' })

          const resultado = aplicarReplace(proyecto.html_actual, operacion.find, operacion.replace)

          if (resultado) {
            htmlNuevo = resultado
          } else {
            // Si no encontró el texto exacto, fallback a reescritura
            send('progress', { message: '⚠️ No encontré el texto exacto, reescribiendo...' })
            htmlNuevo = await reescribirCompleto(proyecto, instruccion, send)
          }

        } else {
          // Cambio estructural: reescritura completa con streaming
          send('progress', { message: '🛠️ Cambio estructural, reescribiendo la web...' })
          htmlNuevo = await reescribirCompleto(proyecto, instruccion, send)
        }

        htmlNuevo = inyectarScriptSeleccion(htmlNuevo)

        // Guardar historial
        await supabaseAdmin.from('cambios').insert({
          proyecto_id: proyectoId,
          instruccion,
          html_anterior: proyecto.html_actual,
          html_nuevo: htmlNuevo,
          version: (proyecto.version || 1) + 1
        })

        send('progress', { message: '🚀 Deployando a Vercel...' })

        const { url, deploymentId } = await deployarWeb(
          htmlNuevo,
          proyecto.nombre,
          proyecto.vercel_deployment_id
        )

        await supabaseAdmin
          .from('proyectos')
          .update({
            html_actual: htmlNuevo,
            vercel_url: url,
            vercel_deployment_id: deploymentId,
            version: (proyecto.version || 1) + 1,
            updated_at: new Date().toISOString()
          })
          .eq('id', proyectoId)

        send('done', { url })

      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Error interno'
        console.error('Error aplicando cambio:', err)
        send('error', { message })
      } finally {
        controller.close()
      }
    }
  })

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
    }
  })
}

// Reescritura completa con streaming (para cambios estructurales)
async function reescribirCompleto(
  proyecto: Record<string, string>,
  instruccion: string,
  send: (event: string, data: Record<string, unknown>) => void
): Promise<string> {
  let htmlNuevo = ''
  let chunkCount = 0

  const changeStream = client.messages.stream({
    model: 'claude-sonnet-4-6',
    max_tokens: 32000,
    system: PROMPT_EDITOR,
    messages: [{
      role: 'user',
      content: `HTML ACTUAL DE LA WEB:
${proyecto.html_actual}

INSTRUCCIÓN DEL DUEÑO DEL RESTAURANTE:
"${instruccion}"

DATOS DEL RESTAURANTE (para referencia):
- Nombre: ${proyecto.nombre}
- WhatsApp: ${proyecto.telefono || 'no provisto'}
- Dirección: ${proyecto.direccion || 'no provista'}

Aplicá el cambio y devolvé el HTML completo modificado.`
    }]
  })

  for await (const event of changeStream) {
    if (event.type === 'content_block_delta' && event.delta.type === 'text_delta') {
      htmlNuevo += event.delta.text
      chunkCount++
      if (chunkCount % 80 === 0) {
        send('tokens', { lineas: htmlNuevo.split('\n').length })
      }
    }
  }

  if (!htmlNuevo) throw new Error('No se generó HTML')
  return htmlNuevo
}
