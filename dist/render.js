import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
function runRender(args, inherit = false) {
    const result = spawnSync("render", args, {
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
function runCommand(command, args, inherit = false) {
    const result = spawnSync(command, args, {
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
function metadataFile(cwd = process.cwd()) {
    return path.join(cwd, ".gpush", "render.json");
}
function normalizeServices(payload) {
    if (Array.isArray(payload)) {
        return payload.map(normalizeService).filter((value) => value !== null);
    }
    if (payload && typeof payload === "object") {
        const candidate = payload;
        if (Array.isArray(candidate.services)) {
            return candidate.services.map(normalizeService).filter((value) => value !== null);
        }
        if (Array.isArray(candidate.items)) {
            return candidate.items.map(normalizeService).filter((value) => value !== null);
        }
    }
    return [];
}
function normalizeSingleService(payload) {
    const direct = normalizeService(payload);
    if (direct) {
        return direct;
    }
    if (payload && typeof payload === "object") {
        const candidate = payload;
        return (normalizeService(candidate.service) ??
            normalizeService(candidate.item) ??
            normalizeService(candidate.data) ??
            normalizeService(candidate.result) ??
            null);
    }
    return null;
}
function normalizeWorkspaces(payload) {
    if (Array.isArray(payload)) {
        return payload
            .map((item) => {
            if (!item || typeof item !== "object") {
                return null;
            }
            const value = item;
            const id = typeof value.id === "string" ? value.id : null;
            const name = typeof value.name === "string" ? value.name : null;
            return id && name ? { id, name } : null;
        })
            .filter((entry) => entry !== null);
    }
    if (payload && typeof payload === "object") {
        const candidate = payload;
        if (Array.isArray(candidate.workspaces)) {
            return normalizeWorkspaces(candidate.workspaces);
        }
        if (Array.isArray(candidate.items)) {
            return normalizeWorkspaces(candidate.items);
        }
    }
    return [];
}
function normalizeService(input) {
    if (!input || typeof input !== "object") {
        return null;
    }
    const value = input;
    const id = typeof value.id === "string" ? value.id : null;
    const name = typeof value.name === "string" ? value.name : null;
    if (!id || !name) {
        return null;
    }
    return {
        id,
        name,
        type: typeof value.type === "string" ? value.type : undefined,
        slug: typeof value.slug === "string" ? value.slug : undefined,
        url: typeof value.url === "string" ? value.url : undefined,
        repo: typeof value.repo === "string" ? value.repo : undefined,
        branch: typeof value.branch === "string" ? value.branch : undefined
    };
}
export function ensureRenderAvailable() {
    const result = runRender(["--version"]);
    if (result.status !== 0) {
        throw new Error('Render CLI is not installed. Install it first, then run "gpush setup render".');
    }
}
export function isRenderAvailable() {
    return runRender(["--version"]).status === 0;
}
export function canInstallRenderWithBrew() {
    return runCommand("brew", ["--version"]).status === 0;
}
export function installRenderWithBrew() {
    const result = runCommand("brew", ["install", "render"], true);
    if (result.status !== 0) {
        throw new Error('Homebrew could not install the Render CLI. Try "brew install render" manually.');
    }
}
export function getRenderUser() {
    const result = runRender(["whoami", "-o", "text"]);
    return result.status === 0 ? result.stdout : null;
}
export function runRenderLogin() {
    const result = runRender(["login"], true);
    if (result.status !== 0) {
        throw new Error('Render login was not completed. Run "gpush setup render" again.');
    }
}
export function getCurrentRenderWorkspace() {
    const result = runRender(["workspace", "current", "--output", "json"]);
    if (result.status !== 0 || !result.stdout) {
        return null;
    }
    try {
        const parsed = JSON.parse(result.stdout);
        return parsed.id && parsed.name ? { id: parsed.id, name: parsed.name } : null;
    }
    catch {
        return null;
    }
}
export function listRenderWorkspaces() {
    const result = runRender(["workspaces", "--output", "json"]);
    if (result.status !== 0 || !result.stdout) {
        return [];
    }
    try {
        return normalizeWorkspaces(JSON.parse(result.stdout));
    }
    catch {
        return [];
    }
}
export function setRenderWorkspace(workspace) {
    const result = runRender(["workspace", "set", workspace], true);
    if (result.status !== 0) {
        throw new Error(`Render workspace selection failed for ${workspace}.`);
    }
}
export function listRenderServices() {
    const result = runRender(["services", "--output", "json", "--confirm"]);
    if (result.status !== 0 || !result.stdout) {
        return [];
    }
    try {
        return normalizeServices(JSON.parse(result.stdout));
    }
    catch {
        return [];
    }
}
export function findRenderServiceByName(name) {
    return listRenderServices().find((service) => service.name === name) ?? null;
}
export function createRenderService(args) {
    const command = [
        "services",
        "create",
        "--type",
        "web_service",
        "--name",
        args.name,
        "--repo",
        args.repo,
        "--branch",
        args.branch,
        "--runtime",
        args.runtime,
        "--plan",
        args.plan ?? "free",
        "--start-command",
        args.startCommand,
        "--auto-deploy",
        "--output",
        "json",
        "--confirm"
    ];
    if (args.buildCommand) {
        command.push("--build-command", args.buildCommand);
    }
    if (args.rootDirectory && args.rootDirectory !== ".") {
        command.push("--root-directory", args.rootDirectory);
    }
    if (args.healthCheckPath) {
        command.push("--health-check-path", args.healthCheckPath);
    }
    for (const entry of args.envVars ?? []) {
        command.push("--env-var", `${entry.key}=${entry.value}`);
    }
    const result = runRender(command);
    if (result.status !== 0) {
        const output = [result.stderr, result.stdout].filter(Boolean).join("\n").trim();
        if (output.includes("received response code 402") || output.includes("Payment information is required")) {
            throw new Error([
                "Render rejected service creation with HTTP 402.",
                'gpush now defaults new services to the "free" plan, but this workspace still needs billing enabled or a plan that your account can create.',
                "Add a payment method in https://dashboard.render.com/billing, or create the service once in the Render Dashboard and rerun gpush to deploy the existing service."
            ].join(" "));
        }
        throw new Error(output ||
            'Render service creation failed. Make sure your Render account has Git deployment access to this GitHub repository.');
    }
    if (!result.stdout) {
        return null;
    }
    try {
        return normalizeSingleService(JSON.parse(result.stdout));
    }
    catch {
        return null;
    }
}
export function deployRenderService(serviceId) {
    const result = runRender(["deploys", "create", serviceId, "--wait", "--confirm"], true);
    if (result.status !== 0) {
        throw new Error("Render deployment failed.");
    }
}
export function loadRenderProjectState(cwd = process.cwd()) {
    const file = metadataFile(cwd);
    if (!fs.existsSync(file)) {
        return null;
    }
    try {
        return JSON.parse(fs.readFileSync(file, "utf8"));
    }
    catch {
        return null;
    }
}
export function saveRenderProjectState(state, cwd = process.cwd()) {
    const file = metadataFile(cwd);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(state, null, 2));
}
export function parseDotEnv(cwd = process.cwd()) {
    const envFile = path.join(cwd, ".env");
    if (!fs.existsSync(envFile)) {
        return [];
    }
    const raw = fs.readFileSync(envFile, "utf8");
    return raw
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter((line) => line && !line.startsWith("#"))
        .map((line) => {
        const index = line.indexOf("=");
        if (index === -1) {
            return null;
        }
        const key = line.slice(0, index).trim();
        let value = line.slice(index + 1).trim();
        if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
            value = value.slice(1, -1);
        }
        return key ? { key, value } : null;
    })
        .filter((entry) => entry !== null);
}
export async function syncRenderEnvVars(serviceId, apiKey, envVars) {
    for (const entry of envVars) {
        const response = await fetch(`https://api.render.com/v1/services/${serviceId}/env-vars/${encodeURIComponent(entry.key)}`, {
            method: "PUT",
            headers: {
                Authorization: `Bearer ${apiKey}`,
                Accept: "application/json",
                "Content-Type": "application/json"
            },
            body: JSON.stringify({ value: entry.value })
        });
        if (!response.ok) {
            const text = await response.text();
            throw new Error(`Render env sync failed for ${entry.key}: ${text}`);
        }
    }
}
export function copyToClipboard(value) {
    const platform = process.platform;
    const command = platform === "darwin"
        ? { cmd: "pbcopy", args: [] }
        : platform === "win32"
            ? { cmd: "clip", args: [] }
            : fs.existsSync("/usr/bin/xclip") || fs.existsSync("/bin/xclip")
                ? { cmd: "xclip", args: ["-selection", "clipboard"] }
                : fs.existsSync("/usr/bin/xsel") || fs.existsSync("/bin/xsel")
                    ? { cmd: "xsel", args: ["--clipboard", "--input"] }
                    : null;
    if (!command) {
        return false;
    }
    const result = spawnSync(command.cmd, command.args, {
        input: value,
        encoding: "utf8"
    });
    return (result.status ?? 1) === 0;
}
