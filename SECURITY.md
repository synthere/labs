# Security Policy

## Supported versions

Security fixes are applied on the default branch (`main`). There are no separate LTS release branches at this time.

## Reporting a vulnerability

**Please do not open a public GitHub issue for security vulnerabilities.**

Report privately via one of:

- **[GitHub Security Advisories](https://github.com/synthere/labs/security/advisories/new)** (preferred)
- Email the maintainers through your existing Synthere contact channel if you already have one

Include:

- Description of the issue and impact
- Steps to reproduce
- Affected components (API route, auth, payments, etc.)
- Suggested fix if you have one

We aim to acknowledge reports within **5 business days** and will coordinate disclosure after a fix or mitigation is available.

## Scope notes

- `INTERNAL_WORKER_SECRET` and drain endpoints must stay protected in production
- Never commit `.env.local`, API keys, or `SUPABASE_SERVICE_ROLE_KEY`
- Payment and webhook flows are high-risk areas — extra scrutiny welcome
