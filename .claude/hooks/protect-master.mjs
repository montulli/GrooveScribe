#!/usr/bin/env node
// Claude Code PreToolUse hook: stop Claude from committing on, or pushing to, master.
//
// Wired up in .claude/settings.json for the Bash and PowerShell tools. Reads the hook's JSON
// from stdin; exit code 2 blocks the tool call and shows stderr to Claude. Any unexpected
// problem (no git, not a repo, bad input) lets the command through: the hook is a guard rail,
// GitHub branch protection is the real lock.
//
// Blocks:
//   git commit ...                  while the checked-out branch is master (or main)
//   git push                        with no branch named, while on master (or main)
//   git push <remote> master        or any refspec whose target is master/main (HEAD:master, x:main)

import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const PROTECTED = new Set(['master', 'main']);

function readInput() {
  try {
    return JSON.parse(readFileSync(0, 'utf8'));
  } catch {
    return null;
  }
}

function currentBranch(cwd) {
  try {
    // Resolving git from PATH is intended: this runs on Linux and Windows with git wherever installed.
    // eslint-disable-next-line sonarjs/no-os-command-from-path
    return execFileSync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], {
      cwd,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    return null;
  }
}

/** Split a shell command line into simple commands (on ; && || | and newlines), then words. */
function gitInvocations(command) {
  return command
    .split(/&&|\|\||[;|\n]/)
    .map((part) => part.trim().split(/\s+/).filter(Boolean))
    .filter((words) => words[0] === 'git' || words[0] === 'git.exe')
    .map((words) => {
      // Skip git's global options (-C <dir>, -c <k=v>, --no-pager, ...) to find the subcommand.
      let i = 1;
      while (i < words.length && words[i].startsWith('-')) {
        i += words[i] === '-C' || words[i] === '-c' ? 2 : 1;
      }
      return { sub: words[i], args: words.slice(i + 1) };
    });
}

function pushTargets(args) {
  // Positional args after `push`: [remote, refspec...]. Options are ignored.
  const positional = args.filter((a) => !a.startsWith('-'));
  return positional.slice(1).map((spec) => {
    const target = spec.includes(':') ? spec.split(':').pop() : spec;
    return target.replace(/^\+/, '').replace(/^refs\/heads\//, '');
  });
}

function violation(command, branch) {
  for (const { sub, args } of gitInvocations(command)) {
    if (sub === 'commit' && PROTECTED.has(branch)) {
      return `"git commit" on ${branch}`;
    }
    if (sub === 'push') {
      const targets = pushTargets(args);
      const hit = targets.find((t) => PROTECTED.has(t));
      if (hit) return `"git push" to ${hit}`;
      if (targets.length === 0 && PROTECTED.has(branch)) return `"git push" from ${branch}`;
    }
  }
  return null;
}

const input = readInput();
const command = input?.tool_input?.command;
if (typeof command !== 'string' || !/\bgit(\.exe)?\b/.test(command)) process.exit(0);

const branch = currentBranch(input.cwd || process.cwd());
const problem = violation(command, branch);
if (problem) {
  process.stderr.write(
    `Blocked ${problem}: this project never commits to or pushes master directly.\n` +
      'Create a feature branch (git switch -c <name>), commit there, push it, and open a pull ' +
      'request into master (gh pr create --base master). See "Git workflow" in CLAUDE.md.\n'
  );
  process.exit(2);
}
process.exit(0);
