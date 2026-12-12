import { createServer } from "node:http";
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { resolve, sep, extname } from "node:path";
import { spawn } from "node:child_process";

const root = fileURLToPath(new URL("../out/", import.meta.url));
const args = process.argv.slice(2);
const option = (name, fallback) => {
  const index = args.indexOf(name);
  return index < 0 ? fallback : args[index + 1];
};
const port = Number(option("--port", process.env.PORT ?? "3000"));
const hostname = option("--hostname", "127.0.0.1");
const mime = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json",
  ".txt": "text/plain; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
};

try {
  await stat(resolve(root, "index.html"));
} catch {
  console.error("Le site n'est pas encore construit. Lancez npm run build, puis npm start.");
  process.exit(1);
}

const server = createServer(async (req, res) => {
  try {
    const pathname = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
    let path = resolve(root, `.${pathname}`);
    if (path !== resolve(root) && !path.startsWith(resolve(root) + sep)) {
      res.writeHead(403).end();
      return;
    }
    if (!["GET", "HEAD"].includes(req.method)) {
      res.writeHead(405, { Allow: "GET, HEAD" }).end();
      return;
    }
    if ((await stat(path)).isDirectory()) path = resolve(path, "index.html");
    const file = await stat(path);
    if (!file.isFile()) throw new Error("Not a file");
    res.writeHead(200, {
      "Content-Type": mime[extname(path)] ?? "application/octet-stream",
      "Content-Length": file.size,
      "X-Content-Type-Options": "nosniff",
    });
    if (req.method === "HEAD") res.end();
    else createReadStream(path).on("error", () => res.destroy()).pipe(res);
  } catch {
    res.writeHead(404).end("Fichier introuvable");
  }
});

server.on("error", (error) => {
  if (error.code === "EADDRINUSE" && !args.includes("--port") && !process.env.PORT) {
    server.listen(0, hostname);
    return;
  }
  console.error(`Impossible de lancer le site : ${error.message}`);
  process.exit(1);
});

server.on("listening", () => {
  const url = `http://${hostname}:${server.address().port}`;
  console.log(`SOUNDPRINT : ${url}\nGardez cette fenetre ouverte pendant l'utilisation.`);
  if (args.includes("--open")) {
    const command = process.platform === "win32" ? "explorer.exe" : process.platform === "darwin" ? "open" : "xdg-open";
    spawn(command, [url], { stdio: "ignore" }).on("error", () => {
      console.log(`Ouvrez ${url} dans votre navigateur.`);
    }).unref();
  }
});

server.listen(port, hostname);
