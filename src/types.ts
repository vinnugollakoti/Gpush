export type Visibility = "public" | "private";

export interface GPushConfig {
  username: string;
  token: string;
  defaultVisibility: Visibility;
  clientId?: string;
  renderApiKey?: string;
}

export interface RepoInfo {
  owner: string;
  name: string;
  htmlUrl: string;
  cloneUrl: string;
  private: boolean;
  defaultBranch?: string;
}

export interface GitStatusSummary {
  branch: string;
  staged: number;
  unstaged: number;
  untracked: number;
  totalChangedFiles: number;
  ahead: number | null;
  behind: number | null;
  hasCommits: boolean;
  remoteName: string | null;
  remoteUrl: string | null;
}
