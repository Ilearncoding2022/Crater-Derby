// Runs the wifi play tests (tools/wifi-test): the relay, two pages linked through it, the shared setup, the match made and played
// the same on two devices, whole linked matches, their menus, dropping out and coming back, and the game on one device as before.
// Each runs headless Chrome (CHROME: its path, if it isn't found) and a relay of its own on a port of its own.
// Run: node tools/test-wifi.mjs                      every test (about a minute)
//      node tools/test-wifi.mjs --quick              shorter matches
//      node tools/test-wifi.mjs match dropouts       only these
import {spawn} from 'node:child_process';
import path from 'node:path'; import {fileURLToPath} from 'node:url';
const DIR=path.join(path.dirname(fileURLToPath(import.meta.url)),'wifi-test');
const ALL=['relay','connect','setup','determinism','match','menus','dropouts','repair','direct','serve','solo','app'];
const args=process.argv.slice(2), quick=args.includes('--quick'), only=args.filter(a=>!a.startsWith('--'));
const bad=only.filter(n=>!ALL.includes(n)); if(bad.length){ console.error('No such test: '+bad.join(', ')+'. They are: '+ALL.join(', ')); process.exit(2); }
const run=only.length?only:ALL, results=[];
for(const name of run){
  const port=8790+ALL.indexOf(name)*2, t0=Date.now();
  console.log(`\n== ${name} ==`);
  const code=await new Promise(res=>{ const p=spawn(process.execPath,[path.join(DIR,name+'.mjs'),String(port)],{stdio:'inherit',env:{...process.env,...(quick?{WIFI_QUICK:'1'}:{})}}); p.on('exit',c=>res(c)); });
  results.push({name,ok:code===0,s:Math.round((Date.now()-t0)/1000)});
}
console.log('\n'+results.map(r=>(r.ok?'passed  ':'FAILED  ')+r.name.padEnd(12)+r.s+' s').join('\n'));
process.exit(results.every(r=>r.ok)?0:1);
