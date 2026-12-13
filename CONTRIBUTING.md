# Contributing to ThaiGeo Studio

## Prerequisites
- Node.js `22.x` LTS (pinned in `.nvmrc`)
- npm `11.x`

## Local Setup & Commands
```bash
npm ci
npm run dev          # Start Vite dev server
npm run lint         # ESLint strict check
npm run typecheck    # TypeScript tsc --noEmit
npm run test         # Vitest unit, math invariant & benchmark suite
npm run build        # Production build (Vite 8 / Rolldown)
npm run test:e2e     # Playwright Chromium E2E suite
npm run test:e2e:all # Cross-browser Playwright (Chromium, Firefox, WebKit)
```

## Engineering Rules
- Never introduce `eval`, `new Function`, or user-facing JSXGraph JessieCode execution.
- Preserve `GeometryDocument` as the single persistent source of truth; keep JSXGraph runtime objects out of serializable state.
- Maintain strict TypeScript, scale-aware numerical tolerances, and non-weakened mathematical test assertions.
- Never commit proprietary fonts or user project data.
