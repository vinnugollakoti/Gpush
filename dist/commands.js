import { interactiveSetup, loadConfig, saveConfig } from "./config.js";
import { createRepository, getAuthenticatedUser, getRepository, requestDeviceCode, pollDeviceAccessToken, updateRepositoryVisibility } from "./github.js";
import { checkoutBranch, commitAll, commitEmpty, ensureGitAvailable, getCurrentBranch, getRemoteUrl, getRepoNameFromFolder, getStatusSummary, initRepository, isGitRepo, mergeIntoTarget, parseGitHubRemote, pushBranch, runGit, setOrigin } from "./git.js";
import { block, celebrate, celebrateSetup, info, list, note, section, showVisibilitySymbol, success, title, warn } from "./ui.js";
import { assignVercelAlias, connectVercelGit, deployToVercel, doesVercelAliasExist, ensureVercelAvailable, getVercelLink, getVercelUser, isVercelLinked, resetLocalVercelLink, runVercelLink, runVercelLogin } from "./vercel.js";
import { spawn } from "node:child_process";
import { createInterface } from "node:readline/promises";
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
export async function runSetup() {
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
        const device = await requestDeviceCode(setup.clientId, "repo");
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
        clientId: setup.clientId ?? undefined
    });
    celebrateSetup(me.login, "visibility chosen during init");
    success(`Signed in successfully as ${me.login}.`);
    info("Config file", "~/.gpush/config.json");
    info("Auth mode", setup.authMode);
}
export async function runLogin() {
    await runSetup();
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
export async function runInit(repoNameArg, visibilityArg) {
    ensureGitAvailable();
    const config = loadConfig();
    const repoName = sanitizeRepoName(repoNameArg || getRepoNameFromFolder());
    const visibility = visibilityArg === "public" || visibilityArg === "private"
        ? visibilityArg
        : await askRepoVisibility();
    title("Create and Push Repo");
    section("Preparing project");
    initRepository();
    info("Local folder", process.cwd());
    info("Repo name", repoName);
    info("Visibility", visibility);
    const repo = await createRepository(config, repoName, visibility, `Created with gpush from ${process.cwd()}`);
    section("Wiring git");
    setOrigin(repo.cloneUrl);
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
    loadConfig();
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
    const targetBranch = mergePreference === "main" ? "main" : await askTargetBranch();
    note(`Merging ${branchName} into ${targetBranch}.`);
    mergeIntoTarget(branchName, targetBranch);
    celebrate("merge", `Merged ${branchName} into ${targetBranch} and synced ${targetBranch}.`);
    list([
        { label: "Current branch", value: getCurrentBranch() },
        { label: "Target branch", value: targetBranch }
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
    if (provider !== "vercel") {
        throw new Error(`Only "vercel" is supported right now.`);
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
