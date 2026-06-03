# Contributing to SynthereLabs

Thank you for your interest in contributing. This project is open source under the [MIT License](LICENSE).

## Getting started

1. Fork the repository and clone your fork.
2. Install dependencies: `npm install`
3. Copy environment template: `cp .env.local.example .env.local`
4. Keep local mode enabled for development (`DATA_PROVIDER=local` — see [README](README.md#quick-start)).
5. Run the dev server: `npm run dev` → [http://localhost:4012/dashboard](http://localhost:4012/dashboard)

## Before you open a PR

Run these from the repository root:

```bash
npm run lint
npm run test
npm run build   # optional but recommended for non-doc changes
```

CI runs lint and tests on Node.js 20. Use **Node.js 20 LTS** (18+ may work; 20 is what we test in CI).

## Pull request guidelines

- Open an issue first for large features or architectural changes.
- Keep PRs focused; split unrelated changes into separate PRs.
- Update documentation when behavior, APIs, or env vars change.
- Add or update tests for logic changes when practical.

## Code style

- TypeScript strictness as configured in the repo
- ESLint + Prettier (see `eslint.config.mjs`, `.prettierrc`)
- Prefer existing patterns in `src/domain`, `src/application`, and `src/infrastructure`

## Public roadmap

Delivery priorities and backlog items live in [docs/roadmap.md](docs/roadmap.md). Comment on issues if you want to pick up a listed item.

## Questions

- **Usage / product:** [docs/usage.md](docs/usage.md)
- **Bugs / features:** [GitHub Issues](https://github.com/synthere/labs/issues)
- **Security:** see [SECURITY.md](SECURITY.md)
