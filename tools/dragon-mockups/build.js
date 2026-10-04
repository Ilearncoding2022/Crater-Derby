// Bundles the Dragon comparison sheet: the game's own stylesheets and scripts inline (as tools/build-single.js does), the menu
// hidden, then the three alternatives (dragon-alts.js) and the sheet (sheet.js) on top.
// Run: node tools/dragon-mockups/build.js            -> tools/dragon-mockups/Dragon Mockups.html (a whole page, opens offline)
//      node tools/dragon-mockups/build.js --fragment  -> the same without its <html>/<head>/<body> shell, for publishing
'use strict';
const fs=require('fs'), path=require('path');
const ROOT=path.join(__dirname,'..','..'), HERE=__dirname, frag=process.argv.includes('--fragment');
const OUT=frag?process.argv[process.argv.indexOf('--fragment')+1]||path.join(HERE,'fragment.html'):path.join(HERE,'Dragon Mockups.html');
const read=f=>fs.readFileSync(path.join(ROOT,f),'utf8');
const safe=(s,tag)=>{ if(new RegExp('</'+tag,'i').test(s)) throw new Error('</'+tag+' inside an inlined file'); return s; };

let html=read('Crater Derby.html');
html=html.replace(/<title>[^<]*<\/title>/,'<title>Dragon Redesign Mockups</title>');
html=html.replace(/<link rel="stylesheet" href="(css\/[^"]+)">/g,(m,f)=>`<style>/* ${f} */\n${safe(read(f),'style')}</style>`);
html=html.replace(/<script src="(js\/[^"]+)"><\/script>/g,(m,f)=>`<script>/* ${f} */\n${safe(read(f),'script')}</script>`);
const sheet=fs.readFileSync(path.join(HERE,'sheet.html'),'utf8');
const js=f=>`<script>/* tools/dragon-mockups/${f} */\n${safe(fs.readFileSync(path.join(HERE,f),'utf8'),'script')}</script>`;
html=html.replace('<div id="app">',sheet+'\n<div id="app" hidden>');
html=html.replace(/<\/body>/,js('dragon-alts.js')+'\n'+js('sheet.js')+'\n</body>');
if(frag){ // the publisher adds its own shell: keep the head's content and the body's
  const head=html.match(/<head>([\s\S]*?)<\/head>/)[1].replace(/<meta charset[^>]*>\s*/,'').replace(/<meta name="viewport"[^>]*>\s*/,'');
  const title=head.match(/<title>[^<]*<\/title>/)[0], body=html.match(/<body>([\s\S]*?)<\/body>/)[1];
  html=title+'\n'+head.replace(title,'')+'\n'+body;
}
fs.writeFileSync(OUT,html);
console.log('Wrote '+path.relative(ROOT,OUT)+' ('+Math.round(html.length/1024)+' KB)');
