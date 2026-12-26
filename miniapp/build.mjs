import { gzipSync } from "node:zlib";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const root = dirname(fileURLToPath(import.meta.url));
const offline = process.argv.includes("--offline");
const dist = join(root, "dist");
await mkdir(dist, { recursive: true });
const result = await build({
  absWorkingDir: root,
  entryPoints: ["src/entry.tsx"],
  ...(offline ? { outfile: "dist/app.js" } : { format: "esm", splitting:true, outdir: "dist", entryNames: "app-[hash]", metafile: true }),
  assetNames: "art/[name]-[hash]",
  publicPath: offline ? "" : "/assets",
  bundle: true,
  jsx: "automatic",
  minify: true,
  legalComments: "inline",
  loader: { ".jpg": offline ? "dataurl" : "file", ".webp": offline ? "dataurl" : "file", ".ttf": offline ? "dataurl" : "file" },
  define: { __BREZEL_PREVIEW__: String(offline), "process.env.NODE_ENV": '"production"' },
  write: !offline,
  logLevel: "warning",
});
const head = '<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>Brezel Worlds</title>';
if (offline) {
  const script = result.outputFiles.find(file => file.path.endsWith(".js")).text;
  const styles = result.outputFiles.find(file => file.path.endsWith(".css")).text;
  const preview = head + '<style>' + styles + '</style></head><body><div id="root"></div><script>' + script.replaceAll("</script", "<\\/script") + "</script></body></html>";
  await writeFile(join(dist, "brezel-preview.html"), preview);
  await writeFile(join(dist, "brezel-growth-preview.html"), preview.replace('<html lang="ru">', '<html lang="ru" data-review="ages">'));
  await writeFile(join(dist, "brezel-rewards-preview.html"), preview.replace('<html lang="ru">', '<html lang="ru" data-review="new-rewards">'));
} else {
  const outputs = Object.keys(result.metafile.outputs);
  for (const file of outputs.filter(name => /\.(js|css)$/.test(name))) {
    const path = join(root, file);
    await writeFile(path + ".gz", gzipSync(await readFile(path), {level:9}));
  }
  const script = basename(outputs.find(file => result.metafile.outputs[file].entryPoint==="src/entry.tsx"));
  const styles = basename(outputs.find(file => file.endsWith(".css")));
  await writeFile(join(dist, "index.html"), head + `<link rel="stylesheet" href="/assets/${styles}"></head><body><div id="root"><p role="status" style="text-align:center;margin-top:35vh;font:18px system-ui">Открываем Brezel…</p></div><script type="module" src="/assets/${script}" defer></script></body></html>`);
}
