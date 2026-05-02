import { spawnSync } from "node:child_process";
import path from "node:path";
import { GitStatusSummary } from "./types.js";

interface RunResult {
  stdout: string;
  stderr: string;
  status: number;
}

function run(command: string, args: string[], cwd = process.cwd(), allowFailure = false): RunResult {
  const result = spawnSync(command, args, {
    cwd,
    encoding: "utf8"
  });

  const stdout = result.stdout?.trim() ?? "";
  const stderr = result.stderr?.trim() ?? "";
  const status = result.status ?? 1;

  if (!allowFailure && status !== 0) {
    throw new Error(stderr || stdout || `Command failed: ${command} ${args.join(" ")}`);
  }

  return { stdout, stderr, status };
}

export function runGit(args: string[], cwd = process.cwd(), allowFailure = false): RunResult {
  return run("git", args, cwd, allowFailure);
}

export function ensureGitAvailable(): void {
  run("git", ["--version"]);
}

export function isGitRepo(cwd = process.cwd()): boolean {
  return run("git", ["rev-parse", "--is-inside-work-tree"], cwd, true).status === 0;
}

export function getGitRoot(cwd = process.cwd()): string | null {
  const result = run("git", ["rev-parse", "--show-toplevel"], cwd, true);
  return result.status === 0 ? path.resolve(result.stdout) : null;
}

export function isGitRoot(cwd = process.cwd()): boolean {
  const root = getGitRoot(cwd);
  return root === path.resolve(cwd);
}

export function initRepository(cwd = process.cwd(), options: { forceHere?: boolean } = {}): void {
  if (!options.forceHere && isGitRepo(cwd)) {
    return;
  }

  const initMain = run("git", ["init", "-b", "main"], cwd, true);
  if (initMain.status !== 0) {
    run("git", ["init"], cwd);
    run("git", ["checkout", "-b", "main"], cwd);
  }
}

export function getRepoNameFromFolder(cwd = process.cwd()): string {
  return path.basename(cwd);
}

export function getCurrentBranch(cwd = process.cwd()): string {
  const branch = run("git", ["branch", "--show-current"], cwd).stdout;
  return branch || "main";
}

export function branchExists(branch: string, cwd = process.cwd()): boolean {
  return run("git", ["rev-parse", "--verify", branch], cwd, true).status === 0;
}

export function checkoutBranch(branch: string, cwd = process.cwd()): void {
  if (branchExists(branch, cwd)) {
    run("git", ["checkout", branch], cwd);
  } else {
    run("git", ["checkout", "-b", branch], cwd);
  }
}

export function checkoutRemoteBranch(branch: string, cwd = process.cwd()): void {
  const remoteBranch = `origin/${branch}`;
  const hasRemoteBranch = run("git", ["rev-parse", "--verify", remoteBranch], cwd, true).status === 0;

  if (!hasRemoteBranch) {
    throw new Error(`Remote branch ${remoteBranch} was not found.`);
  }

  if (branchExists(branch, cwd)) {
    run("git", ["checkout", branch], cwd);
    return;
  }

  run("git", ["checkout", "-b", branch, "--track", remoteBranch], cwd);
}

export function addAll(cwd = process.cwd()): void {
  run("git", ["add", "."], cwd);
}

export function hasCommits(cwd = process.cwd()): boolean {
  return run("git", ["rev-parse", "--verify", "HEAD"], cwd, true).status === 0;
}

export function hasChanges(cwd = process.cwd()): boolean {
  return run("git", ["status", "--porcelain"], cwd).stdout.length > 0;
}

export function commitAll(message: string, cwd = process.cwd()): boolean {
  addAll(cwd);
  if (!hasChanges(cwd)) {
    return false;
  }

  run("git", ["commit", "-m", message], cwd);
  return true;
}

export function commitEmpty(message: string, cwd = process.cwd()): void {
  run("git", ["commit", "--allow-empty", "-m", message], cwd);
}

