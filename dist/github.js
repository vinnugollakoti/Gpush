const API_ROOT = "https://api.github.com";
const OAUTH_ROOT = "https://github.com/login";
async function githubRequest(config, pathname, init) {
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
    return (await response.json());
}
async function oauthRequest(pathname, body) {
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
    return (await response.json());
}
export async function requestDeviceCode(clientId, scope = "repo") {
    return oauthRequest("/device/code", new URLSearchParams({
        client_id: clientId,
        scope
    }));
}
export async function pollDeviceAccessToken(clientId, deviceCode) {
    return oauthRequest("/oauth/access_token", new URLSearchParams({
        client_id: clientId,
        device_code: deviceCode,
        grant_type: "urn:ietf:params:oauth:grant-type:device_code"
    })).then((response) => {
        if ("access_token" in response) {
            return response;
        }
        const error = response.error;
        throw Object.assign(new Error(response.error_description || error), { oauthError: error });
    });
}
export async function getAuthenticatedUser(config) {
    return githubRequest(config, "/user");
}
export async function createRepository(config, repoName, visibility, description) {
    const payload = {
        name: repoName,
        description: description ?? "",
        private: visibility === "private",
        auto_init: false
    };
    const repo = await githubRequest(config, "/user/repos", {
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
export async function updateRepositoryVisibility(config, owner, repo, visibility) {
    const updated = await githubRequest(config, `/repos/${owner}/${repo}`, {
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
export async function getRepository(config, owner, repo) {
    const details = await githubRequest(config, `/repos/${owner}/${repo}`);
    return {
        owner: details.owner.login,
        name: details.name,
        htmlUrl: details.html_url,
        cloneUrl: details.clone_url,
        private: details.private,
        defaultBranch: details.default_branch
    };
}
export async function createPullRequest(config, owner, repo, sourceBranch, targetBranch) {
    const pull = await githubRequest(config, `/repos/${owner}/${repo}/pulls`, {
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
export async function mergePullRequest(config, owner, repo, pullNumber, sourceBranch, targetBranch) {
    await githubRequest(config, `/repos/${owner}/${repo}/pulls/${pullNumber}/merge`, {
        method: "PUT",
        body: JSON.stringify({
            commit_title: `merge: ${sourceBranch} -> ${targetBranch}`,
            merge_method: "merge"
        })
    });
}
export async function createGist(config, filename, content, isPublic) {
    const gist = await githubRequest(config, "/gists", {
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
