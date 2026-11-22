// The game, full screen in landscape with the screen kept on, in a WebView: its own page from the relay (App.home()), or another
// host's (Join a host, wifi.js), which Back leaves for its own again. The page gets the CraterApp bridge (app.js): linked() starts
// and stops LinkService. Back asks the page first (appBack). The camera goes to the app's own page only (the codes); the page is
// hidden when the app is (the game pauses, both devices with it), and a crashed page is made again.
package com.craterderby.app;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.DisplayCutout;
import android.view.View;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;
import android.window.OnBackInvokedDispatcher;

import java.util.Arrays;

public final class MainActivity extends Activity {
  static final int SKY=0xff27214a, ASK_CAMERA=1, ASK_NOTIFY=2;
  FrameLayout root; WebView web;
  PermissionRequest camAsk; // the page's camera request, while Android asks the player
  boolean askedNotify;

  @Override protected void onCreate(Bundle saved){
    super.onCreate(saved);
    Window w=getWindow();
    w.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    if(Build.VERSION.SDK_INT>=28) w.getAttributes().layoutInDisplayCutoutMode=WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
    root=new FrameLayout(this); root.setBackgroundColor(SKY);
    // the page kept clear of a notch or a camera hole
    root.setOnApplyWindowInsetsListener((v,ins)->{
      DisplayCutout c=Build.VERSION.SDK_INT>=28?ins.getDisplayCutout():null;
      if(c!=null) v.setPadding(c.getSafeInsetLeft(),c.getSafeInsetTop(),c.getSafeInsetRight(),c.getSafeInsetBottom()); else v.setPadding(0,0,0,0);
      return ins;
    });
    setContentView(root);
    if((getApplicationInfo().flags&ApplicationInfo.FLAG_DEBUGGABLE)!=0) WebView.setWebContentsDebuggingEnabled(true); // (chrome://inspect, debug builds only)
    makeWeb();
    if(Build.VERSION.SDK_INT>=33) getOnBackInvokedDispatcher().registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT,this::back);
    immersive();
  }

  void makeWeb(){
    web=new WebView(this);
    web.setBackgroundColor(SKY);
    WebSettings s=web.getSettings();
    s.setJavaScriptEnabled(true); s.setDomStorageEnabled(true); s.setMediaPlaybackRequiresUserGesture(false);
    s.setTextZoom(100); s.setSupportZoom(false); s.setBuiltInZoomControls(false); s.setDisplayZoomControls(false);
    s.setAllowFileAccess(App.port<0); // (only for the page from the assets)
    web.setOverScrollMode(View.OVER_SCROLL_NEVER);
    web.setLongClickable(false); web.setOnLongClickListener(v->true); web.setHapticFeedbackEnabled(false); // (a long press is aiming, not selecting text)
    web.addJavascriptInterface(new Bridge(),"CraterApp");
    web.setWebViewClient(new WebViewClient(){
      @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r){ String sc=r.getUrl().getScheme(); return !"http".equals(sc)&&!"https".equals(sc); }
      @Override public void onPageStarted(WebView v, String url, android.graphics.Bitmap icon){ link(false,false); } // (a new page says when it links)
      // another host's game that won't open: back to this phone's own
      @Override public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e){
        if(!r.isForMainFrame()||isHome(r.getUrl())) return;
        Toast.makeText(MainActivity.this,"Couldn’t open the host’s game ("+e.getDescription()+"). Are both devices on the same wifi?",Toast.LENGTH_LONG).show();
        v.loadUrl(App.home());
      }
      @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d){
        root.removeView(web); web.destroy(); makeWeb(); return true; }
    });
    web.setWebChromeClient(new WebChromeClient(){
      @Override public void onPermissionRequest(PermissionRequest r){ runOnUiThread(()->camera(r)); }
      @Override public void onPermissionRequestCanceled(PermissionRequest r){ if(camAsk==r) camAsk=null; }
    });
    root.addView(web,new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT,FrameLayout.LayoutParams.MATCH_PARENT));
    web.loadUrl(App.home());
  }
  static boolean isHome(Uri u){ return u!=null&&(App.port<0?"file".equals(u.getScheme()):"127.0.0.1".equals(u.getHost())&&u.getPort()==App.port); }

  /* ---------- the bridge ---------- */
  final class Bridge {
    @JavascriptInterface public void linked(boolean on, boolean host){ runOnUiThread(()->link(on,host)); }
  }
  void link(boolean on, boolean host){
    Intent i=new Intent(this,LinkService.class).putExtra("host",host);
    if(!on){ stopService(i); return; }
    if(Build.VERSION.SDK_INT>=33&&!askedNotify&&checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED){
      askedNotify=true; requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS},ASK_NOTIFY); }
    try{ startForegroundService(i); } catch(RuntimeException e){} // (refused while the app is in the background: it links again on its return)
  }

  /* ---------- the camera ---------- */
  void camera(PermissionRequest r){
    if(!Arrays.asList(r.getResources()).contains(PermissionRequest.RESOURCE_VIDEO_CAPTURE)||!isHome(r.getOrigin())){ r.deny(); return; }
    if(checkSelfPermission(Manifest.permission.CAMERA)==PackageManager.PERMISSION_GRANTED){ r.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE}); return; }
    if(camAsk!=null) camAsk.deny();
    camAsk=r; requestPermissions(new String[]{Manifest.permission.CAMERA},ASK_CAMERA);
  }
  @Override public void onRequestPermissionsResult(int code, String[] perms, int[] res){
    if(code!=ASK_CAMERA||camAsk==null) return;
    if(res.length>0&&res[0]==PackageManager.PERMISSION_GRANTED) camAsk.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE}); else camAsk.deny();
    camAsk=null;
  }

  /* ---------- Back ---------- */
  // the page's first (a box closed, the match paused); else from another host's game to this phone's own, else to the home screen
  // (the app goes on behind, still hosting if it is)
  void back(){
    web.evaluateJavascript("typeof appBack==='function'&&appBack()",r->{
      if("true".equals(r)) return;
      if(!isHome(Uri.parse(String.valueOf(web.getUrl())))){ web.loadUrl(App.home()); return; }
      moveTaskToBack(true);
    });
  }
  @SuppressWarnings("deprecation")
  @Override public void onBackPressed(){ back(); } // (before Android 13)

  /* ---------- the screen ---------- */
  void immersive(){
    Window w=getWindow();
    if(Build.VERSION.SDK_INT>=30){
      w.setDecorFitsSystemWindows(false);
      WindowInsetsController c=w.getInsetsController();
      if(c!=null){ c.hide(WindowInsets.Type.systemBars()); c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE); }
    } else hideBars(w);
  }
  @SuppressWarnings("deprecation")
  static void hideBars(Window w){
    w.getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY|View.SYSTEM_UI_FLAG_FULLSCREEN|View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
      |View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN|View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION|View.SYSTEM_UI_FLAG_LAYOUT_STABLE);
  }
  @Override public void onWindowFocusChanged(boolean focus){ super.onWindowFocusChanged(focus); if(focus) immersive(); }
  // the page hidden while the app is: the game pauses (and the other device with it), as it does for a hidden tab
  @Override protected void onStart(){ super.onStart(); if(web!=null) web.onResume(); }
  @Override protected void onStop(){ if(web!=null) web.onPause(); super.onStop(); }
  @Override protected void onDestroy(){ link(false,false); if(web!=null) web.destroy(); super.onDestroy(); }
}
