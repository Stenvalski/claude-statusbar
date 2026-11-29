#!/usr/bin/env node
// Per-sub-agent row: who is working on what, on which model, in which worktree.
// Input: { columns, tasks: [...] } on stdin. Output: one JSON line per row.
const path = require('path');
const { C, readStdin, shortModel, fmtDuration, fmtTokens, bar, truncate, gitInfo } = require('./lib');

(async () => {
  const d = await readStdin();
  const cols = d.columns || parseInt(process.env.COLUMNS, 10) || 100;
  const now = Date.now();
  const lines = [];

  for (const t of d.tasks || []) {
    if (!t.id) continue;
    const icon = { running: `${C.yellow}●`, completed: `${C.green}✓`, failed: `${C.red}✗`, killed: `${C.gray}⊘` }[t.status] || `${C.gray}○`;
    const who = t.name || t.agentType || 'agent';
    const model = t.model ? shortModel(t.model) : 'resolving…';
    const effort = t.effort ? `/${t.effort}` : '';
    const elapsed = t.startTime ? fmtDuration(now - t.startTime) : '';
    const tokens = fmtTokens(t.tokenCount);
    const ctxPct = t.contextWindowSize ? Math.round((t.tokenCount / t.contextWindowSize) * 100) : null;

    // Worktree/folder of this agent: its own cwd if it differs from the session's.
    let where = '';
    if (t.cwd) {
      const g = gitInfo(t.cwd, `sub-${t.id}`, 10);
      where = ` ${C.cyan}⎇ ${path.basename(t.cwd)}${g ? ':' + g.branch : ''}${C.reset}`;
    }

    const meta = `${C.gray}${model}${effort} · ${elapsed} · ${tokens}tok${ctxPct != null ? ' ' + bar(ctxPct, 5) : ''}${C.reset}`;
    const head = `${icon} ${C.bold}${who}${C.reset}`;
    // Fixed parts use roughly 45 columns; give the rest to the task text.
    const room = Math.max(20, cols - 48);
    const task = truncate(t.label || t.description, room);
    lines.push(JSON.stringify({ id: t.id, content: `${head} ${task} ${meta}${where}` }));
  }

  process.stdout.write(lines.join('\n') + (lines.length ? '\n' : ''));
})();
