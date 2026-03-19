'use client'

import { useState, useEffect, useRef, useCallback } from 'react'
import { useParams } from 'next/navigation'
import toast, { Toaster } from 'react-hot-toast'
import { supabase } from '@/lib/supabase'

interface Proyecto {
  id: string
  nombre: string
  estado: 'generando' | 'listo' | 'error'
  vercel_url: string | null
  version: number
}

interface Cambio {
  id: string
  instruccion: string
  created_at: string
  estado?: 'pendiente' | 'listo' | 'error'
  progreso?: string
}

const SUGERENCIAS = [
  'Cambiá el horario del lunes',
  'Actualizá el precio del plato principal',
  'Agregá una sección de eventos especiales',
  'Cambiá el color principal',
  'Modificá el texto del hero'
]

export default function ProyectoPage() {
  const { id } = useParams<{ id: string }>()
  const [proyecto, setProyecto] = useState<Proyecto | null>(null)
  const [cambios, setCambios] = useState<Cambio[]>([])
  const [instruccion, setInstruccion] = useState('')
  const [procesando, setProcesando] = useState(false)
  const [vistaMovil, setVistaMovil] = useState(false)
  const [iframeKey, setIframeKey] = useState(0)
  const [seleccionando, setSeleccionando] = useState(false)
  const pollingRef = useRef<NodeJS.Timeout | null>(null)
  const chatEndRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const iframeRef = useRef<HTMLIFrameElement>(null)

  const cargarProyecto = async () => {
    const { data } = await supabase
      .from('proyectos')
      .select('id, nombre, estado, vercel_url, version')
      .eq('id', id)
      .single()
    if (data) setProyecto(data)
    return data
  }

  const cargarCambios = async () => {
    const { data } = await supabase
      .from('cambios')
      .select('id, instruccion, created_at')
      .eq('proyecto_id', id)
      .order('created_at', { ascending: true })
    if (data) setCambios(data)
  }

  useEffect(() => {
    cargarProyecto()
    cargarCambios()
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  // Polling si el estado es 'generando' (fallback)
  useEffect(() => {
    if (proyecto?.estado === 'generando') {
      pollingRef.current = setInterval(async () => {
        const data = await cargarProyecto()
        if (data?.estado !== 'generando') {
          if (pollingRef.current) clearInterval(pollingRef.current)
          if (data?.estado === 'listo') {
            setIframeKey(k => k + 1)
            toast.success('¡Tu web está lista!')
          }
        }
      }, 3000)
    }
    return () => { if (pollingRef.current) clearInterval(pollingRef.current) }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [proyecto?.estado])

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [cambios])

  // Recibir elemento seleccionado desde el iframe
  useEffect(() => {
    const handleMessage = (e: MessageEvent) => {
      if (e.data?.type !== 'ELEMENT_SELECTED') return
      const el = e.data.element
      const ref = `el ${el.tag}${el.texto ? ` "${el.texto}"` : ''}${el.seccion !== 'página' ? ` de la sección ${el.seccion}` : ''}`
      setInstruccion(prev => {
        const base = prev.trim()
        return base ? `${base} — referenciando ${ref}` : `Modificá ${ref}: `
      })
      setSeleccionando(false)
      inputRef.current?.focus()
    }
    window.addEventListener('message', handleMessage)
    return () => window.removeEventListener('message', handleMessage)
  }, [])

  const toggleSeleccion = useCallback(() => {
    if (!iframeRef.current?.contentWindow) return
    const nuevoEstado = !seleccionando
    iframeRef.current.contentWindow.postMessage(
      { type: nuevoEstado ? 'ENABLE_SELECTION' : 'DISABLE_SELECTION' },
      '*'
    )
    setSeleccionando(nuevoEstado)
  }, [seleccionando])

  const aplicarCambio = async (texto?: string) => {
    const texto_ = texto || instruccion
    if (!texto_.trim() || procesando) return

    const tempId = `temp-${Date.now()}`
    setCambios(prev => [...prev, {
      id: tempId,
      instruccion: texto_,
      created_at: new Date().toISOString(),
      estado: 'pendiente',
      progreso: '⏳ Iniciando...'
    }])
    setInstruccion('')
    setProcesando(true)

    try {
      const res = await fetch('/api/cambiar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ proyectoId: id, instruccion: texto_ })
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
              setCambios(prev => prev.map(c =>
                c.id === tempId ? { ...c, progreso: data.message } : c
              ))
            } else if (data.event === 'tokens') {
              setCambios(prev => prev.map(c =>
                c.id === tempId
                  ? { ...c, progreso: `✏️ Escribiendo... ${data.lineas} líneas` }
                  : c
              ))
            } else if (data.event === 'done') {
              setCambios(prev => prev.map(c =>
                c.id === tempId ? { ...c, estado: 'listo', progreso: undefined } : c
              ))
              await cargarProyecto()
              await cargarCambios()
              setIframeKey(k => k + 1)
            } else if (data.event === 'error') {
              throw new Error(data.message)
            }
          } catch {
            // ignorar líneas mal formadas
          }
        }
      }

    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Error aplicando el cambio'
      toast.error(message)
      setCambios(prev => prev.map(c =>
        c.id === tempId ? { ...c, estado: 'error', progreso: `❌ ${message}` } : c
      ))
    } finally {
      setProcesando(false)
    }
  }

  if (!proyecto) {
    return (
      <div className="min-h-screen bg-stone-50 flex items-center justify-center">
        <div className="text-stone-400">Cargando proyecto...</div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-stone-100 flex flex-col">
      <Toaster position="top-center" />

      {/* Header */}
      <header className="bg-white border-b border-stone-200 px-6 py-3 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <a href="/" className="text-stone-400 hover:text-stone-600 text-sm">← Volver</a>
          <div>
            <h1 className="text-lg font-semibold text-stone-900">{proyecto.nombre}</h1>
            <div className="flex items-center gap-2">
              {proyecto.estado === 'generando' && (
                <span className="inline-flex items-center gap-1 text-xs text-amber-600 bg-amber-50 px-2 py-0.5 rounded-full">
                  <span className="animate-pulse">●</span> Generando...
                </span>
              )}
              {proyecto.estado === 'listo' && (
                <span className="inline-flex items-center gap-1 text-xs text-green-600 bg-green-50 px-2 py-0.5 rounded-full">
                  ● Lista
                </span>
              )}
              {proyecto.estado === 'error' && (
                <span className="inline-flex items-center gap-1 text-xs text-red-600 bg-red-50 px-2 py-0.5 rounded-full">
                  ● Error
                </span>
              )}
              {proyecto.vercel_url && (
                <a href={proyecto.vercel_url} target="_blank" rel="noopener noreferrer"
                  className="text-xs text-stone-400 hover:text-stone-600 underline truncate max-w-[200px]">
                  {proyecto.vercel_url}
                </a>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button onClick={() => setVistaMovil(false)}
            className={`px-3 py-1.5 rounded-lg text-sm transition-colors ${!vistaMovil ? 'bg-stone-900 text-white' : 'text-stone-600 hover:bg-stone-100'}`}>
            Desktop
          </button>
          <button onClick={() => setVistaMovil(true)}
            className={`px-3 py-1.5 rounded-lg text-sm transition-colors ${vistaMovil ? 'bg-stone-900 text-white' : 'text-stone-600 hover:bg-stone-100'}`}>
            Mobile
          </button>
          {proyecto.vercel_url && (
            <a href={proyecto.vercel_url} target="_blank" rel="noopener noreferrer"
              className="px-3 py-1.5 rounded-lg text-sm border border-stone-200 text-stone-600 hover:bg-stone-50 transition-colors">
              Abrir ↗
            </a>
          )}
        </div>
      </header>

      <div className="flex flex-1 overflow-hidden">

        {/* Preview iframe */}
        <div className="flex-1 bg-stone-200 flex items-center justify-center p-4 overflow-auto relative">
          {/* Banner selección activa */}
          {seleccionando && (
            <div className="absolute top-6 left-1/2 -translate-x-1/2 z-10 bg-indigo-600 text-white px-5 py-2.5 rounded-full shadow-lg text-sm font-medium flex items-center gap-2">
              <span className="animate-pulse">◎</span>
              Hacé clic en cualquier elemento de la web
              <button onClick={toggleSeleccion} className="ml-2 opacity-70 hover:opacity-100">✕</button>
            </div>
          )}

          {proyecto.estado === 'generando' && (
            <div className="text-center">
              <div className="w-16 h-16 border-4 border-stone-300 border-t-stone-700 rounded-full animate-spin mx-auto mb-4" />
              <p className="text-stone-600 font-medium">Generando tu web con IA...</p>
              <p className="text-stone-400 text-sm mt-1">Esto puede tardar hasta 90 segundos</p>
            </div>
          )}
          {proyecto.estado === 'error' && (
            <div className="text-center text-red-500">
              <p className="text-lg font-medium">Ocurrió un error</p>
              <p className="text-sm mt-1">No se pudo generar la web. Intentá de nuevo.</p>
            </div>
          )}
          {proyecto.estado === 'listo' && (
            <div className="bg-white shadow-2xl rounded-lg overflow-hidden transition-all duration-300"
              style={{ width: vistaMovil ? '390px' : '100%', maxWidth: '100%', height: 'calc(100vh - 80px)' }}>
              <iframe
                ref={iframeRef}
                key={iframeKey}
                src={`/api/preview/${id}`}
                className="w-full h-full border-0"
                title={`Preview de ${proyecto.nombre}`}
              />
            </div>
          )}
        </div>

        {/* Panel de chat */}
        <div className="w-96 bg-white border-l border-stone-200 flex flex-col">
          <div className="px-4 py-3 border-b border-stone-100 flex items-center justify-between">
            <div>
              <h2 className="font-semibold text-stone-800">Hacer cambios</h2>
              <p className="text-stone-400 text-xs mt-0.5">Describí el cambio en lenguaje natural</p>
            </div>
            {/* Botón seleccionar elemento */}
            {proyecto.estado === 'listo' && (
              <button
                onClick={toggleSeleccion}
                title="Hacé clic en un elemento de la web para referenciarlo"
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                  seleccionando
                    ? 'bg-indigo-600 text-white'
                    : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
                }`}
              >
                <span>◎</span> {seleccionando ? 'Cancelar' : 'Seleccionar'}
              </button>
            )}
          </div>

          {/* Historial */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {cambios.length === 0 ? (
              <div className="text-stone-400 text-sm text-center py-6">
                <p>Todavía no hiciste ningún cambio.</p>
                <p className="mt-1 text-xs">Escribí o hacé clic en <span className="font-medium text-stone-500">◎ Seleccionar</span> para apuntar a un elemento.</p>
              </div>
            ) : (
              cambios.map(c => (
                <div key={c.id}
                  className={`rounded-xl px-4 py-3 text-sm ${
                    c.estado === 'error' ? 'bg-red-50' :
                    c.estado === 'pendiente' ? 'bg-indigo-50' : 'bg-stone-50'
                  }`}>
                  <p className={c.estado === 'error' ? 'text-red-700' : 'text-stone-700'}>
                    {c.instruccion}
                  </p>
                  {c.progreso && (
                    <p className="text-indigo-500 text-xs mt-1.5 flex items-center gap-1">
                      {c.estado === 'pendiente' && (
                        <span className="inline-block w-3 h-3 border-2 border-indigo-300 border-t-indigo-600 rounded-full animate-spin" />
                      )}
                      {c.progreso}
                    </p>
                  )}
                  {!c.progreso && (
                    <p className="text-stone-400 text-xs mt-1">
                      {new Date(c.created_at).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })}
                    </p>
                  )}
                </div>
              ))
            )}
            <div ref={chatEndRef} />
          </div>

          {/* Sugerencias */}
          <div className="px-4 py-2 border-t border-stone-100">
            <p className="text-xs text-stone-400 mb-2">Sugerencias:</p>
            <div className="flex flex-wrap gap-1.5">
              {SUGERENCIAS.map(s => (
                <button key={s} onClick={() => aplicarCambio(s)}
                  disabled={procesando || proyecto.estado !== 'listo'}
                  className="text-xs bg-stone-100 hover:bg-stone-200 text-stone-600 rounded-lg px-2.5 py-1.5 transition-colors disabled:opacity-40">
                  {s}
                </button>
              ))}
            </div>
          </div>

          {/* Input */}
          <div className="p-4 border-t border-stone-100">
            <div className="flex gap-2">
              <input
                ref={inputRef}
                type="text"
                value={instruccion}
                onChange={e => setInstruccion(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); aplicarCambio() } }}
                placeholder={seleccionando ? 'Hacé clic en la web...' : 'Describí el cambio que querés hacer...'}
                disabled={procesando || proyecto.estado !== 'listo'}
                className="flex-1 border border-stone-200 rounded-lg px-3 py-2.5 text-sm text-stone-900 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-stone-400 disabled:opacity-40"
              />
              <button
                onClick={() => aplicarCambio()}
                disabled={procesando || !instruccion.trim() || proyecto.estado !== 'listo'}
                className="bg-stone-900 text-white px-4 py-2.5 rounded-lg text-sm font-medium hover:bg-stone-800 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              >
                {procesando ? (
                  <span className="inline-block w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                ) : '→'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
