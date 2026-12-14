const fs = require('node:fs')
const code = require('esbuild').buildSync({
  entryPoints: ['foal.js'], bundle:true, minify:true, write:false,
  nodePaths: (process.env.NODE_PATH || '').split(':').filter(Boolean)
}).outputFiles[0].text
const background = fs.readFileSync('../art/exec-5e5bfd1b-0366-4eda-a161-ee6bec334302.webp','base64')
fs.writeFileSync('Haflinger.html',fs.readFileSync('index.html','utf8')
  .replace('BACKGROUND','data:image/webp;base64,'+background)
  .replace('ORIGINAL','data:image/webp;base64,'+fs.readFileSync('../art/ages/2.webp','base64'))
  .replace('/*BUNDLE*/',()=>code) + '<!-- Three.js\n'+fs.readFileSync('THREE-LICENSE.txt','utf8')+'-->')
