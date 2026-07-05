import { spawnSync } from "node:child_process";
function run(command, args) {
    const result = spawnSync(command, args, {
        encoding: "utf8",
        windowsHide: true
    });
    return {
        stdout: result.stdout?.trim() ?? "",
        stderr: result.stderr?.trim() ?? "",
        status: result.status ?? 1
    };
}
function parsePort(address) {
    const cleaned = address.replace(/\s+\(LISTEN\)$/i, "");
    const match = cleaned.match(/:(\d+)$/);
    if (!match) {
        return null;
    }
    const port = Number.parseInt(match[1], 10);
    return Number.isInteger(port) && port > 0 && port <= 65535 ? port : null;
}
function uniqueProcesses(processes) {
    const seen = new Set();
    return processes
        .filter((processInfo) => {
        const key = `${processInfo.port}:${processInfo.pid}:${processInfo.address}`;
        if (seen.has(key)) {
            return false;
        }
        seen.add(key);
        return true;
    })
        .sort((a, b) => a.port - b.port || a.pid - b.pid || a.address.localeCompare(b.address));
}
function parseLsof(stdout) {
    const lines = stdout.split("\n").slice(1).filter(Boolean);
    const processes = [];
    for (const line of lines) {
        const parts = line.trim().split(/\s+/);
        const pid = Number.parseInt(parts[1] ?? "", 10);
        const address = parts.slice(8).join(" ").replace(/\s+\(LISTEN\)$/i, "");
        const port = parsePort(address);
        if (Number.isInteger(pid) && port !== null) {
            processes.push({
                port,
                protocol: "tcp",
                pid,
                command: parts[0] || "unknown",
                address
            });
        }
    }
    return uniqueProcesses(processes);
}
function parseSs(stdout) {
    const lines = stdout.split("\n").filter((line) => line.trim() && !line.startsWith("State"));
    const processes = [];
    for (const line of lines) {
        const parts = line.trim().split(/\s+/);
        const address = parts[3] ?? "";
        const port = parsePort(address);
        const pidMatch = line.match(/pid=(\d+)/);
        const commandMatch = line.match(/"([^"]+)"/);
        const pid = Number.parseInt(pidMatch?.[1] ?? "", 10);
        if (Number.isInteger(pid) && port !== null) {
            processes.push({
                port,
                protocol: "tcp",
                pid,
                command: commandMatch?.[1] ?? "unknown",
                address
            });
        }
    }
    return uniqueProcesses(processes);
}
function parseWindowsNetstat(stdout) {
    const lines = stdout.split("\n").filter((line) => /\bLISTENING\b/i.test(line));
    const processes = [];
    for (const line of lines) {
        const parts = line.trim().split(/\s+/);
        const address = parts[1] ?? "";
        const port = parsePort(address);
        const pid = Number.parseInt(parts[4] ?? "", 10);
        if (Number.isInteger(pid) && port !== null) {
            processes.push({
                port,
                protocol: "tcp",
                pid,
                command: getWindowsCommand(pid),
                address
            });
        }
    }
    return uniqueProcesses(processes);
}
function getUnixCommand(pid) {
    const result = run("ps", ["-p", String(pid), "-o", "comm="]);
    return result.status === 0 && result.stdout ? result.stdout.split("\n")[0].trim() : "unknown";
}
function getWindowsCommand(pid) {
    const result = run("tasklist", ["/FI", `PID eq ${pid}`, "/FO", "CSV", "/NH"]);
    if (result.status !== 0 || !result.stdout || /No tasks/i.test(result.stdout)) {
        return "unknown";
    }
    const firstCell = result.stdout.split("\n")[0]?.match(/^"([^"]+)"/);
    return firstCell?.[1] ?? "unknown";
}
function withUnixCommands(processes) {
    return processes.map((processInfo) => ({
        ...processInfo,
        command: processInfo.command === "unknown" ? getUnixCommand(processInfo.pid) : processInfo.command
    }));
}
export function listPortProcesses() {
    if (process.platform === "win32") {
        const netstat = run("netstat", ["-ano", "-p", "tcp"]);
        return netstat.status === 0 ? parseWindowsNetstat(netstat.stdout) : [];
    }
    const lsof = run("lsof", ["-nP", "-iTCP", "-sTCP:LISTEN"]);
    if (lsof.status === 0 && lsof.stdout) {
        return withUnixCommands(parseLsof(lsof.stdout));
    }
    const ss = run("ss", ["-ltnp"]);
    if (ss.status === 0 && ss.stdout) {
        return withUnixCommands(parseSs(ss.stdout));
    }
    return [];
}
export function findPortProcesses(port) {
    return listPortProcesses().filter((processInfo) => processInfo.port === port);
}
export function killProcess(pid) {
    if (process.platform === "win32") {
        const result = run("taskkill", ["/PID", String(pid), "/F"]);
        if (result.status !== 0) {
            throw new Error(result.stderr || result.stdout || `Could not kill process ${pid}.`);
        }
        return;
    }
    try {
        process.kill(pid, "SIGTERM");
    }
    catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        throw new Error(`Could not kill process ${pid}: ${message}`);
    }
}
