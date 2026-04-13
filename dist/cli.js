#!/usr/bin/env node
import { runBranchPush, runInit, runLogin, runMerge, runSetup, runVerify, runVisibility } from "./commands.js";
import { error, printHelp } from "./ui.js";
async function main() {
    const [, , command, ...rest] = process.argv;
    if (!command || command === "--help" || command === "-h" || command === "help" || command === "-list" || command === "list") {
        printHelp();
        return;
    }
    try {
        if (command === "setup") {
            await runSetup();
            return;
        }
        if (command === "login") {
            await runLogin();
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
        if (command === "visibility") {
            const visibility = rest[0];
            if (!visibility || !["public", "private"].includes(visibility)) {
                throw new Error(`Usage: gpush visibility <public|private>`);
            }
            await runVisibility(visibility);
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
        await runBranchPush(command);
    }
    catch (caught) {
        const message = caught instanceof Error ? caught.message : String(caught);
        error(message);
        process.exitCode = 1;
    }
}
void main();
