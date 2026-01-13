# Wiki Lightning Storm

Minimal scaffold for the Wiki Lightning Storm visualization.

Quick start:

```bash
npm install
npm run dev
```

This initial scaffold includes a `StormCanvas` React component and empty `SimState` data structures. Next step: implement ingest and simulation logic.

Node runtime note
-----------------

Vite requires a modern Node runtime (>= 16.8.0). If you see an error mentioning `import` or `node:perf_hooks`, your local Node is likely too old. Recommended quick fixes:

Using nvm (recommended):

```bash
nvm install --lts
nvm use --lts
```

Check your Node version with:

```bash
node -v
```

Then reinstall deps and run dev:

```bash
npm install
npm run dev
```

If you'd like, I can add an `.nvmrc` file pointing to a specific LTS.
