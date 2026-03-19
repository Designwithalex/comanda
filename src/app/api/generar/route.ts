import { NextRequest } from 'next/server'
import Anthropic from '@anthropic-ai/sdk'
import { supabaseAdmin } from '@/lib/supabase-server'
import { generarBriefDiseno, generarContenido, PROMPT_CODIGO } from '@/lib/anthropic'
import { deployarWeb } from '@/lib/vercel'
import { inyectarScriptSeleccion } from '@/lib/seleccion'

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY })

export async function POST(request: NextRequest) {
  const body = await request.json()
  const { proyectoId } = body

  const encoder = new TextEncoder()

  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: string, data: Record<string, unknown>) => {
        controller.enqueue(
          encoder.encode(`data: ${JSON.stringify({ event, ...data })}\n\n`)
        )
      }

      try {
        // 1. Buscar proyecto
        const { data: proyecto, error } = await supabaseAdmin
          .from('proyectos')
          .select('*, archivos(*)')
          .eq('id', proyectoId)
          .single()

        if (error || !proyecto) {
          send('error', { message: 'Proyecto no encontrado' })
          controller.close()
          return
        }

        const archivos = proyecto.archivos || []
        const fotosUrls = archivos
          .filter((a: { tipo: string }) => a.tipo === 'foto')
          .map((a: { url: string }) => a.url)
        const pdfUrl = archivos.find((a: { tipo: string }) => a.tipo === 'menu_pdf')?.url

        const datos = {
          nombre: proyecto.nombre,
          tipoCocina: proyecto.tipo_cocina,
          descripcion: proyecto.descripcion,
          ciudad: proyecto.ciudad,
          direccion: proyecto.direccion,
          telefono: proyecto.telefono,
          horarios: proyecto.horarios,
          platos: proyecto.platos,
          precioPromedio: proyecto.precio_promedio,
          redes: proyecto.redes,
          estilo: proyecto.estilo
        }

        // 2. Agentes 1 y 2 en paralelo
        send('progress', { message: '🎨 Analizando estilo visual y generando contenido...', step: 1 })
        const [briefDiseno, contenidoJSON] = await Promise.all([
          generarBriefDiseno(datos, fotosUrls, proyecto.referencias_webs || []),
          generarContenido(datos, pdfUrl)
        ])

        // 3. Agente 3: HTML con streaming
        send('progress', { message: '🛠️ Escribiendo el HTML completo...', step: 2 })

        const fotosLista = fotosUrls.length > 0
          ? `\nFOTOS DISPONIBLES (usarlas en el orden que tenga más sentido):\n${fotosUrls.map((url: string, i: number) => `- Foto ${i + 1}: ${url}`).join('\n')}`
          : '\nNo hay fotos del local. Usar imágenes de Unsplash relevantes al tipo de cocina.'

        let html = ''
        let chunkCount = 0

        const htmlStream = client.messages.stream({
          model: 'claude-sonnet-4-6',
          max_tokens: 32000,
          system: PROMPT_CODIGO,
          messages: [{
            role: 'user',
            content: `Generá el HTML completo para la web del restaurante.

BRIEF DE DISEÑO:
${briefDiseno}

CONTENIDO JSON:
${contenidoJSON}

DIRECCIÓN PARA GOOGLE MAPS: ${datos.direccion || datos.ciudad}
NÚMERO WHATSAPP: ${datos.telefono?.replace(/\D/g, '') || '5491100000000'}
${fotosLista}`
          }]
        })

        for await (const event of htmlStream) {
          if (
            event.type === 'content_block_delta' &&
            event.delta.type === 'text_delta'
          ) {
            html += event.delta.text
            chunkCount++
            // Enviar progreso cada 80 chunks (~400 tokens aprox)
            if (chunkCount % 80 === 0) {
              const lineas = html.split('\n').length
              send('tokens', { lineas, chars: html.length })
            }
          }
        }

        if (!html) throw new Error('No se generó HTML')
        if (/<body[^>]*>\s*<\/body>/i.test(html)) {
          throw new Error('HTML generado con body vacío')
        }

        html = inyectarScriptSeleccion(html)

        // 4. Deploy a Vercel
        send('progress', { message: '🚀 Deployando a Vercel...', step: 3 })
        const { url, deploymentId } = await deployarWeb(html, proyecto.nombre)

        // 5. Guardar en Supabase
        await supabaseAdmin
          .from('proyectos')
          .update({
            html_actual: html,
            vercel_url: url,
            vercel_deployment_id: deploymentId,
            estado: 'listo',
            updated_at: new Date().toISOString()
          })
          .eq('id', proyectoId)

        send('done', { url, proyectoId })

      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Error interno'
        console.error('Error generando web:', err)
        if (proyectoId) {
          await supabaseAdmin
            .from('proyectos')
            .update({ estado: 'error' })
            .eq('id', proyectoId)
        }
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
