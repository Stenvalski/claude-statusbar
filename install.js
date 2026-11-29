#!/usr/bin/env node
// Merges agent-board into ~/.claude/settings.json (backs it up first).
// Usage: node install.js [--uninstall] [--project]   (--project writes ./.claude/settings.json)
const fs = require('fs');
const os = require('os');
const path = require('path');

const here = __dirname;
const project = process.argv.includes('--project');
const target = project
  ? path.join(process.cwd(), '.claude', 'settings.json')
  : path.join(os.homedir(), '.claude', 'settings.json');

let settings = {};
if (fs.existsSync(target)) {
  settings = JSON.parse(fs.readFileSync(target, 'utf8'));
  fs.copyFileSync(target, target + '.bak');
}
fs.mkdirSync(path.dirname(target), { recursive: true });

if (process.argv.includes('--uninstall')) {
  delete settings.statusLine;
  delete settings.subagentStatusLine;
  console.log('Removed statusLine and subagentStatusLine from', target);
} else {
  settings.statusLine = { type: 'command', command: `node "${path.join(here, 'statusline.js')}"`, refreshInterval: 5 };
  settings.subagentStatusLine = { type: 'command', command: `node "${path.join(here, 'subagent-statusline.js')}"` };
  console.log('Installed into', target, '(backup: settings.json.bak). Restart Claude Code.');
}
fs.writeFileSync(target, JSON.stringify(settings, null, 2) + '\n');
