const reset = "\x1b[0m";
const bold = "\x1b[1m";
const cyan = "\x1b[36m";
const green = "\x1b[32m";
const yellow = "\x1b[33m";
const red = "\x1b[31m";
const magenta = "\x1b[35m";
const blue = "\x1b[34m";
const gray = "\x1b[90m";

type CelebrateVariant = "setup" | "init" | "branch" | "merge" | "visibility" | "verify" | "status" | "branches" | "deploy" | "gist";

const artByVariant: Record<CelebrateVariant, string[]> = {
  setup: [
    "        .----------------------.",
    "       /   github connected    /|",
    "      /_______________________/ |",
    "      |   oauth ready         | |",
    "      |   cli unlocked        | /",
    "      '-----------------------'"
  ],
  init: [
    "         ____________________",
    "        / ____/ __ \\/ __  / /",
    "       / / __/ /_/ / /_/ / / ",
    "      / /_/ / ____/ _, _/ /__",
    "      \\____/_/   /_/ |_/____/",
  ],
  branch: [
    "            /^\\",
    "           /___\\",
    "          /_____\\",
    "         /       \\",
    "        /  BRANCH \\",
    "       /___________\\",
    "           | |",
    "           | |"
  ],
  merge: [
    "       \\        /",
    "        \\  /\\  /",
    "         \\/  \\/",
    "         / /\\ \\",
    "        /_/  \\_\\",
    "      branches joined"
  ],
  visibility: [],
  verify: [
    "         _____________",
    "        /  _______   /|",
    "       /  / ____ /  / |",
    "      /__/ /___//__/  |",
    "      |  status scan | |",
    "      |______________|/"
  ],
  status: [
    "        .----------------.",
    "       /  WORKTREE MAP   /|",
    "      /_________________/ |",
    "      | staged   unstaged| |",
    "      | untracked ahead  | /",
    "      '------------------'"
  ],
  branches: [
    "           _    _",
    "          /_\\  /_\\",
    "         // \\\\// \\\\",
    "        <<   ||   >>",
    "         \\\\_//\\\\_//",
    "          \\/  \\/"
  ],
  deploy: [
    "           /\\",
    "          /  \\",
    "         / /\\ \\",
    "        / ____ \\",
    "       /_/    \\_\\",
    "      frontend launch"
  ],
  gist: [
    "        .--------------.",
    "       /   GIST FILE   /|",
    "      /_______________/ |",
    "      |  code shared  | |",
    "      |  link ready   | /",
    "      '---------------'"
  ]
};

function colorize(color: string, value: string): string {
  return `${color}${value}${reset}`;
}

function line(width = 62): string {
  return `${gray}+${"-".repeat(width)}+${reset}`;
}

