const fs = require("node:fs");
const fsp = require("node:fs/promises");
const path = require("node:path");
const { PROJECT_ROOT } = require("../config/constants");

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".ttf": "font/ttf",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".m4a": "audio/mp4",
  ".mp3": "audio/mpeg",
  ".plist": "application/xml; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
};

const ASSET_EXTENSIONS = new Set([
  ".js",
  ".css",
  ".json",
  ".png",
  ".jpg",
  ".jpeg",
  ".gif",
  ".svg",
  ".ico",
  ".ttf",
  ".woff",
  ".woff2",
  ".m4a",
  ".mp3",
]);

function isLikelyHtml(data) {
  if (!Buffer.isBuffer(data) || data.length === 0) return false;
  const head = data.subarray(0, 256).toString("utf8").trimStart().toLowerCase();
  return (
    head.startsWith("<!doctype html") ||
    head.startsWith("<html") ||
    head.startsWith("<head") ||
    head.startsWith("<body")
  );
}

function hasExpectedBinarySignature(ext, data) {
  if (!Buffer.isBuffer(data) || data.length === 0) return false;

  if (ext === ".png") {
    return (
      data.length >= 8 &&
      data[0] === 0x89 &&
      data[1] === 0x50 &&
      data[2] === 0x4e &&
      data[3] === 0x47 &&
      data[4] === 0x0d &&
      data[5] === 0x0a &&
      data[6] === 0x1a &&
      data[7] === 0x0a
    );
  }

  if (ext === ".jpg" || ext === ".jpeg") {
    return data.length >= 3 && data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff;
  }

  if (ext === ".gif") {
    return data.length >= 4 && data[0] === 0x47 && data[1] === 0x49 && data[2] === 0x46 && data[3] === 0x38;
  }

  return true;
}

function isInvalidAssetPayload(ext, contentType, data) {
  if (!ASSET_EXTENSIONS.has(ext)) return false;

  const lowerType = String(contentType || "").toLowerCase();
  if (lowerType.includes("text/html") || lowerType.includes("application/xhtml+xml")) return true;
  if (isLikelyHtml(data)) return true;

  if ((ext === ".png" || ext === ".jpg" || ext === ".jpeg" || ext === ".gif") && !hasExpectedBinarySignature(ext, data)) {
    return true;
  }

  return false;
}

async function readFileHead(filePath, size = 512) {
  const handle = await fsp.open(filePath, "r");
  try {
    const buffer = Buffer.alloc(size);
    const { bytesRead } = await handle.read(buffer, 0, size, 0);
    return buffer.subarray(0, bytesRead);
  } finally {
    await handle.close();
  }
}

function resolveLocalPath(urlPathname) {
  const decoded = decodeURIComponent(urlPathname);
  const withoutLeadingSlash = decoded.replace(/^[/\\]+/, "");
  const safePath = path.normalize(withoutLeadingSlash).replace(/^(\.\.(\/|\\|$))+/, "");
  const absPath = path.join(PROJECT_ROOT, safePath);

  if (!absPath.startsWith(PROJECT_ROOT)) return null;
  return absPath;
}

function mapToRemoteUrls(urlPathname) {
  const clean = urlPathname.replace(/^\/+/, "");
  const slash = clean.indexOf("/");
  if (slash <= 0) return [];

  const hostKey = clean.slice(0, slash);
  const remotePath = clean.slice(slash + 1);

  const hostWithPortMatch = hostKey.match(/^(.*\.[a-z]+)(\d{2,5})$/i);
  if (hostWithPortMatch) {
    const host = hostWithPortMatch[1];
    const port = hostWithPortMatch[2];
    return [`https://${host}:${port}/${remotePath}`, `http://${host}:${port}/${remotePath}`];
  }

  if (hostKey.includes(".")) return [`https://${hostKey}/${remotePath}`, `http://${hostKey}/${remotePath}`];
  return [];
}

async function tryRemoteFetchAndCache(urlPathname, localFilePath) {
  const remoteUrls = mapToRemoteUrls(urlPathname);
  if (remoteUrls.length === 0) return null;
  const ext = path.extname(localFilePath).toLowerCase();

  for (const remoteUrl of remoteUrls) {
    try {
      const response = await fetch(remoteUrl, { redirect: "follow" });
      if (!response.ok) continue;

      const arrayBuffer = await response.arrayBuffer();
      const data = Buffer.from(arrayBuffer);
      const responseType = response.headers.get("content-type") || "";
      if (isInvalidAssetPayload(ext, responseType, data)) {
        continue;
      }

      await fsp.mkdir(path.dirname(localFilePath), { recursive: true });
      await fsp.writeFile(localFilePath, data);

      const contentType =
        responseType || MIME[ext] || "application/octet-stream";
      return { data, contentType, remoteUrl };
    } catch (_) {
      // Try next URL.
    }
  }

  return null;
}

async function ensureFilePath(absPath) {
  try {
    const stat = await fsp.stat(absPath);
    if (stat.isDirectory()) return path.join(absPath, "index.html");
    return absPath;
  } catch (_) {
    return absPath;
  }
}

async function isRegularFile(filePath) {
  try {
    const stat = await fsp.stat(filePath);
    return stat.isFile();
  } catch (_) {
    return false;
  }
}

async function handleStaticRequest(req, res) {
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.status(405).type("text/plain; charset=utf-8").send("Method not allowed");
    return;
  }

  const initialPath = resolveLocalPath(req.path);
  if (!initialPath) {
    res.status(400).type("text/plain; charset=utf-8").send("Bad request");
    return;
  }

  const filePath = await ensureFilePath(initialPath);
  const hasLocalFile = await isRegularFile(filePath);
  const ext = path.extname(filePath).toLowerCase();
  let canServeLocalFile = hasLocalFile;

  if (hasLocalFile && ASSET_EXTENSIONS.has(ext)) {
    try {
      const fileHead = await readFileHead(filePath);
      if (isInvalidAssetPayload(ext, "", fileHead)) {
        canServeLocalFile = false;
        console.warn(`LOCAL ASSET INVALID ${req.path} - trying remote re-fetch`);
      }
    } catch (_) {
      canServeLocalFile = false;
    }
  }

  if (!canServeLocalFile) {
    const remoteHit = await tryRemoteFetchAndCache(req.path, filePath);
    if (remoteHit) {
      console.log(`REMOTE HIT ${remoteHit.remoteUrl} -> ${req.path}`);
      res.status(200).type(remoteHit.contentType);
      if (req.method === "HEAD") {
        res.end();
      } else {
        res.send(remoteHit.data);
      }
      return;
    }

    res.status(404).type("text/plain; charset=utf-8").send(`Not found: ${req.path}`);
    return;
  }

  const contentType = MIME[ext] || "application/octet-stream";
  res.status(200).type(contentType);

  if (req.method === "HEAD") {
    res.end();
    return;
  }

  fs.createReadStream(filePath).pipe(res);
}

module.exports = {
  handleStaticRequest,
};
