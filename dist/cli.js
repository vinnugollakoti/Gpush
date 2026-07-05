#!/usr/bin/env node
import { runAccess, runBranchList, runBranchPush, runDeploy, runGist, runGitPassthrough, runInit, runKillPort, runListPorts, runLogin, runMerge, runRenderSetup, runRepo, runSetup, runStatus, runVerify, runVercelSetup, runVisibility } from "./commands.js";
import { error, printHelp } from "./ui.js";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const pkg = require("../package.json");
async function main() {
    const [, , command, ...rest] = process.argv;
    if (!command || command === "--help" || command === "-h" || command === "help" || command === "-list" || (command === "list" && rest[0] !== "ports")) {
        printHelp();
        return;
    }
    if (command === "-v" || command === "--version" || command === "version") {
        console.log(pkg.version);
        return;
    }
    try {
        if (command === "setup") {
            if (rest[0] === "vercel") {
                await runVercelSetup();
                return;
            }
            if (rest[0] === "render") {
                await runRenderSetup();
                return;
            }
            await runSetup();
            return;
        }
        if (command === "login") {
            await runLogin();
            return;
        }
        if (command === "list") {
            if (rest[0] !== "ports") {
                throw new Error(`Usage: gpush list ports`);
            }
            await runListPorts();
            return;
        }
        if (command === "kill") {
            if (rest[0] !== "port" || !rest[1]) {
                throw new Error(`Usage: gpush kill port <port-number>`);
            }
            await runKillPort(rest[1]);
            return;
        }
        if (command === "init") {
            await runInit(rest[0], rest[1]);
            return;
        }
        if (command === "verify") {
            await runVerify();
            return;
        }
        if (command === "status") {
            await runStatus();
            return;
        }
        if (command === "branch") {
            await runBranchList();
            return;
        }
        if (command === "repo") {
            await runRepo();
            return;
        }
        if (command === "switch" || command === "visibility") {
            const visibility = rest[0];
            if (!visibility || !["public", "private"].includes(visibility)) {
                throw new Error(`Usage: gpush switch <public|private>`);
            }
            await runVisibility(visibility);
            return;
        }
        if (command === "access") {
            await runAccess();
            return;
        }
        if (command === "gist") {
            const filename = rest[0];
            if (!filename) {
                throw new Error(`Usage: gpush gist <filename>`);
            }
            await runGist(filename);
            return;
        }
        if (command === "merge") {
            const sourceBranch = rest[0];
            const targetBranch = rest[1] || "main";
            if (!sourceBranch) {
                throw new Error(`Usage: gpush merge <branch> [target]`);
            }
            await runMerge(sourceBranch, targetBranch);
            return;
        }
        if (command === "deploy") {
            const provider = rest[0];
            if (!provider) {
                throw new Error(`Usage: gpush deploy <vercel|render> [--prod]`);
            }
            await runDeploy(provider, { production: rest.includes("--prod") });
            return;
        }
        if (command === "create") {
            const branchName = rest[0];
            if (!branchName) {
                throw new Error(`Usage: gpush create <branch-name>`);
            }
            await runBranchPush(branchName);
            return;
        }
        if (command === "add" || command === "commit" || command === "pull") {
            await runGitPassthrough(command, rest);
            return;
        }
        throw new Error(`Unknown command: ${command}. Use "gpush -list" to see available commands.`);
    }
    catch (caught) {
        const message = caught instanceof Error ? caught.message : String(caught);
        error(message);
        process.exitCode = 1;
    }
}
void main();
