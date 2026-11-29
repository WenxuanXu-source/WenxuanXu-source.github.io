import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const ROOT = process.env.MOCK_REPO_ROOT || process.cwd();
const PORT = Number(process.env.MOCK_PORT || 8787);
const OWNER = 'WenxuanXu-source';
const REPO = 'WenxuanXu-source.github.io';
const ARCHIVE_REPO = 'BnKnArchive';
const ARCHIVE_ROOT = process.env.MOCK_ARCHIVE_ROOT || path.join(ROOT, 'BnKnArchive');
const BRANCH = 'main';
const SKIP = new Set(['.git', 'node_modules', 'dist', '.astro', '.DS_Store']);

function repositoryRoot(owner, repo) {
  if (owner === OWNER && repo === REPO) return ROOT;
  if (owner === OWNER && repo === ARCHIVE_REPO) return ARCHIVE_ROOT;
  return null;
}

function shaOf(buffer) {
  return crypto.createHash('sha1').update(buffer).digest('hex');
}

function safePath(raw, root) {
  const decoded = decodeURIComponent(raw);
  const normalized = path.normalize(decoded).replace(/^([/\\])+/, '');
  const absolute = path.join(root, normalized);
  if (!absolute.startsWith(root + path.sep) && absolute !== root) {
    throw Object.assign(new Error('Invalid path'), { status: 400 });
  }
  return { absolute, relative: normalized.split(path.sep).join('/') };
}

function walk(directory, base, output) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    if (SKIP.has(entry.name)) continue;
    const absolute = path.join(directory, entry.name);
    const relative = base ? `${base}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      walk(absolute, relative, output);
    } else if (entry.isFile()) {
      const stat = fs.statSync(absolute);
      output.push({ path: relative, type: 'blob', size: stat.size, sha: shaOf(fs.readFileSync(absolute)) });
    }
  }
}

function corsOrigin(req) {
  const origin = req.headers.origin || '';
  return /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(origin) ? origin : '';
}

function send(res, status, payload) {
  const body = JSON.stringify(payload);
  const headers = {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type, X-GitHub-Api-Version, Accept',
    'Access-Control-Allow-Methods': 'GET, PUT, DELETE, OPTIONS',
    'Content-Length': Buffer.byteLength(body),
  };
  if (res.corsOrigin) headers['Access-Control-Allow-Origin'] = res.corsOrigin;
  res.writeHead(status, headers);
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk));
    req.on('end', () => {
      try {
        resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {});
      } catch (error) {
        reject(Object.assign(new Error('Invalid JSON body'), { status: 400 }));
      }
    });
    req.on('error', reject);
  });
}

const server = http.createServer(async (req, res) => {
  const origin = corsOrigin(req);
  res.corsOrigin = origin;
  if (req.method === 'OPTIONS') {
    const headers = {
      'Access-Control-Allow-Headers': 'Authorization, Content-Type, X-GitHub-Api-Version, Accept',
      'Access-Control-Allow-Methods': 'GET, PUT, DELETE, OPTIONS',
    };
    if (origin) headers['Access-Control-Allow-Origin'] = origin;
    res.writeHead(origin ? 204 : 403, headers);
    res.end();
    return;
  }

  const url = new URL(req.url, `http://127.0.0.1:${PORT}`);
  const pathname = url.pathname;
  console.log(req.method, pathname);

  try {
    if (pathname === '/user' && req.method === 'GET') {
      send(res, 200, { login: 'mock-editor', name: 'Local Editor' });
      return;
    }

    const repoMatch = pathname.match(/^\/repos\/([^/]+)\/([^/]+)$/);
    if (repoMatch && req.method === 'GET' && repositoryRoot(repoMatch[1], repoMatch[2])) {
      send(res, 200, {
        full_name: `${repoMatch[1]}/${repoMatch[2]}`,
        private: false,
        default_branch: BRANCH,
        html_url: `https://github.com/${repoMatch[1]}/${repoMatch[2]}`,
        permissions: { admin: false, maintain: false, push: true, triage: true, pull: true },
      });
      return;
    }

    if (pathname.endsWith('/rate_limit') && req.method === 'GET') {
      send(res, 200, { rate: { limit: 5000, remaining: 4999 } });
      return;
    }

    const treeMatch = pathname.match(/^\/repos\/([^/]+)\/([^/]+)\/git\/trees\/([^/]+)$/);
    if (treeMatch && req.method === 'GET') {
      const root = repositoryRoot(treeMatch[1], treeMatch[2]);
      if (!root) {
        send(res, 404, { message: 'Not Found' });
        return;
      }
      const tree = [];
      walk(root, '', tree);
      send(res, 200, { sha: 'mock-tree', tree, truncated: false });
      return;
    }

    const contentsMatch = pathname.match(/^\/repos\/([^/]+)\/([^/]+)\/contents\/(.*)$/);
    if (contentsMatch) {
      const root = repositoryRoot(contentsMatch[1], contentsMatch[2]);
      if (!root) {
        send(res, 404, { message: 'Not Found' });
        return;
      }
      const { absolute, relative } = safePath(contentsMatch[3], root);

      if (req.method === 'GET') {
        if (!fs.existsSync(absolute) || !fs.statSync(absolute).isFile()) {
          send(res, 404, { message: 'Not Found' });
          return;
        }
        const buffer = fs.readFileSync(absolute);
        send(res, 200, {
          name: path.basename(absolute),
          path: relative,
          sha: shaOf(buffer),
          size: buffer.length,
          type: 'file',
          content: buffer.toString('base64'),
          encoding: 'base64',
        });
        return;
      }

      if (req.method === 'PUT') {
        const body = await readBody(req);
        const buffer = Buffer.from(body.content || '', 'base64');
        const exists = fs.existsSync(absolute);
        if (exists) {
          const current = shaOf(fs.readFileSync(absolute));
          if (!body.sha) {
            send(res, 422, { message: 'sha wasn\u2019t supplied for an existing file' });
            return;
          }
          if (body.sha !== current) {
            send(res, 409, { message: 'sha does not match the current file' });
            return;
          }
        }
        fs.mkdirSync(path.dirname(absolute), { recursive: true });
        fs.writeFileSync(absolute, buffer);
        send(res, exists ? 200 : 201, {
          content: { path: relative, sha: shaOf(buffer), size: buffer.length },
          commit: { sha: shaOf(Buffer.from(`${Date.now()}`)), message: body.message },
        });
        return;
      }

      if (req.method === 'DELETE') {
        const body = await readBody(req);
        if (!fs.existsSync(absolute)) {
          send(res, 404, { message: 'Not Found' });
          return;
        }
        const current = shaOf(fs.readFileSync(absolute));
        if (body.sha && body.sha !== current) {
          send(res, 409, { message: 'sha does not match the current file' });
          return;
        }
        fs.unlinkSync(absolute);
        send(res, 200, { commit: { sha: shaOf(Buffer.from(`${Date.now()}`)) } });
        return;
      }
    }

    send(res, 404, { message: 'Mock endpoint not found' });
  } catch (error) {
    send(res, error.status || 500, { message: error.message || 'Mock server error' });
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Mock GitHub API listening on http://127.0.0.1:${PORT} (main: ${ROOT}; archive: ${ARCHIVE_ROOT})`);
});
