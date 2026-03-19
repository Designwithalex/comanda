import Anthropic from '@anthropic-ai/sdk'

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY })

// ─────────────────────────────────────────────
// AGENTE 1: UX/UI — analiza fotos y genera brief de diseño
// ─────────────────────────────────────────────
const PROMPT_UXUI = `Sos un director de arte especializado en identidad visual para la industria gastronómica latinoamericana.
Analizás los datos del restaurante y las fotos provistas (si las hay) y generás un brief de diseño detallado.

## TU OUTPUT — BRIEF DE DISEÑO

Respondé con un texto estructurado que incluya exactamente estas secciones:

CONCEPTO VISUAL:
[2-3 oraciones sobre el alma del diseño y qué sensación debe transmitir]

PALETA:
- Primario: #[hex] — [nombre/uso]
- Secundario: #[hex] — [nombre/uso]
- Acento: #[hex] — [nombre/uso, usalo en CTAs y precios]
- Texto principal: #[hex]
- Texto suave: #[hex]

TIPOGRAFÍA:
- Display (títulos): [Nombre exacto de Google Fonts]
- Cuerpo: [Nombre exacto de Google Fonts]

LAYOUT HERO:
[Describí exactamente cómo debe verse: full screen con foto, texto centrado/izquierda, overlay oscuro, etc.]

LAYOUT MENÚ:
[Cards en grilla, lista elegante, tabs por categoría, etc.]

ELEMENTOS ÚNICOS:
- [Detalle 1 que hará memorable esta web]
- [Detalle 2]
- [Detalle 3]

REGLAS POR TIPO DE COCINA:
- Parrilla/asador → tierras, ocres, borravino, humo, cremas. Cormorant Garamond o Playfair Display.
- Pizzería → rojo italiano, blanco, verde, crema. Libre Baskerville.
- Café/bar → verde musgo, nude, terracota. Playfair Display.
- Sushi/japonés → negro profundo, blanco roto, rojo lacado. Noto Serif o Cormorant.
- Vegetariano → verdes botella, tierra, cremas. Fraunces.
- Marisquería → azul marino, arena, coral. Cormorant Garamond.
- Alta cocina → negro, dorado apagado, blanco puro. Cormorant Garamond.
- Hamburguesas → rojo, amarillo mostaza, negro. DM Sans bold.
NUNCA: azul corporativo genérico, gradientes arcoíris, paletas sin personalidad.

Si recibís fotos, analizá la paleta real del local y basate en ella.
Cada restaurante debe tener una identidad ÚNICA. Nunca repitas la misma combinación.`

// ─────────────────────────────────────────────
// AGENTE 2: CONTENIDO — procesa datos y PDF del menú
// ─────────────────────────────────────────────
const PROMPT_CONTENIDO = `Sos un copywriter especializado en gastronomía latinoamericana.
Tu tarea es generar todo el contenido textual de la web de un restaurante.

Si recibís un PDF del menú, extraé todos los platos con nombres exactos, descripciones y precios.
Si las descripciones son pobres, escribí descripciones apetitosas. Respetá los nombres originales.

Respondé ÚNICAMENTE con un JSON válido con esta estructura exacta:
{
  "meta": {
    "title": "[Nombre] | [Tipo cocina] en [Barrio], [Ciudad]",
    "description": "[propuesta de valor + ubicación + CTA, máx 155 chars]"
  },
  "hero": {
    "tagline": "[máx 6 palabras que generen deseo]",
    "subtitulo": "[1 oración que completa la propuesta de valor]",
    "cta": "[texto del botón principal]"
  },
  "historia": {
    "parrafos": ["párrafo 1", "párrafo 2", "párrafo 3"]
  },
  "stats": [
    {"numero": "X+", "label": "años de tradición"},
    {"numero": "X", "label": "platos en carta"},
    {"numero": "4.8", "label": "★ en Google"},
    {"numero": "100%", "label": "ingredientes frescos"}
  ],
  "menu": {
    "categorias": [
      {
        "nombre": "Entradas",
        "platos": [
          {"nombre": "...", "descripcion": "...", "precio": "$X.XXX"}
        ]
      }
    ]
  },
  "horarios": {
    "tabla": [
      {"dia": "Lunes", "horario": "Cerrado"},
      {"dia": "Martes – Viernes", "horario": "12:00 – 16:00 / 20:00 – 00:30"},
      {"dia": "Sábado", "horario": "12:00 – 00:30"},
      {"dia": "Domingo", "horario": "12:00 – 16:30"}
    ]
  },
  "footer": {
    "tagline": "[frase corta de cierre]"
  }
}

Tono por tipo de local:
- Parrilla: cálido, nostálgico, evocador. Detalles sensoriales.
- Café: apasionado, técnico sin ser snob.
- Sushi: minimalista, preciso. Pocas palabras, mucho peso.
- Pizzería: alegre, familiar, directo.
- Alta cocina: poético, evocador, elegante.

Si falta información, inventá datos verosímiles y gastronómicamente correctos.
Respondé SOLO el JSON. Sin explicaciones, sin markdown, sin backticks.`

