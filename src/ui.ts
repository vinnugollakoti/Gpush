const reset = "\x1b[0m";
const bold = "\x1b[1m";
const cyan = "\x1b[36m";
const green = "\x1b[32m";
const yellow = "\x1b[33m";
const red = "\x1b[31m";
const magenta = "\x1b[35m";
const blue = "\x1b[34m";
const gray = "\x1b[90m";

type CelebrateVariant = "setup" | "init" | "branch" | "merge" | "visibility" | "verify";

const artByVariant: Record<CelebrateVariant, string[]> = {
  setup: [
    "      .----------------------------.",
    "     /  gpush setup complete ✨     /|",
    "    /_____________________________/ |",
    "    |  auth tunnel: connected     | |",
    "    |  github handshake: ready    | /",
    "    '-----------------------------'"
  ],
  init: [
    "        _______________________",
    "       / ____/  _/_  __/  _/ /",
    "      / / __ / /  / /  / // / ",
    "     / /_/ // /  / / _/ // /___",
    "     \\____/___/ /_/ /___/_____/",
    "          repo launch sequence"
  ],
  branch: [
    "          __",
    "      _.-\"  \"-._",
    "    .'  .--.    '.",
    "   /   /_.._\\     \\",
    "   |  |  /\\  |    |",
    "    \\  '--'  /   /",
    "     '._.__.'_.-'",
    "        branch rocket"
  ],
  merge: [
    "        __   __",
    "       / /  / /",
    "  ____/ /__/ /___",
    " / __  / _  / __ \\",
    "/ /_/ /  __/ /_/ /",
    "\\__,_/\\___/\\____/",
    "      streams combined"
  ],
  visibility: [
    "      .-----------.",
    "     /  public ?   \\",
    "    /   private ?   \\",
    "    \\   switched    /",
    "     '\\___________/'",
    "        privacy dial"
  ],
  verify: [
    "       __   ___",
    "      / /  / _ \\",
    "     / /__/ , _/",
    "    /____/_/|_|",
    "      repo scanner"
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

function catMascot(): void {
  console.log(colorize(magenta, "      /\\_/\\\\"));
  console.log(colorize(magenta, "     ( o.o )"));
  console.log(colorize(magenta, "      > ^ <"));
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

export function celebrate(variant: CelebrateVariant, titleText: string, repoUrl?: string): void {
  console.log("");
  catMascot();
  console.log("");
  for (const line of artByVariant[variant]) {
    console.log(colorize(magenta, line));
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
  catMascot();
  console.log("");
  for (const line of artByVariant.setup) {
    console.log(colorize(cyan, line));
  }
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
  catMascot();
  console.log("");
  if (visibility === "private") {
    console.log(colorize(magenta, "        .-\"\"\"\"-."));
    console.log(colorize(magenta, "       /  .--.  \\\\"));
    console.log(colorize(magenta, "      |  (o  o)  |"));
    console.log(colorize(magenta, "      |   '--'   |"));
    console.log(colorize(magenta, "       \\\\  ====  /"));
    console.log(colorize(magenta, "        '------'"));
    console.log(colorize(cyan, "         incognito mode"));
    return;
  }

  console.log(colorize(magenta, "          .-========-."));
  console.log(colorize(magenta, "       .-'    __      '-."));
  console.log(colorize(magenta, "      /     .'  '.       \\\\"));
  console.log(colorize(magenta, "     |     /  oo  \\\\      |"));
  console.log(colorize(magenta, "      \\\\    '. __.'     //"));
  console.log(colorize(magenta, "       '-.__________.-'"));
  console.log(colorize(cyan, "            eye open"));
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
  console.log("  gpush verify                         Show branch, remotes, and change counts in terminal");
  console.log("  gpush switch <public|private>        Toggle repo visibility on GitHub");
  console.log("  gpush access                         Show current repo visibility");
  console.log("  gpush merge <branch> <target_branch> Merge a branch into target branch and push");
  console.log("  gpush add <args...>                  Run git add through gpush");
  console.log("  gpush commit <args...>               Run git commit through gpush");
  console.log("  gpush pull <args...>                 Run git pull through gpush");
  console.log("  gpush <branch-name>                  Create or switch branch, commit all changes, and push");
  section("Examples");
  console.log("  gpush setup");
  console.log("  gpush init");
  console.log("  gpush feature/login-screen");
  console.log("  gpush merge feature/login-screen main");
  console.log("  gpush switch public");
  console.log("  gpush access");
  console.log("  gpush add .");
  console.log('  gpush commit -m "feat: update cli"');
  console.log("  gpush pull origin main");
}
