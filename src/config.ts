import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { GPushConfig, Visibility } from "./types.js";

const configDir = path.join(os.homedir(), ".gpush");
const configFile = path.join(configDir, "config.json");

export function getConfigPath(): string {
  return configFile;
}

export function loadConfig(): GPushConfig {
  if (!fs.existsSync(configFile)) {
    throw new Error(`Missing config. Run "gpush setup" first.`);
  }

  const raw = fs.readFileSync(configFile, "utf8");
  const parsed = JSON.parse(raw) as Partial<GPushConfig>;

  if (!parsed.username || !parsed.token) {
    throw new Error(`Invalid config at ${configFile}. Run "gpush setup" again.`);
  }

  return {
    username: parsed.username,
    token: parsed.token,
    defaultVisibility: parsed.defaultVisibility === "public" ? "public" : "private",
    clientId: parsed.clientId
  };
}

export function saveConfig(config: GPushConfig): void {
  fs.mkdirSync(configDir, { recursive: true });
  fs.writeFileSync(configFile, JSON.stringify(config, null, 2), { mode: 0o600 });
}

export function resolveClientId(existingConfig?: Partial<GPushConfig>): string | null {
  return process.env.GPUSH_GITHUB_CLIENT_ID?.trim() || existingConfig?.clientId?.trim() || null;
}

export async function interactiveSetup(existingConfig?: Partial<GPushConfig>): Promise<{
  defaultVisibility: Visibility;
  authMode: "browser" | "token";
  clientId: string | null;
  token: string | null;
}> {
  const { createInterface } = await import("node:readline/promises");
  const rl = createInterface({
    input: process.stdin,
    output: process.stdout
  });

  const existingVisibility = existingConfig?.defaultVisibility === "public" ? "public" : "private";
  const visibilityRaw = (
    await rl.question(`Default visibility (private/public) [${existingVisibility}]: `)
  )
    .trim()
    .toLowerCase();
  const authChoiceRaw = (
    await rl.question("Connect with browser or paste token? [browser/token, default: token]: ")
  )
    .trim()
    .toLowerCase();
  const authMode: "browser" | "token" = authChoiceRaw === "browser" ? "browser" : "token";
  let clientId = resolveClientId(existingConfig);
  let token: string | null = null;

  if (authMode === "browser" && !clientId) {
    clientId = (
      await rl.question("GitHub OAuth app client ID (or set GPUSH_GITHUB_CLIENT_ID): ")
    ).trim();
  }

  if (authMode === "token") {
    token = (await rl.question("Paste GitHub access token: ")).trim();
  }

  rl.close();

  if (authMode === "browser" && !clientId) {
    throw new Error("Browser login needs a GitHub OAuth app client ID. Set GPUSH_GITHUB_CLIENT_ID or choose token mode.");
  }

  if (authMode === "token" && !token) {
    throw new Error("A GitHub access token is required for token mode.");
  }

  const defaultVisibility: Visibility = visibilityRaw === "public" ? "public" : "private";
  return { defaultVisibility, authMode, clientId, token };
}
