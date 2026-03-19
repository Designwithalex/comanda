import { NextRequest, NextResponse } from 'next/server'

function urlAScreenshot(url: string): string {
  const urlEncoded = encodeURIComponent(url)
  return `https://image.thum.io/get/width/1200/crop/800/${urlEncoded}`
}

export async function POST(request: NextRequest) {
  try {
    const { urls } = await request.json()

    if (!Array.isArray(urls) || urls.length === 0) {
      return NextResponse.json({ error: 'Se requiere un array de URLs' }, { status: 400 })
    }

    const urlsValidas = urls
      .slice(0, 3)
      .filter((url: string) => {
        try { new URL(url); return true } catch { return false }
      })

    const referencias = urlsValidas.map((url: string) => ({
      url,
      screenshotUrl: urlAScreenshot(url)
    }))

    return NextResponse.json({ referencias })

  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Error desconocido'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
