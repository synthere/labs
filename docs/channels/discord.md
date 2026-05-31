# Discord Channel Integration

This document covers the current Discord control-channel implementation in SynthereLabs.

## 1. Architecture

The current Discord integration is an interactions-webhook MVP.

- Inbound path: `POST /api/channels/discord/interactions`
- Signature verification: `X-Signature-Ed25519` and `X-Signature-Timestamp`
- Verification library: `tweetnacl`
- Persistence: server-side Supabase admin client using `SUPABASE_SERVICE_ROLE_KEY`

This design does not require a Discord Gateway worker for the basic bind-and-status flow.

## 2. Required Environment Variables

| Variable | Purpose |
| --- | --- |
| `DISCORD_PUBLIC_KEY` | Verifies inbound Discord interaction signatures |
| `SUPABASE_SERVICE_ROLE_KEY` | Allows privileged server-side writes for channel installation flows |
| `NEXT_PUBLIC_DISCORD_APPLICATION_ID` | Used to generate the "invite bot" link in the dashboard |
| `DISCORD_BOT_TOKEN` | Optional for future outbound Discord REST usage |

## 3. Discord Developer Portal Setup

1. Create a Discord application and bot.
2. Copy the Discord public key into `DISCORD_PUBLIC_KEY`.
3. Set the interactions endpoint URL to:

```text
https://<your-domain>/api/channels/discord/interactions
```

4. Install the bot into the target server with the required scopes, usually including:

- `bot`
- `applications.commands`

For local testing, use an HTTPS tunnel such as ngrok or a similar tool.

## 4. Slash Commands

The current code recognizes these command names:

| Command | Purpose |
| --- | --- |
| `nexora_bind` | Bind a Discord guild to a SynthereLabs organization using a link code |
| `nexora_status` | Return recent operational status for the bound organization |

Command registration depends on your preferred Discord workflow and may be managed through the Discord developer tooling or REST APIs.

## 5. Binding Flow

1. A founder opens the organization settings flow in SynthereLabs and generates a link code.
2. The code is stored in `channel_link_codes` with a limited lifetime.
3. In Discord, the user runs `/nexora_bind code:<link-code>`.
4. SynthereLabs verifies the code and writes a `channel_installations` record for the guild.

Note: the current slash-command names still use the `nexora_*` prefix for compatibility with the existing implementation.

After that, the guild is associated with the target organization.

## 6. Troubleshooting

### 6.1 Invalid signature

Check:

- `DISCORD_PUBLIC_KEY`
- whether any proxy rewrites the raw request body
- whether the public key matches the current Discord application

### 6.2 Discord not configured

Check:

- `DISCORD_PUBLIC_KEY`

### 6.3 Server misconfigured

Check:

- `SUPABASE_SERVICE_ROLE_KEY`
- `NEXT_PUBLIC_SUPABASE_URL`

### 6.4 Commands do not respond

Check:

- HTTPS reachability of the interactions endpoint
- slash-command registration
- correct command names: `nexora_bind` and `nexora_status`

## 7. Future Extensions

Possible future improvements include:

- a dedicated Discord Gateway worker
- outbound bot replies through Discord REST
- richer command surfaces beyond bind-and-status
