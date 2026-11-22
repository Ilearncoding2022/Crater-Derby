// Builds the Android app (android/: docs/android.md) into dist/Crater Derby.apk. Stages the game for it first, into
// android/app/build/game/game: the page, css/ and js/, with the Fredoka font inlined as in the single-file build (so the app, and the
// devices it hosts, show it without internet, e.g. on the phone's own hotspot). Then Gradle builds it, with Java and the Android SDK
// found where Android's tools put them (JAVA_HOME and ANDROID_HOME first). Signed with the release key android/keystore.properties
// names; without one only a debug build can be made.
// Run: node tools/build-apk.js            the release build, dist/Crater Derby.apk
//      node tools/build-apk.js --debug    a debug build (its page open to chrome://inspect), dist/Crater Derby (debug).apk
'use strict';
const fs=require('fs'), path=require('path'), {spawnSync}=require('child_process');
const {fontFace}=require('./build-single.js');

const ROOT=path.join(__dirname,'..'), AND=path.join(ROOT,'android'), STAGE=path.join(AND,'app','build','game','game'), WIN=process.platform==='win32';
const DEBUG=process.argv.includes('--debug');
const L=process.env.LOCALAPPDATA||'', fail=m=>{ console.error(m); process.exit(1); };

function stage(font){
  fs.rmSync(STAGE,{recursive:true,force:true});
  for(const d of ['css','js']) fs.cpSync(path.join(ROOT,d),path.join(STAGE,d),{recursive:true});
  let html=fs.readFileSync(path.join(ROOT,'Crater Derby.html'),'utf8');
  if(font) html=html.replace(/<link rel="preconnect"[^>]*>\r?\n/,'').replace(/<link href="https:\/\/fonts\.googleapis\.com[^>]*>/,()=>`<style>${font}</style>`);
  fs.writeFileSync(path.join(STAGE,'Crater Derby.html'),html);
}
// the JDK (17 or later) and the SDK
function tools(){
  const java=[process.env.JAVA_HOME, path.join(L,'Android','jdk-21'), 'C:/Program Files/Android/Android Studio/jbr']
    .find(d=>d&&fs.existsSync(path.join(d,'bin',WIN?'java.exe':'java')));
  if(!java) fail('No Java found: install a JDK (17 or later) and set JAVA_HOME to it.');
  const sdk=[process.env.ANDROID_HOME, process.env.ANDROID_SDK_ROOT, path.join(L,'Android','Sdk')].find(d=>d&&fs.existsSync(path.join(d,'platforms')));
  if(!sdk) fail('No Android SDK found: install it (Android Studio, or the command-line tools) and set ANDROID_HOME to it.');
  // Gradle reads the SDK's place from local.properties (not in git: it's this computer's)
  fs.writeFileSync(path.join(AND,'local.properties'),'sdk.dir='+sdk.replace(/\\/g,'/')+'\n');
  return java;
}

(async()=>{
  if(!DEBUG&&!fs.existsSync(path.join(AND,'keystore.properties'))) fail('No release key: android/keystore.properties is missing (docs/android.md says how to make one). A debug build: node tools/build-apk.js --debug');
  let font=null; try{ font=await fontFace(); } catch(e){ console.warn('Font not embedded ('+e.message+'); keeping the Google Fonts link.'); }
  stage(font);
  const java=tools(), task=DEBUG?'assembleDebug':'assembleRelease';
  console.log('Gradle: '+task+' (the first build downloads its parts: a few minutes)');
  const gradlew=path.join(AND,WIN?'gradlew.bat':'gradlew'), args=[task,'--console=plain','--warn'], env={...process.env,JAVA_HOME:java};
  const r=WIN?spawnSync('"'+gradlew+'" '+args.join(' '),{cwd:AND,stdio:'inherit',shell:true,env}) // (a .bat needs a shell, and its path quoting for the spaces)
    :spawnSync(gradlew,args,{cwd:AND,stdio:'inherit',env});
  if(r.status!==0) fail('Gradle failed.');
  const kind=DEBUG?'debug':'release', out=path.join(AND,'app','build','outputs','apk',kind,'app-'+kind+'.apk');
  if(!fs.existsSync(out)) fail('No APK at '+out);
  const dest=path.join(ROOT,'dist',DEBUG?'Crater Derby (debug).apk':'Crater Derby.apk');
  fs.mkdirSync(path.dirname(dest),{recursive:true}); fs.copyFileSync(out,dest);
  console.log('Wrote '+path.relative(ROOT,dest)+' ('+(fs.statSync(dest).size/1048576).toFixed(1)+' MB'+(font?', font embedded':'')+')');
})().catch(e=>fail(e.stack||e.message));
