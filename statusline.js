#!/usr/bin/env node
// Main status line: model, git folder/branch/worktree, progress, to-do list.
const path = require('path');
const { C, readStdin, bar, truncate, readTodos, gitInfo } = require('./lib');

function fmtReset(ms) {
  const m = Math.round(ms / 60000);
  if (m >= 1440) return `${Math.floor(m / 1440)}d${Math.floor((m % 1440) / 60)}h`;
  return m >= 60 ? `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}m` : `${m}m`;
}

(async () => {
  const d = await readStdin();
  const cols = parseInt(process.env.COLUMNS, 10) || 100;
  const out = [];

  // Subscription line: 5h bar + reset countdown, then 7d percentage.
  const rl = d.rate_limits || {};
  const f = rl.five_hour, w7 = rl.seven_day;
  let usageLine;
  if (f && f.used_percentage != null) {
    usageLine = `5h ${bar(f.used_percentage, 20)}`;
    const left = f.resets_at ? f.resets_at * 1000 - Date.now() : 0;
    if (left > 0) usageLine += ` resets in ${fmtReset(left)}`;
    if (w7 && w7.used_percentage != null) usageLine += ` ${C.gray}│${C.reset} 7d ${Math.round(w7.used_percentage)}%`;
  } else {
    usageLine = `${C.dim}5h usage: not available yet (needs a Pro/Max login and one reply)${C.reset}`;
  }

  // Model line: model, effort, context window.
  const model = (d.model && (d.model.display_name || d.model.id)) || '?';
  const effort = d.effort && d.effort.level ? ` ${C.dim}${d.effort.level}${C.reset}` : '';
  const pct = (d.context_window && d.context_window.used_percentage) || 0;
  // Branch symbol is configurable: set AGENT_BOARD_BRANCH_SYMBOL, e.g. "⑂" or "git:".
  const sym = process.env.AGENT_BOARD_BRANCH_SYMBOL || '⎇';
  const dir = (d.workspace && d.workspace.current_dir) || d.cwd || '';
  const g = gitInfo(dir, d.session_id);
  const branch = g ? ` ${C.gray}│${C.reset} ${C.magenta}${sym} ${g.branch}${C.reset}` : '';
  const modelLine = `${C.cyan}${C.bold}[${model}]${C.reset}${effort} ${C.gray}│${C.reset} ctx ${bar(pct, 20)}${branch}`;

  // Tasks
  const todos = readTodos(d.transcript_path);
  const done = todos.filter((t) => t.status === 'completed').length;

  let tasksPart = '';
  if (todos.length) {
    // One dot per task (scaled down to 10 dots for long lists).
    const n = Math.min(todos.length, 10);
    const filled = Math.round((done / todos.length) * n);
    const dots = `${C.green}${'●'.repeat(filled)}${C.gray}${'○'.repeat(n - filled)}${C.reset}`;
    tasksPart = ` ${C.gray}│${C.reset} ${dots} ${done}/${todos.length} tasks`;
  }
  out.push(usageLine, modelLine + tasksPart);

  // To-do list: in-progress first, then pending, then a collapsed done count.
  if (todos.length) {
    const maxRows = 5;
    const active = todos.filter((t) => t.status === 'in_progress');
    const pending = todos.filter((t) => t.status === 'pending');
    const rows = [];
    for (const t of active) rows.push(`${C.yellow}▸ ${truncate(t.active || t.text, cols - 4)}${C.reset}`);
    for (const t of pending) rows.push(`${C.gray}○ ${truncate(t.text, cols - 4)}${C.reset}`);
    const shown = rows.slice(0, maxRows);
    out.push(...shown);
    const hidden = rows.length - shown.length;
    if (hidden > 0 || done > 0) {
      out.push(`${C.dim}  ${done ? `✓ ${done} done` : ''}${done && hidden > 0 ? ' · ' : ''}${hidden > 0 ? `+${hidden} more` : ''}${C.reset}`);
    }
  }

  process.stdout.write(out.join('\n') + '\n');
})();
