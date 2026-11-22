// Keeps the app running while its page is linked to another device (wifi play through the relay, or the direct link): a foreground
// service with its notification, and the CPU and the wifi kept awake (the wifi at low latency where Android has it), so the relay
// and the match go on while the player is in another app. MainActivity starts it as the page links and stops it as it unlinks.
package com.craterderby.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.net.wifi.WifiManager;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;

public final class LinkService extends Service {
  static final String CHANNEL="link";
  static final int ID=1;
  PowerManager.WakeLock cpu; WifiManager.WifiLock wifi;

  @Override public IBinder onBind(Intent i){ return null; }

  @Override public int onStartCommand(Intent i, int flags, int startId){
    boolean host=i!=null&&i.getBooleanExtra("host",false);
    NotificationManager nm=getSystemService(NotificationManager.class);
    nm.createNotificationChannel(new NotificationChannel(CHANNEL,"Wifi match",NotificationManager.IMPORTANCE_LOW));
    Intent back=new Intent(this,MainActivity.class).setAction(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
    Notification n=new Notification.Builder(this,CHANNEL)
      .setSmallIcon(R.drawable.ic_stat)
      .setContentTitle(host?"Hosting a wifi match":"Linked for a wifi match")
      .setContentText(host?"The other device plays through this phone. Tap to go back to the game.":"Tap to go back to the game.")
      .setContentIntent(PendingIntent.getActivity(this,0,back,PendingIntent.FLAG_IMMUTABLE))
      .setOngoing(true).build();
    if(Build.VERSION.SDK_INT>=29) startForeground(ID,n,ServiceInfo.FOREGROUND_SERVICE_TYPE_CONNECTED_DEVICE); else startForeground(ID,n);
    if(cpu==null){ cpu=((PowerManager)getSystemService(POWER_SERVICE)).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK,"CraterDerby:link"); cpu.setReferenceCounted(false); cpu.acquire(); }
    if(wifi==null){
      WifiManager wm=(WifiManager)getApplicationContext().getSystemService(WIFI_SERVICE);
      wifi=wm.createWifiLock(Build.VERSION.SDK_INT>=29?WifiManager.WIFI_MODE_FULL_LOW_LATENCY:WifiManager.WIFI_MODE_FULL_HIGH_PERF,"CraterDerby:link");
      wifi.setReferenceCounted(false); wifi.acquire();
    }
    return START_NOT_STICKY;
  }

  // the app swiped away: its page is gone, so the link is too
  @Override public void onTaskRemoved(Intent i){ stopSelf(); }

  @Override public void onDestroy(){
    if(cpu!=null&&cpu.isHeld()) cpu.release();
    if(wifi!=null&&wifi.isHeld()) wifi.release();
    stopForeground(STOP_FOREGROUND_REMOVE);
    super.onDestroy();
  }
}
