// Wifi play from the phone: the same relay as tools/serve.js, in plain Java so the app can run it (read serve.js's header first: the
// pages, the messages, the seats and their holds are all as there, and the two must be changed together). Nothing but the JDK is
// used, so it runs on a computer too, which is how the wifi tests check it (RELAY=java node tools/test-wifi.mjs):
//   java android/app/src/main/java/com/craterderby/app/Relay.java [port]      in the game's folder, which it serves
// Threads: one per connection (its requests, then a page's frames in), one more per page writing its frames out (so a slow device
// never holds up the others), and the seats behind the Relay's lock.
package com.craterderby.app;

import java.io.ByteArrayOutputStream;
import java.io.EOFException;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.NetworkInterface;
import java.net.ServerSocket;
import java.net.Socket;
import java.net.URI;
import java.nio.ByteBuffer;
import java.nio.charset.CharacterCodingException;
import java.nio.charset.CodingErrorAction;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Base64;
import java.util.Collections;
import java.util.Date;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;
import java.util.function.Consumer;
import java.util.regex.Pattern;

public final class Relay {
  public static final int NET_V=1; // the protocol version: a page from another version of the game is turned away
  static final int BEAT_MS=5000, MSG_MAX=16<<20, HEAD_MAX=16<<10, IDLE_MS=30000, PORTS=10; // heartbeat; biggest message; biggest request head; an idle request connection; ports tried
  static final String PAGE="Crater Derby.html";
  static final List<String> DIRS=Arrays.asList("css","js"), ROLES=Arrays.asList("host","guest","guest2");
  static final Map<String,String> MIME=new HashMap<>();
  static {
    MIME.put("html","text/html; charset=utf-8"); MIME.put("js","text/javascript; charset=utf-8"); MIME.put("css","text/css; charset=utf-8");
    MIME.put("json","application/json"); MIME.put("png","image/png"); MIME.put("svg","image/svg+xml"); MIME.put("woff2","font/woff2");
  }

  /** where the game's files come from (a folder on a computer, the app's assets on a phone); path: "Crater Derby.html", "js/net.js" */
  public interface Source { InputStream open(String path) throws IOException; }

  final Source files; final long seatHoldMs, lockHoldMs; final Consumer<String> log;
  ServerSocket server; volatile int port; volatile boolean running;
  final ExecutorService pool=Executors.newCachedThreadPool(r->{ Thread t=new Thread(r,"relay"); t.setDaemon(true); return t; });
  final ScheduledExecutorService beat=Executors.newSingleThreadScheduledExecutor(r->{ Thread t=new Thread(r,"relay-beat"); t.setDaemon(true); return t; });

  public Relay(Source files, long seatHoldMs, long lockHoldMs, Consumer<String> log){
    this.files=files; this.seatHoldMs=seatHoldMs; this.lockHoldMs=lockHoldMs; this.log=log;
  }

  /* ---------- start and stop ---------- */
  // listens on port, or the next free one of PORTS; returns the one it got
  public synchronized int start(int port0) throws IOException {
    IOException last=null;
    for(int p=port0;p<port0+PORTS;p++){
      try{ ServerSocket s=new ServerSocket(); s.bind(new InetSocketAddress("0.0.0.0",p),50); server=s; port=p; break; }
      catch(IOException e){ last=e; }
    }
    if(server==null) throw last;
    running=true;
    final ServerSocket s=server;
    Thread t=new Thread(()->{ while(running){ try{ Socket c=s.accept(); pool.execute(()->conn(c)); } catch(IOException e){ if(!running) break; } } },"relay-accept");
    t.start();
    // every BEAT_MS a ping to each page: one that hasn't answered since the last is gone (a phone asleep or off the wifi)
    beat.scheduleAtFixedRate(()->{ synchronized(this){ for(Page p:new ArrayList<>(pages)){ if(!p.ws.alive){ p.ws.end(); continue; } p.ws.alive=false; p.ws.ping(); } } },
      BEAT_MS,BEAT_MS,TimeUnit.MILLISECONDS);
    return port;
  }
  public void stop(){
    running=false;
    try{ if(server!=null) server.close(); } catch(IOException e){}
    synchronized(this){ for(Page p:new ArrayList<>(pages)) p.ws.end(); }
    beat.shutdownNow(); pool.shutdownNow();
  }
  public int port(){ return port; }

