# Client Toolkit

This client application scaffolds a modern React stack so you can start building business features immediately. It bundles theming, layout primitives, data fetching, and testing utilities out of the box.

## Features

- ⚡️ **Vite + React 19 + TypeScript** for fast developer feedback
- 🎨 **Tailwind CSS** with typography plugin, custom design tokens, and a dark/light theme toggle
- 🧩 **shadcn-inspired UI primitives** (buttons, cards, dialogs, toasts) with accessible focus management
- 🗺 **React Router** for client-side navigation and a responsive layout with header, sidebar, and footer
- 📦 **TanStack Query + Axios** API client with auth interceptors, retry logic, and environment-driven base URL (`VITE_API_BASE_URL`)
- 🧠 **Zustand** store for global theme state (extendable for additional shared state)
- 🔔 **Sonner toasts** for non-blocking notifications
- ✅ **Vitest + Testing Library** configuration with DOM helpers and custom setup
- 🚦 **Cypress** end-to-end test placeholder ready for future automation

## Getting started

```bash
cd client
npm install
npm run dev
```

The development server starts at [http://localhost:5173](http://localhost:5173). Update your API endpoint by setting `VITE_API_BASE_URL` in a `.env` file (e.g. `.env.local`).

## Available scripts

| Script | Description |
| ------ | ----------- |
| `npm run dev` | Start the Vite dev server |
| `npm run build` | Type check and build the production bundle |
| `npm run preview` | Preview the production build locally |
| `npm run lint` | Run ESLint over the project |
| `npm run test` | Execute Vitest in watchless mode |
| `npm run test:watch` | Execute Vitest in watch mode |
| `npm run test:coverage` | Generate coverage reports via Vitest |
| `npm run test:e2e` | Run Cypress end-to-end tests in headless mode |
| `npm run cy:open` | Open the Cypress interactive runner |

## Project structure

```
src/
├── components/       # Layout shell and reusable UI primitives
├── lib/              # Axios client, query client, and utilities
├── pages/            # Route-aligned page components
├── providers/        # App-wide providers (theme, query, toaster)
├── store/            # Zustand stores
├── theme/            # Theme provider and helpers
├── test/             # Vitest setup files
└── App.tsx           # Route definitions
```

## Testing

- Unit and integration tests use **Vitest** with **@testing-library/react**. Custom setup lives in `src/test/setup.ts`.
- End-to-end tests default to **Cypress**; a smoke test lives under `cypress/e2e/smoke.cy.ts`.

## Accessibility and theming

Focus rings, skip links, and keyboard-friendly navigation are included by default. The theme toggle persists the user preference locally and respects the OS color scheme unless overridden.

## Extending the scaffold

- Add new pages under `src/pages` and define routes in `src/App.tsx`.
- Extend the Zustand stores in `src/store` for shared state needs.
- Reuse or expand the UI primitives in `src/components/ui` to keep design consistent.

Happy shipping!
