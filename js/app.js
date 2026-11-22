// The Android app (android/), which shows the game in a WebView served by its own relay (Relay.java) and gives every page the
// CraterApp bridge (inApp, core.js). Its Back button asks appBack() first: Back is Esc (a box closes, the match pauses or carries
// on) and true, or false on the menu with nothing to close, and the app then goes back from another device's game to its own, or
// to the home screen. While the page is linked to another device the app shows a notification (a foreground service), which keeps
// it running, and the match its host, while the player is in another app.
'use strict';

function appBack(){
  const at=document.activeElement&&document.activeElement!==document.body?document.activeElement:document;
  const e=new KeyboardEvent('keydown',{key:'Escape',code:'Escape',bubbles:true,cancelable:true});
  at.dispatchEvent(e);
  return e.defaultPrevented||!onMenu(); // (in a match or its ending, Back stays in the game)
}
let appLinked='';
function appLink(){
  const on=!!net.via&&(net.state==='open'||net.state==='lost'||net.state==='connecting'), host=on&&net.role==='host', k=on+' '+host;
  if(k===appLinked) return; appLinked=k;
  try{ CraterApp.linked(on,host); } catch(e){}
}
if(inApp) for(const t of ['state','seat','peer']) netOn(t,appLink);
