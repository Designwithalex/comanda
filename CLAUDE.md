# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

MVP of an AI-powered restaurant website generator. Restaurant owners fill out a form, upload photos and an optional menu PDF, and the app generates a complete website using a multi-agent Claude system. The generated HTML is auto-deployed to Vercel. Owners can iterate via natural language chat.

**Stack:** Next.js 14 (App Router) + TypeScript + TailwindCSS + Supabase + Anthropic API + Vercel API

## Working Mode

Operate autonomously. Create files, run commands, and make decisions without asking for confirmation. Only pause when the project literally cannot compile or run without an external credential or service URL the user must create (e.g., Supabase URL, Vercel token). When you do need to ask, finish everything else first, then list all blockers in a single message.

## Commands

```bash
# Initial setup (run once)
npx create-next-app@latest . --typescript --tailwind --eslint --app --src-dir --import-alias "@/*"
npm install @anthropic-ai/sdk @supabase/supabase-js react-dropzone react-hot-toast
npm install -D @types/node

# Development
npm run dev      # localhost:3000
npm run build    # production build

# Deploy
vercel           # preview
vercel --prod    # production
```

## Environment Variables (.env.local)

```
ANTHROPIC_API_KEY=
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
VERCEL_TOKEN=
VERCEL_TEAM_ID=
```

## Architecture

### Directory Structure

```
src/
├── app/
│   ├── page.tsx                    # Landing page with restaurant form
│   ├── layout.tsx
│   ├── proyecto/[id]/page.tsx      # Project view: iframe preview + chat
│   └── api/
│       ├── generar/route.ts        # POST: orchestrate generation + Vercel deploy
│       ├── cambiar/route.ts        # POST: apply iterative changes via prompt
│       └── subir-archivo/route.ts  # POST: upload photos/PDF to Supabase Storage
├── lib/
│   ├── supabase.ts
│   ├── anthropic.ts               # Claude client + 4 agent prompts
│   └── vercel.ts                  # Vercel API helpers
└── components/
    ├── Formulario.tsx             # Onboarding form
    ├── SubidaArchivos.tsx         # Drag & drop uploader
    ├── VistaProyecto.tsx          # Preview iframe
    └── ChatCambios.tsx            # Chat interface for changes
```

### Multi-Agent System (`src/lib/anthropic.ts`)

Four `claude-sonnet-4-6` agents. Agents 1 & 2 run in parallel, then feed into Agent 3. Agent 4 handles all subsequent edits.

| Agent | Role | Max Tokens |
|-------|------|-----------|
| 1 — UX/UI Designer | Analyzes uploaded photos → design brief | 2000 |
| 2 — Content Writer | Extracts content from form + PDF → JSON | 3000 |
| 3 — HTML Developer | brief + JSON → full production HTML (600+ lines, no external deps) | 8000 |
| 4 — HTML Editor | Applies natural language changes to existing HTML | 8000 |

### API Routes

- `POST /api/generar` — receives form data + file URLs, runs Agents 1→2→3, deploys to Vercel, saves to Supabase, returns `{ projectId, vercelUrl }`
- `POST /api/cambiar` — receives `{ projectId, prompt }`, fetches HTML from Supabase, runs Agent 4, redeploys to Vercel
- `POST /api/subir-archivo` — uploads photo or PDF to Supabase Storage bucket `restaurantes`, returns public URL

### Database (Supabase)

Four tables: `proyectos` (restaurant data + state), `archivos` (uploaded files), `cambios` (version history), plus a `restaurantes` Storage bucket. Full schema SQL is in `prompt_claude_code_mvp.md` — execute it in Supabase's SQL editor.

### Generated HTML

Self-contained file with embedded CSS and vanilla JS, no external dependencies. Deployed to Vercel as a static site.

## Code Conventions

- TypeScript strict mode, avoid `any`
- Components in PascalCase, functions in camelCase
- Environment variables always from `process.env`, never hardcoded
- `async/await` over `.then()/.catch()`
- Error handling on all API endpoints

## Key Spec File

`prompt_claude_code_mvp.md` — complete implementation blueprint with full database schema, exact agent prompts, component code, and deployment config. Use as source of truth for all implementation details.
