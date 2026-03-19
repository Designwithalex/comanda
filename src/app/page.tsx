'use client'

import { useState, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { useDropzone } from 'react-dropzone'
import toast, { Toaster } from 'react-hot-toast'
import { supabase } from '@/lib/supabase'

const TIPOS_COCINA = [
  'Parrilla',
  'Pizzería',
  'Café',
  'Sushi',
  'Vegetariano',
  'Marisquería',
  'Alta cocina',
  'Hamburguesería',
  'Otro'
]

const ESTILOS_VISUALES = [
  'Rústico/cálido',
  'Moderno/minimalista',
  'Elegante/sofisticado',
  'Fresco/colorido'
]

interface ReferenciaWeb {
  url: string
  screenshotUrl: string | null
  error: string | null
  validando: boolean
}

export default function Home() {
  const router = useRouter()
  const [cargando, setCargando] = useState(false)
  const [progreso, setProgreso] = useState<{ mensaje: string; lineas: number } | null>(null)
  const [fotos, setFotos] = useState<File[]>([])
  const [pdf, setPdf] = useState<File | null>(null)
  const [referencias, setReferencias] = useState<ReferenciaWeb[]>([
    { url: '', screenshotUrl: null, error: null, validando: false },
    { url: '', screenshotUrl: null, error: null, validando: false },
    { url: '', screenshotUrl: null, error: null, validando: false }
  ])
  const [form, setForm] = useState({
    nombre: 'El Rescoldo',
    tipoCocina: 'Parrilla',
    ciudad: 'Palermo, Buenos Aires',
    direccion: 'Av. Córdoba 4599, Buenos Aires',
    telefono: '+54 11 4833-7799',
    horarios: 'Martes a Domingo 12:00–16:00 y 20:00–00:30. Lunes cerrado.',
    descripcion: 'Parrilla porteña de barrio con más de 20 años de historia. Carnes seleccionadas, fuego de quebracho y el sabor de siempre.',
    platos: 'Bife de chorizo – $9.500\nEntraña – $8.200\nVacío a la llama – $8.800\nProvoleta con oregano – $4.200\nEnsalada mixta – $3.100\nTiramisú casero – $3.500',
    redes: '@elrescoldobsas en Instagram',
    estilo: 'Rústico/cálido',
    precioPromedio: '$9.000'
  })

  const onDropFotos = useCallback((acceptedFiles: File[]) => {
    setFotos(prev => [...prev, ...acceptedFiles].slice(0, 5))
  }, [])

  const onDropPdf = useCallback((acceptedFiles: File[]) => {
    if (acceptedFiles.length > 0) setPdf(acceptedFiles[0])
  }, [])

  const { getRootProps: getRootPropsFotos, getInputProps: getInputPropsFotos, isDragActive: isDragActiveFotos } =
    useDropzone({ onDrop: onDropFotos, accept: { 'image/*': ['.jpg', '.jpeg', '.png', '.webp'] }, maxFiles: 5 })

  const { getRootProps: getRootPropsPdf, getInputProps: getInputPropsPdf, isDragActive: isDragActivePdf } =
    useDropzone({ onDrop: onDropPdf, accept: { 'application/pdf': ['.pdf'] }, maxFiles: 1 })

  const validarReferencia = async (index: number, url: string) => {
    if (!url.trim()) {
      setReferencias(prev => prev.map((r, i) => i === index ? { ...r, screenshotUrl: null, error: null } : r))
      return
    }

    try { new URL(url) } catch {
      setReferencias(prev => prev.map((r, i) => i === index ? { ...r, screenshotUrl: null, error: 'URL inválida' } : r))
      return
    }

    setReferencias(prev => prev.map((r, i) => i === index ? { ...r, validando: true, error: null } : r))

    try {
      const res = await fetch('/api/capturar-referencias', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ urls: [url] })
      })
      const data = await res.json()
      if (data.referencias?.[0]) {
        setReferencias(prev => prev.map((r, i) =>
          i === index ? { ...r, screenshotUrl: data.referencias[0].screenshotUrl, validando: false } : r
        ))
      }
    } catch {
      setReferencias(prev => prev.map((r, i) =>
        i === index ? { ...r, validando: false, error: 'No se pudo capturar la web' } : r
      ))
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.nombre || !form.tipoCocina || !form.ciudad) {
      toast.error('Completá los campos obligatorios')
      return
    }

    setCargando(true)
    const toastId = toast.loading('Creando tu proyecto...')

    try {
      const urlsValidas = referencias
        .filter(r => r.url && !r.error)
        .map(r => r.url)

      const { data: proyecto, error } = await supabase
        .from('proyectos')
        .insert({
          nombre: form.nombre,
          tipo_cocina: form.tipoCocina,
          ciudad: form.ciudad,
          direccion: form.direccion || null,
          telefono: form.telefono || null,
          horarios: form.horarios || null,
          descripcion: form.descripcion || null,
          platos: form.platos || null,
          redes: form.redes || null,
          estilo: form.estilo || null,
          precio_promedio: form.precioPromedio || null,
          referencias_webs: urlsValidas,
          estado: 'generando'
        })
        .select()
        .single()

      if (error || !proyecto) throw new Error('Error creando el proyecto')

      toast.loading('Subiendo archivos...', { id: toastId })
      for (const foto of fotos) {
        const fd = new FormData()
        fd.append('archivo', foto)
        fd.append('proyectoId', proyecto.id)
        fd.append('tipo', 'foto')
        await fetch('/api/subir-archivo', { method: 'POST', body: fd })
      }

      if (pdf) {
        const fd = new FormData()
        fd.append('archivo', pdf)
        fd.append('proyectoId', proyecto.id)
        fd.append('tipo', 'menu_pdf')
        await fetch('/api/subir-archivo', { method: 'POST', body: fd })
      }

      // Generar con SSE para mostrar progreso en tiempo real
      toast.dismiss(toastId)
      setProgreso({ mensaje: '✨ Iniciando generación...', lineas: 0 })

      const res = await fetch('/api/generar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ proyectoId: proyecto.id })
      })

      const reader = res.body!.getReader()
      const decoder = new TextDecoder()
      let buffer = ''

      while (true) {
        const { done, value } = await reader.read()
        if (done) break

        buffer += decoder.decode(value, { stream: true })
        const lines = buffer.split('\n')
        buffer = lines.pop() || ''

        for (const line of lines) {
          if (!line.startsWith('data: ')) continue
          try {
            const data = JSON.parse(line.slice(6))
            if (data.event === 'progress') {
              setProgreso({ mensaje: data.message, lineas: 0 })
            } else if (data.event === 'tokens') {
              setProgreso(prev => ({ mensaje: prev?.mensaje || '', lineas: data.lineas }))
            } else if (data.event === 'done') {
              router.push(`/proyecto/${data.proyectoId}`)
              return
            } else if (data.event === 'error') {
              throw new Error(data.message)
            }
          } catch (parseErr) {
            // ignorar líneas mal formadas
          }
        }
      }

    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Error inesperado'
      toast.error(message)
      setProgreso(null)
      setCargando(false)
    }
  }

  return (
    <main className="min-h-screen bg-stone-50">
      <Toaster position="top-center" />

      {/* Overlay de progreso */}
      {progreso && (
        <div className="fixed inset-0 z-50 bg-stone-900/90 backdrop-blur-sm flex items-center justify-center">
          <div className="bg-white rounded-2xl p-10 max-w-sm w-full mx-4 text-center shadow-2xl">
            <div className="w-14 h-14 border-4 border-stone-200 border-t-stone-800 rounded-full animate-spin mx-auto mb-6" />
            <p className="text-stone-800 font-semibold text-lg mb-2">{progreso.mensaje}</p>
            {progreso.lineas > 0 && (
              <p className="text-stone-400 text-sm">{progreso.lineas.toLocaleString()} líneas de código generadas...</p>
            )}
            <p className="text-stone-300 text-xs mt-4">Esto tarda entre 60 y 90 segundos</p>
          </div>
        </div>
      )}

      <header className="bg-white border-b border-stone-200 py-6 px-4">
        <div className="max-w-2xl mx-auto">
          <h1 className="text-2xl font-semibold text-stone-900 tracking-tight">Comanda</h1>
          <p className="text-stone-500 text-sm mt-1">Tu web de restaurante lista en minutos, con IA</p>
        </div>
      </header>

      <div className="max-w-2xl mx-auto px-4 py-10">
        <div className="mb-8">
          <h2 className="text-3xl font-semibold text-stone-900">Contanos sobre tu restaurante</h2>
          <p className="text-stone-500 mt-2">Completá el formulario y generamos tu web completa con un solo clic.</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-8">

          <section className="bg-white rounded-2xl p-6 shadow-sm border border-stone-100 space-y-5">
            <h3 className="text-lg font-semibold text-stone-800">Datos del restaurante</h3>

            <div>
              <label className="block text-sm font-medium text-stone-700 mb-1">
                Nombre del restaurante <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                required
                value={form.nombre}
                onChange={e => setForm(p => ({ ...p, nombre: e.target.value }))}
                placeholder="El Fogón de Don Pedro"
                className="w-full border border-stone-200 rounded-lg px-4 py-2.5 text-stone-900 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-stone-400"
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-stone-700 mb-1">
                  Tipo de cocina <span className="text-red-500">*</span>
                </label>
                <select
                  required
                  value={form.tipoCocina}
                  onChange={e => setForm(p => ({ ...p, tipoCocina: e.target.value }))}
                  className="w-full border border-stone-200 rounded-lg px-4 py-2.5 text-stone-900 focus:outline-none focus:ring-2 focus:ring-stone-400"
                >
                  <option value="">Seleccioná...</option>
                  {TIPOS_COCINA.map(t => <option key={t}>{t}</option>)}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-stone-700 mb-1">
                  Ciudad y barrio <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={form.ciudad}
                  onChange={e => setForm(p => ({ ...p, ciudad: e.target.value }))}
                  placeholder="Palermo, Buenos Aires"
                  className="w-full border border-stone-200 rounded-lg px-4 py-2.5 text-stone-900 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-stone-400"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-stone-700 mb-1">Dirección completa</label>
                <input
                  type="text"
                  value={form.direccion}
                  onChange={e => setForm(p => ({ ...p, direccion: e.target.value }))}
                  placeholder="Av. Santa Fe 1234"
                  className="w-full border border-stone-200 rounded-lg px-4 py-2.5 text-stone-900 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-stone-400"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-stone-700 mb-1">Teléfono / WhatsApp</label>
                <input
                  type="text"
                  value={form.telefono}
                  onChange={e => setForm(p => ({ ...p, telefono: e.target.value }))}
                  placeholder="+54 11 4567-8901"
                  className="w-full border border-stone-200 rounded-lg px-4 py-2.5 text-stone-900 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-stone-400"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-stone-700 mb-1">Horarios</label>
              <textarea
                value={form.horarios}
                onChange={e => setForm(p => ({ ...p, horarios: e.target.value }))}
                placeholder="Lun–Vie 12:00–16:00 y 20:00–00:30. Sáb 12:00–00:30. Dom 12:00–16:30."
                rows={2}
                className="w-full border border-stone-200 rounded-lg px-4 py-2.5 text-stone-900 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-stone-400 resize-none"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-stone-700 mb-1">Historia o descripción del local</label>
              <textarea
                value={form.descripcion}
                onChange={e => setForm(p => ({ ...p, descripcion: e.target.value }))}
                placeholder="Contanos qué hace especial a tu restaurante, cuándo abrieron, su historia..."
                rows={3}
                className="w-full border border-stone-200 rounded-lg px-4 py-2.5 text-stone-900 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-stone-400 resize-none"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-stone-700 mb-1">Platos destacados (uno por línea con precio)</label>
              <textarea
                value={form.platos}
                onChange={e => setForm(p => ({ ...p, platos: e.target.value }))}
                placeholder={"Bife de chorizo – $8.500\nEnsalada mixta – $3.200\nTiramisú casero – $2.800"}
                rows={4}
                className="w-full border border-stone-200 rounded-lg px-4 py-2.5 text-stone-900 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-stone-400 resize-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-stone-700 mb-1">Redes sociales</label>
                <input
                  type="text"
                  value={form.redes}
                  onChange={e => setForm(p => ({ ...p, redes: e.target.value }))}
                  placeholder="@mifogon en IG, /mifogon en FB"
                  className="w-full border border-stone-200 rounded-lg px-4 py-2.5 text-stone-900 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-stone-400"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-stone-700 mb-1">Precio promedio por persona</label>
                <input
                  type="text"
                  value={form.precioPromedio}
                  onChange={e => setForm(p => ({ ...p, precioPromedio: e.target.value }))}
                  placeholder="$8.000"
                  className="w-full border border-stone-200 rounded-lg px-4 py-2.5 text-stone-900 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-stone-400"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-stone-700 mb-1">Estilo visual deseado</label>
              <select
                value={form.estilo}
                onChange={e => setForm(p => ({ ...p, estilo: e.target.value }))}
                className="w-full border border-stone-200 rounded-lg px-4 py-2.5 text-stone-900 focus:outline-none focus:ring-2 focus:ring-stone-400"
              >
                <option value="">Seleccioná...</option>
                {ESTILOS_VISUALES.map(e => <option key={e}>{e}</option>)}
              </select>
            </div>
          </section>

          {/* Subida de archivos */}
          <section className="bg-white rounded-2xl p-6 shadow-sm border border-stone-100 space-y-5">
            <h3 className="text-lg font-semibold text-stone-800">Fotos y menú</h3>

            <div>
              <label className="block text-sm font-medium text-stone-700 mb-2">Fotos de tu local o platos (hasta 5)</label>
              <div
                {...getRootPropsFotos()}
                className={`border-2 border-dashed rounded-xl p-6 text-center cursor-pointer transition-colors ${
                  isDragActiveFotos ? 'border-stone-400 bg-stone-50' : 'border-stone-200 hover:border-stone-300'
                }`}
              >
                <input {...getInputPropsFotos()} />
                <p className="text-stone-500 text-sm">
                  {isDragActiveFotos ? 'Soltá las fotos aquí...' : 'Arrastrá fotos o hacé clic para seleccionar'}
                </p>
                <p className="text-stone-400 text-xs mt-1">JPG, PNG, WEBP — máx. 5 archivos</p>
              </div>
              {fotos.length > 0 && (
                <div className="flex flex-wrap gap-2 mt-3">
                  {fotos.map((f, i) => (
                    <div key={i} className="flex items-center gap-1 bg-stone-100 rounded-lg px-3 py-1.5 text-sm text-stone-700">
                      <span>📷</span>
                      <span className="truncate max-w-[120px]">{f.name}</span>
                      <button type="button" onClick={() => setFotos(prev => prev.filter((_, j) => j !== i))}
                        className="text-stone-400 hover:text-stone-600 ml-1">✕</button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <label className="block text-sm font-medium text-stone-700 mb-2">PDF del menú (opcional)</label>
              <div
                {...getRootPropsPdf()}
                className={`border-2 border-dashed rounded-xl p-6 text-center cursor-pointer transition-colors ${
                  isDragActivePdf ? 'border-stone-400 bg-stone-50' : 'border-stone-200 hover:border-stone-300'
                }`}
              >
                <input {...getInputPropsPdf()} />
                {pdf ? (
                  <div className="flex items-center justify-center gap-2 text-stone-700">
                    <span>📄</span>
                    <span className="text-sm">{pdf.name}</span>
                    <button type="button" onClick={e => { e.stopPropagation(); setPdf(null) }}
                      className="text-stone-400 hover:text-stone-600">✕</button>
                  </div>
                ) : (
                  <>
                    <p className="text-stone-500 text-sm">
                      {isDragActivePdf ? 'Soltá el PDF aquí...' : 'Arrastrá el PDF o hacé clic para seleccionar'}
                    </p>
                    <p className="text-stone-400 text-xs mt-1">Solo PDF</p>
                  </>
                )}
              </div>
            </div>
          </section>

          {/* Referencias visuales */}
          <section className="bg-white rounded-2xl p-6 shadow-sm border border-stone-100 space-y-5">
            <div>
              <h3 className="text-lg font-semibold text-stone-800">Inspiración visual</h3>
              <p className="text-stone-500 text-sm mt-1">¿Hay alguna web que te guste y te sirva de referencia? Pegá hasta 3 URLs.</p>
            </div>

            <div className="space-y-4">
              {referencias.map((ref, i) => (
                <div key={i}>
                  <input
                    type="url"
                    value={ref.url}
                    onChange={e => setReferencias(prev => prev.map((r, j) => j === i ? { ...r, url: e.target.value, error: null } : r))}
                    onBlur={e => validarReferencia(i, e.target.value)}
                    placeholder="https://ejemplo.com"
                    className={`w-full border rounded-lg px-4 py-2.5 text-stone-900 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-stone-400 ${
                      ref.error ? 'border-red-300' : 'border-stone-200'
                    }`}
                  />
                  {ref.error && <p className="text-red-500 text-xs mt-1">{ref.error}</p>}
                  {ref.validando && <p className="text-stone-400 text-xs mt-1">Capturando preview...</p>}
                  {ref.screenshotUrl && (
                    <div className="mt-2 rounded-lg overflow-hidden border border-stone-200">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={ref.screenshotUrl} alt={`Preview de ${ref.url}`} className="w-full h-32 object-cover object-top" />
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>

          <button
            type="submit"
            disabled={cargando}
            className="w-full bg-stone-900 text-white py-4 rounded-xl text-lg font-medium hover:bg-stone-800 disabled:opacity-60 disabled:cursor-not-allowed transition-colors"
          >
            {cargando ? 'Generando tu web...' : 'Generar mi web con IA'}
          </button>

          <p className="text-center text-stone-400 text-sm">
            La generación tarda entre 30 y 60 segundos. Podés seguir el progreso en la siguiente pantalla.
          </p>
        </form>
      </div>
    </main>
  )
}
