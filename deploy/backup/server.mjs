import http from "node:http";
import https from "node:https";
import {pipeline} from "node:stream";

const origin = "bot-nemeckij-blev01.msk1.amvera.tech";
const maxBody = 2_000_000 + 24_576;
const apiHeaders = ["content-type", "x-telegram-init-data", "x-brezel-session",
  "x-brezel-device", "x-brezel-platform", "x-brezel-attempt"];
const responseHeaders = ["content-type", "content-length", "content-encoding",
  "content-range", "accept-ranges", "vary", "last-modified", "etag", "cache-control"];

function fail(res, status) {
  if (res.destroyed || res.writableEnded) return;
  if (res.headersSent) return res.destroy();
  res.writeHead(status, {"Content-Type":"application/json; charset=utf-8", "Cache-Control":"no-store"});
  res.end(JSON.stringify({error: status === 502 ? "Нет связи с Brezel. Попробуй ещё раз." : "Запрос недоступен."}));
}

export function relay(req, res) {
  const path = req.url.split("?", 1)[0];
  const api = /^\/api\/[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*$/.test(path);
  const asset = /^\/assets\/(?:art\/)?[a-zA-Z0-9_.-]+\.(?:js|css|webp|jpg|ttf|png|woff2)$/.test(path);
  if (!api && !asset && !["/", "/healthz", "/launch-worker.js"].includes(path)) return fail(res, 404);
  const post = req.method === "POST";
  if (!(post && api) && !["GET","HEAD"].includes(req.method)) return fail(res, 405);
  const length = Number(req.headers["content-length"] || 0);
  if (length > maxBody || (!post && (length || req.headers["transfer-encoding"]))) return fail(res, 413);

  // Only send launch credentials to the fixed application API, never to redirects.
  const headers = {"accept-encoding": /\bgzip\b/.test(req.headers["accept-encoding"] || "") ? "gzip" : "identity"};
  if (api) {
    for (const name of apiHeaders) if (req.headers[name]) headers[name] = req.headers[name];
  }
  if (post && length) headers["content-length"] = String(length);
  const upstream = https.request({hostname: origin, method: req.method,
    path: api ? req.url : path, headers, signal: AbortSignal.timeout(post ? 90000 : 25000)}, response => {
    if (response.statusCode >= 300 && response.statusCode < 400) {
      response.resume();
      return fail(res, 502);
    }
    const outgoing = {"x-content-type-options":"nosniff", "x-robots-tag":"noindex"};
    for (const name of responseHeaders) {
      if (response.headers[name]) outgoing[name] = response.headers[name];
    }
    if (!asset || response.statusCode !== 200) outgoing["cache-control"] = "private, no-store";
    res.writeHead(response.statusCode, outgoing);
    pipeline(response, res, () => {});
  });
  upstream.on("error", () => fail(res, 502));
  res.on("close", () => { if (!res.writableFinished) upstream.destroy(); });
  req.on("error", () => upstream.destroy());
  if (!post) return upstream.end();
  let bytes = 0;
  req.on("data", chunk => {
    bytes += chunk.length;
    if (bytes > maxBody) {
      fail(res, 413);
      upstream.destroy();
    }
  });
  req.pipe(upstream);
}

http.createServer(relay).listen(Number(process.env.PORT || 8080), "0.0.0.0");
