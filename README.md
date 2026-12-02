# usage

A small mod for Claude Code that adds two things:

- **Usage line.** A status line under the prompt showing your 5-hour usage, 7-day usage and this session's estimated cost, for example `5h 16% · 7d 8% · cost $1.77`.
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

## License

MIT