  /* ---------- addresses ---------- */
  // this device's IPv4 addresses on its networks, the likeliest wifi one first: adapters named like wifi (a phone's own hotspot too),
  // then home ranges (192.168, 10, 172.16-31), and virtual adapters last. Link-local ones can't be reached, nor a phone's mobile data.
  static final Pattern VIRT=Pattern.compile("vethernet|virtualbox|vmware|wsl|docker|hyper-v|loopback|bluetooth|tailscale|zerotier|vpn|tun|tap",Pattern.CASE_INSENSITIVE),
    CELL=Pattern.compile("^(rmnet|ccmni|clat|pdp|v4-|dummy)",Pattern.CASE_INSENSITIVE),
    WIFI=Pattern.compile("wi-?fi|wlan|wireless|^en0$|^ap\\d|swlan|softap",Pattern.CASE_INSENSITIVE),
    HOME=Pattern.compile("^(192\\.168\\.|10\\.|172\\.(1[6-9]|2\\d|3[01])\\.)");
  public static List<String> lanAddrs(){
    final Map<String,Integer> rank=new HashMap<>(); List<String> out=new ArrayList<>();
    try{
      for(NetworkInterface ni:Collections.list(NetworkInterface.getNetworkInterfaces())){
        if(!ni.isUp()||ni.isLoopback()||CELL.matcher(ni.getName()).find()) continue;
        String name=ni.getName()+" "+(ni.getDisplayName()==null?"":ni.getDisplayName());
        for(InetAddress a:Collections.list(ni.getInetAddresses())){
          if(!(a instanceof Inet4Address)||a.isLoopbackAddress()||a.isLinkLocalAddress()) continue;
          String ip=a.getHostAddress(); if(rank.containsKey(ip)) continue;
          rank.put(ip,(VIRT.matcher(name).find()?20:0)+(WIFI.matcher(name).find()?0:5)+(HOME.matcher(ip).find()?0:2)); out.add(ip);
        }
      }
    } catch(IOException e){}
    Collections.sort(out,(a,b)->rank.get(a)-rank.get(b));
    return out;
  }
  public List<String> urls(){ List<String> u=new ArrayList<>(); for(String ip:lanAddrs()) u.add("http://"+ip+":"+port+"/"); return u; }

