import {context} from "esbuild";
import {mkdtemp, writeFile, rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {fileURLToPath} from "node:url";

// Serve only generated files. Never expose the project root or the bot's .env.
const dir=await mkdtemp(join(tmpdir(),"brezel-preview-"));
const ctx=await context({
  absWorkingDir:fileURLToPath(new URL(".",import.meta.url)),
  entryPoints:{game:"src/entry.tsx"},
  outdir:dir, bundle:true, format:"esm", splitting:true, jsx:"automatic",
  loader:{".jpg":"file",".webp":"file",".ttf":"file"},
  assetNames:"art/[name]-[hash]",
  define:{__BREZEL_PREVIEW__:"true","process.env.NODE_ENV":'"production"'},
});
try {
  await writeFile(join(dir,"index.html"),`<!doctype html><html lang="ru">
    <meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
    <title>Brezel Worlds · Локальная версия</title><link rel="stylesheet" href="/game.css">
    <div id="root">Открываем Brezel…</div><script type="module" src="/game.js"></script></html>`);
  const {port}=await ctx.serve({host:"127.0.0.1",port:4173,servedir:dir});
  console.log(`Brezel: http://127.0.0.1:${port}/`);
  await new Promise(resolve=>{
    process.once("SIGINT",resolve);
    process.once("SIGTERM",resolve);
  });
} finally {
  await ctx.dispose();
  await rm(dir,{recursive:true,force:true});
}
