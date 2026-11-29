// Shared helpers for agent-board (zero dependencies, Node 18+).
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const C = {
  reset: '\x1b[0m', dim: '\x1b[2m', bold: '\x1b[1m',
  red: '\x1b[31m', green: '\x1b[32m', yellow: '\x1b[33m',
  blue: '\x1b[34m', magenta: '\x1b[35m', cyan: '\x1b[36m', gray: '\x1b[90m',
};

function readStdin() {
  return new Promise((resolve) => {
    let s = '';
    process.stdin.on('data', (c) => (s += c));
    process.stdin.on('end', () => {
      try { resolve(JSON.parse(s || '{}')); } catch { resolve({}); }
    });
  });
}

// "claude-opus-5-5" -> "opus-5-5"; display names pass through.
function shortModel(id) {
  if (!id) return '?';
  return String(id).replace(/^claude-/, '').replace(/-\d{8}$/, '');
}

function fmtDuration(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(s / 60);
  return m > 0 ? `${m}m${String(s % 60).padStart(2, '0')}s` : `${s}s`;
}

function fmtTokens(n) {
  if (!n) return '0';
  return n >= 1000 ? `${(n / 1000).toFixed(n >= 10000 ? 0 : 1)}k` : String(n);
}

// Solid bar made only of background-coloured cells (no partial glyphs, so every cell
// has identical height in any font). The percentage is written inside the bar, right-aligned,
// on top of whichever colour is under it. 20 cells = 5% per cell.
function bar(pct, width = 20) {
  const p = Math.max(0, Math.min(100, pct || 0));
  const filled = Math.round((p / 100) * width);
  const code = p >= 90 ? 196 : p >= 70 ? 220 : 41;
  const label = `${Math.round(p)}% `;
  const start = width - label.length;
  const fg = code === 220 || code === 41 ? '\x1b[30m' : '\x1b[97m'; // dark text on green/yellow, white on red
  let out = '';
  for (let i = 0; i < width; i++) {
    const bg = i < filled ? code : 238;
    const textFg = i < filled ? fg : '\x1b[97m';
    out += `${textFg}\x1b[48;5;${bg}m${i >= start ? label[i - start] : ' '}`;
  }
  return out + C.reset;
}

function truncate(s, max) {
  s = String(s || '').replace(/\s+/g, ' ');
  return s.length > max ? s.slice(0, Math.max(0, max - 1)) + '…' : s;
}

function git(cwd, args) {
  try {
    return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 1500 }).trim();
  } catch { return null; }
}

// Cached git summary (per session) so a slow repo never blocks the status line.
function gitInfo(cwd, sessionId, maxAgeSec = 5) {
  if (!cwd) return null;
  const file = path.join(os.tmpdir(), `agent-board-git-${(sessionId || 'nosession').replace(/[^\w-]/g, '')}`);
  try {
    const st = fs.statSync(file);
    if (Date.now() - st.mtimeMs < maxAgeSec * 1000) {
      const cached = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (cached.cwd === cwd) return cached;
    }
  } catch { /* stale or missing */ }
  if (git(cwd, ['rev-parse', '--git-dir']) === null) return null;
  const branch = git(cwd, ['branch', '--show-current']) || git(cwd, ['rev-parse', '--short', 'HEAD']) || '?';
  const porcelain = git(cwd, ['status', '--porcelain']) || '';
  const lines = porcelain ? porcelain.split('\n') : [];
  const staged = lines.filter((l) => /^[MADRC]/.test(l)).length;
  const modified = lines.filter((l) => /^.[MD]/.test(l)).length;
  const untracked = lines.filter((l) => l.startsWith('??')).length;
  const wtList = git(cwd, ['worktree', 'list', '--porcelain']) || '';
  const worktrees = (wtList.match(/^worktree /gm) || []).length;
  const info = { cwd, branch, staged, modified, untracked, worktrees };
  try { fs.writeFileSync(file, JSON.stringify(info)); } catch { /* ignore */ }
  return info;
}

// Read to-dos from the session transcript. Supports the classic TodoWrite tool
// and the TaskCreate/TaskUpdate tools. Best effort: returns [] on any problem.
function readTodos(transcriptPath) {
  if (!transcriptPath) return [];
  let text;
  try {
    const st = fs.statSync(transcriptPath);
    const MAX = 6 * 1024 * 1024;
    const fd = fs.openSync(transcriptPath, 'r');
    const len = Math.min(st.size, MAX);
    const buf = Buffer.alloc(len);
    fs.readSync(fd, buf, 0, len, st.size - len);
    fs.closeSync(fd);
    text = buf.toString('utf8');
  } catch { return []; }

  let todoWrite = null;      // latest full list
  let tasks = [];            // incremental list
  const byId = new Map();
  let nextId = 1;
  for (const line of text.split('\n')) {
    if (!line.includes('tool_use')) continue;
    let obj;
    try { obj = JSON.parse(line); } catch { continue; }
    const content = obj && obj.message && obj.message.content;
    if (!Array.isArray(content)) continue;
    for (const part of content) {
      if (!part || part.type !== 'tool_use') continue;
      const inp = part.input || {};
      if (part.name === 'TodoWrite' && Array.isArray(inp.todos)) {
        todoWrite = inp.todos.map((t) => ({ text: t.content || t.subject || '', active: t.activeForm || '', status: t.status || 'pending' }));
      } else if (part.name === 'TaskCreate') {
        const t = { text: inp.subject || '', active: inp.activeForm || '', status: 'pending' };
        byId.set(String(nextId++), t); tasks.push(t);
      } else if (part.name === 'TaskUpdate' && inp.taskId != null) {
        const t = byId.get(String(inp.taskId));
        if (!t) continue;
        if (inp.status === 'deleted') tasks = tasks.filter((x) => x !== t);
        else {
          if (inp.status) t.status = inp.status;
          if (inp.subject) t.text = inp.subject;
          if (inp.activeForm) t.active = inp.activeForm;
        }
      }
    }
  }
  return tasks.length ? tasks : todoWrite || [];
}

module.exports = { C, readStdin, shortModel, fmtDuration, fmtTokens, bar, truncate, gitInfo, readTodos };