  /* ---------- pages ---------- */
  static final class Req { String method, target, version; final Map<String,String> head=new HashMap<>(); }
  // one connection: requests for files until it asks to be a page's WebSocket
  void conn(Socket s){
    try{
      s.setTcpNoDelay(true); s.setSoTimeout(IDLE_MS);
      InputStream in=new java.io.BufferedInputStream(s.getInputStream()); OutputStream out=s.getOutputStream();
      for(;;){
        Req q=readHead(in); if(q==null) break;
        String up=q.head.get("upgrade"), con=q.head.get("connection");
        if(up!=null&&con!=null&&con.toLowerCase(Locale.ROOT).contains("upgrade")){ upgrade(s,in,out,q); return; } // (the socket is the page's now)
        if(!respond(out,q)) break;
      }
    } catch(IOException e){}
    try{ s.close(); } catch(IOException e){}
  }
  // a request's line and headers (names lower case), or null at the end of the connection
  static Req readHead(InputStream in) throws IOException {
    Req q=new Req(); int n=0;
    for(int i=0;;i++){
      ByteArrayOutputStream b=new ByteArrayOutputStream(); int c;
      while((c=in.read())!='\n'){ if(c<0){ if(i==0&&b.size()==0) return null; throw new EOFException(); } if(++n>HEAD_MAX) throw new IOException("head too big"); b.write(c); }
      String line=new String(b.toByteArray(),StandardCharsets.ISO_8859_1); if(line.endsWith("\r")) line=line.substring(0,line.length()-1);
      if(i==0){ if(line.isEmpty()){ i=-1; continue; } String[] p=line.split(" "); if(p.length!=3) throw new IOException("bad request");
        q.method=p[0]; q.target=p[1]; q.version=p[2]; continue; }
      if(line.isEmpty()) return q;
      int k=line.indexOf(':'); if(k>0) q.head.put(line.substring(0,k).trim().toLowerCase(Locale.ROOT),line.substring(k+1).trim());
    }
  }
  // answers a request; false when the connection should close after it
  boolean respond(OutputStream out, Req q) throws IOException {
    boolean head="HEAD".equals(q.method), keep="HTTP/1.1".equals(q.version)&&!"close".equalsIgnoreCase(q.head.get("connection"));
    if(!"GET".equals(q.method)&&!head) return send(out,405,"text/plain","Method not allowed".getBytes(StandardCharsets.UTF_8),false,false); // (any body unread: the connection closes)
    String path=q.target; int cut=path.indexOf('?'); if(cut>=0) path=path.substring(0,cut);
    if(path.equals("/net/info")){
      StringBuilder j=new StringBuilder("{\"app\":\"crater-derby\",\"v\":"+NET_V+",\"urls\":[");
      List<String> u=urls(); for(int i=0;i<u.size();i++) j.append(i>0?",":"").append('"').append(u.get(i)).append('"');
      return send(out,200,MIME.get("json"),j.append("]}").toString().getBytes(StandardCharsets.UTF_8),head,keep);
    }
    String f=fileFor(q.target); byte[] body=null;
    if(f!=null){ try(InputStream in=files.open(f)){ body=readAll(in); } catch(IOException e){} }
    if(body==null) return send(out,404,"text/plain","Not found".getBytes(StandardCharsets.UTF_8),head,keep);
    String ext=f.substring(f.lastIndexOf('.')+1).toLowerCase(Locale.ROOT), type=MIME.get(ext);
    return send(out,200,type!=null?type:"application/octet-stream",body,head,keep);
  }
  static boolean send(OutputStream out, int code, String type, byte[] body, boolean head, boolean keep) throws IOException {
    String why=code==200?"OK":code==404?"Not Found":code==405?"Method Not Allowed":"Error";
    String h="HTTP/1.1 "+code+" "+why+"\r\nContent-Type: "+type+"\r\nCache-Control: no-store\r\nContent-Length: "+body.length+
      "\r\nConnection: "+(keep?"keep-alive":"close")+"\r\n\r\n";
    out.write(h.getBytes(StandardCharsets.ISO_8859_1)); if(!head) out.write(body); out.flush();
    return keep;
  }
  // a request's file, or null when it isn't one the game is made of
  static String fileFor(String target){
    String p=target; int cut=p.indexOf('?'); if(cut>=0) p=p.substring(0,cut); cut=p.indexOf('#'); if(cut>=0) p=p.substring(0,cut);
    p=unescape(p); if(p==null) return null;
    if(p.equals("/")) return PAGE;
    List<String> parts=new ArrayList<>(); for(String s:p.split("/")) if(!s.isEmpty()) parts.add(s);
    if(parts.size()<2||!DIRS.contains(parts.get(0))) return null;
    for(String s:parts) if(s.equals("..")||s.equals(".")||s.startsWith(".")||s.contains("\\")||s.contains("\0")||s.contains(":")) return null;
    return String.join("/",parts);
  }
  // %xx decoded as UTF-8 (like decodeURIComponent: null if it isn't valid)
  static String unescape(String s){
    if(s.indexOf('%')<0) return s;
    ByteArrayOutputStream b=new ByteArrayOutputStream();
    for(int i=0;i<s.length();i++){
      char c=s.charAt(i);
      if(c=='%'){ if(i+2>=s.length()) return null; int h=Character.digit(s.charAt(i+1),16), l=Character.digit(s.charAt(i+2),16); if(h<0||l<0) return null; b.write(h*16+l); i+=2; }
      else { byte[] u=String.valueOf(c).getBytes(StandardCharsets.UTF_8); b.write(u,0,u.length); }
    }
    try{ return StandardCharsets.UTF_8.newDecoder().onMalformedInput(CodingErrorAction.REPORT).onUnmappableCharacter(CodingErrorAction.REPORT)
      .decode(ByteBuffer.wrap(b.toByteArray())).toString(); } catch(CharacterCodingException e){ return null; }
  }
  static byte[] readAll(InputStream in) throws IOException {
    ByteArrayOutputStream b=new ByteArrayOutputStream(); byte[] buf=new byte[16384]; int n;
    while((n=in.read(buf))>0) b.write(buf,0,n);
    return b.toByteArray();
  }

