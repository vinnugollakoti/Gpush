# gpushx

`gpush` is a small CLI package for people who want a quicker GitHub workflow from the terminal:

- List all commands with `gpush -list`
- Sign in once with `gpush setup` or `gpush login`
- Create a repository from the current folder with `gpush init`
- Push code changes by branch name with `gpush create <branch-name>`
- Merge a branch into `main` with `gpush merge <branch>`
- Verify branch and file-change details with `gpush verify`
- Show configured git remotes with `gpush repo`
- Switch GitHub visibility with `gpush switch public|private`
- Create a GitHub gist from a file with `gpush gist <filename>`
- Connect and deploy frontend projects to Vercel with `gpush setup vercel` and `gpush deploy vercel`
- Connect and deploy backend projects to Render with `gpush setup render` and `gpush deploy render`
- List local listening ports with `gpush list ports`
- Stop the process listening on a port with `gpush kill port <port-number>`

## Why this exists

Instead of manually creating a GitHub repo in the browser, copying commands, pushing code, and repeating that flow every time, `gpush` keeps the workflow inside the terminal.

## Install

```bash
npm install
npm run build
npm link
```

## Commands

### 0. List all available commands

```bash
gpush -list
```

This prints the supported commands and examples.

### 1. Sign in with GitHub browser login

```bash
gpush setup
```

Or:

```bash
gpush login
```

This flow:

- Starts GitHub Device Flow
- Opens the browser to GitHub's device login page
- Waits for the user to approve access
- Stores the returned token in `~/.gpush/config.json`

You can also choose token-paste mode during setup if you do not want browser auth.

The package already includes the GitHub OAuth app client ID for browser login, so end users do not need to enter it manually.

## 2. Create a GitHub gist from a file

```bash
gpush gist filename.py
```

This command:

- Checks that `filename.py` exists in the current folder
- Asks whether the gist should be private or public
- Creates the gist with your connected GitHub account
- Prints the gist link directly in the terminal

If the saved GitHub login does not have gist permission yet, `gpush` asks GitHub for that permission and retries.

## 3. Create and push a repository from the current folder

```bash
gpush init
```

Optional:

```bash
gpush init my-repo-name public
```

If visibility is not passed, `gpush` asks for it during repo creation with a short prompt.

This command:

- Initializes git if needed
- Creates the GitHub repo
- Adds `origin`
- Commits current files
- Pushes to `main`
- Prints the repo link in a styled terminal output

If the current folder is already inside another git repository and you pass a new repo name, `gpush` asks whether to push the current folder's files to the new repo. Press Enter to accept the default yes.

## 4. Push changes to a branch

```bash
gpush create feature-login
```

This command:

- Creates the branch if it does not exist
- Switches to that branch
- Adds all files
- Commits changes
- Pushes to `origin/<branch>`
- Can create and merge a GitHub pull request when you choose the merge option

## 5. Verify repo state

```bash
gpush verify
```

Shows:

- Current branch
- Number of changed files
- Staged, unstaged, and untracked counts
- Remote information
- Ahead/behind details when upstream exists

To print the configured git remotes directly:

```bash
gpush repo
```

## 6. Merge a branch into main

```bash
gpush merge feature-login
```

Optional target branch:

```bash
gpush merge feature-login develop
```

## 7. Switch visibility

```bash
gpush switch private
gpush switch public
```

## 8. List and close local ports

```bash
gpush list ports
```

This lists TCP ports currently listening on your machine, including the port number, process ID, app name, and local address.

To stop the process listening on a port:

```bash
gpush kill port 3000
```

This works on macOS, Linux, and Windows. If a process was started with elevated permissions, run your terminal as administrator/root and try again.

## 9. Connect Vercel and deploy

```bash
gpush setup vercel
gpush deploy vercel
gpush deploy vercel --prod
```

This flow:

- Uses the official Vercel CLI browser login
- Links the current folder to a Vercel project
- Lets Vercel auto-detect the framework and essential build settings
- Creates either a preview or production deployment and prints the deployment URL

## 10. Connect Render and deploy a backend

```bash
gpush setup render
gpush deploy render
```

This flow:

- Uses the official Render CLI browser login
- Selects your active Render workspace
- Lets you choose the backend root directory that Render should build
- Creates a web service if one does not already exist
- Defaults new services to the `free` plan unless you choose another plan
- Prefers `npm ci` over `npm install` when the selected backend folder already has a `package-lock.json`
- Triggers a deploy and prints the `onrender.com` URL when available

If Render returns a billing error while creating the service, `gpush` now explains that the workspace needs billing enabled or that you can create the service once in the Render Dashboard and rerun `gpush deploy render`.

## Notes

- `gpush` uses GitHub Device Flow to get an access token after browser approval.
- It relies on local `git` being installed and available on your machine.
- Vercel deployments rely on the local `vercel` CLI being installed and available on your machine.
- Render deployments rely on the local `render` CLI being installed and available on your machine.
- The `gpush create` merge prompt creates a GitHub pull request and merges that pull request before syncing the target branch locally.
