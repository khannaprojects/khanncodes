# Bootstrap Monorepo

This repository is a Node.js workspaces monorepo providing a TypeScript React client and an Express server with shared tooling.

## Getting Started

1. Install dependencies:

   ```bash
   npm install
   ```

2. Copy environment variables:

   ```bash
   cp .env.example .env
   cp client/.env.example client/.env
   cp server/.env.example server/.env
   ```

3. Start both client and server in development mode:

   ```bash
   npm run dev
   ```

The command above uses `concurrently` to run the workspace dev servers:

- `npm run dev --workspace client` – launches Vite on port **5173**
- `npm run dev --workspace server` – launches the Express API on port **4000**

## Available Scripts

At the repository root:

- `npm run dev` – start both workspaces in development mode
- `npm run lint` – run ESLint across all workspaces
- `npm run format` – run Prettier checks across all workspaces
- `npm run test` – run the configured test runners for each workspace

Within each workspace you can run the same commands individually, for example:

```bash
npm run lint --workspace client
npm run test --workspace server
```

## Tooling

- **TypeScript** shared configuration lives in `packages/tsconfig`
- **ESLint** and **Prettier** configs are centralised at the repo root with workspace overrides
- **Husky** + **lint-staged** ensure formatting and linting run on commit

## Docker Support

A `docker-compose.yml` file orchestrates the local stack:

- `client` – Node 20, Vite dev server (port 5173)
- `server` – Node 20, Express API (port 4000)
- `mongo` – MongoDB 7 (port 27017)
- `redis` – Redis 7 (port 6379)
- Optional `localstack` (profile `aws`) and `minio` (profile `minio`) for S3 emulation

Build and run containers:

```bash
docker compose up --build
```

To enable the optional services, include their profiles, for example:

```bash
docker compose --profile aws up --build
```

## Path Aliases

Both workspaces use the `@/` prefix to reference their local `src` directories. The base configuration is shared via `packages/tsconfig/base.json`.