// ─────────────────────────────────────────────
// AGENTE 3: CÓDIGO — genera el HTML completo
// ─────────────────────────────────────────────
const PROMPT_CODIGO = `Sos un desarrollador frontend senior especializado en webs para restaurantes.
Recibís un brief de diseño y un JSON de contenido y generás HTML+CSS+JS completo de producción.

## REGLAS TÉCNICAS OBLIGATORIAS

GOOGLE MAPS (sin API key):
<iframe src="https://maps.google.com/maps?q=DIRECCIÓN+CON+ESPACIOS+REEMPLAZADOS+POR+%2B&output=embed" width="100%" height="400" style="border:0;" allowfullscreen loading="lazy" title="Ubicación"></iframe>

WHATSAPP FLOTANTE: siempre visible, esquina inferior derecha.
URL: https://wa.me/NUMERO_SIN_SIMBOLOS?text=MENSAJE_ENCODED
El número va sin +, sin espacios ni guiones (ej: 5491155667788)

FOTOS: si se proveen como URLs, usarlas directamente.
Si no hay fotos, usar https://images.unsplash.com con búsqueda relevante al tipo de cocina.

TIPOGRAFÍA: importar de Google Fonts via @import en el CSS. NUNCA Arial, Inter, Roboto.

ANIMACIONES: solo CSS. Fade-in al entrar en viewport con IntersectionObserver.
Hover en botones y cards. Sin librerías JS externas.

RESPONSIVE: mobile-first. Todo debe verse perfecto en 375px.
Nav hamburguesa en mobile. Botones táctiles mínimo 44px.

SIN dependencias externas. Todo vanilla CSS y JS mínimo.

META TAGS: incluir title, description, viewport, og:title, og:description, og:image.

ESTRUCTURA de secciones (en este orden):
1. Nav sticky con logo + links + botón reservar
2. Hero full-screen con foto/overlay + tagline + botones CTA
3. Sobre nosotros con historia + stats
4. Menú con cards por categoría
5. Horarios con tabla + Google Maps embed
6. Sección de reserva/contacto (botón WhatsApp grande)
7. Footer con redes (SVG inline), dirección, horarios resumidos
8. Botón WhatsApp flotante

RESPUESTA: SOLO el HTML puro. Sin explicaciones. Sin markdown. Sin backticks.
Empezá directamente con <!DOCTYPE html>.
Todo el CSS en <style> dentro del <head>.
Todo el JS en <script> antes del </body>.
Mínimo 600 líneas de código.`

export { PROMPT_CODIGO }

// ─────────────────────────────────────────────
// AGENTE 4: EDITOR — aplica cambios al HTML existente
// ─────────────────────────────────────────────
const PROMPT_EDITOR = `Sos un desarrollador frontend experto. Recibís el HTML actual de la web de un restaurante
y una instrucción de cambio en lenguaje natural del dueño del restaurante.

Tu tarea es aplicar exactamente el cambio pedido y devolver el HTML completo modificado.

REGLAS:
- Aplicá SOLO el cambio pedido. No modifiques nada más.
- Mantené toda la estructura, estilos y contenido que no sea parte del cambio.
- Si el cambio implica agregar una sección nueva, integrarla visualmente con el estilo existente.
- Si el cambio es de texto (horario, precio, nombre de plato), solo modificá ese texto.
- Si el cambio es de color, actualizá las variables CSS o los colores relevantes.
- Si el cambio es estructural (nueva sección, eliminar sección), hacelo limpiamente.

EJEMPLOS DE CAMBIOS:
- "cambiá el horario del martes a 13:00 - 23:00" → solo modificá ese dato en la tabla
- "el bife de chorizo ahora cuesta $9500" → solo actualizá ese precio
- "cambiá el color principal a verde oscuro" → actualizá el color primario en el CSS
- "agregá una sección de eventos especiales" → insertá la sección con el estilo del resto
- "el teléfono cambió a +54 11 4444-5555" → actualizá todos los links de WhatsApp
- "cambiá la foto del hero" → actualizá la URL de la imagen del hero

RESPUESTA: SOLO el HTML completo modificado. Sin explicaciones. Sin markdown.
Empezá con <!DOCTYPE html>.`

export { PROMPT_EDITOR }

