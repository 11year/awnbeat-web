// Local Vercel rewrite preview. Serve only public assets and known handlers.
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname, "..");
const routes = require("../vercel.json").rewrites;
const mime = {
  html: "text/html; charset=utf-8",
  css: "text/css",
  js: "text/javascript",
  svg: "image/svg+xml",
  png: "image/png",
  jpg: "image/jpeg",
  webp: "image/webp",
  ttf: "font/ttf",
  woff2: "font/woff2",
  otf: "font/otf",
};
http
  .createServer(async (req, res) => {
    try {
      const url = new URL(req.url, "http://localhost");
      const file = url.pathname;
      res.status = (n) => {
        res.statusCode = n;
        return res;
      };
      res.send = (text) => res.end(text);
      res.json = (obj) => res.end(JSON.stringify(obj));
      if (file.startsWith("/sample/")) return await require("./samples")(file.slice(8), res);
      if (file === "/ingest/static/array.js") return res.status(204).end();
      let dest = file;
      for (const route of routes) {
        if (!route.destination.startsWith("/") ||
          route.has?.some(({ type, value }) => type !== "host" || value !== req.headers.host)) continue;
        const match = new RegExp("^" + route.source.replace(/:(\w+)/g, "(?<$1>[\\w-]+)") + "$").exec(file);
        if (match) {
          dest = route.destination.replace(/:(\w+)/g, (_, key) => match.groups[key]);
          break;
        }
      }
      if (/^\/api\/(session|event|dashboard|open-app|sitemap)(\?|$)/.test(dest)) {
        const endpoint = new URL(dest, url);
        req.query = { ...Object.fromEntries(url.searchParams), ...Object.fromEntries(endpoint.searchParams) };
        return await require(".." + endpoint.pathname)(req, res);
      }
      const src = dest.endsWith("/") ? dest + "index.html" : dest;
      const type = mime[src.split(".").pop()];
      if (
        !type ||
        !/^\/(?:(?:assets|fonts|about|brands|partners|auth|privacy|terms|support|dallas)\/[\w./-]+[\w.-]*|[\w-]+\.[\w]+)$/.test(
          src,
        )
      )
        return res.status(404).end();
      const bytes = await fs.promises.readFile(path.join(root, src));
      res.setHeader("Content-Type", type);
      res.end(bytes);
    } catch (e) {
      res.statusCode = e.code === "ENOENT" ? 404 : 500;
      res.end("Page unavailable");
    }
  })
  .listen(4180, "127.0.0.1", () => console.log("Awnbeat at http://127.0.0.1:4180/"));
