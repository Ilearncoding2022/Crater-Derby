// QR codes for wifi play: the address the other device opens, drawn on the setup screen's bar (drawQR), and the direct link's codes (rtc.js)
// (qrMatrix gives the modules). Byte mode, error correction level M, the smallest version from 1 to 10 the text fits (up to 213
// bytes of UTF-8), the mask chosen by the standard's penalty rules. A classic script in the browser, a module under Node.
'use strict';

const QR_ECC=[0,10,16,26,18,24,16,18,22,22,26], QR_BLOCKS=[0,1,1,1,2,2,4,4,4,5,5]; // level M, per version: error codewords per block, blocks
// a square of booleans (true: dark), size 17+4*version, without the quiet zone round it; null if the text is too long
function qrMatrix(text){
  const bytes=Array.from(new TextEncoder().encode(text));
  const raw=v=>{ let r=(16*v+128)*v+64; if(v>=2){ const n=Math.floor(v/7)+2; r-=(25*n-10)*n-55; if(v>=7) r-=36; } return r; }; // data modules
  const dataCw=v=>Math.floor(raw(v)/8)-QR_ECC[v]*QR_BLOCKS[v];
  let ver=1; for(;ver<=10;ver++) if(4+(ver<10?8:16)+bytes.length*8<=dataCw(ver)*8) break;
  if(ver>10) return null;
  // the bit stream: byte mode, the count, the bytes, a terminator, then pad bytes
  const bits=[], put=(v,n)=>{ for(let i=n-1;i>=0;i--) bits.push(v>>>i&1); };
  put(4,4); put(bytes.length,ver<10?8:16); for(const b of bytes) put(b,8);
  const cap=dataCw(ver)*8; put(0,Math.min(4,cap-bits.length)); put(0,(8-bits.length%8)%8);
  for(let p=0xEC;bits.length<cap;p^=0xEC^0x11) put(p,8);
  const data=[]; for(let i=0;i<bits.length;i+=8){ let b=0; for(let j=0;j<8;j++) b=b<<1|bits[i+j]; data.push(b); }
  // Reed-Solomon error codewords per block (GF(256), polynomial 0x11D), the blocks' codewords interleaved
  const mul=(x,y)=>{ let z=0; for(let i=7;i>=0;i--){ z=(z<<1)^((z>>>7)*0x11D); z^=(y>>>i&1)*x; } return z; };
  const ne=QR_ECC[ver], div=Array(ne).fill(0); div[ne-1]=1;
  for(let i=0,root=1;i<ne;i++){ for(let j=0;j<ne;j++){ div[j]=mul(div[j],root); if(j+1<ne) div[j]^=div[j+1]; } root=mul(root,2); }
  const rem=d=>{ const r=Array(ne).fill(0); for(const b of d){ const f=b^r.shift(); r.push(0); for(let i=0;i<ne;i++) r[i]^=mul(div[i],f); } return r; };
  const nb=QR_BLOCKS[ver], total=Math.floor(raw(ver)/8), nShort=nb-total%nb, shortLen=Math.floor(total/nb), blocks=[];
  for(let i=0,k=0;i<nb;i++){ const d=data.slice(k,k+shortLen-ne+(i<nShort?0:1)); k+=d.length; const e=rem(d); if(i<nShort) d.push(0); blocks.push(d.concat(e)); }
  const cw=[]; for(let i=0;i<blocks[0].length;i++) for(let j=0;j<nb;j++) if(i!==shortLen-ne||j>=nShort) cw.push(blocks[j][i]);
  // the function patterns: finders, timing, alignment, the version (7 and up), and room kept for the format bits
  const N=17+4*ver, M=Array.from({length:N},()=>Array(N).fill(false)), F=Array.from({length:N},()=>Array(N).fill(false));
  const set=(x,y,d)=>{ M[y][x]=d; F[y][x]=true; };
  for(let i=0;i<N;i++){ set(6,i,i%2===0); set(i,6,i%2===0); }
  for(const [cx,cy] of [[3,3],[N-4,3],[3,N-4]]) for(let dy=-4;dy<=4;dy++) for(let dx=-4;dx<=4;dx++){ const x=cx+dx, y=cy+dy, d=Math.max(Math.abs(dx),Math.abs(dy));
    if(x>=0&&x<N&&y>=0&&y<N) set(x,y,d!==2&&d!==4); }
  if(ver>1){ const n=Math.floor(ver/7)+2, step=Math.ceil((ver*4+4)/(n*2-2))*2, al=[6]; for(let p=N-7;al.length<n;p-=step) al.splice(1,0,p);
    for(let i=0;i<n;i++) for(let j=0;j<n;j++){ if(i===0&&j===0||i===0&&j===n-1||i===n-1&&j===0) continue;
      for(let dy=-2;dy<=2;dy++) for(let dx=-2;dx<=2;dx++) set(al[i]+dx,al[j]+dy,Math.max(Math.abs(dx),Math.abs(dy))!==1); } }
  if(ver>=7){ let r=ver; for(let i=0;i<12;i++) r=(r<<1)^((r>>>11)*0x1F25); const b=ver<<12|r;
    for(let i=0;i<18;i++){ const d=(b>>>i&1)===1, a=N-11+i%3, c=Math.floor(i/3); set(a,c,d); set(c,a,d); } }
  const format=mask=>{ const d=0<<3|mask; let r=d; for(let i=0;i<10;i++) r=(r<<1)^((r>>>9)*0x537); const b=(d<<10|r)^0x5412, g=i=>(b>>>i&1)===1; // (level M's bits are 00)
    for(let i=0;i<=5;i++) set(8,i,g(i)); set(8,7,g(6)); set(8,8,g(7)); set(7,8,g(8)); for(let i=9;i<15;i++) set(14-i,8,g(i));
    for(let i=0;i<8;i++) set(N-1-i,8,g(i)); for(let i=8;i<15;i++) set(8,N-15+i,g(i)); set(8,N-8,true); };
  format(0);
  // the codewords, zigzagging up and down column pairs from the right
  for(let right=N-1,i=0;right>=1;right-=2){ if(right===6) right=5;
    for(let v=0;v<N;v++) for(let j=0;j<2;j++){ const x=right-j, y=(right+1&2)===0?N-1-v:v;
      if(!F[y][x]&&i<cw.length*8){ M[y][x]=(cw[i>>>3]>>>7-(i&7)&1)===1; i++; } } }
  // each mask tried; the one with the lowest penalty kept
  const MASKS=[(x,y)=>(x+y)%2===0,(x,y)=>y%2===0,(x,y)=>x%3===0,(x,y)=>(x+y)%3===0,(x,y)=>(Math.floor(x/3)+Math.floor(y/2))%2===0,
    (x,y)=>x*y%2+x*y%3===0,(x,y)=>(x*y%2+x*y%3)%2===0,(x,y)=>((x+y)%2+x*y%3)%2===0];
  const apply=k=>{ for(let y=0;y<N;y++) for(let x=0;x<N;x++) if(!F[y][x]&&MASKS[k](x,y)) M[y][x]=!M[y][x]; };
  const FIND=[[1,0,1,1,1,0,1,0,0,0,0],[0,0,0,0,1,0,1,1,1,0,1]];
  const penalty=()=>{ let p=0, dark=0;
    for(let pass=0;pass<2;pass++) for(let a=0;a<N;a++){ const at=b=>pass?M[b][a]:M[a][b];
      for(let b=0,run=0;b<=N;b++){ if(b<N&&b>0&&at(b)===at(b-1)) run++; else { if(run>=5) p+=run-2; run=1; } } // 5 alike in a row: 3, and 1 more for each past 5
      for(let b=0;b+11<=N;b++) for(const f of FIND) if(f.every((v,k)=>at(b+k)===(v===1))){ p+=40; } }
    for(let y=0;y<N;y++) for(let x=0;x<N;x++){ if(M[y][x]) dark++; if(x<N-1&&y<N-1){ const c=M[y][x]; if(M[y][x+1]===c&&M[y+1][x]===c&&M[y+1][x+1]===c) p+=3; } }
    return p+10*(Math.ceil(Math.abs(dark*20-N*N*10)/(N*N))-1); };
  let best=0, low=Infinity;
  for(let k=0;k<8;k++){ apply(k); format(k); const p=penalty(); if(p<low){ low=p; best=k; } apply(k); } // (a mask applied twice undoes itself)
  apply(best); format(best);
  return M;
}
// text as a QR code on canvas cv, px css pixels square or a little under (whole device pixels per module), with its quiet zone, in ink on paper
function drawQR(cv,text,px,ink='#000',paper='#fff'){
  const M=qrMatrix(text); if(!M) return false;
  const n=M.length+8, dpr=typeof devicePixelRatio==='number'?devicePixelRatio:1, k=Math.max(1,Math.floor(px*dpr/n));
  cv.width=cv.height=n*k; cv.style.width=cv.style.height=n*k/dpr+'px';
  const c=cv.getContext('2d'); c.fillStyle=paper; c.fillRect(0,0,n*k,n*k); c.fillStyle=ink;
  for(let y=0;y<M.length;y++) for(let x=0;x<M.length;x++) if(M[y][x]) c.fillRect((x+4)*k,(y+4)*k,k,k);
  return true;
}
if(typeof module==='object'&&module.exports) module.exports={qrMatrix};
