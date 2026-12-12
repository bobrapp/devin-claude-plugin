# Devin plugin for Claude Code

Delegate work to [Devin](https://devin.ai) from Claude Code.

See the [changelog](CHANGELOG.md) for release notes.

## What's inside
- **MCP server** (`server/devin-mcp.mjs`, zero dependencies, Node 18+): `devin_create_session`, `devin_get_session`, `devin_list_sessions`, `devin_send_message`.
- **Slash commands**: `/devin <task>`, `/devin-status [session_id]`.
- **Skill**: `devin-delegation`, so Claude knows when and how to hand work to Devin.

## Setup
1. Create an API key in Devin: Settings → API Keys (app.devin.ai).
2. Put it in your shell profile (`~/.zshrc` / `~/.bashrc`). Don't commit it:
   ```bash
   export DEVIN_API_KEY="your-key"
   ```
3. Install the plugin (from the marketplace root, the folder containing `.claude-plugin/marketplace.json`):
   ```
   /plugin marketplace add /path/to/devin-claude-plugin
   /plugin install devin@devin-tools
   ```
4. Restart Claude Code, then run `/mcp` to confirm `devin` is connected.

Optional: `DEVIN_API_BASE` overrides the API base URL (default `https://api.devin.ai/v1`).

## Claude Code on the web
In cloud sessions you can store the key as a network secret for `api.devin.ai` instead of an env var. In that case set these environment variables on the cloud environment: `DEVIN_API_KEY=proxy-injected` (a placeholder that the proxy swaps for your real key) and `NODE_USE_ENV_PROXY=1` (Node's built-in fetch skips the proxy without it).
