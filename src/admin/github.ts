import { MAIN_SITE, type SiteRegistration } from './sites';

export const OWNER = MAIN_SITE.owner;
export const REPO = MAIN_SITE.repo;
export const BRANCH = MAIN_SITE.branch;
export const REPO_URL = `https://github.com/${OWNER}/${REPO}`;
export const TOKEN_URL = 'https://github.com/settings/personal-access-tokens/new';

const API_BASE = (import.meta.env.PUBLIC_GITHUB_API_BASE as string | undefined)?.replace(/\/$/, '') || 'https://api.github.com';

let activeToken = '';

export function setToken(token: string) {
  activeToken = token;
}

export type GitHubErrorKind =
  | 'auth'
  | 'permission'
  | 'notfound'
  | 'conflict'
  | 'rate'
  | 'server'
  | 'validation'
  | 'network'
  | 'unknown';

export class GitHubError extends Error {
  kind: GitHubErrorKind;
  status: number;
  detail: string;

  constructor(kind: GitHubErrorKind, message: string, status = 0, detail = '') {
    super(message);
    this.name = 'GitHubError';
    this.kind = kind;
    this.status = status;
    this.detail = detail;
  }
}

let rateRemaining: number | null = null;

export function getRateRemaining(): number | null {
  return rateRemaining;
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    ...(init.headers as Record<string, string> | undefined),
  };
  if (activeToken) headers.Authorization = `Bearer ${activeToken}`;
  if (init.body) headers['Content-Type'] = 'application/json';

  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, { ...init, headers });
  } catch {
    throw new GitHubError('network', 'The GitHub API could not be reached. Check your network connection.');
  }

  const remaining = response.headers.get('x-ratelimit-remaining');
  if (remaining !== null) rateRemaining = Number(remaining);

  const text = await response.text();
  let payload: unknown = null;
  try {
    payload = text ? JSON.parse(text) : null;
  } catch {
    payload = null;
  }

  if (!response.ok) {
    const message = (payload as { message?: string } | null)?.message || response.statusText;
    if (response.status === 401) {
      throw new GitHubError('auth', 'The token was rejected. It may be invalid, expired, or revoked.', 401, message);
    }
    if (response.status === 404) {
      throw new GitHubError('notfound', 'Repository or file not found, or the token cannot see it.', 404, message);
    }
    if (response.status === 409 || response.status === 422) {
      throw new GitHubError('conflict', 'The file changed on GitHub while you were editing. Reload and try again.', response.status, message);
    }
    if (response.status === 429 || (response.status === 403 && remaining === '0')) {
      throw new GitHubError('rate', 'The GitHub API rate limit has been reached. Wait and try again later.', response.status, message);
    }
    if (response.status === 403) {
      throw new GitHubError('permission', 'The token does not have the required permission (Contents: read and write).', 403, message);
    }
    if (response.status >= 500) {
      throw new GitHubError('server', 'GitHub returned a server error. Please try again.', response.status, message);
    }
    throw new GitHubError('unknown', message || 'The GitHub request failed.', response.status, message);
  }

  return payload as T;
}

export interface RepoInfo {
  full_name: string;
  private: boolean;
  default_branch: string;
  html_url: string;
  permissions?: {
    admin?: boolean;
    maintain?: boolean;
    push?: boolean;
    triage?: boolean;
    pull?: boolean;
  };
}

export interface Connection {
  login: string;
  repo: RepoInfo;
  push: boolean;
}

export async function verifySiteAccess(site: SiteRegistration): Promise<RepoInfo> {
  return request<RepoInfo>(`/repos/${site.owner}/${site.repo}`);
}

export async function verifyConnection(): Promise<Connection> {
  const user = await request<{ login: string }>('/user');
  const repo = await verifySiteAccess(MAIN_SITE);
  return { login: user.login, repo, push: Boolean(repo.permissions?.push) };
}

export interface TreeEntry {
  path: string;
  type: 'blob' | 'tree';
  sha: string;
  size?: number;
}

export async function getTree(): Promise<TreeEntry[]> {
  const tree = await request<{ tree: TreeEntry[]; truncated: boolean }>(
    `/repos/${OWNER}/${REPO}/git/trees/${BRANCH}?recursive=1`,
  );
  return tree.tree.filter((entry) => entry.type === 'blob');
}

export interface FileData {
  sha: string;
  text: string;
  size: number;
}

export function encodePath(path: string): string {
  return path.split('/').map((part) => encodeURIComponent(part)).join('/');
}

export function decodeBase64(base64: string): string {
  const cleaned = base64.replace(/\s/g, '');
  const binary = atob(cleaned);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

export function encodeBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

export async function getSiteFile(site: SiteRegistration, path: string): Promise<FileData> {
  const data = await request<{ content: string; sha: string; size: number; type: string } | TreeEntry[]>(
    `/repos/${site.owner}/${site.repo}/contents/${encodePath(path)}?ref=${encodeURIComponent(site.branch)}`,
  );
  if (Array.isArray(data)) {
    throw new GitHubError('validation', `Expected a file but found a directory at ${path}.`);
  }
  return { sha: data.sha, text: decodeBase64(data.content), size: data.size };
}

export async function getFile(path: string): Promise<FileData> {
  return getSiteFile(MAIN_SITE, path);
}

export interface WriteResult {
  sha: string;
}

export async function putSiteFile(
  site: SiteRegistration,
  path: string,
  content: string,
  message: string,
  sha?: string,
  isBase64 = false,
): Promise<WriteResult> {
  if (sha) {
    // An update must not silently recreate a file deleted since the editor loaded it.
    try {
      await getSiteFile(site, path);
    } catch (error) {
      if (error instanceof GitHubError && error.kind === 'notfound') {
        throw new GitHubError(
          'conflict',
          `${path} no longer exists in the repository. Reload before saving.`,
          409,
        );
      }
      throw error;
    }
  }
  const body: Record<string, string> = {
    message,
    content: isBase64 ? content : encodeBase64(content),
    branch: site.branch,
  };
  if (sha) body.sha = sha;
  const result = await request<{ content: { sha: string } }>(
    `/repos/${site.owner}/${site.repo}/contents/${encodePath(path)}`,
    { method: 'PUT', body: JSON.stringify(body) },
  );
  return { sha: result.content.sha };
}

export async function putFile(
  path: string,
  content: string,
  message: string,
  sha?: string,
  isBase64 = false,
): Promise<WriteResult> {
  return putSiteFile(MAIN_SITE, path, content, message, sha, isBase64);
}

export async function deleteFile(path: string, sha: string, message: string): Promise<void> {
  await request(`/repos/${OWNER}/${REPO}/contents/${encodePath(path)}`, {
    method: 'DELETE',
    body: JSON.stringify({ message, sha, branch: BRANCH }),
  });
}

export function errorMessage(error: unknown): string {
  if (error instanceof GitHubError) return error.message;
  if (error instanceof Error) return error.message;
  return 'An unexpected error occurred.';
}
