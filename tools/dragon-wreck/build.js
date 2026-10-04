// Bundles the Dragon wreck comparison sheet: the game's own stylesheets and scripts inline (as tools/build-single.js does), the
// menu hidden, the sheet (sheet.html, sheet.js) on top. It sets DRAGON_WRECK (vehicles.js) to show each way the head can end up.
// Run: node tools/dragon-wreck/build.js              -> tools/dragon-wreck/Dragon Wreck.html (a whole page, opens offline)
//      node tools/dragon-wreck/build.js --fragment F  -> the same without its <html>/<head>/<body> shell, for publishing
'use strict';
const fs=require('fs'), path=require('path');
const ROOT=path.join(__dirname,'..','..'), HERE=__dirname, fi=process.argv.indexOf('--fragment'), frag=fi>=0;
const OUT=frag?process.argv[fi+1]:path.join(HERE,'Dragon Wreck.html');
const read=f=>fs.readFileSync(path.join(ROOT,f),'utf8'), here=f=>fs.readFileSync(path.join(HERE,f),'utf8');
const safe=(s,tag)=>{ if(new RegExp('</'+tag,'i').test(s)) throw new Error('</'+tag+' inside an inlined file'); return s; };
let html=read('Crater Derby.html').replace(/<title>[^<]*<\/title>/,'<title>Dragon Wreck Options</title>');
html=html.replace(/<link rel="stylesheet" href="(css\/[^"]+)">/g,(m,f)=>`<style>/* ${f} */\n${safe(read(f),'style')}</style>`);
html=html.replace(/<script src="(js\/[^"]+)"><\/script>/g,(m,f)=>`<script>/* ${f} */\n${safe(read(f),'script')}</script>`);
html=html.replace('<div id="app">',here('sheet.html')+'\n<div id="app" hidden>');
html=html.replace(/<\/body>/,`<script>/* tools/dragon-wreck/sheet.js */\n${safe(here('sheet.js'),'script')}</script>\n</body>`);
if(frag){ const head=html.match(/<head>([\s\S]*?)<\/head>/)[1].replace(/<meta charset[^>]*>\s*/,'').replace(/<meta name="viewport"[^>]*>\s*/,'');
  const title=head.match(/<title>[^<]*<\/title>/)[0]; html=title+'\n'+head.replace(title,'')+'\n'+html.match(/<body>([\s\S]*?)<\/body>/)[1]; }
fs.writeFileSync(OUT,html); console.log('Wrote '+path.relative(ROOT,OUT)+' ('+Math.round(html.length/1024)+' KB)');
