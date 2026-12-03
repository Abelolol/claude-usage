# usage

A small mod for Claude Code that adds three things:

- **Usage line.** A status line under the prompt showing your 5-hour usage, 7-day usage and this session's estimated cost, for example `5h 16% · 7d 8% · cost $1.77`.
- **Cache timer.** The same line counts down how long the main chat's prompt cache has left (1 hour), for example `cache 54m`. It turns to `🔴 cache 8m` under 10 minutes and `⚫ cache expired` at zero. While a subagent is running, `agent 3m` shows its 5-minute cache. If you send a message after the cache expired, a dialog asks whether to send anyway, because the whole conversation is read again at full price.
- **Alerts.** A short notice above the prompt, for four seconds, when Claude runs a skill, spawns a subagent or calls a third-party MCP tool. Claude Code's own built-in MCP tools stay quiet.

Alerts look like this, with the category in bold and the detail in gray:

```
skill  /keybindings-help
mcp  crawl4ai › balance
agent spawned  general-purpose: Reply ok
```

## Install

At the prompt of a Claude Code terminal session:

```
/plugin install usage --marketplace Abelolol/claude-usage
```

Answer `y` to add the marketplace, then pick a scope. From a shell:

```
claude plugin install usage --marketplace Abelolol/claude-usage
```

## Customize

- The built-in MCP servers that stay quiet are listed in `BUILT_IN_SERVERS` in `hooks/register.tsx`. Add a server name there to hide its alerts too.
- `SHOW_MS` in the same file sets how long an alert stays, and `MAX_ROWS` how many can stack.
- `MAIN_TTL_MS`, `AGENT_TTL_MS` and `RED_MS` set the cache lifetimes and when the timer turns red.

## License

MIT
