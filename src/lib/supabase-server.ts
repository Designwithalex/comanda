import { createClient } from '@supabase/supabase-js'

// Cliente admin con service role — solo para rutas de servidor (API routes)
export const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)
