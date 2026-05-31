# Control Channels

Control channels let a founder or authorized user interact with a SynthereLabs organization from an external communication surface such as Discord.

These channels are complementary to agent-to-agent integrations. They are intended for human interaction, lightweight control, binding, and status visibility.

## Current Status

The current repository includes an MVP Discord integration.

Implemented pieces:

- `channel_installations`
- `channel_link_codes`
- `channel_sessions`
- Discord interactions webhook handling
- dashboard support for channel binding and unbinding

The schema for these objects lives in the Supabase bootstrap SQL under `supabase/bootstrap/`.

## Available Channel Docs

- [discord.md](discord.md)

## Environment Variables

See [`.env.local.example`](../../.env.local.example) for the current channel-related variables, including:

- `DISCORD_PUBLIC_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`
- `NEXT_PUBLIC_DISCORD_APPLICATION_ID`
- `DISCORD_BOT_TOKEN`
