# CLAUDE.md — Kairos (BS — Base SaaS)

Template base para crear SaaS rápidamente. Incluye auth, DB, Redis, PWA y módulos precargados. Punto de partida para todos los nuevos proyectos Next.js del ecosistema.

## Tech Stack

| Capa | Tecnología |
|------|-----------|
| Framework | Next.js 15 (App Router, Turbopack) |
| Auth | Clerk |
| DB | Neon (PostgreSQL) + Drizzle ORM |
| Cache | Upstash Redis |
| PWA | @ducanh2912/next-pwa |
| Analytics | @vercel/analytics |
| UI | Tailwind CSS + clsx |
| Deploy | Vercel |

## Uso del template

Este repo es la base. Para un nuevo proyecto:
1. Clonar / fork
2. Configurar `.env` (ver `env_sample`)
3. `npm run dev`
4. Personalizar schema en Drizzle + módulos en `src/`

## Comandos

```bash
npm run dev          # Dev con Turbopack
npm run build        # Build producción
```

## Estructura

```
src/
├── app/             # App Router pages
├── components/      # Componentes reutilizables
├── lib/             # Helpers (auth, db, redis)
└── middleware.ts    # Clerk auth middleware
drizzle.config.ts    # Config Drizzle ORM
```

## Variables de entorno

Ver `env_sample`. Necesitas:
- Clerk keys (`NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`)
- Neon: `DATABASE_URL`
- Upstash: `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`

## Nota

Este proyecto es el "esqueleto" — uxuri, tatoos, yumm derivaron de aquí. No agregar features específicas de negocio; mantenlo genérico.
