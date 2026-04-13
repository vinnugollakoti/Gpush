const reset = "\x1b[0m";
const bold = "\x1b[1m";
const cyan = "\x1b[36m";
const green = "\x1b[32m";
const yellow = "\x1b[33m";
const red = "\x1b[31m";
const magenta = "\x1b[35m";
const blue = "\x1b[34m";
const gray = "\x1b[90m";

function colorize(color: string, value: string): string {
  return `${color}${value}${reset}`;
}

function line(width = 62): string {
  return `${gray}+${"-".repeat(width)}+${reset}`;
}

export function title(text: string): void {
  console.log("");
  console.log(line());
  console.log(colorize(bold + cyan, `| ${text.padEnd(60)} |`));
  console.log(line());
}

export function section(label: string): void {
  console.log(colorize(bold + blue, `\n> ${label}`));
}

export function info(label: string, value: string): void {
  console.log(`${colorize(cyan, `${label}:`.padEnd(16))} ${value}`);
}

export function success(message: string): void {
  console.log(colorize(green, `\n(^_^) ${message}`));
}

export function warn(message: string): void {
  console.log(colorize(yellow, `\n(._.) ${message}`));
}

export function error(message: string): void {
  console.error(colorize(red, `\n(x_x) ${message}`));
}

export function note(message: string): void {
  console.log(colorize(gray, `      ${message}`));
}

export function list(items: Array<{ label: string; value: string }>): void {
  for (const item of items) {
    info(item.label, item.value);
  }
}

export function celebrate(titleText: string, repoUrl?: string): void {
  console.log("");
  console.log(colorize(magenta, "      /\\_/\\\\"));
  console.log(colorize(magenta, "     ( o.o )"));
  console.log(colorize(magenta, "      > ^ <"));
  console.log(colorize(green + bold, `\n  ${titleText}`));
  if (repoUrl) {
    console.log(colorize(cyan, `  Link: ${repoUrl}`));
  }
}

export function celebrateSetup(username: string, visibility: string): void {
  console.log("");
  console.log(colorize(cyan, "      .----------------------------."));
  console.log(colorize(cyan, "     /  gpush setup complete ✨     /|"));
  console.log(colorize(cyan, "    /_____________________________/ |"));
  console.log(colorize(cyan, "    |                             | |"));
  console.log(colorize(cyan, `    |  user: ${username.padEnd(20)}| |`));
  console.log(colorize(cyan, `    |  visibility: ${visibility.padEnd(14)}| |`));
  console.log(colorize(cyan, "    |  github is connected        | /"));
  console.log(colorize(cyan, "    '-----------------------------'"));
  console.log(colorize(green + bold, "\n  Your gpush workspace is ready."));
}

export function printHelp(): void {
  title("gpush CLI");
  console.log("A tiny GitHub helper for repo creation, branch pushes, merges, and repo verification.");
  console.log("Start with `gpush setup`, then use `gpush init` inside your project folder.");
  section("Commands");
  console.log("  gpush -list                         List all available commands");
  console.log("  gpush setup                          Configure default visibility and connect GitHub");
  console.log("  gpush login                          Sign in with GitHub browser login");
  console.log("  gpush init [repo-name]               Create a GitHub repo from the current folder and push it");
  console.log("  gpush verify                         Show branch, remotes, and change counts in terminal");
  console.log("  gpush visibility <public|private>    Toggle repo visibility on GitHub");
  console.log("  gpush merge <branch> [target]        Merge a branch into target branch and push");
  console.log("  gpush <branch-name>                  Create or switch branch, commit all changes, and push");
  section("Examples");
  console.log("  gpush setup");
  console.log("  gpush init");
  console.log("  gpush feature/login-screen");
  console.log("  gpush merge feature/login-screen main");
  console.log("  gpush visibility public");
}