  /* ---------- WebSocket (RFC 6455) ---------- */
  static final byte[] BYE=new byte[0]; // (the writer's cue to close the connection)
  // One page's socket: frames in (masked, as browsers send them; fragments joined) on the connection's thread, frames out on its own.
  final class Sock {
    final Socket s; final InputStream in; final OutputStream out; final LinkedBlockingQueue<byte[]> q=new LinkedBlockingQueue<>();
    volatile boolean alive=true, open=true; Consumer<String> onText; Runnable onClose;
    Sock(Socket s, InputStream in, OutputStream out){ this.s=s; this.in=in; this.out=out; }
    void writer(){
      try{ for(;;){ byte[] f=q.take(); if(f==BYE) break; out.write(f); out.flush(); } } catch(Exception e){}
      try{ s.close(); } catch(IOException e){}
      end();
    }
    void reader(){
      try{
        ByteArrayOutputStream frag=null;
        while(open){
          int b0=in.read(), b1=in.read(); if(b0<0||b1<0) break;
          boolean fin=(b0&0x80)!=0, masked=(b1&0x80)!=0; int op=b0&0x0f; long len=b1&0x7f;
          if(len==126) len=(long)(read1()<<8|read1());
          else if(len==127){ long hi=readInt(), lo=readInt()&0xffffffffL; if(hi!=0){ close(1009,""); return; } len=lo; }
          if(!masked){ close(1002,""); return; }
          if(len>MSG_MAX){ close(1009,""); return; }
          byte[] mask=readN(4), body=readN((int)len);
          for(int i=0;i<body.length;i++) body[i]^=mask[i&3];
          if(op==0x8){ close(1000,""); return; }
          if(op==0x9){ frame(0xA,body); continue; }
          if(op==0xA){ alive=true; continue; }
          if(op==0x1||op==0x2){ if(frag!=null){ close(1002,""); return; } if(fin) message(body); else { frag=new ByteArrayOutputStream(); frag.write(body,0,body.length); } continue; }
          if(op==0x0){ if(frag==null){ close(1002,""); return; } frag.write(body,0,body.length); if(frag.size()>MSG_MAX){ close(1009,""); return; }
            if(fin){ byte[] all=frag.toByteArray(); frag=null; message(all); } continue; }
          close(1002,""); return;
        }
      } catch(IOException e){}
      end();
    }
    int read1() throws IOException { int c=in.read(); if(c<0) throw new EOFException(); return c; }
    int readInt() throws IOException { return read1()<<24|read1()<<16|read1()<<8|read1(); }
    byte[] readN(int n) throws IOException { byte[] b=new byte[n]; int o=0; while(o<n){ int k=in.read(b,o,n-o); if(k<0) throw new EOFException(); o+=k; } return b; }
    void message(byte[] body){ alive=true; onText.accept(new String(body,StandardCharsets.UTF_8)); }
    void frame(int op, byte[] body){
      if(!open) return; int n=body.length, h=n<126?2:n<65536?4:10; byte[] f=new byte[h+n];
      f[0]=(byte)(0x80|op);
      if(n<126) f[1]=(byte)n;
      else if(n<65536){ f[1]=126; f[2]=(byte)(n>>8); f[3]=(byte)n; }
      else { f[1]=127; for(int i=0;i<4;i++) f[6+i]=(byte)(n>>(24-8*i)); }
      System.arraycopy(body,0,f,h,n); q.add(f);
    }
    void send(byte[] utf8){ frame(0x1,utf8); }
    void send(String text){ send(text.getBytes(StandardCharsets.UTF_8)); }
    void ping(){ frame(0x9,new byte[0]); }
    // a close frame, sent before the connection goes (and if the device has stopped reading, it goes anyway soon after)
    void close(int code, String why){
      if(!open) return; byte[] w=why.getBytes(StandardCharsets.UTF_8), b=new byte[2+w.length];
      b[0]=(byte)(code>>8); b[1]=(byte)code; System.arraycopy(w,0,b,2,w.length);
      frame(0x8,b); q.add(BYE); gone();
      try{ beat.schedule(()->{ try{ s.close(); } catch(IOException e){} },2,TimeUnit.SECONDS); } catch(RuntimeException e){} // (not once the relay has stopped)
    }
    void end(){ if(!open) return; try{ s.close(); } catch(IOException e){} q.add(BYE); gone(); }
    void gone(){ synchronized(this){ if(!open) return; open=false; } onClose.run(); }
  }
  void upgrade(Socket s, InputStream in, OutputStream out, Req q) throws IOException {
    String key=q.head.get("sec-websocket-key"), origin=q.head.get("origin"), host=q.head.get("host"), path=q.target;
    int cut=path.indexOf('?'); if(cut>=0) path=path.substring(0,cut);
    // only this game's own pages: another site open in a browser on the network can't take a seat (its Origin is its own)
    boolean sameOrigin=true;
    if(origin!=null){ try{ URI u=new URI(origin); String h=u.getHost(); if(h==null) throw new Exception();
      int p=u.getPort(); if(p==("https".equalsIgnoreCase(u.getScheme())?443:80)) p=-1;
      sameOrigin=(h+(p>=0?":"+p:"")).equalsIgnoreCase(host==null?"":host); } catch(Exception e){ sameOrigin=false; } }
    if(!path.equals("/ws")||key==null||!"websocket".equalsIgnoreCase(q.head.get("upgrade"))||!sameOrigin){
      out.write("HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n".getBytes(StandardCharsets.ISO_8859_1)); out.flush(); s.close(); return; }
    String accept;
    try{ accept=Base64.getEncoder().encodeToString(MessageDigest.getInstance("SHA-1").digest((key+"258EAFA5-E914-47DA-95CA-C5AB0DC85B11").getBytes(StandardCharsets.ISO_8859_1))); }
    catch(Exception e){ s.close(); return; }
    out.write(("HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: "+accept+"\r\n\r\n").getBytes(StandardCharsets.ISO_8859_1));
    out.flush(); s.setSoTimeout(0);
    final Page page=new Page(); page.from=s.getInetAddress().getHostAddress();
    final Sock ws=new Sock(s,in,out); page.ws=ws; ws.onText=t->onText(page,t); ws.onClose=()->onGone(page);
    synchronized(this){ pages.add(page); }
    pool.execute(ws::writer);
    ws.reader();
  }

