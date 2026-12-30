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

## T3 Code version

`t3code/usage.patch` brings the same three features to [T3 Code](https://github.com/pingdotgg/t3code) as a custom desktop frontend. It needs a T3 Code build that has **View → Use Custom Frontend…** (Nightly `v0.1.16-nightly.20261211.6055` or later).

It works with any provider T3 Code runs, such as Claude, Codex and Antigravity (Gemini).

- **Usage line**, right-aligned under the prompt: `5h ↻ 2h 14m (16%) · 7d ↻ 3d 6h (8%) · cost $1.77 · cache 54m`.
  - The limits come from T3's own usage-limit data for the selected provider. Each label shows the window's length, so a provider with other windows reads correctly.
  - A mint-green second line appears only when T3 reports available reset credits for the selected account. For example, `Free weekly reset available · Expires in 6h`. Claude can identify the reset type. Codex supplies a count, so you may see `2 free resets available`. Unknown expiry dates are omitted. The notice hides when a reported expiry passes until refreshed data confirms what's left. This is informational and never spends a credit.
  - The cost estimates the main agent's work in this chat. It uses the per-model prices from T3's **Usage** page (including any custom prices), with a built-in Claude price table as a fallback. A `+` means some turns, such as subagent work, are not counted.
  - The cache timer shows for Claude threads only, using the expiry T3 records for each Claude turn. It updates once a minute.
- **Expired-cache check** (Claude only): sending after the cache expired opens a confirm dialog first.
- **Alerts**, right-aligned above the prompt for four seconds, when the agent runs a skill, spawns a subagent or calls a third-party MCP tool. Claude skills are caught from its Skill tool; other agents' skills when they read a `SKILL.md`. T3 Code's own MCP tools stay quiet.

Not ported: the 5-minute subagent cache timer and alerts for skills you type yourself. Antigravity support is untested. The pinned T3 version has no Antigravity reset credit source.

To use it, check out the tag that matches your installed T3 Code version, apply the patch and build:

```sh
git clone --branch v0.1.16-nightly.20261211.6055 https://github.com/pingdotgg/t3code.git
cd t3code
git apply /path/to/claude-usage/t3code/usage.patch
vp i
cd apps/web && vp build
```

To test reset notices after applying the patch, run `vp test run src/components/chat/usageReset.test.ts` from `apps/web`.

Then choose **View → Use Custom Frontend…** in T3 Code and pick `apps/web/dist`. **View → Restore Bundled Frontend** switches back.

To keep it working after T3 Code updates, commit the patch on a `usage` branch, tag its base (`git tag usage-base <tag>`), and run `t3code/update.sh`. It reads the installed app's version, moves the branch onto that release, reinstalls and rebuilds. It expects the checkout in a `t3code` folder next to this repository (or set `T3_CHECKOUT`), and stops without changing anything if the changes clash with the new release. The fallback Claude prices, hidden MCP servers and the red threshold are constants in `apps/web/src/components/chat/UsageLine.tsx`. The colors are `--color-usage-*` in `apps/web/src/index.css`.

## License

MIT