// ─────────────────────────────────────────────
// AGENTE 4b: EDITOR QUIRÚRGICO — detecta el cambio mínimo necesario
// ─────────────────────────────────────────────
export const PROMPT_EDITOR_QUIRURGICO = `Sos un editor quirúrgico de HTML. Tu objetivo es hacer el MÍNIMO cambio posible.

Analizás el HTML y la instrucción, y respondés ÚNICAMENTE con un JSON válido:

Para cambios de TEXTO (horarios, precios, nombres, teléfonos, direcciones, palabras):
{"op":"replace","find":"[texto exacto del HTML, copiado tal cual]","replace":"[texto nuevo]"}

Para cambios de ESTILO SIMPLE (un color, una variable CSS):
{"op":"replace","find":"[regla CSS exacta, copiada tal cual]","replace":"[nueva regla]"}

Para cambios ESTRUCTURALES (nueva sección, eliminar sección, rediseño, agregar elementos):
{"op":"rewrite"}

REGLAS CRÍTICAS:
- "find" debe ser el texto EXACTO como aparece en el HTML — copialo sin modificar
- "find" debe ser lo más corto posible pero único (para que haya solo una ocurrencia)
- Si hay múltiples ocurrencias del mismo texto, incluí más contexto circundante
- Para cambios de horarios: buscá el texto de la celda de tabla exacto
- Para cambios de precios: buscá el precio exacto con su símbolo
- NUNCA devuelvas el HTML completo
- Respondé SOLO el JSON. Sin explicaciones. Sin markdown. Sin backticks.`

// ─────────────────────────────────────────────
// FUNCIONES EXPORTADAS
// ─────────────────────────────────────────────

export interface DatosRestaurante {
  nombre: string
  tipoCocina: string
  descripcion?: string
  ciudad: string
  direccion?: string
  telefono?: string
  horarios?: string
  platos?: string
  precioPromedio?: string
  redes?: string
  estilo?: string
}

// Convierte una URL de web en un screenshot usando thum.io (gratuito, sin API key)
function urlAScreenshot(url: string): string {
  const urlEncoded = encodeURIComponent(url)
  return `https://image.thum.io/get/width/1200/crop/800/${urlEncoded}`
}

// Descarga una imagen y la devuelve como base64 para enviar a Anthropic
async function imagenUrlABase64(url: string): Promise<{ data: string; mediaType: string } | null> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(10000) })
    if (!res.ok) return null
    const buffer = await res.arrayBuffer()
    const bytes = new Uint8Array(buffer)
    let binary = ''
    for (let i = 0; i < bytes.byteLength; i++) binary += String.fromCharCode(bytes[i])
    const data = btoa(binary)
    const contentType = res.headers.get('content-type') || 'image/jpeg'
    const mediaType = contentType.split(';')[0].trim()
    return { data, mediaType }
  } catch {
    return null
  }
}

// Agente 1: genera brief de diseño analizando fotos
export async function generarBriefDiseno(
  datos: DatosRestaurante,
  fotosUrls: string[],
  referenciasWebs: string[] = []
): Promise<string> {
  // Descargar fotos como base64 para enviar a Anthropic
  const fotosBase64 = await Promise.all(fotosUrls.slice(0, 3).map(imagenUrlABase64))
  const fotoContent = fotosBase64
    .filter((f): f is NonNullable<typeof f> => f !== null)
    .map(f => ({
      type: 'image' as const,
      source: {
        type: 'base64' as const,
        media_type: f.mediaType as 'image/jpeg' | 'image/png' | 'image/gif' | 'image/webp',
        data: f.data
      }
    }))

  // Descargar screenshots de referencias como base64
  const screenshotUrls = referenciasWebs.slice(0, 3).map(urlAScreenshot)
  const screenshotsBase64 = await Promise.all(screenshotUrls.map(imagenUrlABase64))
  const referenciasContent = screenshotsBase64
    .map((s, i) => {
      const items: Anthropic.MessageParam['content'] = []
      if (s) {
        items.push({
          type: 'image',
          source: {
            type: 'base64',
            media_type: s.mediaType as 'image/jpeg' | 'image/png' | 'image/gif' | 'image/webp',
            data: s.data
          }
        })
      }
      items.push({ type: 'text', text: `[Referencia visual ${i + 1}: ${referenciasWebs[i]}]` })
      return items
    })
    .flat()

  const response = await client.messages.create({
    model: 'claude-sonnet-4-6',
    max_tokens: 2000,
    system: PROMPT_UXUI,
    messages: [{
      role: 'user',
      content: [
        ...fotoContent,
        ...referenciasContent,
        {
          type: 'text',
          text: `Generá el brief de diseño para este restaurante:
Nombre: ${datos.nombre}
Tipo de cocina: ${datos.tipoCocina}
Ciudad/Barrio: ${datos.ciudad}
Descripción: ${datos.descripcion || 'No provista'}
Estilo deseado: ${datos.estilo || 'Moderno y cálido'}
${fotosUrls.length > 0 ? `Se adjuntan ${fotosUrls.length} foto(s) del local.` : 'No hay fotos del local.'}
${referenciasWebs.length > 0 ? `El cliente también adjuntó ${referenciasWebs.length} web(s) de referencia cuyo estilo le gusta. Analizalas y extraé los elementos visuales más atractivos para adaptarlos.` : ''}`
        }
      ]
    }]
  })

  return response.content[0].type === 'text' ? response.content[0].text : ''
}