export function getRemoteUrl(remote = "origin", cwd = process.cwd()): string | null {
  const result = run("git", ["remote", "get-url", remote], cwd, true);
  return result.status === 0 ? result.stdout : null;
}

export function setOrigin(url: string, cwd = process.cwd(), options: { replace?: boolean } = {}): void {
  const existing = getRemoteUrl("origin", cwd);
  if (!existing) {
    run("git", ["remote", "add", "origin", url], cwd);
    return;
  }

  if (options.replace) {
    run("git", ["remote", "set-url", "origin", url], cwd);
    return;
  }

  if (existing !== url) {
    throw new Error(`Existing origin remote points to ${existing}. Update it manually if you want to replace it.`);
  }
}

export function pushBranch(branch: string, cwd = process.cwd()): void {
  if (!getRemoteUrl("origin", cwd)) {
    throw new Error(`Origin remote is not configured. Run "gpush init" first.`);
  }
  run("git", ["push", "-u", "origin", branch], cwd);
}

export function pullBranch(branch: string, cwd = process.cwd()): void {
  run("git", ["pull", "--ff-only", "origin", branch], cwd);
}

export function syncBranchFromRemote(branch: string, cwd = process.cwd()): void {
  run("git", ["fetch", "origin", branch], cwd);
  checkoutRemoteBranch(branch, cwd);
  run("git", ["merge", "--ff-only", `origin/${branch}`], cwd);
}

export function mergeIntoTarget(sourceBranch: string, targetBranch: string, cwd = process.cwd()): void {
  syncBranchFromRemote(targetBranch, cwd);
  run("git", ["merge", "--no-ff", sourceBranch, "-m", `merge: ${sourceBranch} -> ${targetBranch}`], cwd);
  pushBranch(targetBranch, cwd);
}

export function getStatusSummary(cwd = process.cwd()): GitStatusSummary {
  const branch = getCurrentBranch(cwd);
  const porcelain = run("git", ["status", "--porcelain"], cwd).stdout;
  const lines = porcelain ? porcelain.split("\n") : [];

  let staged = 0;
  let unstaged = 0;
  let untracked = 0;

  for (const line of lines) {
    if (!line) {
      continue;
    }

    const x = line[0];
    const y = line[1];

    if (x === "?" && y === "?") {
      untracked += 1;
      continue;
    }

    if (x !== " ") {
      staged += 1;
    }

    if (y !== " ") {
      unstaged += 1;
    }
  }

  const upstream = run("git", ["rev-parse", "--abbrev-ref", "--symbolic-full-name", "@{upstream}"], cwd, true);
  let ahead: number | null = null;
  let behind: number | null = null;

  if (upstream.status === 0) {
    const counts = run("git", ["rev-list", "--left-right", "--count", "@{upstream}...HEAD"], cwd, true);
    if (counts.status === 0 && counts.stdout) {
      const [behindCount, aheadCount] = counts.stdout.split(/\s+/).map((value) => Number.parseInt(value, 10));
      ahead = Number.isFinite(aheadCount) ? aheadCount : 0;
      behind = Number.isFinite(behindCount) ? behindCount : 0;
    }
  }

  const remoteUrl = getRemoteUrl("origin", cwd);

  return {
    branch,
    staged,
    unstaged,
    untracked,
    totalChangedFiles: lines.length,
    ahead,
    behind,
    hasCommits: hasCommits(cwd),
    remoteName: remoteUrl ? "origin" : null,
    remoteUrl
  };
}

export function parseGitHubRemote(url: string): { owner: string; repo: string } | null {
  const httpsMatch = url.match(/github\.com[:/](.+?)\/(.+?)(?:\.git)?$/);
  if (!httpsMatch) {
    return null;
  }

  return {
    owner: httpsMatch[1],
    repo: httpsMatch[2]
  };
}
