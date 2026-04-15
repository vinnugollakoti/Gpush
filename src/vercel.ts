import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

interface CommandResult {
  stdout: string;
  stderr: string;
  status: number;
}

interface VercelProjectLink {
  projectId?: string;
  orgId?: string;
  projectName?: string;
}

function runVercel(args: string[], inherit = false): CommandResult {
  const result = spawnSync("vercel", args, {
    cwd: process.cwd(),
    encoding: "utf8",
    stdio: inherit ? "inherit" : "pipe"
  });

  return {
    stdout: result.stdout?.trim() ?? "",
    stderr: result.stderr?.trim() ?? "",
    status: result.status ?? 1
  };
}

export function ensureVercelAvailable(): void {
  const result = runVercel(["--version"]);
  if (result.status !== 0) {
    throw new Error(
      'Vercel CLI is not installed. Install it with "pnpm i -g vercel" and then run "gpush setup vercel".'
    );
  }
}

export function getVercelUser(): string | null {
  const result = runVercel(["whoami"]);
  return result.status === 0 ? result.stdout : null;
}

export function runVercelLogin(): void {
  const result = runVercel(["login"], true);
  if (result.status !== 0) {
    throw new Error('Vercel login was not completed. Run "gpush setup vercel" again.');
  }
}

export function isVercelLinked(cwd = process.cwd()): boolean {
  return fs.existsSync(path.join(cwd, ".vercel", "project.json"));
}

export function resetLocalVercelLink(cwd = process.cwd()): void {
  fs.rmSync(path.join(cwd, ".vercel"), { recursive: true, force: true });
}

export function getVercelLink(cwd = process.cwd()): VercelProjectLink | null {
  const linkFile = path.join(cwd, ".vercel", "project.json");
  if (!fs.existsSync(linkFile)) {
    return null;
  }

  try {
    const raw = fs.readFileSync(linkFile, "utf8");
    const parsed = JSON.parse(raw) as VercelProjectLink;
    return parsed;
  } catch {
    return null;
  }
}

export function runVercelLink(projectName?: string): void {
  const args = projectName ? ["link", "--yes", "--project", projectName] : ["link"];
  const result = runVercel(args, true);
  if (result.status !== 0) {
    throw new Error('Vercel project linking was not completed. Run "gpush setup vercel" again.');
  }
}

export function connectVercelGit(): void {
  const result = runVercel(["git", "connect", "--yes"], true);
  const combined = `${result.stdout}\n${result.stderr}`.toLowerCase();
  if (result.status !== 0 && !combined.includes("already connected")) {
    throw new Error(
      'Vercel could not connect the linked Git repository. Make sure the project has an origin remote and try "gpush setup vercel" again.'
    );
  }
}

export function deployToVercel(production = false): { deploymentUrl: string } {
  const args = ["deploy", "--yes"];
  if (production) {
    args.push("--prod");
  }

  const result = runVercel(args);
  if (result.status !== 0) {
    throw new Error(result.stderr || result.stdout || "Vercel deployment failed.");
  }

  const candidates = `${result.stdout}\n${result.stderr}`
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  const deploymentUrl = [...candidates].reverse().find((line) => /^https?:\/\//.test(line));

  if (!deploymentUrl) {
    throw new Error("Vercel deploy finished, but gpush could not find the deployment URL.");
  }

  return { deploymentUrl };
}

export function assignVercelAlias(deploymentUrl: string, domain: string): { success: boolean; message: string } {
  const result = runVercel(["alias", "set", deploymentUrl, domain]);
  const message = result.stdout || result.stderr || "";
  return {
    success: result.status === 0,
    message
  };
}

export function doesVercelAliasExist(domain: string): boolean {
  const result = runVercel(["alias", "ls", "--limit", "100"]);
  if (result.status !== 0) {
    return false;
  }

  const haystack = `${result.stdout}\n${result.stderr}`.toLowerCase();
  return haystack.split(/\s+/).includes(domain.toLowerCase());
}