function stripAnsi(value: string): string {
  return value.replace(/\x1B\[[0-9;]*m/g, "");
}

function pad(value: string, width: number): string {
  const cleanLength = stripAnsi(value).length;
  if (cleanLength >= width) {
    return value;
  }

  return `${value}${" ".repeat(width - cleanLength)}`;
}

function panel(items: string[], tone = cyan): void {
  const width = Math.max(...items.map((item) => stripAnsi(item).length), 0);
  console.log(colorize(gray, `  .${"-".repeat(width + 2)}.`));
  for (const item of items) {
    console.log(colorize(gray, `  | `) + pad(item, width) + colorize(gray, ` |`));
  }
  console.log(colorize(gray, `  '${"-".repeat(width + 2)}'`));
  if (tone !== cyan) {
    console.log(colorize(tone, ""));
  }
}

export function title(text: string): void {
  console.log("");
  console.log(line());
  console.log(colorize(bold + cyan, `| ${text.padEnd(60)} |`));
  console.log(line());
}

export function section(label: string): void {
  console.log(colorize(bold + blue, `\n◆ ${label}`));
}

export function info(label: string, value: string): void {
  const key = colorize(cyan, label.toUpperCase());
  const rendered = `${key} ${colorize(gray, "→")} ${value}`;
  panel([rendered]);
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
  panel(
    items.map((item) => `${colorize(cyan, item.label.padEnd(14).toUpperCase())} ${colorize(gray, "•")} ${item.value}`)
  );
}

export function block(titleText: string, lines: string[]): void {
  panel([colorize(green + bold, titleText), ...lines]);
}

export function celebrate(
  variant: CelebrateVariant,
  titleText: string,
  repoUrl?: string,
  options?: { showArt?: boolean }
): void {
  console.log("");
  if (options?.showArt !== false) {
    for (const line of artByVariant[variant]) {
      console.log(colorize(magenta, line));
    }
    if (artByVariant[variant].length > 0) {
      console.log("");
    }
  }
  panel(
    [
      colorize(green + bold, titleText),
      ...(repoUrl ? [colorize(cyan, `Link ${colorize(gray, "→")} ${repoUrl}`)] : [])
    ],
    green
  );
}

export function celebrateSetup(username: string, visibility: string): void {
  console.log("");
  for (const line of artByVariant.setup) {
    console.log(colorize(cyan, line));
  }
  console.log("");
  panel(
    [
      colorize(green + bold, "Your gpush workspace is ready."),
      `${colorize(cyan, "USER".padEnd(14))} ${colorize(gray, "•")} ${username}`,
      `${colorize(cyan, "VISIBILITY".padEnd(14))} ${colorize(gray, "•")} ${visibility}`
    ],
    green
  );
}

export function showVisibilitySymbol(visibility: "public" | "private"): void {
  console.log("");

  if (visibility === "private") {
    // 🔒 Locked (perfectly centered & symmetric)
    console.log(colorize(magenta, "        .--------."));
    console.log(colorize(magenta, "       / .------. \\"));
    console.log(colorize(magenta, "      / /        \\ \\"));
    console.log(colorize(magenta, "     | |          | |"));
    console.log(colorize(magenta, "     | |          | |"));
    console.log(colorize(magenta, "     |  \\        /  |"));
    console.log(colorize(magenta, "      \\  '------'  /"));
    console.log(colorize(magenta, "      |   .----.   |"));
    console.log(colorize(magenta, "      |  | () |    |"));
    console.log(colorize(magenta, "      |   '----'   |"));
    console.log(colorize(magenta, "      |            |"));
    console.log(colorize(magenta, "      '------------'"));
    return;
  }

  console.log(colorize(magenta, "        .--------."));
  console.log(colorize(magenta, "       / .------. /"));
  console.log(colorize(magenta, "      / /        "));
  console.log(colorize(magenta, "     | |         "));
  console.log(colorize(magenta, "     | |         "));
  console.log(colorize(magenta, "     |  '----------. "));
  console.log(colorize(magenta, "      \\           \\"));
  console.log(colorize(magenta, "      .------------."));
  console.log(colorize(magenta, "      |   .----.   |"));
  console.log(colorize(magenta, "      |  | () |    |"));
  console.log(colorize(magenta, "      |   '----'   |"));
  console.log(colorize(magenta, "      |            |"));
  console.log(colorize(magenta, "      '------------'"));
}

export function printHelp(): void {
  title("gpush CLI");
  console.log("A tiny GitHub helper for repo creation, branch pushes, merges, and repo verification.");
  console.log("Start with `gpush setup`, then use `gpush init` inside your project folder.");
  section("Commands");
  console.log("  gpush -list                          List all available commands");
  console.log("  gpush setup                          Connect GitHub with browser login or pasted token");
  console.log("  gpush login                          Connect GitHub with browser login or pasted token");
  console.log("  gpush init [repo-name]               Create a GitHub repo from the current folder and push it");
  console.log("  gpush setup vercel                   Connect Vercel through browser login and link this project");
  console.log("  gpush setup render                   Connect Render through browser login for backend deploys");
  console.log("  gpush deploy vercel                  Create a Vercel preview deployment");
  console.log("  gpush deploy vercel --prod           Create a Vercel production deployment");
  console.log("  gpush deploy render                  Create a Render backend deployment");
  console.log("  gpush gist <filename>                Create a public or private GitHub gist from a file");
  console.log("  gpush list ports                     Show TCP ports currently listening on this machine");
  console.log("  gpush kill port <port-number>        Stop the process listening on a port");
  console.log("  gpush repo                           Show git remotes like git remote -v");
  console.log("  gpush status                         Show git status in a visual terminal view");
  console.log("  gpush branch                         Show local and remote branches in a visual terminal view");
  console.log("  gpush verify                         Show branch, remotes, and change counts in terminal");
  console.log("  gpush switch <public|private>        Toggle repo visibility on GitHub");
  console.log("  gpush access                         Show current repo visibility");
  console.log("  gpush merge <branch> <target_branch> Merge a branch into target branch and push");
  console.log("  gpush add <args...>                  Run git add through gpush");
  console.log("  gpush commit <args...>               Run git commit through gpush");
  console.log("  gpush pull <args...>                 Run git pull through gpush");
  console.log("  gpush create <branch-name>           Create or switch branch, commit all changes, and push");
  section("Examples");
  console.log("  gpush setup");
  console.log("  gpush init");
  console.log("  gpush setup vercel");
  console.log("  gpush setup render");
  console.log("  gpush deploy vercel");
  console.log("  gpush deploy vercel --prod");
  console.log("  gpush deploy render");
  console.log("  gpush gist filename.py");
  console.log("  gpush list ports");
  console.log("  gpush kill port 3000");
  console.log("  gpush repo");
  console.log("  gpush status");
  console.log("  gpush branch");
  console.log("  gpush create feature/login-screen");
  console.log("  gpush merge feature/login-screen main");
  console.log("  gpush switch public");
  console.log("  gpush access");
  console.log("  gpush add .");
  console.log('  gpush commit -m "feat: update cli"');
  console.log("  gpush pull origin main");
}