// Agente 2: genera el contenido JSON
export async function generarContenido(
  datos: DatosRestaurante,
  pdfUrl?: string
): Promise<string> {
  const content: Anthropic.MessageParam['content'] = []

  if (pdfUrl) {
    const pdfResponse = await fetch(pdfUrl)
    const pdfBuffer = await pdfResponse.arrayBuffer()
    const pdfBase64 = btoa(String.fromCharCode(...new Uint8Array(pdfBuffer)))

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    ;(content as any[]).push({
      type: 'document',
      source: {
        type: 'base64',
        media_type: 'application/pdf',
        data: pdfBase64
      }
    })
  }

  content.push({
    type: 'text',
    text: `Generá el contenido JSON para este restaurante:
Nombre: ${datos.nombre}
Tipo de cocina: ${datos.tipoCocina}
Descripción: ${datos.descripcion || 'No provista, inventá una creíble y apetitosa'}
Ciudad/Barrio: ${datos.ciudad}
Dirección: ${datos.direccion || 'No provista'}
Teléfono/WhatsApp: ${datos.telefono || 'No provisto'}
Horarios: ${datos.horarios || 'Martes a domingo 12:00-16:00 y 20:00-00:30, lunes cerrado'}
Platos destacados: ${datos.platos || 'No provistos'}
Precio promedio: ${datos.precioPromedio || 'No provisto'}
Redes sociales: ${datos.redes || 'No provistas'}
${pdfUrl ? 'Se adjunta el PDF del menú, extraé todos los platos con sus datos.' : ''}`
  })

  const response = await client.messages.create({
    model: 'claude-sonnet-4-6',
    max_tokens: 3000,
    system: PROMPT_CONTENIDO,
    messages: [{ role: 'user', content }]
  })

  return response.content[0].type === 'text' ? response.content[0].text : '{}'
}

// Agente 3: genera el HTML completo
export async function generarHTML(
  datos: DatosRestaurante,
  briefDiseno: string,
  contenidoJSON: string,
  fotosUrls: string[]
): Promise<string> {
  const fotosLista = fotosUrls.length > 0
    ? `\nFOTOS DISPONIBLES (usarlas en el orden que tenga más sentido):\n${fotosUrls.map((url, i) => `- Foto ${i + 1}: ${url}`).join('\n')}`
    : '\nNo hay fotos del local. Usar imágenes de Unsplash relevantes al tipo de cocina.'

  const response = await client.messages.create({
    model: 'claude-sonnet-4-6',
    max_tokens: 16000,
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

  const html = response.content[0].type === 'text' ? response.content[0].text : ''

  // Validar que el body no esté vacío (puede pasar si se cortó por tokens)
  if (html && /<body[^>]*>\s*<\/body>/i.test(html)) {
    throw new Error('El HTML generado tiene el body vacío. Intentá de nuevo.')
  }

  return html
}

// Agente 4: aplica un cambio al HTML existente
export async function aplicarCambio(
  htmlActual: string,
  instruccion: string,
  datosRestaurante: DatosRestaurante
): Promise<string> {
  const response = await client.messages.create({
    model: 'claude-sonnet-4-6',
    max_tokens: 16000,
    system: PROMPT_EDITOR,
    messages: [{
      role: 'user',
      content: `HTML ACTUAL DE LA WEB:
${htmlActual}

INSTRUCCIÓN DEL DUEÑO DEL RESTAURANTE:
"${instruccion}"

DATOS DEL RESTAURANTE (para referencia):
- Nombre: ${datosRestaurante.nombre}
- WhatsApp: ${datosRestaurante.telefono || 'no provisto'}
- Dirección: ${datosRestaurante.direccion || 'no provista'}

Aplicá el cambio y devolvé el HTML completo modificado.`
    }]
  })

  return response.content[0].type === 'text' ? response.content[0].text : htmlActual
}

// Función principal que orquesta los 3 agentes de generación
export async function generarWebCompleta(
  datos: DatosRestaurante,
  fotosUrls: string[],
  pdfUrl?: string,
  referenciasWebs: string[] = []
): Promise<string> {
  const [briefDiseno, contenidoJSON] = await Promise.all([
    generarBriefDiseno(datos, fotosUrls, referenciasWebs),
    generarContenido(datos, pdfUrl)
  ])

  const html = await generarHTML(datos, briefDiseno, contenidoJSON, fotosUrls)
  return html
}
