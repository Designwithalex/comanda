import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase-server'
import { inyectarScriptSeleccion } from '@/lib/seleccion'

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params

  const { data: proyecto } = await supabaseAdmin
    .from('proyectos')
    .select('html_actual')
    .eq('id', id)
    .single()

  if (!proyecto?.html_actual) {
    return new NextResponse('Not found', { status: 404 })
  }

  const html = inyectarScriptSeleccion(proyecto.html_actual)

  return new NextResponse(html, {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
    }
  })
}