  /* ---------- seats ---------- */
  static final class Page { Sock ws; String role, id, from; }
  static final class Seat { String id; Page page; long goneAt; Seat(String id, Page page){ this.id=id; this.page=page; } } // page: null while it's away
  final Set<Page> pages=new HashSet<>();
  final Map<String,Seat> seats=new HashMap<>();
  boolean locked, serve; // serve: the host's seat holds a server that plays no team, and guest2 is open
  void tell(Page page, String json){ if(page!=null&&page.ws.open) page.ws.send(json); }
  Page seatPage(String r){ Seat S=seats.get(r); return S==null?null:S.page; }
  List<String> others(String r){ List<String> o=new ArrayList<>(); for(String k:ROLES) if(!k.equals(r)&&seatPage(k)!=null) o.add(k); return o; } // the other seats whose pages are here
  void say(String what){ log.accept(new SimpleDateFormat("HH:mm:ss",Locale.ROOT).format(new Date())+" "+what); }
  static String peerMsg(String r, boolean on, boolean serve){ return "{\"t\":\"peer\",\"role\":\""+r+"\",\"on\":"+on+",\"serve\":"+serve+"}"; }
  static String fullMsg(String why){ return "{\"t\":\"full\",\"why\":\""+why+"\"}"; }

  synchronized void onText(Page page, String text){
    Map<String,Object> m=Json.top(text);
    if(m==null||!(m.get("t") instanceof String)) return;
    String t=(String)m.get("t");
    if(t.equals("ping")){ tell(page,"{\"t\":\"pong\"}"); return; }
    if(page.role==null){ if(t.equals("hello")) hello(page,m); return; } // nothing else until it has a seat
    String r=page.role;
    if(t.equals("hello")) return;
    if(t.equals("leave")){ free(r); return; }
    if(t.equals("lock")){ if(r.equals("host")){ locked=Json.truthy(m.get("on")); say(locked?"Match started: seats held":"Match over: seats free"); } return; }
    if(t.equals("kick")){ if(r.equals("host")) for(String g:new String[]{"guest","guest2"}) letGo(g); return; }
    if(t.equals("seat")||t.equals("peer")||t.equals("full")||t.equals("pong")) return; // (the relay's own word: never passed on from a page)
    // everything else, to the other devices as it is, saying whose it is (last, so it's the relay's word that counts)
    int e=text.length(); while(e>0&&Json.space(text.charAt(e-1))) e--;
    String out=e>0&&text.charAt(e-1)=='}'?text.substring(0,e-1)+",\"from\":\""+r+"\"}":text.substring(0,e);
    byte[] bytes=out.getBytes(StandardCharsets.UTF_8);
    for(String k:others(r)){ Page to=seatPage(k); if(to.ws.open) to.ws.send(bytes); }
  }
  void hello(Page page, Map<String,Object> m){
    Object v=m.get("v");
    if(!(v instanceof Double)||(Double)v!=NET_V){ tell(page,fullMsg("version")); page.ws.close(4000,"version"); return; }
    String id=Json.str(m.get("id")); if(id.length()>64) id=id.substring(0,64);
    if(id.isEmpty()){ page.ws.close(1002,""); return; }
    final long now=System.currentTimeMillis(); boolean wantServe=Boolean.TRUE.equals(m.get("serve"));
    String r=null;
    for(String k:ROLES){ Seat S=seats.get(k); if(S!=null&&S.id.equals(id)){ r=k; break; } } // its own seat back
    Object want=m.get("role");
    if(r==null&&want instanceof String&&ROLES.contains(want)&&seats.get(want)==null&&(!want.equals("host")||wantServe||!serve)) r=(String)want; // the seat it had before the relay restarted
    if(wantServe&&!"host".equals(r)){
      if(r==null&&open("host",now)) r="host";
      else { tell(page,fullMsg("hosted")); page.ws.close(4002,"hosted"); say("Turned away "+page.from+" (another device hosts)"); return; } }
    if(r==null) for(String k:serve?new String[]{"guest","guest2"}:new String[]{"host","guest"}) if(open(k,now)){ r=k; break; } // (with a server, never its seat)
    if(r==null){ tell(page,fullMsg("full")); page.ws.close(4002,"full"); say("Turned away "+page.from+" (all seats taken)"); return; }
    Seat S=seats.get(r);
    if(S!=null&&S.id.equals(id)&&S.page!=null&&S.page!=page){ Page old=S.page; old.role=null; old.ws.close(4003,"replaced"); } // the same tab on a new connection: the old one goes
    boolean back=S!=null&&S.id.equals(id);
    seats.put(r,new Seat(id,page)); page.role=r; page.id=id;
    if(r.equals("host")&&serve!=wantServe){ serve=wantServe; say(serve?"Serving: this device runs the match for two others":"Hosting"); if(!serve) letGo("guest2"); }
    List<String> ps=others(r); StringBuilder peers=new StringBuilder();
    for(String k:ps) peers.append(peers.length()>0?",":"").append('"').append(k).append('"');
    tell(page,"{\"t\":\"seat\",\"role\":\""+r+"\",\"peer\":"+!ps.isEmpty()+",\"peers\":["+peers+"],\"locked\":"+locked+",\"serve\":"+serve+"}");
    for(String k:ps) tell(seatPage(k),peerMsg(r,true,serve));
    say((back?"Back: ":"Joined: ")+r+" "+page.from);
  }
  boolean open(String k, long now){ Seat S=seats.get(k); return S==null||S.page==null&&now-S.goneAt>(locked?lockHoldMs:seatHoldMs); }
  synchronized void onGone(Page page){
    pages.remove(page);
    String r=page.role; Seat S=r==null?null:seats.get(r); if(S==null||S.page!=page) return;
    S.page=null; S.goneAt=System.currentTimeMillis(); page.role=null;
    for(String k:others(r)) tell(seatPage(k),peerMsg(r,false,serve));
    say("Gone: "+r+" "+page.from);
  }
  void free(String r){
    Seat S=seats.get(r); if(S==null) return; seats.put(r,null); if(locked) say("Match over: seats free"); locked=false; // (any leaving ends the match: a host gone for good no longer holds its seat)
    if(S.page!=null) S.page.role=null;
    if(r.equals("host")&&serve){ serve=false; for(String g:new String[]{"guest","guest2"}) letGo(g); } // (a server gone: its players are let go, to link again with whoever hosts next)
    for(String k:others(r)) tell(seatPage(k),peerMsg(r,false,serve));
    say("Left: "+r);
  }
  // a guest's seat freed and its page told (it stays off until asked to link again)
  void letGo(String g){ Seat S=seats.get(g); if(S==null) return; Page p=S.page; free(g); if(p!=null) p.ws.close(4001,"kicked"); }

