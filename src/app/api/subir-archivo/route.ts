import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase-server'

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData()
    const archivo = formData.get('archivo') as File
    const proyectoId = formData.get('proyectoId') as string
    const tipo = formData.get('tipo') as 'foto' | 'menu_pdf'

    if (!archivo || !proyectoId || !tipo) {
      return NextResponse.json({ error: 'Faltan datos' }, { status: 400 })
    }

    const extension = archivo.name.split('.').pop()
    const path = `${proyectoId}/${tipo}-${Date.now()}.${extension}`

    const buffer = await archivo.arrayBuffer()
    const { error: uploadError } = await supabaseAdmin.storage
      .from('restaurantes')
      .upload(path, buffer, { contentType: archivo.type })

    if (uploadError) throw uploadError

    const { data: { publicUrl } } = supabaseAdmin.storage
      .from('restaurantes')
      .getPublicUrl(path)

    await supabaseAdmin.from('archivos').insert({
      proyecto_id: proyectoId,
      nombre: archivo.name,
      tipo,
      url: publicUrl
    })

    return NextResponse.json({ url: publicUrl })

  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Error desconocido'
    console.error('Error subiendo archivo:', err)
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
