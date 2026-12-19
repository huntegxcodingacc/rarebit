// Each Fathom game: one entry here plus one file in packs/ with the same id.
// hard: prompts matching it never show up in the daily.
window.PACKS=[
 {id:'general',prompts:884,name:'CLASSIC',about:'Food, animals, countries, movies, sports. A bit of everything.',sky:['#7cc8e8','#cfeaf0'],sea:['#3fa9c9','#2479a8','#1c4f86','#162f5c','#0d1a38','#070d20'],rock:'#1a2a4a',rock2:'#27406a',bell:['#efb54a','#c4852a','#fbe2a0'],hard:/^Name an element that|symbol does not|official or main|under 1,000|transition metal|classical composer|currency$|constellation|came out in (199|200)|released by|lost money|from before 1980|in the [67]0s|first appeared|comics character with|song by (Elvis|The Beatles|Elton|Stevie|Madonna|Whitney|Mariah|The Rolling)/,drift:'krill'},
 {id:'pokemon',prompts:1196,name:'POKEMON',about:'Types, moves, abilities, regions, gyms. All 1,025 of them.',sky:['#9fdc8e','#e6f5c0'],sea:['#4fc3a1','#2b967f','#1d6b68','#174852','#102c38','#081820'],rock:'#17383c',rock2:'#245a52',bell:['#b4dc4a','#6f9c2c','#f0ffc0'],hard:/ability|egg group|base |that never|Pokedex color/,drift:'leaf'},
 {id:'anime',prompts:937,name:'ANIME',about:'Shows, studios, characters, villains, years.',sky:['#f4a6b8','#fde0cf'],sea:['#c678b0','#8f5aa8','#633f8e','#42296c','#281a48','#130d28'],rock:'#31204f',rock2:'#4f3273',bell:['#f2eef8','#b3a5cf','#ffffff'],hard:/start in (19|200[0-5])|1970s|1980|by (?!MAPPA|Bones|Madhouse|Toei|A-1|Kyoto|ufotable|Wit|CloverWorks|Trigger|Production|David|Sunrise)/,drift:'petal'},
 {id:'games',prompts:1139,name:'VIDEO GAMES',about:'Consoles, characters, weapons, maps, sequels.',sky:['#3a2f78','#e0628a'],sea:['#4a55c8','#3b3da6','#2d2a80','#201c5c','#15123c','#0a0820'],rock:'#1c1a4a',rock2:'#37309a',bell:['#5ac8ec','#2a7fae','#d8f8ff'],hard:/released in (19|2000|2001|2002)|on .*(Saturn|Atari|Dreamcast|Vita|PSP|Genesis|Advance|3DS|Wii U|Game Boy|original|Super Nintendo|NES|GameCube)|published by (THQ|Acclaim|Midway|LucasArts|Atari|Disney|Warner|Konami)|starts with [QXYZ]|villager in|published by .* on the /,drift:'coin'},
];
// Pixel sea drawing, shared by the game and the site pages.
window.SEA=(()=>{
const still=matchMedia('(prefers-reduced-motion:reduce)').matches;
const INK='#12101f',K=.16,mk=(w,h,f)=>{const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d');f((col,a,b,w,h)=>{x.fillStyle=col;x.fillRect(a,b,w,h)},x);return c};
const hash=n=>{let x=Math.imul(n^0x9e3779b9,0x85ebca6b);x^=x>>>13;x=Math.imul(x,0xc2b2ae35);return((x^x>>>16)>>>0)/4294967296};
const BAY=[0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5],rgb=c=>[1,3,5].map(i=>parseInt(c.slice(i,i+2),16));
const art=(rows,pal)=>mk(rows[0].length,rows.length,r=>rows.forEach((l,y)=>[...l].forEach((c,x)=>pal[c]&&r(pal[c],x,y,1,1))));
const dith=(cols,h)=>mk(4,h,(r,x)=>{const im=x.createImageData(4,h),C=cols.map(rgb);for(let y=0;y<h;y++){const t=Math.min(.999,y/h)*(C.length-1),i=t|0;for(let q=0;q<4;q++){const c=C[t-i>(BAY[(y&3)*4+q]+.5)/16?i+1:i],k=(y*4+q)*4;im.data.set([c[0],c[1],c[2],255],k)}}x.putImageData(im,0,0)});
const FISH=[['..oo...o','.oaaao.oo','oaKaaaoao','oaaaaaaao','.oaaao.oo','..oo...o'],['...ooo....o','.ooaaaoo.oo','oaaaaaaaoao','oaKaaabaaao','oaaaaaaaoao','.ooaaaoo.oo','...ooo....o']].map(r=>r.map(l=>l.padEnd(11,'.')));
const JELLY=['..oooo..','.oaaaao.','oaaaaaao','oaabbaao','oooooooo','.a.aa.a.','.a.a..a.','a..a.a..','...a.a..'],SQUID=['....oo......','..ooaaoooooo','.oaaaaaaaaKo','oaaaaaaaaaao','.oaaaaaaaaoo','..ooaaooabab','....oo..b.b.'],ANG=['......ooY...','.....o......','..oooooo....','.oaaaaaao.oo','oKaaaaaaaoao','oaaaaaaaaaao','wwwaaaaaaoao','.oaaaaaao.oo','..oooooo....'];
const DR={krill:[['.r.r...','rrrrrro','.rpprr.','r.r.r..']],leaf:[['..gg','.ggd','ggd.','gd..'],['.rr.','rrpr','rrrr','.rr.']],petal:[['.pp.','ppqp','.pqq','..q.'],['ppp.','.pqp']],coin:[['.yy.','yyhy','yhyy','yhyy','yyyy','.yy.'],['r.r','rrr','rrr','.r.']]},DC={r:'#e8624f',p:'#ffc4d4',o:'#8a2c3a',g:'#8fdc6a',d:'#4a9a4a',q:'#f08aa8',y:'#ffc24d',h:'#fff3c0'};
Object.assign(DR,{candy:[['.ww.','r..w','...r','..w.','..r.','..w.'],['yry','ryr','ryr','ryr']],heart:[['rr.rr','rrrrr','.rrr.','..r..'],['qq.qq','qpqqq','.qqq.','..q..']],clover:[['.gg.','gggg','ggdg','.gd.','..d.'],['.yy.','yhyy','yyyy','.yy.']],pumpkin:[['..g..','.eee.','eKeKe','eeeee','.eee.'],['w.w','www','w.w']],fall:[['..a.','aaba','.aba','..b.'],['.yy.','yyby','.by.','.b..']]});Object.assign(DC,{w:'#fff',e:'#f08428',K:INK,a:'#e0602f',b:'#8a3a20'});
const DRS=Object.fromEntries(Object.entries(DR).map(([k,v])=>[k,v.map(a=>art(a,DC))]));
const DIG=['111101101101111','010110010010111','111001111100111','111001111001111','101101111001001','111100111001111','111100111101111','111001010010010','111101111101111','111101111001111'];
const look=p=>p._l||(p._l={sky:dith(p.sky,200),sea:dith(p.sea,1400),deep:p.sea[5],
 fish:[0,1,2,3].map(i=>art(FISH[i&1],{o:p.rock,a:['#ffb05a','#ffe08a','#7fe0d0','#f08aa8'][i],K:INK,b:'#fff'})),jelly:art(JELLY,{o:'#d8b8f0',a:'#a884d8',b:'#fff'}),squid:art(SQUID,{o:p.rock,a:'#d8788a',b:'#d8788a',K:INK}),ang:art(ANG,{o:INK,a:'#4a5570',K:'#fff',w:'#f0f0e0',Y:'#ffe98a'}),
 whale:art(WHALE,{o:shade(p.sea[4],-.2),a:shade(p.sea[2],.12),w:shade(p.sea[1],.45),b:shade(p.sea[2],.1),K:'#fff'}),turtle:art(TURTLE,{o:p.rock,a:'#8fc77a',b:'#5a8f52',K:INK}),manta:art(MANTA,{o:shade(p.sea[3],-.3),a:shade(p.sea[2],.18),K:'#fff'}),dolph:art(DOLPH,{o:p.rock,a:shade(p.sea[2],.25),w:'#e8f4f8',K:INK}),gull:GULL.map(g=>art(g,{o:shade(p.sea[4],-.1)})),rk:[shade(p.rock,-.25),shade(p.rock2,.22)],isle:[shade(p.sea[2],.25),shade(p.sea[2],.42)],
 bell:mk(44,54,r=>{const[a,b,h]=p.bell;r(INK,17,0,10,6);r(h,19,2,6,4);for(let y=-19;y<=19;y++){const w=Math.sqrt(380-y*y)|0;r(INK,22-w-1,25+y,w*2+2,1);r(a,22-w+1,25+y,w*2-2,1);r(b,22+w*.35|0,25+y,w*.65|0,1)}r(INK,2,24,40,3);r(h,10,11,8,2);r(h,7,14,4,3);
  for(let y=-10;y<=10;y++){const w=Math.sqrt(110-y*y)|0;r(INK,22-w,25+y,w*2,1)}for(let y=-7;y<=7;y++){const w=Math.sqrt(56-y*y)|0;r('#bdf0f4',22-w,25+y,w*2,1)}
  r('#e8794f',17,24,10,7);r('#fff',18,25,3,3);r('#fff',23,25,3,3);r(INK,19,26,1,2);r(INK,24,26,1,2);r('#f4f0e4',18,20,8,3);r('#ffc24d',21,21,2,1);
  for(const[x,y]of[[8,20],[8,30],[35,20],[35,30],[14,40],[29,40]])r(h,x,y,2,2);r(INK,12,44,20,4);r(INK,8,48,6,5);r(INK,30,48,6,5);r(b,14,45,16,2);r(INK,6,52,10,2);r(INK,28,52,10,2)})});
const WHALE=['..........oooooooooo................','......ooooaaaaaaaaaaooooo...........','...oooaaaaaaaaaaaaaaaaaaaoooo.......','..oaaaaaaaaaaaaaaaaaaaaaaaaaaooo..oo','.oaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaooao','oaaaaKaaaaaaaaaaaaaaaaaaaaaaaaaaaaao','oaaaaaaaaaaaaaaaaaaaaaaaaaaaaaoooaao','owwwwwwwwaaaaoaaaaaaaaaaaaoooo...ooo','.owbwbwbwwwaaoaaaaaaoooooo..........','..oowwwwwwwwwaoaoooo................','....oooooooooooo....................'],
 TURTLE=['......oooooo.....','....oobbabboo....','...obabbabbabo...','.oooabbaabbaboo..','oaKaobbabbabbaaoo','oaaaooooooooooao.','.oo.oaao...oao...','....oao.....oo...','.....o...........'],
 MANTA=['..........oo..........','........ooaaoo........','......ooaaaaaaoo......','...oooaaKaaaaKaaooo...','oooaaaaaaaaaaaaaaaaooo','.oooaaaaaaaaaaaaaaooo.','....oooaaaaaaaaooo....','.......ooaaaaoo.......','.........oaao.........','..........oo..........','..........o...........','...........o..........'],
 DOLPH=['......oo..........','....oooao.........','..ooaaaaaooo......','ooaaaaaaaaaaoo..o.','oaKaaaaaaaaaaaooao','.oowwwwwaaaaaaaao.','...oooowooaooo.oao','........oo......o.'],GULL=[['o.....o','.oo.oo.','...o...'],['.......','ooo.ooo','...o...']];
const shade=(c,k)=>'#'+rgb(c).map(v=>Math.max(0,Math.min(255,Math.round(k<0?v*(1+k):v+(255-v)*k))).toString(16).padStart(2,'0')).join('');
// puffy cloud with a light top and a shaded belly
const CLOUD=[[34,14],[46,17],[26,10]].map(([w,h],k)=>mk(w,h,(r,x)=>{const B=k===1?[[12,10,8],[22,8,8],[33,11,6]]:k?[[8,6,4],[15,5,5],[20,7,3]]:[[9,9,5],[17,7,7],[26,9,5]];for(const[a,b,c]of B)for(let y=-c;y<=c;y++){const q=Math.sqrt(c*c-y*y)|0;if(b+y<h-2)r('#fff8ea',a-q,b+y,q*2+1,1)}for(const[a,b,c]of B){r('#fff',a-(c>>1),b-c+1,c,1);for(let i=0;i<c*2;i+=2)r('#e9dfe4',a-c+i,b+(c>>1)+(i&2?1:0),1,1)}r('#fff8ea',2,h-5,w-5,3);r('#d9cfdc',3,h-2,w-7,2);for(let i=4;i<w-6;i+=3)r('#e9dfe4',i,h-3,2,1)}));
const glow=(c,col,x,y,r,a)=>{c.globalAlpha=a;c.fillStyle=col;for(let q=-r;q<=r;q+=2){const w=Math.sqrt(r*r-q*q)|0;c.fillRect(x-w,y+q,w*2,2)}c.globalAlpha=1};
// draws one frame: depth in metres sits at the bell, bx is the bell's x
function scene(c,W,H,p,depth,t,bx,floor,at=.5){
 p=THEME.pack(p);
 const l=look(p),by=H*at|0,top=Math.round(by-depth*K),R=(col,x,y,w,h)=>{c.fillStyle=col;c.fillRect(x|0,y|0,w,h)};
 R(l.deep,0,0,W,H);
 const tile=(s,y)=>{if(y>=H||y+s.height<=0)return;c.save();c.translate(0,y);c.fillStyle=s._p||(s._p=c.createPattern(s,'repeat-x'));c.fillRect(0,0,W,s.height);c.restore()};
 if(top>0){R(p.sky[0],0,0,W,top);tile(l.sky,top-200);
  const sx=W*.6|0,sy=top-92,night=p.id==='games'||p.night;
  if(night)for(let i=0;i<46;i++){const y=top-30-hash(i*3)*190|0;if(Math.sin(t*2+i*1.7)>-.5)R(i%5?'#cfc8f4':'#fff3c0',hash(i)*W,y,1,1)}
  if(!p.moon){glow(c,'#fff3c4',sx,sy,34+Math.sin(t)*1.5|0,.1);glow(c,'#fff3c4',sx,sy,24,.16);glow(c,night?'#f2ecff':'#fff4c8',sx,sy,14,1);if(night){glow(c,'#d4c8ee',sx-5,sy-3,4,1);glow(c,'#d4c8ee',sx+5,sy+4,3,1)}}
  THEME.sky(c,W,top,t);c.globalAlpha=.55;for(let i=0;i<5;i++){const s=CLOUD[2],x=((hash(i+60)*(W+80)+t*1.4+i*70)%(W+80))-40|0;c.drawImage(s,x,top-44-hash(i+63)*40|0)}c.globalAlpha=1;
  for(let i=0;i<5;i++){const s=CLOUD[i%2],x=((hash(i)*(W+120)+t*(3+i*.5)+i*37)%(W+120))-60|0;c.drawImage(s,x,top-82-hash(i+20)*95|0)}
  // islands, a lighthouse and a sail on the horizon
  const ix=W*.16|0;for(let y=0;y<13;y++){const w=64-y*3.6-(y>8?y*2:0);if(w>0)R(y>8?l.isle[1]:l.isle[0],ix-w/2,top-y-1,w,1)}for(let y=0;y<7;y++)R(l.isle[0],ix+50-(24-y*4)/2,top-y-1,24-y*4,1);
  const lx=ix+14,a=Math.sin(t*.9);R(INK,lx-3,top-34,7,25);R('#f4ecd8',lx-2,top-33,5,24);R('#d8503f',lx-2,top-28,5,4);R('#d8503f',lx-2,top-19,5,4);R(INK,lx-4,top-39,9,6);R('#ffe98a',lx-2,top-38,5,4);R('#d8503f',lx-3,top-41,7,2);
  c.globalAlpha=.2+.14*Math.abs(a);for(let i=0;i<22;i++)R('#fff3b0',lx+(a>0?4+i*2:-4-i*2),top-36-i*.35,2,2+i*.7);c.globalAlpha=1;
  const bxx=((t*2.2+W*.55)%(W+60))-30|0,by2=top-2+Math.round(Math.sin(t*1.3));R(INK,bxx-7,by2-3,15,3);R(p.bell[1],bxx-6,by2-3,13,2);R(INK,bxx,by2-18,1,15);for(let i=0;i<13;i++){R('#fff8ea',bxx+1,by2-17+i,1+i*.6,1);R('#ece0d2',bxx-1-i*.4,by2-16+i,i*.4,1)}
  for(let i=0;i<6;i++){const x=((hash(i+80)*(W+60)+t*(9+i*2))%(W+60))-30|0,y=top-52-hash(i+85)*70+Math.sin(t*.9+i*2)*5|0;c.drawImage(l.gull[(t*4+i|0)%3?0:1],x,y)}}
 if(top>0)THEME.fall(c,W,top,t);
 tile(l.sea,top);
 if(top>-60&&top<H){const sx=W*(p.moon?.22:.6)|0;for(let i=0;i<26;i++){const y=top+5+i*2,w=(3+hash(i+(t*3|0)*31)*11)|0;if(hash(i*7+(t*4|0))>.35)R('#fff3c4',sx-w/2+Math.sin(t*2+i)*4,y,w,1)}
  for(let i=0;i<W/13;i++){const q=hash(i*17+(t*1.5+hash(i)*9|0)*71);if(q>.45)R(shade(p.sea[0],.35),i*13+q*10,top+7+hash(i*3)*34,4+q*6,1)}
  // a dolphin clears the surface every so often
  const d=(t%13)/2.2;if(d<1&&!still){const x=W*(.28+hash(t/13|0)*.4)+d*70|0,y=top+8-Math.sin(d*Math.PI)*34|0;c.save();c.translate(x,y);c.scale(-1,1);c.rotate((.5-d)*1.5);c.drawImage(l.dolph,-9,-4);c.restore();if(d<.14||d>.86)for(let i=0;i<9;i++)R('#eafcff',x-10+i*2.4,top-2-hash(i+(t*12|0))*8,2,2)}}
 if(top>-4){for(let x=0;x<W;x+=4){const q=Math.round(Math.sin(x*.09+t*1.6)*1.6);R('#eafcff',x,top+q,4,2);R(p.sea[0],x,top+q+2,4,2);if((x>>2)%3===0)R('#c9f2f8',x+(t*6|0)%4,top+q+4,3,1)}
  // boat holding the cable
  const y=top+Math.round(Math.sin(bx*.09+t*1.6)*1.6);R(INK,bx-35,y-13,70,2);for(let i=0;i<11;i++){const w=66-i*2;R(INK,bx-w/2-1,y-11+i,w+2,1);R(i<3?'#f4ecd8':p.bell[0],bx-w/2,y-11+i,w,1)}R(INK,bx-27,y-29,22,17);R('#f4ecd8',bx-26,y-28,20,15);R('#7cc8e8',bx-23,y-25,6,6);R('#7cc8e8',bx-14,y-25,6,6);R(INK,bx+9,y-37,3,25);R(INK,bx-1,y-37,13,3);R(p.bell[1],bx-20,y-35,7,7);R(INK,bx-34,y-30,1,17);for(let i=0;i<9;i++)R(i<5?p.bell[0]:p.bell[2],bx-33+i,y-30+Math.round(Math.sin(t*5-i*.7)),1,5);if((t*1.6|0)&1)R('#ff5a4a',bx+9,y-39,3,2);for(const q of[-14,0,14])R(INK,bx+q-1,y-8,3,3);if(!still)for(let i=0;i<4;i++){const s=(t*.5+i/4)%1;c.globalAlpha=.6*(1-s);R('#fff8ea',bx-18+s*12,y-38-s*20,2+s*4,2+s*3)}c.globalAlpha=1}
 // light shafts near the surface
 if(top>-260){for(let i=0;i<7;i++){c.globalAlpha=.05+.05*Math.sin(t*.5+i*1.9)**2;const x=(hash(i+70)*W+Math.sin(t*.2+i)*12)|0;for(let y=Math.max(0,top+4);y<Math.min(H,top+220);y+=4)R('#fff',x-(y-top)*.35,y,14+(y-top)*.1,4)}c.globalAlpha=1}
 // specks drifting in the water; deep down some of them glow
 for(let i=0;i<W*H/1500;i++){const z=.5+hash(i+300)*.5,y=(((hash(i+400)*H-depth*K*z+t*3*z)%H)+H)%H|0,x=(hash(i+500)*W+Math.sin(t*.4+i)*6+W)%W|0;if(y<top+12)continue;const m=(y-top)/K,g=m>3800&&hash(i+600)>.6;if(g){if(Math.sin(t*1.8+i*2.3)>-.1)R(i&1?'#7fe0f0':'#b8f5c0',x,y,1+(i%3===0),1+(i%3===0))}else{c.globalAlpha=.35;R('#dff4ff',x,y,1,1);c.globalAlpha=1}}
 // the big ones, each at its own depth
 for(const[s,m,v,k]of[[l.turtle,430,7,0],[l.whale,1150,5,.8],[l.manta,1900,9,0],[l.turtle,2300,-6,0],[l.whale,3300,-4,.55],[l.manta,4700,-8,.6]]){const y=top+m*K+Math.sin(t*.7+m)*4|0;if(y<-20||y>H)continue;const x=((m*3+t*v)%(W+160)+W+160)%(W+160)-80|0;if(k)c.globalAlpha=k;c.save();c.translate(x,y);if(v>0&&s!==l.manta)c.scale(-1,1);c.drawImage(s,-s.width/2|0,0,s.width,s===l.manta?s.height+Math.round(Math.sin(t*3)*1.4):s.height);c.restore();c.globalAlpha=1}
 // wildlife, one per 26px of depth
 const a=Math.floor(-top/26)-2,b=Math.ceil((H-top)/26);
 for(let i=Math.max(1,a);i<=b;i++){const h=hash(i*7+p.id.length*131),h2=hash(i*13+5),y=top+i*26+(hash(i*3)*16|0),m=i*26/K,d=h2>.5?1:-1,sp=4+h*9,x=((h*(W+90)+d*sp*t)%(W+90)+W+90)%(W+90)-45|0;
  let s;if(h2>.62)s=DRS[p.drift][i%DRS[p.drift].length];else if(m<2200)s=l.fish[i&3];else if(m<4200)s=h>.5?l.jelly:l.squid;else s=h>.45?l.ang:l.jelly;
  const n=h2>.62?4:m<2200&&h>.6?4:1,bob=Math.sin(t*1.4+i)*2|0;
  for(let k=0;k<n;k++){const xx=x+k*(s.width+5)-(k&1)*3,yy=y+bob+(k*7%11);if(d>0&&s!==l.jelly&&h2<=.62){c.save();c.translate(xx+s.width,yy);c.scale(-1,1);c.drawImage(s,0,0);c.restore()}else if(s===l.jelly){const q=Math.sin(t*3+i)>.2?1:0;c.drawImage(s,xx-q,yy+q,s.width+q*2,s.height-q)}else c.drawImage(s,xx,yy)}
  if(s===l.ang){c.globalAlpha=.16;{const gx=x+(d>0?3:7)|0,g=y+bob;R('#ffe98a',gx-2,g-4,5,9);R('#ffe98a',gx-4,g-2,9,5)};c.globalAlpha=1}}
 // rock walls
 for(let y=-(((-top%5)+5)%5);y<H;y+=5){const r=Math.round((y-top)/5);if(y<top+8)continue;const g=Math.min(1,(y-top)/90),n=r*.11,w=(9+Math.sin(n)*6+Math.sin(n*2.7)*4+hash(r)*5)*g|0,w2=(11+Math.cos(n*.9)*7+Math.sin(n*2.1)*4+hash(r+999)*5)*g|0;
  R(p.rock,0,y,w,5);R(p.rock2,w-2,y,2,4);R(p.rock,W-w2,y,w2,5);R(p.rock2,W-w2,y,2,4);R(l.rk[0],0,y+(r&1),w*.45,2);R(l.rk[0],W-w2*.45,y+(r&1),w2,2);if(r%3===0){R(l.rk[1],w*.5,y+1,3,1);R(l.rk[1],W-w2*.6,y+2,3,1)}if(r%11===0){R(p.rock2,w-1,y,7,2);R(l.rk[0],w-1,y+2,5,1)}if(r%13===5){R(p.rock2,W-w2-6,y,7,2);R(l.rk[0],W-w2-4,y+2,5,1)}
  // kelp up top, crystals further down
  const dm=(y-top)/K;if(dm<3600&&hash(r*4+1)>.9){const L=hash(r*8)>.5,n=9+hash(r)*9|0;for(let i=0;i<n;i++){const o=Math.sin(t*1.3+r+i*.35)*(i*.28)|0,x=L?w-1+o+1:W-w2-3+o;R(i&1?'#4a9a5a':'#3a7f52',x,y-i*3,2,3);if(i%2)R('#6cbf6a',x+(i&2?2:-2),y-i*3,2,1)}}
  else if(dm>3900&&hash(r*4+1)>.93){const L=hash(r*8)>.5,x=L?w-1:W-w2-5,g=['#7fe0f0','#c88af0','#8fdc9a'][r%3<0?0:r%3],on=.5+.5*Math.sin(t*1.5+r);glow(c,g,x+3,y,9,.08+.1*on);R(INK,x,y-7,6,9);R(g,x+1,y-6,2,8);R(shade(g,-.35),x+3,y-4,2,6);R('#fff',x+1,y-6,1,2)}
  // a vent bubbling out of the rock
  if(!still&&r%29===7)for(let i=0;i<6;i++){const s=(t*.35+i/6+hash(r))%1;R('#d8f6ff',w+2+Math.sin(s*9+i)*2,y-s*46,1+(i&1),1+(i&1))}
  if(hash(r*5)>.86){const q=hash(r*9)>.5?'#f08aa8':'#8fdc6a',cc=(y-top)/K>4000?'#7fe0f0':q;R(cc,w,y-4,2,6);R(cc,w+3,y-1,2,3)}if(hash(r*6+2)>.88){const cc=(y-top)/K>4000?'#c88af0':'#ffb05a';R(cc,W-w2-2,y-5,2,7);R(cc,W-w2-5,y-2,2,4)}}
 // depth marks every 500 m
 for(let m=500*Math.max(1,Math.floor((-top)/K/500));m<(H-top)/K;m+=500){const y=top+m*K|0;R('#fff',22,y,8,1);[...String(m)].forEach((g,j)=>[...DIG[g]].forEach((o,q)=>o==='1'&&R('#fff',33+j*4+q%3,y-2+(q/3|0),1,1)))}
 if(floor){const y=top+7000*K+32|0;if(y<H){R('#d8c090',0,y,W,3);R('#a88a5c',0,y+3,W,H);for(let i=0;i<W/14;i++)R('#8a6f48',i*14+hash(i)*9,y+7+hash(i+50)*30,4,1);R(INK,bx+40,y-12,24,14);R('#8a5a34',bx+41,y-11,22,12);R('#ffc24d',bx+41,y-7,22,2);R('#ffc24d',bx+50,y-8,4,5)}}
 // cable, beam, bell
 const sw=still?0:Math.sin(t*.9)*2|0;R(INK,bx-1,Math.max(0,top-36),2,by-27-Math.max(0,top-36));
 if(depth>1200){c.globalAlpha=Math.min(.13,(depth-1200)/12000);for(let y=0;y<70;y+=2)R('#fff6c0',bx+sw-8-y*.5,by+26+y,16+y,2);c.globalAlpha=1}
 c.drawImage(l.bell,bx-22+sw,by-27);THEME.hat(c,bx+sw+1,by-17);
 if(t%4.3<.16&&!still){R('#e8794f',bx-4+sw,by-2,3,3);R('#e8794f',bx+1+sw,by-2,3,3)}{const on=(t*1.4|0)&1;R(INK,bx-2+sw,by-31,5,4);R(on?'#ff6a55':'#7c2a24',bx-1+sw,by-30,3,3);if(on)glow(c,'#ff6a55',bx+sw,by-29,7,.16)}
}
return{scene,look,mk,dith,hash,still,K,reset(){PACKS.forEach(p=>{if(p._l)p._l.sky._p=p._l.sea._p=null})}};
})();