  /* ---------- JSON ---------- */
  // Just enough of JSON.parse for the relay: a message's own fields (strings, numbers as Double, true/false, null; an object or
  // array inside is checked and skipped, as NESTED), or null when the text isn't one JSON object.
  static final class Json {
    static final Object NESTED=new Object();
    final String s; int i;
    Json(String s){ this.s=s; }
    static Map<String,Object> top(String s){
      Json j=new Json(s);
      try{ j.ws(); if(j.peek()!='{') return null; Map<String,Object> m=j.object(true); j.ws(); return j.i==s.length()?m:null; }
      catch(RuntimeException e){ return null; }
    }
    static boolean space(char c){ return c==' '||c=='\t'||c=='\n'||c=='\r'||Character.isWhitespace(c)||c=='\u00a0'||c=='\ufeff'; } // (String.trimEnd's)
    // JavaScript's String(x||'') for the id
    static String str(Object o){
      if(o instanceof String) return (String)o;
      if(o instanceof Double){ double d=(Double)o; if(d==0||Double.isNaN(d)) return ""; return d==Math.rint(d)&&Math.abs(d)<1e21?String.valueOf((long)d):String.valueOf(d); }
      if(Boolean.TRUE.equals(o)) return "true";
      return o==NESTED?"[object Object]":"";
    }
    static boolean truthy(Object o){ return o==NESTED||Boolean.TRUE.equals(o)||o instanceof String&&!((String)o).isEmpty()||o instanceof Double&&(Double)o!=0&&!Double.isNaN((Double)o); }
    char peek(){ if(i>=s.length()) throw new RuntimeException(); return s.charAt(i); }
    void ws(){ while(i<s.length()){ char c=s.charAt(i); if(c==' '||c=='\t'||c=='\n'||c=='\r') i++; else break; } }
    void expect(char c){ if(peek()!=c) throw new RuntimeException(); i++; }
    Map<String,Object> object(boolean keep){
      Map<String,Object> m=keep?new HashMap<>():null; expect('{'); ws();
      if(peek()=='}'){ i++; return m; }
      for(;;){
        ws(); String k=string(keep); ws(); expect(':'); ws();
        Object v=value(keep); if(keep) m.put(k,v);
        ws(); char c=peek(); i++;
        if(c=='}') return m; if(c!=',') throw new RuntimeException();
      }
    }
    Object value(boolean keep){
      char c=peek();
      if(c=='{'||c=='['){ skip(); return NESTED; }
      if(c=='"') return string(keep);
      if(s.startsWith("true",i)){ i+=4; return Boolean.TRUE; }
      if(s.startsWith("false",i)){ i+=5; return Boolean.FALSE; }
      if(s.startsWith("null",i)){ i+=4; return null; }
      int a=i; if(peek()=='-') i++;
      if(peek()=='0') i++; else digits();
      if(i<s.length()&&s.charAt(i)=='.'){ i++; digits(); }
      if(i<s.length()&&(s.charAt(i)=='e'||s.charAt(i)=='E')){ i++; if(peek()=='+'||peek()=='-') i++; digits(); }
      return keep?Double.parseDouble(s.substring(a,i)):null;
    }
    void digits(){ int a=i; while(i<s.length()&&s.charAt(i)>='0'&&s.charAt(i)<='9') i++; if(i==a) throw new RuntimeException(); }
    // an object or array inside, checked without keeping it (no recursion: a stack of what's open)
    void skip(){
      StringBuilder open=new StringBuilder(); boolean want=true; // want: a value comes next
      for(;;){
        ws(); char c=peek();
        if(want){
          if(c=='{'||c=='['){ open.append(c); i++; ws(); char e=peek(); if(e==(c=='{'?'}':']')){ i++; open.setLength(open.length()-1); want=false; if(open.length()==0) return; continue; }
            if(c=='{'){ string(false); ws(); expect(':'); } continue; }
          value(false); want=false; if(open.length()==0) return; continue;
        }
        char top=open.charAt(open.length()-1); i++;
        if(c==','){ want=true; if(top=='{'){ ws(); string(false); ws(); expect(':'); } continue; }
        if(c==(top=='{'?'}':']')){ open.setLength(open.length()-1); if(open.length()==0) return; continue; }
        throw new RuntimeException();
      }
    }
    String string(boolean keep){
      expect('"'); StringBuilder b=keep?new StringBuilder():null;
      for(;;){
        char c=peek(); i++;
        if(c=='"') return keep?b.toString():null;
        if(c<0x20) throw new RuntimeException();
        if(c!='\\'){ if(keep) b.append(c); continue; }
        char e=peek(); i++;
        switch(e){
          case '"': case '\\': case '/': if(keep) b.append(e); break;
          case 'b': if(keep) b.append('\b'); break; case 'f': if(keep) b.append('\f'); break; case 'n': if(keep) b.append('\n'); break;
          case 'r': if(keep) b.append('\r'); break; case 't': if(keep) b.append('\t'); break;
          case 'u': { if(i+4>s.length()) throw new RuntimeException(); int u=Integer.parseInt(s.substring(i,i+4),16); i+=4; if(keep) b.append((char)u); break; }
          default: throw new RuntimeException();
        }
      }
    }
  }

