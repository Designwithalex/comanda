const VERCEL_TOKEN = process.env.VERCEL_TOKEN!
const VERCEL_TEAM_ID = process.env.VERCEL_TEAM_ID

const HEADERS = {
  'Authorization': `Bearer ${VERCEL_TOKEN}`,
  'Content-Type': 'application/json'
}

// Deployea un HTML estático a Vercel y devuelve la URL pública
export async function deployarWeb(
  html: string,
  nombreProyecto: string,
  _deploymentIdExistente?: string
): Promise<{ url: string; deploymentId: string }> {

  const projectName = nombreProyecto
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 50)
    .concat('-rest')

  const vercelConfig = JSON.stringify({
    headers: [
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Frame-Options', value: 'ALLOWALL' },
          { key: 'Content-Security-Policy', value: 'frame-ancestors *' }
        ]
      }
    ]
  })

  const body = {
    name: projectName,
    files: [
      { file: 'index.html', data: html },
      { file: 'vercel.json', data: vercelConfig }
    ],
    projectSettings: {
      framework: null
    },
    ...(VERCEL_TEAM_ID && { teamId: VERCEL_TEAM_ID })
  }

  const response = await fetch('https://api.vercel.com/v13/deployments', {
    method: 'POST',
    headers: HEADERS,
    body: JSON.stringify(body)
  })

  if (!response.ok) {
    const error = await response.json()
    throw new Error(`Error al deployar en Vercel: ${JSON.stringify(error)}`)
  }

  const data = await response.json()

  // Desactivar Deployment Protection en el proyecto para que sea público
  await desactivarProteccion(projectName)

  const url = await esperarDeployment(data.id)

  return {
    url,
    deploymentId: data.id
  }
}

// Desactiva la Vercel Authentication / Deployment Protection del proyecto
async function desactivarProteccion(projectName: string): Promise<void> {
  try {
    const teamQuery = VERCEL_TEAM_ID ? `?teamId=${VERCEL_TEAM_ID}` : ''
    await fetch(`https://api.vercel.com/v9/projects/${projectName}${teamQuery}`, {
      method: 'PATCH',
      headers: HEADERS,
      body: JSON.stringify({ ssoProtection: null })
    })
  } catch {
    // No crítico — continuamos aunque falle
  }
}

// Polling hasta que el deployment esté en estado READY
async function esperarDeployment(deploymentId: string): Promise<string> {
  const maxIntentos = 24
  let intentos = 0

  while (intentos < maxIntentos) {
    await new Promise(resolve => setTimeout(resolve, 5000))

    const response = await fetch(
      `https://api.vercel.com/v13/deployments/${deploymentId}`,
      { headers: HEADERS }
    )

    const data = await response.json()

    if (data.readyState === 'READY') {
      return `https://${data.url}`
    }

    if (data.readyState === 'ERROR') {
      throw new Error('El deployment falló en Vercel')
    }

    intentos++
  }

  throw new Error('Timeout: el deployment tardó demasiado')
}
