import { GPushConfig, RepoInfo, Visibility } from "./types.js";

const API_ROOT = "https://api.github.com";
const OAUTH_ROOT = "https://github.com/login";

interface DeviceCodeResponse {
  device_code: string;
  user_code: string;
  verification_uri: string;
  expires_in: number;
  interval: number;
}

interface AccessTokenSuccessResponse {
  access_token: string;
  token_type: string;
  scope: string;
}

interface AccessTokenPendingResponse {
  error: "authorization_pending" | "slow_down" | "expired_token" | "access_denied" | "unsupported_grant_type" | "incorrect_client_credentials" | string;
  error_description?: string;
  error_uri?: string;
}

export interface PullRequestInfo {
  number: number;
  htmlUrl: string;
  state: string;
  merged: boolean;
}

export interface GistInfo {
  id: string;
  htmlUrl: string;
  public: boolean;
}

async function githubRequest<T>(config: GPushConfig, pathname: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_ROOT}${pathname}`, {
    ...init,
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${config.token}`,
      "User-Agent": "gpush-cli",
      ...(init?.headers ?? {})
    }
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`GitHub API failed (${response.status}): ${text}`);
  }

  return (await response.json()) as T;
}

async function oauthRequest<T>(pathname: string, body: URLSearchParams): Promise<T> {
  const response = await fetch(`${OAUTH_ROOT}${pathname}`, {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/x-www-form-urlencoded"
    },
    body: body.toString()
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`GitHub OAuth request failed (${response.status}): ${text}`);
  }

  return (await response.json()) as T;
}

export async function requestDeviceCode(clientId: string, scope = "repo"): Promise<DeviceCodeResponse> {
  return oauthRequest<DeviceCodeResponse>(
    "/device/code",
    new URLSearchParams({
      client_id: clientId,
      scope
    })
  );
}

export async function pollDeviceAccessToken(clientId: string, deviceCode: string): Promise<AccessTokenSuccessResponse> {
  return oauthRequest<AccessTokenSuccessResponse | AccessTokenPendingResponse>(
    "/oauth/access_token",
    new URLSearchParams({
      client_id: clientId,
      device_code: deviceCode,
      grant_type: "urn:ietf:params:oauth:grant-type:device_code"
    })
  ).then((response) => {
    if ("access_token" in response) {
      return response;
    }

    const error = response.error;
    throw Object.assign(new Error(response.error_description || error), { oauthError: error });
  });
}

export async function getAuthenticatedUser(config: GPushConfig): Promise<{ login: string }> {
  return githubRequest<{ login: string }>(config, "/user");
}

export async function createRepository(
  config: GPushConfig,
  repoName: string,
  visibility: Visibility,
  description?: string
): Promise<RepoInfo> {
  const payload = {
    name: repoName,
    description: description ?? "",
    private: visibility === "private",
    auto_init: false
  };

  const repo = await githubRequest<any>(config, "/user/repos", {
    method: "POST",
    body: JSON.stringify(payload)
  });

  return {
    owner: repo.owner.login,
    name: repo.name,
    htmlUrl: repo.html_url,
    cloneUrl: repo.clone_url,
    private: repo.private,
    defaultBranch: repo.default_branch
  };
}

export async function updateRepositoryVisibility(
  config: GPushConfig,
  owner: string,
  repo: string,
  visibility: Visibility
): Promise<RepoInfo> {
  const updated = await githubRequest<any>(config, `/repos/${owner}/${repo}`, {
    method: "PATCH",
    body: JSON.stringify({
      private: visibility === "private"
    })
  });

  return {
    owner: updated.owner.login,
    name: updated.name,
    htmlUrl: updated.html_url,
    cloneUrl: updated.clone_url,
    private: updated.private,
    defaultBranch: updated.default_branch
  };
}

export async function getRepository(config: GPushConfig, owner: string, repo: string): Promise<RepoInfo> {
  const details = await githubRequest<any>(config, `/repos/${owner}/${repo}`);

  return {
    owner: details.owner.login,
    name: details.name,
    htmlUrl: details.html_url,
    cloneUrl: details.clone_url,
    private: details.private,
    defaultBranch: details.default_branch
  };
}

export async function createPullRequest(
  config: GPushConfig,
  owner: string,
  repo: string,
  sourceBranch: string,
  targetBranch: string
): Promise<PullRequestInfo> {
  const pull = await githubRequest<any>(config, `/repos/${owner}/${repo}/pulls`, {
    method: "POST",
    body: JSON.stringify({
      title: `Merge ${sourceBranch} into ${targetBranch}`,
      head: sourceBranch,
      base: targetBranch,
      body: "Created by gpush."
    })
  });

  return {
    number: pull.number,
    htmlUrl: pull.html_url,
    state: pull.state,
    merged: Boolean(pull.merged)
  };
}

export async function mergePullRequest(
  config: GPushConfig,
  owner: string,
  repo: string,
  pullNumber: number,
  sourceBranch: string,
  targetBranch: string
): Promise<void> {
  await githubRequest(config, `/repos/${owner}/${repo}/pulls/${pullNumber}/merge`, {
    method: "PUT",
    body: JSON.stringify({
      commit_title: `merge: ${sourceBranch} -> ${targetBranch}`,
      merge_method: "merge"
    })
  });
}

export async function createGist(
  config: GPushConfig,
  filename: string,
  content: string,
  isPublic: boolean
): Promise<GistInfo> {
  const gist = await githubRequest<any>(config, "/gists", {
    method: "POST",
    body: JSON.stringify({
      public: isPublic,
      files: {
        [filename]: {
          content
        }
      }
    })
  });

  return {
    id: gist.id,
    htmlUrl: gist.html_url,
    public: Boolean(gist.public)
  };
}
