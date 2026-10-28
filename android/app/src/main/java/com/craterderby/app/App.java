// The app's process: the relay starts with it and serves the game (tools/build-apk.js stages it into the assets' game/ folder) to
// this phone's WebView and to the other devices on the wifi, for as long as the process lives.
package com.craterderby.app;

import android.app.Application;
import android.content.res.AssetManager;
import android.util.Log;

import java.io.IOException;

public final class App extends Application {
  // The relay's port. The page's saved settings belong to its address, port and all, so this one is kept to (the next ones only if
  // something else holds it)
  static final int PORT=8080;
  static final long SEAT_HOLD_MS=30000, LOCK_HOLD_MS=10*60000; // as tools/serve.js's
  static Relay relay;
  static int port=-1; // -1: the relay couldn't start, and the page opens from the assets, without wifi play

  @Override public void onCreate(){
    super.onCreate();
    final AssetManager assets=getAssets();
    relay=new Relay(p->assets.open("game/"+p),SEAT_HOLD_MS,LOCK_HOLD_MS,s->Log.i("CraterRelay",s));
    try{ port=relay.start(PORT); Log.i("CraterRelay","Serving on port "+port); }
    catch(IOException e){ Log.e("CraterRelay","Could not start: "+e); }
  }

  // the game's own page: from the relay, else straight from the assets
  static String home(){ return port>0?"http://127.0.0.1:"+port+"/":"file:///android_asset/game/Crater%20Derby.html"; }
}