  /* ---------- on a computer ---------- */
  // node tools/serve.js's start, for the tests: the game's folder (the one it's run in) on port (8080 unless given), SEAT_HOLD_MS and
  // LOCK_HOLD_MS from the environment
  public static void main(String[] args) throws Exception {
    int port=8080; String env=System.getenv("PORT"); if(env!=null&&env.matches("\\d+")) port=Integer.parseInt(env);
    for(String a:args) if(a.matches("\\d+")) port=Integer.parseInt(a);
    final java.nio.file.Path root=java.nio.file.Paths.get("").toAbsolutePath();
    Relay relay=new Relay(p->java.nio.file.Files.newInputStream(root.resolve(p)),envMs("SEAT_HOLD_MS",30000),envMs("LOCK_HOLD_MS",10*60000),System.out::println);
    try{ port=relay.start(port); } catch(IOException e){ System.err.println("Could not start: "+e.getMessage()); System.exit(1); }
    List<String> U=relay.urls();
    System.out.println("\nCrater Derby over wifi (the app's relay, on a computer)\n");
    System.out.println("  On this device:   http://localhost:"+port+"/");
    if(U.isEmpty()) System.out.println("  No network found: connect to the wifi, then start this again.");
    else { System.out.println("  On the others:    "+U.get(0)); for(String u:U.subList(1,U.size())) System.out.println("                    "+u+"  (if the first doesn't open)"); }
    System.out.println("  Ctrl+C stops the server.\n");
  }
  static long envMs(String k, long d){ String v=System.getenv(k); return v!=null&&v.matches("\\d+")?Long.parseLong(v):d; }
}
