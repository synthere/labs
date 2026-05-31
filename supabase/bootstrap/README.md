# Database Bootstrap

This directory contains the schema bootstrap files for the current SynthereLabs application.

## Files

| File | Purpose |
| --- | --- |
| `init_from_scratch.sql` | Recommended schema bootstrap for a fresh Supabase project |
| `00000000000000_clean_init.sql` | Identical schema, preserved for tooling compatibility |
| `reset_remote_dev_from_zero.sql` | Destructive reset runbook for remote development environments |

## Recommended Setup Flow

For a brand-new environment:

1. Create the Supabase project.
2. Run `init_from_scratch.sql`.
3. Configure the application environment variables.
4. Start the app and verify auth, storage, and runtime access.

For a destructive remote development reset:

1. Run `reset_remote_dev_from_zero.sql`.
2. Run `init_from_scratch.sql`.

## Notes

- The repository currently uses a bootstrap-first schema workflow.
- There is no active `supabase/migrations/` directory in this repo at the moment.
- `init_from_scratch.sql` should be treated as the authoritative schema source for fresh environments.
