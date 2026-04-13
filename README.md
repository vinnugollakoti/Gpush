# gpush CLI

`gpush` is a small CLI package for people who want a quicker GitHub workflow from the terminal:

- List all commands with `gpush -list`
- Sign in once with `gpush setup` or `gpush login`
- Create a repository from the current folder with `gpush init`
- Push code changes by branch name with `gpush <branch-name>`
- Merge a branch into `main` with `gpush merge <branch>`
- Verify branch and file-change details with `gpush verify`
- Switch GitHub visibility with `gpush visibility public|private`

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
- Stores the returned token and your default visibility in `~/.gpush/config.json`

## GitHub OAuth App requirement

GitHub Device Flow requires an OAuth app `client_id`.

Set it before running setup:

```bash
export GPUSH_GITHUB_CLIENT_ID=your_github_oauth_app_client_id
gpush setup
```

If the env var is not set, `gpush setup` will prompt for the client ID once.

## 2. Create and push a repository from the current folder

```bash
gpush init
```

Optional:

```bash
gpush init my-repo-name public
```

This command:

- Initializes git if needed
- Creates the GitHub repo
- Adds `origin`
- Commits current files
- Pushes to `main`
- Prints the repo link in a styled terminal output

## 3. Push changes to a branch

```bash
gpush feature-login
```

This command:

- Creates the branch if it does not exist
- Switches to that branch
- Adds all files
- Commits changes
- Pushes to `origin/<branch>`

## 4. Verify repo state

```bash
gpush verify
```

Shows:

- Current branch
- Number of changed files
- Staged, unstaged, and untracked counts
- Remote information
- Ahead/behind details when upstream exists

## 5. Merge a branch into main

```bash
gpush merge feature-login
```

Optional target branch:

```bash
gpush merge feature-login develop
```

## 6. Switch visibility

```bash
gpush visibility private
gpush visibility public
```

## Notes

- `gpush` uses GitHub Device Flow to get an access token after browser approval.
- It relies on local `git` being installed and available on your machine.
- The merge flow currently performs a local merge and pushes the target branch.
