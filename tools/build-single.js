// Bundles the game into one self-contained HTML file (dist/Crater Derby.html) that plays offline, e.g. copied to a phone:
// the stylesheets and scripts go inline in their original order (one <script> per file, so each keeps its own 'use strict'),
// and the Fredoka font is embedded as a data URI. Without a network connection the font link is kept as it is instead.
// Run: node tools/build-single.js   (tools/build-apk.js uses its font: fontFace)
'use strict';
const fs=require('fs'), path=require('path');
const ROOT=path.join(__dirname,'..'), OUT=path.join(ROOT,'dist','Crater Derby.html');
const FONT_CSS='https://fonts.googleapis.com/css2?family=Fredoka:wght@400;500;600;700&display=swap';
const UA='Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36'; // asks for woff2

const read=f=>fs.readFileSync(path.join(ROOT,f),'utf8');
// inline text must not close its own tag early
const safe=(s,tag)=>{ if(new RegExp('</'+tag,'i').test(s)) throw new Error('</'+tag+' inside an inlined file'); return s; };

// Google serves Fredoka's latin subset as one variable font for every weight: embed that one file for 400-700
async function fontFace(){
  const css=await (await fetch(FONT_CSS,{headers:{'User-Agent':UA}})).text();
  const latin=css.split('/* latin */')[1]; if(!latin) throw new Error('no latin block in the font CSS');
  const url=latin.match(/url\((https:[^)]+\.woff2)\)/)[1], range=latin.match(/unicode-range:([^;]+);/)[1].trim();
  const res=await fetch(url); if(!res.ok) throw new Error('font download failed: '+res.status);
  const b64=Buffer.from(await res.arrayBuffer()).toString('base64');
  return `@font-face{font-family:'Fredoka';font-style:normal;font-weight:400 700;font-display:swap;src:url(data:font/woff2;base64,${b64}) format('woff2');unicode-range:${range}}`;
}

module.exports={fontFace};
if(require.main===module) (async()=>{
  let html=read('Crater Derby.html'), font=null;
  try{ font=await fontFace(); } catch(e){ console.warn('Font not embedded ('+e.message+'); keeping the Google Fonts link.'); }
  if(font) html=html.replace(/<link rel="preconnect"[^>]*>\r?\n/,'').replace(/<link href="https:\/\/fonts\.googleapis\.com[^>]*>/,()=>`<style>${font}</style>`);
  html=html.replace(/<link rel="stylesheet" href="(css\/[^"]+)">/g,(m,f)=>`<style>/* ${f} */\n${safe(read(f),'style')}</style>`);
  html=html.replace(/<script src="(js\/[^"]+)"><\/script>/g,(m,f)=>`<script>/* ${f} */\n${safe(read(f),'script')}</script>`);
  // installed to a phone's home screen, open full screen with a matching status bar
  html=html.replace('<title>','<meta name="theme-color" content="#27214a">\n<meta name="mobile-web-app-capable" content="yes">\n<meta name="apple-mobile-web-app-capable" content="yes">\n<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">\n<title>');
  const left=html.match(/<(link|script)[^>]+(href|src)="(?!https?:|data:)[^"]+"/g);
  if(left) throw new Error('still referencing local files: '+left.join(', '));
  fs.mkdirSync(path.dirname(OUT),{recursive:true}); fs.writeFileSync(OUT,html);
  console.log('Wrote '+path.relative(ROOT,OUT)+' ('+(Buffer.byteLength(html)/1024).toFixed(0)+' KB'+(font?', font embedded':'')+')');
})().catch(e=>{ console.error(e.message); process.exit(1); });
