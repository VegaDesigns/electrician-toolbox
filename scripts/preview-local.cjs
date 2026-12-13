/* global __dirname */
// Two private, loopback-only previews with separate browser storage. No EAS or account needed.
const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const root = path.resolve(__dirname, "..");
const cli = path.join(root, "node_modules", "expo", "bin", "cli");
const mime = {
  ".js": "text/javascript", ".html": "text/html; charset=utf-8", ".css": "text/css",
  ".woff": "font/woff", ".woff2": "font/woff2", ".ttf": "font/ttf", ".png": "image/png",
  ".svg": "image/svg+xml", ".json": "application/json", ".ico": "image/x-icon",
};
const port = Number(process.env.WIRIQ_PREVIEW_PORT || 8875);
if (!Number.isInteger(port) || port < 1024 || port > 65534) throw Error("Invalid preview port");
const profiles = [
  { name: "fieldtest", flag: "1", port },
  { name: "production", flag: "0", port: port + 1 },
];

function build(profile) {
  const dir = path.join(root, "dist", "local-" + profile.name);
  const child = spawnSync(process.execPath, [cli, "export", "--platform", "web", "--max-workers", "4", "--output-dir", dir], {
    cwd: root, stdio: "inherit",
    env: { ...process.env, EXPO_NO_TELEMETRY: "1", EXPO_OFFLINE: "1", EXPO_PUBLIC_WIRIQ_FIELD_TEST: profile.flag },
  });
  if (child.error) throw child.error;
  if (child.status !== 0) throw Error("Web export failed for " + profile.name);
  return { ...profile, dir: fs.realpathSync(dir) };
}

function serve({ name, dir, port }) {
  const host = "127.0.0.1:" + port;
  const server = http.createServer((req, res) => {
    const miss = () => { res.writeHead(404); res.end(); };
    if (req.headers.host !== host || !["GET", "HEAD"].includes(req.method)) return miss();
    try {
      const route = decodeURIComponent(new URL(req.url, "http://" + host).pathname);
      const file = path.resolve(dir, "." + route);
      if (file !== dir && !file.startsWith(dir + path.sep)) return miss();
      const match = [file, file + ".html", path.join(file, "index.html")]
        .find(item => item.startsWith(dir + path.sep) && fs.statSync(item, { throwIfNoEntry: false })?.isFile());
      if (!match) return miss();
      const real = fs.realpathSync(match);
      const type = mime[path.extname(real)];
      if (!real.startsWith(dir + path.sep) || !type) return miss();
      res.writeHead(200, { "Content-Type": type, "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" });
      if (req.method === "HEAD") return res.end();
      fs.createReadStream(real).on("error", () => res.destroy()).pipe(res);
    } catch { miss(); }
  });
  server.listen(port, "127.0.0.1", () => console.log(name + "  http://" + host + "/"));
}

profiles.map(build).forEach(serve);
