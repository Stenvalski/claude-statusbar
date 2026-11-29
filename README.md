# claude-statusbar

A status line for [Claude Code](https://claude.com/claude-code): subscription usage, model, context window,
git branch and your task list, plus one row per running sub-agent. Plain Node 18+, no dependencies.

```
5h ███████████████░░74%  resets in 1h35m │ 7d 41%
[Opus 5.5] high │ ctx ███████████░░░░░55%  │ ⎇ main │ ●●○○○ 2/5 tasks
▸ Running the gate
○ Review
○ Merge
  ✓ 2 done
```

- **5h**: 5-hour usage bar and time until it resets; **7d**: 7-day usage. Needs a Pro/Max login.
- **ctx**: how full the context window is. Bars are green, yellow from 70%, red from 90%.
- **Tasks**: done/total, then up to 5 open tasks (current one first).
- **Sub-agents** (`subagent-statusline.js`): status, name, task, model, elapsed time, tokens and worktree.

## Install

```
git clone https://github.com/Stenvalski/claude-statusbar.git ~/claude-statusbar
node ~/claude-statusbar/install.js
```

Restart Claude Code. The installer adds `statusLine` and `subagentStatusLine` to `~/.claude/settings.json`
(backup: `settings.json.bak`), pointing at wherever you cloned the repo. Options:

- `--project`: write `./.claude/settings.json` instead.
- `--uninstall`: remove both entries.

To update: `git pull`. Run the installer again only if you move the folder.

The branch symbol can be changed with `AGENT_BOARD_BRANCH_SYMBOL` (e.g. `⑂` or `git:`).

## License

MIT, see [LICENSE](LICENSE).
