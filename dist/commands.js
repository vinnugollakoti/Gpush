import { interactiveSetup, loadConfig, saveConfig } from "./config.js";
import { createGist, createPullRequest, createRepository, getAuthenticatedUser, getRepository, mergePullRequest, requestDeviceCode, pollDeviceAccessToken, updateRepositoryVisibility } from "./github.js";
import { checkoutBranch, commitAll, commitEmpty, ensureGitAvailable, getCurrentBranch, getGitRoot, getRemoteUrl, getRepoNameFromFolder, getStatusSummary, initRepository, isGitRoot, isGitRepo, mergeIntoTarget, parseGitHubRemote, pushBranch, runGit, setOrigin, syncBranchFromRemote } from "./git.js";
import { block, celebrate, celebrateSetup, info, list, note, section, showVisibilitySymbol, success, title, warn } from "./ui.js";
import { assignVercelAlias, connectVercelGit, deployToVercel, doesVercelAliasExist, ensureVercelAvailable, getVercelLink, getVercelUser, isVercelLinked, resetLocalVercelLink, runVercelLink, runVercelLogin } from "./vercel.js";
import { canInstallRenderWithBrew, copyToClipboard, createRenderService, deployRenderService, ensureRenderAvailable, findRenderServiceByName, getCurrentRenderWorkspace, getRenderUser, installRenderWithBrew, isRenderAvailable, listRenderWorkspaces, loadRenderProjectState, parseDotEnv, runRenderLogin, saveRenderProjectState, setRenderWorkspace, syncRenderEnvVars } from "./render.js";
import { findPortProcesses, killProcess, listPortProcesses } from "./ports.js";
import { spawn } from "node:child_process";
import { createInterface } from "node:readline/promises";
import fs from "node:fs";
import path from "node:path";
function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}
function openUrl(url) {
    const platform = process.platform;
    const command = platform === "darwin"
        ? { cmd: "open", args: [url] }
        : platform === "win32"
            ? { cmd: "cmd", args: ["/c", "start", "", url] }
            : { cmd: "xdg-open", args: [url] };
    const child = spawn(command.cmd, command.args, {
        detached: true,
        stdio: "ignore"
    });
    child.on("error", () => { });
    child.unref();
}
async function askRepoVisibility() {
    const rl = createInterface({
        input: process.stdin,
        output: process.stdout
    });
    const raw = (await rl.question('Repository visibility? Enter "p" for public or "r" for private [default: r/private]: '))
        .trim()
        .toLowerCase();
    rl.close();
    return raw === "p" || raw === "public" ? "public" : "private";
}
async function askGistVisibility() {
    const rl = createInterface({
        input: process.stdin,
        output: process.stdout
    });
    const raw = (await rl.question('Gist visibility? Enter "p" for public or "r" for private [default: r/private]: '))
        .trim()
        .toLowerCase();
    rl.close();
    return raw === "p" || raw === "public" ? "public" : "private";
}
async function askMergePreference() {
    const rl = createInterface({
        input: process.stdin,
        output: process.stdout
    });
    const raw = (await rl.question('Ready to merge. Enter "m" to merge with main, "n" to merge with another branch, or press Enter to skip: '))
        .trim()
        .toLowerCase();
    rl.close();
    if (raw === "m" || raw === "main") {
        return "main";
    }
    if (raw === "n" || raw === "other") {
        return "other";
    }
    return "skip";
}
async function askTargetBranch() {
    const rl = createInterface({
        input: process.stdin,
        output: process.stdout
    });
    const raw = (await rl.question('Target branch name [default: main]: ')).trim();
    rl.close();
    return raw || "main";
}
async function askVercelProjectName(defaultName) {
    const rl = createInterface({
        input: process.stdin,
        output: process.stdout
    });
    const raw = (await rl.question(`Vercel project name [default: ${defaultName}]: `)).trim();
    rl.close();
    return sanitizeVercelName(raw || defaultName) || defaultName;
}
async function askVercelAlias(defaultName) {
    const rl = createInterface({
        input: process.stdin,
        output: process.stdout
    });
    const firstAnswer = (await rl.question(`Want a cleaner ".vercel.app" domain? [y/N or enter name, default: ${defaultName}]: `))
        .trim()
        .toLowerCase();
    if (!firstAnswer || firstAnswer === "n" || firstAnswer === "no") {
        rl.close();
        return null;
    }
    let raw = firstAnswer;
    if (firstAnswer === "y" || firstAnswer === "yes") {
        raw = (await rl.question(`Preferred domain name [default: ${defaultName}]: `)).trim();
    }
    rl.close();
    const label = sanitizeVercelName(raw || defaultName);
    return label ? `${label}.vercel.app` : null;
}
function sanitizeRepoName(value) {
    return value
        .trim()
        .replace(/\s+/g, "-")
        .replace(/[^a-zA-Z0-9._-]/g, "-")
        .replace(/-+/g, "-");
}
function sanitizeVercelName(value) {
    return value
        .trim()
        .toLowerCase()
        .replace(/\s+/g, "-")
        .replace(/[^a-z0-9-]/g, "-")
        .replace(/-+/g, "-")
        .replace(/^-+|-+$/g, "");
}
function formatChangeLine(line) {
    const status = line.slice(0, 2);
    const file = line.slice(3);
    if (status === "??") {
        return `UNTRACKED   • ${file}`;
    }
    if (status[0] !== " " && status[1] !== " ") {
        return `STAGED+MOD  • ${file}`;
    }
    if (status[0] !== " ") {
        return `STAGED      • ${file}`;
    }
    return `UNSTAGED    • ${file}`;
}
function detectBackendDefaults() {
    return detectBackendDefaultsForRoot(".");
}
function detectBackendDefaultsForRoot(rootDirectory) {
    function isTrackedInGit(relativePath) {
        if (!isGitRepo()) {
            return false;
        }
        const result = runGit(["ls-files", "--error-unmatch", relativePath], process.cwd(), true);
        return result.status === 0;
    }
    const resolvedRoot = path.resolve(process.cwd(), rootDirectory);
    const packageJsonPath = path.join(resolvedRoot, "package.json");
    const packageLockPath = path.join(resolvedRoot, "package-lock.json");
    const rootServerPath = path.join(resolvedRoot, "server.js");
    const rootIndexPath = path.join(resolvedRoot, "index.js");
    const packageLockRelativePath = path.posix.join(rootDirectory.replace(/\\/g, "/"), "package-lock.json").replace(/^\.\//, "");
    const hasTrackedPackageLock = fs.existsSync(packageLockPath) && isTrackedInGit(packageLockRelativePath === "" ? "package-lock.json" : packageLockRelativePath);
    const fallbackBuild = hasTrackedPackageLock ? "npm ci" : "npm install";
    const fallbackStart = fs.existsSync(rootServerPath) ? "node server.js" : fs.existsSync(rootIndexPath) ? "node index.js" : "node server.js";
    if (fs.existsSync(packageJsonPath)) {
        try {
            const pkg = JSON.parse(fs.readFileSync(packageJsonPath, "utf8"));
            const scripts = pkg.scripts ?? {};
            return {
                runtime: "node",
                buildCommand: scripts.build ? "npm run build" : fallbackBuild,
                startCommand: scripts.start ? "npm start" : fallbackStart,
                healthCheckPath: "/",
                rootDirectory
            };
        }
        catch {
            return {
                runtime: "node",
                buildCommand: fallbackBuild,
                startCommand: fallbackStart,
                healthCheckPath: "/",
                rootDirectory
            };
        }
    }
    return {
        runtime: "node",
        buildCommand: fallbackBuild,
        startCommand: fallbackStart,
        healthCheckPath: "/",
        rootDirectory
    };
}
async function askText(prompt, defaultValue) {
    const rl = createInterface({
        input: process.stdin,
        output: process.stdout
    });
    const raw = (await rl.question(defaultValue ? `${prompt} [default: ${defaultValue}]: ` : `${prompt}: `)).trim();
    rl.close();
    return raw || defaultValue || "";
}
async function askChoice(prompt, options, defaultValue) {
    const rl = createInterface({
        input: process.stdin,
        output: process.stdout
    });
    const renderedOptions = options.map((option, index) => `${index + 1}. ${option}`).join("  ");
    const raw = (await rl.question(`${prompt} ${renderedOptions}${defaultValue ? ` [default: ${defaultValue}]` : ""}: `)).trim();
    rl.close();
    if (!raw) {
        return defaultValue || options[0];
    }
    const index = Number.parseInt(raw, 10);
    if (Number.isFinite(index) && index >= 1 && index <= options.length) {
        return options[index - 1];
    }
    const matched = options.find((option) => option.toLowerCase() === raw.toLowerCase());
    return matched || defaultValue || options[0];
}
async function askOptionalRenderApiKey(existing) {
    const rl = createInterface({
        input: process.stdin,
        output: process.stdout
    });
    const raw = (await rl.question(existing
        ? "Render API key for automatic .env sync [press Enter to keep current]: "
        : "Render API key for automatic .env sync [optional, press Enter to skip]: ")).trim();
    rl.close();
    return raw || existing || undefined;
}
function normalizeRenderPlan(value) {
    const normalized = value.trim().toLowerCase().replace(/\s+/g, " ");
    switch (normalized) {
        case "free":
        case "starter":
        case "standard":
        case "pro":
        case "pro plus":
        case "pro max":
        case "pro ultra":
            return normalized;
        default:
            return "free";
    }
}
async function askYesNo(prompt, defaultYes = true) {
    const rl = createInterface({
        input: process.stdin,
        output: process.stdout
    });
    const suffix = defaultYes ? "[Y/n]" : "[y/N]";
    const raw = (await rl.question(`${prompt} ${suffix}: `)).trim().toLowerCase();
    rl.close();
    if (!raw) {
        return defaultYes;
    }
    return raw === "y" || raw === "yes";
}
async function askPushToNewRepo() {
    return askYesNo("This folder is already linked to a git repository. Do you want to push all files to the new repo?", true);
}
async function askEnvImport(envCount) {
    return askYesNo(`Found ${envCount} entries in .env. Import them into the deployment environment without printing values?`, true);
}
async function waitForRenderServiceByName(name, attempts = 5, delayMs = 1500) {
    for (let attempt = 0; attempt < attempts; attempt += 1) {
        const service = findRenderServiceByName(name);
        if (service) {
            return service;
        }
        if (attempt < attempts - 1) {
            await sleep(delayMs);
        }
    }
    return null;
}
function getStoredRenderApiKey() {
    if (process.env.RENDER_API_KEY?.trim()) {
        return process.env.RENDER_API_KEY.trim();
    }
    try {
        return loadConfig().renderApiKey;
    }
    catch {
        return undefined;
    }
}
function normalizeRenderRootDirectory(value) {
    const trimmed = value.trim();
    return trimmed === "" ? "." : trimmed.replace(/\/+$/g, "") || ".";
}
function parsePortArg(value) {
    const port = Number.parseInt(value, 10);
    if (!/^\d+$/.test(value) || !Number.isInteger(port) || port < 1 || port > 65535) {
        throw new Error(`Port must be a number between 1 and 65535.`);
    }
    return port;
}
async function ensureRenderReadyForUse() {
    if (isRenderAvailable()) {
        return;
    }
    if (process.platform === "darwin" || process.platform === "linux") {
        if (canInstallRenderWithBrew()) {
            const shouldInstall = await askYesNo("Render CLI is not installed. Install it now with Homebrew?");
            if (!shouldInstall) {
                throw new Error('Render CLI is required for this command. Install it with "brew install render" and try again.');
            }
            installRenderWithBrew();
            ensureRenderAvailable();
            return;
        }
    }
    throw new Error('Render CLI is not installed. Install it first, then run "gpush setup render".');
}
async function ensureRenderWorkspaceSelected() {
    const current = getCurrentRenderWorkspace();
    if (current) {
        return current.name;
    }
    const workspaces = listRenderWorkspaces();
    if (workspaces.length === 0) {
        throw new Error('No Render workspace is available yet. Finish Render onboarding in the browser and try again.');
    }
    const names = workspaces.map((workspace) => workspace.name);
    const selected = await askChoice("Choose the Render workspace for this deployment", names, names[0]);
    setRenderWorkspace(selected);
    return selected;
}
export async function runSetup(authScope = "repo gist") {
    title("gpush setup");
    let existingConfig;
    try {
        existingConfig = loadConfig();
    }
    catch {
        existingConfig = undefined;
    }
    const setup = await interactiveSetup(existingConfig);
    let token;
    if (setup.authMode === "browser") {
        const device = await requestDeviceCode(setup.clientId, authScope);
        section("Browser login");
        info("Verification URL", device.verification_uri);
        info("User code", device.user_code);
        note("Opening GitHub in your browser. Approve access there, then gpush will continue automatically.");
        openUrl(device.verification_uri);
        const startedAt = Date.now();
        let intervalMs = device.interval * 1000;
        let browserToken = null;
        while (Date.now() - startedAt < device.expires_in * 1000) {
            await sleep(intervalMs);
            try {
                const access = await pollDeviceAccessToken(setup.clientId, device.device_code);
                browserToken = access.access_token;
                break;
            }
            catch (error) {
                const oauthError = typeof error === "object" && error !== null ? error.oauthError : undefined;
                if (oauthError === "authorization_pending") {
                    continue;
                }
                if (oauthError === "slow_down") {
                    intervalMs += 5000;
                    continue;
                }
                if (oauthError === "expired_token") {
                    throw new Error("GitHub device login expired. Run \"gpush setup\" again.");
                }
                if (oauthError === "access_denied") {
                    throw new Error("GitHub login was denied in the browser.");
                }
                throw error;
            }
        }
        if (!browserToken) {
            throw new Error("GitHub login timed out. Run \"gpush setup\" again.");
        }
        token = browserToken;
    }
    else {
        section("Token login");
        note("Using the token you pasted to connect this GitHub account to gpush.");
        token = setup.token;
    }
    const me = await getAuthenticatedUser({
        username: existingConfig?.username ?? "",
        token,
        defaultVisibility: existingConfig?.defaultVisibility === "public" ? "public" : "private",
        clientId: setup.clientId ?? undefined
    });
    saveConfig({
        username: me.login,
        token,
        defaultVisibility: existingConfig?.defaultVisibility === "public" ? "public" : "private",
        clientId: setup.clientId ?? undefined,
        renderApiKey: existingConfig?.renderApiKey
    });
    celebrateSetup(me.login, "visibility chosen during init");
    success(`Signed in successfully as ${me.login}.`);
    info("Config file", "~/.gpush/config.json");
    info("Auth mode", setup.authMode);
}
export async function runLogin() {
    await runSetup();
}
export async function runListPorts() {
    title("Running Ports");
    const processes = listPortProcesses();
    if (processes.length === 0) {
        warn("No TCP listening ports were found.");
        note("If a process is running with elevated permissions, run this terminal as administrator/root and try again.");
        return;
    }
    block("TCP listeners", processes.map((processInfo) => [
        `PORT ${String(processInfo.port).padEnd(5)}`,
        `PID ${String(processInfo.pid).padEnd(7)}`,
        `APP ${processInfo.command.padEnd(18)}`,
        `ADDRESS ${processInfo.address}`
    ].join(" • ")));
}
export async function runKillPort(portArg) {
    const port = parsePortArg(portArg);
    title("Kill Port");
    info("Port", String(port));
    const processes = findPortProcesses(port);
    if (processes.length === 0) {
        warn(`No TCP listener was found on port ${port}.`);
        return;
    }
    for (const processInfo of processes) {
        killProcess(processInfo.pid);
    }
    success(`Closed port ${port} by stopping ${processes.length} process${processes.length === 1 ? "" : "es"}.`);
    list(processes.map((processInfo) => ({
        label: `PID ${processInfo.pid}`,
        value: `${processInfo.command} on ${processInfo.address}`
    })));
}
export async function runVercelSetup() {
    title("Vercel Setup");
    ensureVercelAvailable();
    section("Browser login");
    const user = getVercelUser();
    if (user) {
        success(`Vercel is already connected as ${user}.`);
    }
    else {
        note("Vercel CLI will open the browser so you can authorize this machine.");
        runVercelLogin();
        const connectedUser = getVercelUser();
        success(`Vercel is now connected as ${connectedUser ?? "your account"}.`);
    }
    section("Project link");
    if (!getRemoteUrl("origin")) {
        note("This folder does not have a GitHub origin yet, so gpush will create and push the repo first.");
        const config = loadConfig();
        await runInit(getRepoNameFromFolder(), config.defaultVisibility);
        title("Vercel Setup");
        section("Project link");
    }
    if (!isVercelLinked()) {
        const suggestedProjectName = sanitizeVercelName(getRepoNameFromFolder()) || "gpush-app";
        const projectName = await askVercelProjectName(suggestedProjectName);
        note(`Linking this folder to a Vercel project named ${projectName}.`);
        runVercelLink(projectName);
    }
    section("Git integration");
    note("Connecting the linked GitHub repository to Vercel so future pushes can deploy automatically.");
    connectVercelGit();
    section("Initial deployment");
    const currentBranch = getCurrentBranch();
    const initialProduction = currentBranch === "main";
    note(initialProduction
        ? "Current branch is main, so gpush will create an initial production deployment."
        : `Current branch is ${currentBranch}, so gpush will create an initial preview deployment.`);
    const deployment = deployToVercel(initialProduction);
    const link = getVercelLink();
    const aliasDefault = link?.projectName || sanitizeVercelName(getRepoNameFromFolder()) || "my-project";
    let aliasMessage = null;
    let aliasDomain = null;
    let desiredAlias = await askVercelAlias(aliasDefault);
    while (desiredAlias) {
        if (doesVercelAliasExist(desiredAlias)) {
            warn(`${desiredAlias} already exists in your Vercel scope.`);
            note("That domain is already attached to another project. Please choose another one.");
            desiredAlias = await askVercelAlias(aliasDefault);
            continue;
        }
        const aliasResult = assignVercelAlias(deployment.deploymentUrl, desiredAlias);
        if (aliasResult.success) {
            aliasDomain = desiredAlias;
            aliasMessage = `Custom domain set to ${desiredAlias}.`;
            break;
        }
        warn(`${desiredAlias} is not available yet.`);
        note(aliasResult.message || "Please choose another name.");
        desiredAlias = await askVercelAlias(aliasDefault);
    }
    celebrate("deploy", initialProduction ? "Vercel is connected and the first production deploy is live." : "Vercel is connected and the first preview deploy is ready.", aliasDomain ? `https://${aliasDomain}` : deployment.deploymentUrl);
    list([
        { label: "Provider", value: "vercel" },
        { label: "Account", value: getVercelUser() ?? "connected" },
        { label: "Project id", value: link?.projectId ?? "linked" },
        { label: "Team id", value: link?.orgId ?? "personal account" },
        { label: "Mode", value: initialProduction ? "production" : "preview" },
        { label: "Project", value: link?.projectName ?? aliasDefault }
    ]);
    if (aliasMessage && aliasDomain) {
        block("Custom domain", [aliasMessage, `OPEN        • https://${aliasDomain}`]);
    }
}
export async function runRenderSetup() {
    title("Render Setup");
    await ensureRenderReadyForUse();
    section("Browser login");
    const user = getRenderUser();
    if (user) {
        success(`Render is already connected as ${user}.`);
    }
    else {
        note("Render CLI will open the browser so you can authorize this machine.");
        runRenderLogin();
        success(`Render is now connected as ${getRenderUser() ?? "your account"}.`);
    }
    section("Environment sync");
    let existingConfig;
    try {
        existingConfig = loadConfig();
    }
    catch {
        existingConfig = undefined;
    }
    const renderApiKey = await askOptionalRenderApiKey(existingConfig?.renderApiKey);
    if (existingConfig) {
        saveConfig({
            ...existingConfig,
            renderApiKey
        });
    }
    section("Workspace");
    const workspaceName = await ensureRenderWorkspaceSelected();
    success(`Render workspace ready: ${workspaceName}.`);
    celebrate("deploy", "Render is ready for backend deployments.");
    list([
        { label: "Provider", value: "render" },
        { label: "Account", value: getRenderUser() ?? "connected" },
        { label: "Workspace", value: workspaceName },
        { label: "Env sync", value: renderApiKey ? "api key saved" : "browser auth only" }
    ]);
}
export async function runInit(repoNameArg, visibilityArg) {
    ensureGitAvailable();
    const config = loadConfig();
    const repoName = sanitizeRepoName(repoNameArg || getRepoNameFromFolder());
    const existingGitRoot = getGitRoot();
    const existingRemote = isGitRepo() ? getRemoteUrl("origin") : null;
    const isNestedInExistingRepo = Boolean(existingGitRoot && !isGitRoot());
    const isLinkedToExistingRepo = Boolean(existingRemote);
    const shouldAskForNewRepoPush = Boolean(repoNameArg && isLinkedToExistingRepo);
    const shouldPushToNewRepo = shouldAskForNewRepoPush ? await askPushToNewRepo() : true;
    const visibility = visibilityArg === "public" || visibilityArg === "private"
        ? visibilityArg
        : await askRepoVisibility();
    title("Create and Push Repo");
    section("Preparing project");
    initRepository(process.cwd(), { forceHere: isNestedInExistingRepo && shouldPushToNewRepo });
    info("Local folder", process.cwd());
    info("Repo name", repoName);
    info("Visibility", visibility);
    if (isNestedInExistingRepo) {
        info("Parent repo", existingGitRoot);
    }
    const repo = await createRepository(config, repoName, visibility, `Created with gpush from ${process.cwd()}`);
    if (!shouldPushToNewRepo) {
        celebrate("init", "Repository created. Skipped local push by request.", repo.htmlUrl);
        list([
            { label: "Owner", value: repo.owner },
            { label: "Repository", value: repo.name },
            { label: "Visibility", value: repo.private ? "private" : "public" }
        ]);
        return;
    }
    section("Wiring git");
    setOrigin(repo.cloneUrl, process.cwd(), { replace: isLinkedToExistingRepo });
    const committed = commitAll(`chore: initial commit via gpush`);
    if (!committed && !getStatusSummary().hasCommits) {
        note("No files were detected for the first commit, so gpush created an empty initial commit.");
        commitEmpty(`chore: initial empty commit via gpush`);
    }
    else if (!committed) {
        warn("There were no new file changes to commit. The repo was still created and origin was configured.");
    }
    if (committed || getStatusSummary().hasCommits) {
        pushBranch(getCurrentBranch());
    }
    celebrate("init", "Repository created and pushed successfully.", repo.htmlUrl);
    list([
        { label: "Owner", value: repo.owner },
        { label: "Repository", value: repo.name },
        { label: "Branch", value: getCurrentBranch() },
        { label: "Visibility", value: repo.private ? "private" : "public" }
    ]);
}
export async function runBranchPush(branchName) {
    ensureGitAvailable();
    const config = loadConfig();
    if (!isGitRepo()) {
        throw new Error(`This folder is not a git repository yet. Run "gpush init" first.`);
    }
    title("Branch Push");
    section("Preparing branch");
    checkoutBranch(branchName);
    info("Branch", branchName);
    const committed = commitAll(`chore: update ${branchName} via gpush`);
    if (!committed) {
        warn("No file changes found. Branch switched, but nothing new was committed.");
    }
    else {
        pushBranch(branchName);
    }
    if (!committed && getStatusSummary().hasCommits) {
        pushBranch(branchName);
    }
    const summary = getStatusSummary();
    celebrate("branch", `Branch ${branchName} is ready.`, summary.remoteUrl ?? undefined);
    list([
        { label: "Changed files", value: String(summary.totalChangedFiles) },
        { label: "Staged", value: String(summary.staged) },
        { label: "Unstaged", value: String(summary.unstaged) },
        { label: "Untracked", value: String(summary.untracked) }
    ]);
    section("Merge options");
    note("Ready to merge with the main branch or another branch.");
    const mergePreference = await askMergePreference();
    if (mergePreference === "skip") {
        note(`Skipping merge. You are still on branch ${getCurrentBranch()}.`);
        return;
    }
    const remote = getRemoteUrl("origin");
    if (!remote) {
        throw new Error(`Origin remote is not configured. Run "gpush init" first.`);
    }
    const parsed = parseGitHubRemote(remote);
    if (!parsed) {
        throw new Error(`Origin remote is not a GitHub URL: ${remote}`);
    }
    const repo = await getRepository(config, parsed.owner, parsed.repo);
    const targetBranch = mergePreference === "main" ? (repo.defaultBranch || "main") : await askTargetBranch();
    runGit(["fetch", "origin"], process.cwd(), true);
    const ahead = runGit(["rev-list", "--right-only", "--count", `origin/${targetBranch}...origin/${branchName}`], process.cwd(), true);
    if (ahead.status === 0 && ahead.stdout === "0") {
        warn(`No new commits from ${branchName} are ahead of ${targetBranch}. Skipping pull request creation.`);
        note(`You are still on branch ${getCurrentBranch()}.`);
        return;
    }
    note(`Creating a pull request from ${branchName} into ${targetBranch}.`);
    const pull = await createPullRequest(config, parsed.owner, parsed.repo, branchName, targetBranch);
    note(`Pull request #${pull.number} is ready. Merging it on GitHub.`);
    await mergePullRequest(config, parsed.owner, parsed.repo, pull.number, branchName, targetBranch);
    note(`Updating local ${targetBranch} from origin/${targetBranch}.`);
    syncBranchFromRemote(targetBranch);
    celebrate("merge", `Created and merged pull request #${pull.number} into ${targetBranch}.`, pull.htmlUrl);
    list([
        { label: "Current branch", value: getCurrentBranch() },
        { label: "Target branch", value: targetBranch },
        { label: "Pull request", value: `#${pull.number}` }
    ]);
}
export async function runStatus() {
    ensureGitAvailable();
    if (!isGitRepo()) {
        throw new Error(`This folder is not a git repository.`);
    }
    const summary = getStatusSummary();
    const porcelain = runGit(["status", "--short"], process.cwd(), true).stdout;
    const changes = porcelain ? porcelain.split("\n").filter(Boolean) : [];
    title("Repo Status");
    celebrate("status", `Working tree snapshot for ${summary.branch}.`);
    list([
        { label: "Current branch", value: summary.branch },
        { label: "Changed files", value: String(summary.totalChangedFiles) },
        { label: "Staged", value: String(summary.staged) },
        { label: "Unstaged", value: String(summary.unstaged) },
        { label: "Untracked", value: String(summary.untracked) },
        { label: "Ahead", value: summary.ahead === null ? "unknown" : String(summary.ahead) },
        { label: "Behind", value: summary.behind === null ? "unknown" : String(summary.behind) }
    ]);
    if (changes.length === 0) {
        block("Everything is clean", ["No modified, staged, or untracked files were found."]);
        return;
    }
    block("Changed files", changes.map((line) => formatChangeLine(line)));
}
export async function runBranchList() {
    ensureGitAvailable();
    if (!isGitRepo()) {
        throw new Error(`This folder is not a git repository.`);
    }
    const current = getCurrentBranch();
    const locals = runGit(["branch", "--list"], process.cwd(), true).stdout;
    const remotes = runGit(["branch", "-r"], process.cwd(), true).stdout;
    const localBranches = locals
        ? locals.split("\n").filter(Boolean).map((line) => line.trim())
        : [];
    const remoteBranches = remotes
        ? remotes
            .split("\n")
            .filter(Boolean)
            .map((line) => line.trim())
            .filter((line) => !line.includes("->"))
        : [];
    title("Branch Explorer");
    celebrate("branches", `Branch view for ${current}.`);
    list([
        { label: "Current branch", value: current },
        { label: "Local branches", value: String(localBranches.length) },
        { label: "Remote branches", value: String(remoteBranches.length) }
    ]);
    block("Local branches", localBranches.length > 0
        ? localBranches.map((line) => line.startsWith("*") ? `ACTIVE      • ${line.slice(1).trim()}` : `LOCAL       • ${line}`)
        : ["No local branches found."]);
    block("Remote branches", remoteBranches.length > 0
        ? remoteBranches.map((line) => `REMOTE      • ${line}`)
        : ["No remote branches found."]);
}
export async function runRepo() {
    ensureGitAvailable();
    if (!isGitRepo()) {
        throw new Error(`This folder is not a git repository.`);
    }
    const remotes = runGit(["remote", "-v"], process.cwd(), true).stdout;
    if (!remotes) {
        throw new Error(`No git remotes are configured in this folder.`);
    }
    title("Repo Remotes");
    console.log(remotes);
}
export async function runVerify() {
    ensureGitAvailable();
    if (!isGitRepo()) {
        throw new Error(`This folder is not a git repository.`);
    }
    const summary = getStatusSummary();
    title("Repo Verify");
    section("Working tree");
    list([
        { label: "Current branch", value: summary.branch },
        { label: "Changed files", value: String(summary.totalChangedFiles) },
        { label: "Staged", value: String(summary.staged) },
        { label: "Unstaged", value: String(summary.unstaged) },
        { label: "Untracked", value: String(summary.untracked) }
    ]);
    section("Remote health");
    list([
        { label: "Remote", value: summary.remoteName ?? "not configured" },
        { label: "Origin URL", value: summary.remoteUrl ?? "not configured" },
        { label: "Ahead", value: summary.ahead === null ? "unknown" : String(summary.ahead) },
        { label: "Behind", value: summary.behind === null ? "unknown" : String(summary.behind) }
    ]);
    if (summary.totalChangedFiles === 0) {
        success("Everything looks clean. Tiny happy repo face activated.");
    }
    else {
        warn("You still have local changes. Review them before merging if needed.");
    }
    celebrate("verify", `Verification finished for ${summary.branch}.`);
    console.log("\n   .-\"\"-.");
    console.log("  / .--. \\");
    console.log(" / /    \\ \\");
    console.log(" | |    | |   repo-check buddy");
    console.log(" | |.-\"\"-.|");
    console.log("///`.::::.`\\\\\\");
    console.log("||| ::/  \\:: ;");
    console.log("||| ::\\__/:: ;");
    console.log(" \\\\\\ '::::' /");
    console.log("  `=':-..-'`");
}
export async function runVisibility(visibilityArg) {
    ensureGitAvailable();
    const config = loadConfig();
    if (!isGitRepo()) {
        throw new Error(`This folder is not a git repository.`);
    }
    const remote = getStatusSummary().remoteUrl;
    if (!remote) {
        throw new Error(`Origin remote is not configured.`);
    }
    const parsed = parseGitHubRemote(remote);
    if (!parsed) {
        throw new Error(`Origin remote is not a GitHub URL: ${remote}`);
    }
    const visibility = visibilityArg === "public" ? "public" : "private";
    title("Update Visibility");
    const repo = await updateRepositoryVisibility(config, parsed.owner, parsed.repo, visibility);
    showVisibilitySymbol(repo.private ? "private" : "public");
    celebrate("visibility", `Repository visibility switched to ${repo.private ? "private" : "public"}.`, repo.htmlUrl, {
        showArt: false
    });
    list([
        { label: "Owner", value: repo.owner },
        { label: "Repository", value: repo.name },
        { label: "Visibility", value: repo.private ? "private" : "public" }
    ]);
}
export async function runAccess() {
    ensureGitAvailable();
    const config = loadConfig();
    if (!isGitRepo()) {
        throw new Error(`This folder is not a git repository.`);
    }
    const remote = getStatusSummary().remoteUrl;
    if (!remote) {
        throw new Error(`Origin remote is not configured.`);
    }
    const parsed = parseGitHubRemote(remote);
    if (!parsed) {
        throw new Error(`Origin remote is not a GitHub URL: ${remote}`);
    }
    title("Repo Access");
    const repo = await getRepository(config, parsed.owner, parsed.repo);
    showVisibilitySymbol(repo.private ? "private" : "public");
    celebrate("visibility", `Repository is currently ${repo.private ? "private" : "public"}.`, repo.htmlUrl, {
        showArt: false
    });
    list([
        { label: "Owner", value: repo.owner },
        { label: "Repository", value: repo.name },
        { label: "Visibility", value: repo.private ? "private" : "public" },
        { label: "Default branch", value: repo.defaultBranch ?? "main" }
    ]);
}
function isGistAuthError(error) {
    if (!(error instanceof Error)) {
        return false;
    }
    return (error.message.includes("GitHub API failed (401)") ||
        error.message.includes("GitHub API failed (403)") ||
        error.message.includes("GitHub API failed (404)"));
}
async function loadConfigForGist() {
    try {
        return loadConfig();
    }
    catch {
        note('GitHub login is needed before creating a gist, so gpush will run "gpush setup" first.');
        await runSetup("repo gist");
        return loadConfig();
    }
}
export async function runGist(filename) {
    title("gpush gist");
    const filePath = path.resolve(process.cwd(), filename);
    if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
        throw new Error(`${filename} didn't exist in this folder.`);
    }
    let config = await loadConfigForGist();
    const visibility = await askGistVisibility();
    const isPublic = visibility === "public";
    const content = fs.readFileSync(filePath, "utf8");
    const gistFilename = path.basename(filename);
    section("Creating gist");
    info("File", gistFilename);
    info("Visibility", visibility);
    try {
        const gist = await createGist(config, gistFilename, content, isPublic);
        celebrate("gist", `Created ${visibility} gist for ${gistFilename}.`, gist.htmlUrl);
        list([
            { label: "Visibility", value: gist.public ? "public" : "private" },
            { label: "Gist", value: gist.id }
        ]);
        return;
    }
    catch (error) {
        if (!isGistAuthError(error)) {
            throw error;
        }
    }
    warn("GitHub needs gist permission for this account. Re-authorizing now.");
    await runSetup("repo gist");
    config = loadConfig();
    const gist = await createGist(config, gistFilename, content, isPublic);
    celebrate("gist", `Created ${visibility} gist for ${gistFilename}.`, gist.htmlUrl);
    list([
        { label: "Visibility", value: gist.public ? "public" : "private" },
        { label: "Gist", value: gist.id }
    ]);
}
export async function runMerge(sourceBranch, targetBranch = "main") {
    ensureGitAvailable();
    loadConfig();
    if (!isGitRepo()) {
        throw new Error(`This folder is not a git repository.`);
    }
    title("Merge Branch");
    note("This will merge your source branch into the target branch locally and push the target branch.");
    info("Source", sourceBranch);
    info("Target", targetBranch);
    mergeIntoTarget(sourceBranch, targetBranch);
    celebrate("merge", `Merged ${sourceBranch} into ${targetBranch} and pushed it.`);
}
export async function runGitPassthrough(command, args) {
    ensureGitAvailable();
    if (!isGitRepo()) {
        throw new Error(`This folder is not a git repository.`);
    }
    title(`Git ${command}`);
    section("Forwarding to git");
    info("Command", `git ${command} ${args.join(" ")}`.trim());
    const result = runGit([command, ...args], process.cwd(), true);
    if (result.status !== 0) {
        throw new Error(result.stderr || result.stdout || `git ${command} failed.`);
    }
    const output = result.stdout || "Command completed successfully.";
    celebrate("branch", `git ${command} completed successfully.`);
    note(output);
}
export async function runDeploy(provider, options) {
    if (provider === "render") {
        title("Deploy Backend");
        await ensureRenderReadyForUse();
        ensureGitAvailable();
        const renderUser = getRenderUser();
        if (!renderUser) {
            note('Render is not connected yet, so gpush will run "gpush setup render" first.');
            await runRenderSetup();
        }
        if (!isGitRepo()) {
            note("This backend folder is not a git repository yet, so gpush will initialize and push it first.");
            const config = loadConfig();
            await runInit(getRepoNameFromFolder(), config.defaultVisibility);
            title("Deploy Backend");
        }
        if (!getRemoteUrl("origin")) {
            note("This backend folder has no GitHub origin yet, so gpush will create and push the repo first.");
            const config = loadConfig();
            await runInit(getRepoNameFromFolder(), config.defaultVisibility);
            title("Deploy Backend");
        }
        section("Workspace");
        const workspaceName = await ensureRenderWorkspaceSelected();
        note(`Using Render workspace ${workspaceName}.`);
        const state = loadRenderProjectState();
        const rootDirectory = normalizeRenderRootDirectory(await askText("Backend root directory", state?.rootDirectory || "."));
        const resolvedRootDirectory = path.resolve(process.cwd(), rootDirectory);
        if (!fs.existsSync(resolvedRootDirectory) || !fs.statSync(resolvedRootDirectory).isDirectory()) {
            throw new Error(`Backend root directory does not exist: ${rootDirectory}`);
        }
        const defaults = detectBackendDefaultsForRoot(rootDirectory);
        const serviceName = await askText("Render service name", state?.serviceName || sanitizeRepoName(getRepoNameFromFolder()));
        const plan = normalizeRenderPlan(await askText("Render instance plan", "free"));
        const buildCommand = await askText("Build command", defaults.buildCommand);
        const startCommand = await askText("Start command", defaults.startCommand);
        const wantsCustomHealth = await askYesNo("Use a custom health check path instead of the default root path /?", false);
        const healthCheckPath = wantsCustomHealth ? await askText("Health check path", defaults.healthCheckPath) : "/";
        section("Service");
        info("Provider", "render");
        info("Runtime", defaults.runtime);
        info("Branch", getCurrentBranch());
        info("Plan", plan);
        info("Root", rootDirectory);
        note("Health check path is the HTTP endpoint Render pings to confirm your server is alive during deploys.");
        note("Render creates new services on a paid instance by default if no plan is supplied, so gpush explicitly sends a plan and defaults it to free.");
        note(healthCheckPath === "/"
            ? "Using / means Render checks your homepage route for a successful response."
            : `Using ${healthCheckPath} means Render checks that endpoint instead of /.`);
        const envVars = parseDotEnv(resolvedRootDirectory);
        let shouldImportEnv = false;
        if (envVars.length > 0) {
            shouldImportEnv = await askEnvImport(envVars.length);
            note(shouldImportEnv
                ? `Using ${envVars.length} .env entries. gpush will send keys and values to Render without echoing the values in the terminal.`
                : "Skipping .env import for this deployment.");
        }
        else {
            note("No .env file found. Continuing without custom environment variables.");
        }
        let service = findRenderServiceByName(serviceName);
        if (!service) {
            section("Creating service");
            note("Creating the Render web service from the current backend folder.");
            const createdService = createRenderService({
                name: serviceName,
                repo: getRemoteUrl("origin"),
                branch: getCurrentBranch(),
                runtime: defaults.runtime,
                plan,
                buildCommand,
                startCommand,
                healthCheckPath,
                rootDirectory,
                envVars: shouldImportEnv ? envVars : []
            });
            service = createdService ?? (await waitForRenderServiceByName(serviceName));
            if (!service) {
                throw new Error(`Render created the service, but gpush could not read it back yet. Open the Render dashboard to confirm the service exists, then rerun "gpush deploy render" to deploy it.`);
            }
        }
        else {
            note(`Using existing Render service ${service.name}.`);
            const renderApiKey = getStoredRenderApiKey();
            if (shouldImportEnv && envVars.length > 0 && renderApiKey) {
                section("Syncing environment");
                await syncRenderEnvVars(service.id, renderApiKey, envVars);
            }
            else if (shouldImportEnv && envVars.length > 0) {
                warn("Found .env values, but automatic sync for an existing Render service needs a Render API key.");
                note('Run "gpush setup render" and add a Render API key, or set RENDER_API_KEY in your shell.');
            }
        }
        section("Deploying");
        deployRenderService(service.id);
        const refreshed = findRenderServiceByName(serviceName) ?? service;
        saveRenderProjectState({ serviceId: refreshed.id, serviceName: refreshed.name, rootDirectory });
        const finalUrl = refreshed.url || (refreshed.slug ? `https://${refreshed.slug}.onrender.com` : undefined);
        const copied = finalUrl ? copyToClipboard(finalUrl) : false;
        celebrate("deploy", "Backend deployment is live.", finalUrl);
        list([
            { label: "Provider", value: "render" },
            { label: "Service", value: refreshed.name },
            { label: "Service id", value: refreshed.id },
            { label: "Branch", value: getCurrentBranch() }
        ]);
        if (finalUrl) {
            block("Backend URL", [finalUrl, copied ? "Copied      • clipboard updated" : "Copied      • clipboard unavailable"]);
        }
        return;
    }
    if (provider !== "vercel") {
        throw new Error(`Only "vercel" and "render" are supported right now.`);
    }
    title(options.production ? "Deploy Production" : "Deploy Preview");
    ensureVercelAvailable();
    const user = getVercelUser();
    if (!user) {
        note('Vercel is not connected yet, so gpush will run "gpush setup vercel" first.');
        await runVercelSetup();
    }
    section("Project");
    const existingLink = getVercelLink();
    const suggestedProjectName = existingLink?.projectName || sanitizeVercelName(getRepoNameFromFolder()) || "gpush-app";
    const projectName = await askVercelProjectName(suggestedProjectName);
    if (!isVercelLinked()) {
        note(`This folder is not linked yet, so gpush will create or link the Vercel project named ${projectName}.`);
        runVercelLink(projectName);
    }
    else if (existingLink?.projectName !== projectName) {
        note(`Switching this folder from ${existingLink?.projectName ?? "the current project"} to ${projectName} before deploy.`);
        resetLocalVercelLink();
        runVercelLink(projectName);
    }
    else {
        note(`Using the linked Vercel project ${projectName}.`);
    }
    section("Deploying");
    info("Provider", "vercel");
    info("Mode", options.production ? "production" : "preview");
    note("Using Vercel auto-detection to keep the setup minimal.");
    const deployment = deployToVercel(options.production);
    const link = getVercelLink();
    const aliasDefault = link?.projectName || sanitizeVercelName(getRepoNameFromFolder()) || "my-project";
    let aliasMessage = null;
    let aliasDomain = null;
    let desiredAlias = await askVercelAlias(aliasDefault);
    while (desiredAlias) {
        if (doesVercelAliasExist(desiredAlias)) {
            warn(`${desiredAlias} already exists in your Vercel scope.`);
            note("That domain is already attached to another project. Please choose another one.");
            desiredAlias = await askVercelAlias(aliasDefault);
            continue;
        }
        const aliasResult = assignVercelAlias(deployment.deploymentUrl, desiredAlias);
        if (aliasResult.success) {
            aliasDomain = desiredAlias;
            aliasMessage = `Custom domain set to ${desiredAlias}.`;
            break;
        }
        warn(`${desiredAlias} is not available yet.`);
        note(aliasResult.message || "Please choose another name.");
        desiredAlias = await askVercelAlias(aliasDefault);
    }
    celebrate("deploy", options.production ? "Production deployment is live." : "Preview deployment is ready.", aliasDomain ? `https://${aliasDomain}` : deployment.deploymentUrl);
    list([
        { label: "Provider", value: "vercel" },
        { label: "Mode", value: options.production ? "production" : "preview" },
        { label: "Project id", value: link?.projectId ?? "linked" },
        { label: "Project", value: link?.projectName ?? aliasDefault }
    ]);
    if (aliasMessage && aliasDomain) {
        block("Custom domain", [aliasMessage, `OPEN        • https://${aliasDomain}`]);
    }
}
