import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { GPushConfig } from "./types.js";

const configDir = path.join(os.homedir(), ".gpush");
const configFile = path.join(configDir, "config.json");
const DEFAULT_GITHUB_CLIENT_ID = "Ov23liZzARlqrCrpyOsZ";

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
    clientId: parsed.clientId || DEFAULT_GITHUB_CLIENT_ID,
    renderApiKey: parsed.renderApiKey?.trim() || undefined
  };
}

export function saveConfig(config: GPushConfig): void {
  fs.mkdirSync(configDir, { recursive: true });
  fs.writeFileSync(configFile, JSON.stringify(config, null, 2), { mode: 0o600 });
}

export function resolveClientId(existingConfig?: Partial<GPushConfig>): string | null {
  return process.env.GPUSH_GITHUB_CLIENT_ID?.trim() || existingConfig?.clientId?.trim() || DEFAULT_GITHUB_CLIENT_ID;
}

export async function interactiveSetup(existingConfig?: Partial<GPushConfig>): Promise<{
  authMode: "browser" | "token";
  clientId: string | null;
  token: string | null;
}> {
  const { createInterface } = await import("node:readline/promises");
  const rl = createInterface({
    input: process.stdin,
    output: process.stdout
  });

  const authChoiceRaw = (
    await rl.question("Connect with browser or paste token? [b/t, default: b]: ")
  )
    .trim()
    .toLowerCase();
  const authMode: "browser" | "token" = authChoiceRaw === "t" || authChoiceRaw === "token" ? "token" : "browser";
  let clientId = resolveClientId(existingConfig);
  let token: string | null = null;

  if (authMode === "token") {
    token = (await rl.question("Paste GitHub access token: ")).trim();
  }

  rl.close();

  if (authMode === "token" && !token) {
    throw new Error("A GitHub access token is required for token mode.");
  }

  return { authMode, clientId, token };
}
