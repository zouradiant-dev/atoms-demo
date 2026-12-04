# Project: Atoms Demo (AI app builder)
A web app like atoms.dev: user describes an app in chat → AI agents generate a multi-file React app → live preview in browser → iterate via chat → versions with restore → share link.

## Stack (do not change without asking)
- Next.js 15 App Router, TypeScript strict, Tailwind CSS, shadcn/ui, lucide-react
- Vercel AI SDK v5: `ai`, `@ai-sdk/react` (useChat), provider via env (`@ai-sdk/openai-compatible` or `@ai-sdk/anthropic`)
- Preview: `@codesandbox/sandpack-react` (template react-ts, Tailwind via CDN externalResources)
- DB: Postgres + Drizzle ORM (`drizzle-orm`, `postgres`)
- No auth: anonymous `visitor_id` httpOnly cookie set in middleware
- Deploy: Vercel

## Conventions
- UI language: Chinese (简体中文). Dark theme by default, clean look similar to atoms.dev.
- Server-only code in `src/server/*`; DB schema in `src/server/db/schema.ts`.
- Generated app files are `Record<string, string>` keyed by path like `/App.tsx`.
- Keep components small; no over-engineering; every phase must build (`pnpm build`) and work on Vercel.
- Env vars: DATABASE_URL, LLM_API_KEY, LLM_BASE_URL, LLM_MODEL. Keep `.env.example` updated.
