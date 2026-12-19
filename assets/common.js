// Shared by every page: icons, sound, popups and the account button.
// Pages use UI.onUser(fn), UI.openLogin(), UI.beep(notes), UI.icon(name).
window.UI=(()=>{
const $=id=>document.getElementById(id);
document.body.insertAdjacentHTML('beforeend',`<dialog id="pop" aria-labelledby="gt"><form id="gate"><div class="dh"><h2 id="gt">Log in</h2><button type="button" class="btn ic x" aria-label="Close"></button></div>
 <label>Email<input id="em" type="email" autocomplete="email" maxlength="200" required></label>
 <p id="scn" hidden>Do not put your school email unless you are certain you can receive codes.</p>
 <label id="unl" hidden>Username (shows on the leaderboard)<input id="un" autocomplete="nickname" maxlength="24"></label>
 <label>Password<input id="pw" type="password" autocomplete="current-password" minlength="8" maxlength="200" required></label>
 <label class="ck" id="agel" hidden><input id="age" type="checkbox"><span>I am 13 or older and I agree to the <a href="rules.html" target="_blank">rules</a>, the <a href="terms.html" target="_blank">terms</a> and the <a href="privacy.html" target="_blank">privacy policy</a></span></label>
 <p id="ge" role="alert"></p>
 <div class="row"><button class="btn gold" id="gb">LOG IN</button><button class="btn" type="button" id="gs">MAKE AN ACCOUNT</button></div><button class="lk" type="button" id="fg" hidden>Forgot password?</button></form></dialog>
<dialog id="acct"><div class="dh"><h2 id="an"></h2><button type="button" class="btn ic x" aria-label="Close"></button></div><p id="ae"></p><p id="ab"></p><p id="bnd" hidden></p><a class="btn gold" id="adm" href="admin.html" hidden></a><button class="btn" type="button" id="sgo" hidden>SUGGEST SOMETHING</button><button class="btn" type="button" id="vgo" hidden>VERIFY MY EMAIL</button><button class="btn" type="button" id="pgo">PATCH NOTES</button><p id="aerr" role="alert"></p><div class="row"><button class="btn grey" id="out">LOG OUT</button></div><button class="lk" type="button" id="del">Delete my account</button><p class="lg3"><a href="rules.html" target="_blank">Rules</a>, <a href="terms.html" target="_blank">Terms</a>, <a href="privacy.html" target="_blank">Privacy policy</a></p></dialog>
<dialog id="ban" class="lock" aria-labelledby="bat"><div class="dh"><h2 id="bat"></h2></div><p id="bak"></p><dl id="bai"></dl><form id="baf"><h3>Appeal it</h3><label>Tell the owners why it should end<textarea id="bab" rows="4" minlength="10" maxlength="1000" required></textarea></label><p class="er" id="bae" role="alert"></p><div class="row"><button class="btn gold" id="bas">SEND APPEAL</button></div></form><div id="baa" hidden><h3>Your appeal</h3><p id="bawt" role="status"></p><p id="baq"></p></div><div class="row"><button class="btn gold" type="button" id="bac">KEEP PLAYING</button><button class="btn gold" type="button" id="bal">LOG IN</button><button class="btn grey lo" type="button" id="bao">LOG OUT</button></div><p class="lg3"><a href="rules.html" target="_blank">Rules</a>, <a href="terms.html" target="_blank">Terms</a>, <a href="privacy.html" target="_blank">Privacy policy</a></p></dialog>
<dialog id="cls" class="lock" aria-labelledby="clt"><div class="dh"><h2 id="clt"></h2></div><p id="clp"></p><div class="row"><a class="btn gold" id="clg" href="games.html">OTHER GAMES</a><button class="btn" type="button" id="cll">STAFF LOG IN</button></div></dialog>
<dialog id="note" aria-labelledby="not"><div class="dh"><h2 id="not"></h2></div><p id="nop"></p><div class="row"><button class="btn gold" type="button" id="nok">OK</button></div></dialog>
<dialog id="agr" class="lock" aria-labelledby="agt"><form id="agf"><div class="dh"><h2 id="agt">Read this first</h2></div><p>There are rules, terms and a privacy policy now. You have to agree to them to use your account.</p><ul class="pl"><li><b>Rules:</b> no cheating, no bad usernames, no being a jerk.</li><li><b>Terms:</b> how the site works, and what happens if you break the rules.</li><li><b>Privacy policy:</b> what gets saved, like your IP address and your answers, and who can see it.</li></ul><p class="lg3"><a href="rules.html" target="_blank">Rules</a>, <a href="terms.html" target="_blank">Terms</a>, <a href="privacy.html" target="_blank">Privacy policy</a></p><label class="ck"><input id="agc" type="checkbox" required><span>I am 13 or older, I read them, and I agree to all three</span></label><p class="er" id="age2" role="alert"></p><div class="row"><button class="btn gold" id="agb">I AGREE</button><button class="btn grey lo" type="button">LOG OUT</button></div></form></dialog>
<dialog id="ver" class="lock" aria-labelledby="vet"><form id="vef"><div class="dh"><h2 id="vet">Verify your email</h2><button type="button" class="btn ic x" id="vecx" aria-label="Close"></button></div><p>We send a code to <b id="vem"></b> to make sure it is real.</p><div class="row"><button class="btn gold" type="button" id="veg">SEND THE CODE</button></div><div id="vec" hidden><label>Code<input id="vei" inputmode="numeric" autocomplete="one-time-code" maxlength="12" pattern="[0-9 ]{6,12}" title="The number from the email" required></label><div class="row"><button class="btn gold" id="veb">VERIFY</button></div></div><p class="er" id="vee" role="alert"></p><p id="veh">Not your real email? Log out and make a new account, or ask an owner to verify you.</p><div class="row"><button class="btn grey lo" type="button" id="velo">LOG OUT</button></div></form></dialog>
<dialog id="pn" aria-labelledby="pnt"><div class="dh"><h2 id="pnt">Patch notes</h2><button type="button" class="btn ic x" aria-label="Close"></button></div><div id="pnl2"></div><div class="row"><button class="btn gold" type="button" id="pno">GOT IT</button></div></dialog>
<dialog id="upd" aria-labelledby="upt"><div class="dh"><h2 id="upt">New version out</h2></div><p>This page is out of date. Reload to keep going. Your progress is saved.</p><div class="row"><button class="btn gold" type="button" id="upb">RELOAD</button></div></dialog>
<dialog id="sug" aria-labelledby="sgt"><form id="sgf"><div class="dh"><h2 id="sgt">Suggest something</h2><button type="button" class="btn ic x" aria-label="Close"></button></div><label>Topic<input id="sgh" minlength="3" maxlength="60" autocomplete="off" required></label><label>Your idea<textarea id="sgb" rows="5" minlength="10" maxlength="1000" required></textarea></label><p id="sge" role="status"></p><div class="row"><button class="btn gold" id="sgs">SEND IT</button></div></form><div id="sgm" hidden><h3>What you sent</h3><ul class="list cars" id="sgl"></ul></div></dialog>
<dialog id="vfy" aria-labelledby="vt"><form id="vf"><div class="dh"><h2 id="vt">Check your email</h2><button type="button" class="btn ic x" aria-label="Close"></button></div><p>We sent a code to <b id="vm"></b>. Look in spam too.</p><label>Code<input id="vc" inputmode="numeric" autocomplete="one-time-code" maxlength="12" pattern="[0-9 ]{6,12}" title="The number from the email" required></label><p id="ve" role="alert"></p><div class="row"><button class="btn gold" id="vb">CONFIRM</button><button class="btn" type="button" id="vr">SEND AGAIN</button></div><button class="lk" type="button" id="vx">Wrong email?</button></form></dialog>
<dialog id="bta" aria-labelledby="btt"><div class="dh"><h2 id="btt">Join the beta</h2><button type="button" class="btn ic x" aria-label="Close"></button></div><form id="btf"><p>Rarebit is in beta, so you need to be accepted before you can make an account.</p><label>Email<input id="bte" type="email" autocomplete="email" maxlength="200" required></label><p>Use the email you want your account on. Do not put your school email unless you are certain you can receive codes.</p><label>Discord username (optional)<input id="btd" maxlength="40" autocomplete="off"></label><label>What will you play on?<select id="btv"><option value="phone">Phone or tablet</option><option value="computer">Computer</option><option value="both">Both</option></select></label><label>Why do you want to test it?<textarea id="btw" rows="4" minlength="20" maxlength="600" required></textarea></label><label class="ck"><input id="btc" type="checkbox" required><span>I am 13 or older, and the owners can read this. <a href="privacy.html" target="_blank">Privacy policy</a></span></label><p class="er" id="btr" role="alert"></p><div class="row"><button class="btn gold" id="bts">APPLY</button></div></form><div id="btm" hidden><p id="btx" role="status"></p><p id="bty"></p><button class="lk" type="button" id="bto">Apply with another email</button></div><div class="row"><button class="btn" type="button" id="btg">I GOT ACCEPTED</button><button class="btn grey" type="button" id="btl">LOG IN</button></div></dialog>
<dialog id="npw"><form id="npf"><div class="dh"><h2>New password</h2><button type="button" class="btn ic x" aria-label="Close"></button></div><label>New password<input id="np" type="password" autocomplete="new-password" minlength="8" maxlength="200" required></label><p id="ne" role="alert"></p><div class="row"><button class="btn gold">SAVE IT</button></div></form></dialog>`);
const IC={
 on:['.....#......','....##..#...','...###...#..','######.#..#.','######..#.#.','######..#.#.','######..#.#.','######.#..#.','...###...#..','....##..#...','.....#......'],
 off:['.....#......','....##......','...###......','######.#...#','######..#.#.','######...#..','######..#.#.','######.#...#','...###......','....##......','.....#......'],
 sun:['.....##.....','.#...##...#.','..#......#..','....####....','...######...','##.######.##','##.######.##','...######...','....####....','..#......#..','.#...##...#.','.....##.....'],
 moon:['....####....','..####......','.####.......','.###.....#..','####....###.','####.....#..','####........','#####.......','.#####....#.','.##########.','..########..','....####....'],
 user:['....####....','...######...','...######...','...######...','...######...','....####....','............','..########..','.##########.','############','############'],
 train:['.##.....###.','.##.....###.','####.##.#.#.','#########.#.','############','############','############','.##..##..##.','####.##.####','.##......##.'],
 bars:['.........##.','.........##.','.....##..##.','.....##..##.','.....##..##.','.##..##..##.','.##..##..##.','.##..##..##.','.##..##..##.','............','############'],
 help:['...######...','..########..','..##....##..','........##..','.......###..','.....####...','.....###....','.....##.....','............','.....##.....','.....##.....'],
 x:['##......##','###....###','.###..###.','..######..','...####...','...####...','..######..','.###..###.','###....###','##......##']};
const icon=k=>{const g=IC[k],w=g[0].length;return`<svg class="i" viewBox="0 ${(g.length-w)/2} ${w} ${w}" aria-hidden="true">${g.map((r,y)=>r.replace(/#+/g,(m,x)=>`<path d="M${x} ${y}h${m.length}v1h-${m.length}z"/>`).replace(/\./g,'')).join('')}</svg>`};
IC.home=['.....##.....','....####....','...######...','..########..','.##########.','############','..########..','..###..###..','..###..###..','..###..###..'];
IC.list=['##.#########','##.#########','............','............','##.#########','##.#########','............','............','##.#########','##.#########'];
IC.note=['.....######.','.....######.','.....##..##.','.....##..##.','.....##..##.','.....##..##.','..#####..##.','.######.###.','.######.###.','..####..##..'];
IC.chat=['.##########.','############','############','##..##..####','##..##..####','############','############','.##########.','..###.......','..##........'];
IC.bulb=['....####....','...#....#...','..#......#..','..#..##..#..','..#..##..#..','...#.##.#...','....####....','....####....','............','....####....','.....##.....'];
IC.heart=['.###....###.','#####..#####','############','############','############','.##########.','..########..','...######...','....####....','.....##.....'];
IC.pad=['............','..########..','.##########.','###.####.###','##...##.#.##','###.####.###','############','####....####','###......###','.#........#.'];
document.querySelectorAll('svg[data-i]').forEach(e=>e.outerHTML=icon(e.dataset.i));
document.querySelectorAll('.x').forEach(b=>{b.innerHTML=icon('x');b.onclick=()=>b.closest('dialog').close()});
// click outside a popup closes it
document.querySelectorAll('dialog').forEach(d=>d.onclick=e=>{if(e.target!==d)return;const b=d.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)d.close()});
// ---------- sound ----------
let mute=false,ac=null;try{mute=localStorage.getItem('site-mute')==='1'}catch(e){}
function beep(notes,type='square'){if(mute)return;try{ac=ac||new AudioContext();let t=ac.currentTime;for(const[f,d]of notes){const o=ac.createOscillator(),g=ac.createGain();o.type=type;o.frequency.value=f;g.gain.setValueAtTime(.05,t);g.gain.exponentialRampToValueAtTime(.001,t+d);o.connect(g).connect(ac.destination);o.start(t);o.stop(t+d);t+=d*.8}}catch(e){}}
const sndUI=()=>{if(!$('snd'))return;$('snd').innerHTML=icon(mute?'off':'on');$('snd').setAttribute('aria-pressed',!mute)};
if($('snd'))$('snd').onclick=()=>{mute=!mute;try{localStorage.setItem('site-mute',mute?'1':'0')}catch(e){}sndUI();beep([[660,.1]])};sndUI();


// ---------- account ----------
const RANK=u=>u&&u.role?u.role==='owner'?'owner':'staff':'';
let user=null,ready=false,signing=false,working=false,subs=[];
const ui={icon,beep,summary:()=>'',beforeLogout(){},get user(){return user},get ready(){return ready},get rank(){return RANK(user)},busy:()=>false,game:()=>'',info:{},onInfo(f){infoF.push(f);f(ui.info)},loadInfo:()=>loadInfo(),notes,suggest,boss,onUser(f){subs.push(f);if(ready)f(user)},openLogin};
function gateUI(){$('gt').textContent=signing?'Make an account':'Log in';$('gb').textContent=signing?'MAKE ACCOUNT':'LOG IN';gsText();$('unl').hidden=$('scn').hidden=!signing;signing?$('em').setAttribute('aria-describedby','scn'):$('em').removeAttribute('aria-describedby');$('un').required=$('age').required=signing;$('agel').hidden=!signing;$('fg').hidden=signing||!API.cloud;$('pw').autocomplete=signing?'new-password':'current-password';$('ge').textContent=''}
const beta=()=>!!(API.beta&&info.beta&&info.beta.on),ticket=()=>keep('beta-ticket');
const gsText=()=>{$('gs').textContent=signing?'I HAVE ONE':beta()?ticket()?'MY APPLICATION':'JOIN THE BETA':'MAKE AN ACCOUNT'};
function openLogin(){gsText();if(!$('pop').open){$('ge').textContent='';$('pop').showModal();$('em').focus()}}
function setUser(u){user=u;ready=true;banNote();document.body.dataset.rank=RANK(u);if(u&&$('pop').open)$('pop').close();$('pw').value='';const w=$('who');if(w){w.classList.toggle('gold',!u);w.classList.toggle('grey',!!u);w.title=u?'Logged in as '+u.name:'Log in';let t=document.getElementById('rk');if(t)t.remove();if(RANK(u)&&document.body.classList.contains('site')){t=document.createElement('a');t.id='rk';t.className='btn rk';t.href='admin.html';t.textContent=RANK(u)==='owner'?'OWNER':'STAFF';t.title='Open the panel';w.before(t)}}bossOff();subs.forEach(f=>f(u))}
$('gs').onclick=()=>{if(!signing&&beta())return openBeta();signing=!signing;gateUI();$('em').focus()};
// ---------- beta applications ----------
async function openBeta(){$('pop').close();$('btr').textContent='';$('btf').hidden=false;$('btm').hidden=true;$('btg').hidden=false;$('btg').className='btn';$('btg').textContent='I GOT ACCEPTED';if(!$('bta').open)$('bta').showModal();const t=ticket();if(!t)return;
 try{const a=await API.beta.mine(t);if(!a){keep('beta-ticket',null);return}if(ticket()===t)drawBeta(a)}catch(e){$('btr').textContent=e.message}}
function drawBeta(a){$('btf').hidden=true;$('btm').hidden=false;const ok=a.status==='accepted';$('btx').textContent=ok?a.joined?'You already made your account. Log in with it.':'You are in! Make your account now.':a.status==='declined'?'Not this time. You can make an account once the full version is out.':'Sent. An owner still has to read it. Come back here to check.';$('bty').textContent=(a.reply?'They said: '+a.reply+' ':'')+'You applied with '+a.email+'.';$('btg').className='btn gold';$('btg').textContent='MAKE ACCOUNT';$('btg').hidden=!ok||!!a.joined;if(ok)$('em').value=a.email}
$('btf').onsubmit=async e=>{e.preventDefault();if($('bts').disabled)return;$('bts').disabled=true;$('btr').textContent='One sec…';try{const m=$('bte').value.trim().toLowerCase();keep('beta-ticket',await API.beta.apply(m,$('btd').value,$('btv').value,$('btw').value));$('btf').reset();$('btr').textContent='';drawBeta({status:'open',email:m,reply:''})}catch(x){$('btr').textContent=x.message}$('bts').disabled=false};
$('bto').onclick=()=>{keep('beta-ticket',null);openBeta()};
$('btg').onclick=()=>{$('bta').close();signing=true;gateUI();openLogin()};$('btl').onclick=()=>{$('bta').close();signing=false;gateUI();openLogin()};
$('gate').onsubmit=async e=>{e.preventDefault();if(working)return;working=true;$('gb').disabled=$('gs').disabled=true;$('ge').textContent='One sec…';
 try{if(signing&&info.signups===false)throw Error('New accounts are closed right now.');const f={email:$('em').value,name:$('un').value,password:$('pw').value},u=await(signing?API.signup(f):API.login(f));signing=false;gateUI();setUser(u)}catch(err){if(err.verify)askCode(err.verify,$('pw').value);else $('ge').textContent=err.message||'That did not work. Try again.'}
 working=false;$('gb').disabled=$('gs').disabled=false};
// the code that proves an email is real
let vmail='',vpass='',vwait=0,stale='';
const vtick=()=>{const s=Math.ceil((vwait-Date.now())/1000);$('vr').disabled=s>0;$('vr').textContent=s>0?'SEND AGAIN, '+s:'SEND AGAIN';if(s>0)setTimeout(vtick,500)};
function askCode(mail,pass){vmail=mail;vpass=pass;$('vm').textContent=mail;$('vc').value='';$('ve').textContent='';$('ge').textContent='';$('pop').close();$('vfy').showModal();$('vc').focus();vwait=Date.now()+60000;vtick()}
$('vf').onsubmit=async e=>{e.preventDefault();if($('vb').disabled)return;$('vb').disabled=true;$('ve').textContent='One sec…';try{const u=await API.verify(vmail,$('vc').value,vpass);vpass='';signing=false;gateUI();$('vfy').close();setUser(u)}catch(x){$('ve').textContent=x.message}$('vb').disabled=false};
$('vr').onclick=async()=>{vwait=Date.now()+60000;vtick();try{await API.resend(vmail);$('ve').textContent='Sent. Use the newest one.'}catch(x){$('ve').textContent=x.message}};
$('vx').onclick=()=>{$('vfy').close();signing=true;gateUI();openLogin()};
if($('who'))$('who').onclick=()=>{if(!user)return openLogin();$('an').textContent=user.name;$('ae').textContent=user.email;$('ab').textContent=ui.summary();$('adm').hidden=!user.role;$('adm').textContent=RANK(user)==='owner'?'OWNER PANEL':'STAFF PANEL';$('sgo').hidden=!API.ideas;$('bnd').hidden=!user.banned;$('bnd').textContent='You are banned from the leaderboard.'+(user.reason?' Reason: '+user.reason:'');$('vgo').hidden=user.verified!==false;$('aerr').textContent='';$('acct').showModal()};
$('out').onclick=async()=>{ui.beforeLogout();try{await API.logout()}catch(e){}$('acct').close();setUser(null)};
// ---------- suggestions ----------
async function suggest(){if(!user)return openLogin();$('acct').close();$('sge').textContent='';if(!$('sug').open)$('sug').showModal();$('sgh').focus();mine()}
async function mine(){try{const l=await API.ideas.mine();$('sgm').hidden=!l.length;$('sgl').replaceChildren(...l.map(x=>{const li=document.createElement('li'),e=(t,v)=>Object.assign(document.createElement(t),{textContent:v});li.append(e('b',x.topic),e('span',{new:'Waiting',accepted:'ACCEPTED',declined:'Declined'}[x.status]||''),e('em',x.body));return li}))}catch(e){}}
$('sgo').onclick=suggest;
$('sgf').onsubmit=async e=>{e.preventDefault();if($('sgs').disabled)return;$('sgs').disabled=true;$('sge').textContent='One sec…';try{await API.ideas.send($('sgh').value,$('sgb').value);$('sgf').reset();$('sge').textContent='Sent. You can see the answer down here later.';mine()}catch(x){$('sge').textContent=x.message}$('sgs').disabled=false};
// ---------- owner menu inside the games ----------
let bx=null,bg=null;
function bossOff(){if(bx){bx.remove();bx=null}}
function boss(g){
 if(RANK(user)!=='owner')return bossOff();bg=g;
 if(!bx){bx=document.createElement('details');bx.id='om';bx.className='px';bx.innerHTML='<summary>OWNER MENU</summary><form><label><span class="rn">Round</span><input name="round" inputmode="numeric"></label><label><span class="sn"></span><input name="score" inputmode="numeric"></label><label>Time left (sec)<input name="time" inputmode="numeric"></label><label>Next answer counts as<select name="next"></select></label><p role="status"></p><button class="btn gold">SET IT</button></form>';
  try{bx.open=localStorage.getItem('owner-menu')!=='0'&&innerWidth>860}catch(e){}bx.ontoggle=()=>{try{localStorage.setItem('owner-menu',bx.open?'1':'0')}catch(e){}};
  const f=bx.querySelector('form'),say=t=>bx.querySelector('p').textContent=t;f.next.append(new Option('Whatever it is worth',-1),...g.tiers.map((t,i)=>new Option(t,i)));bx.querySelector('.sn').textContent=g.score;
  f.oninput=e=>{e.target.dataset.mine='1'};
  f.onsubmit=e=>{e.preventDefault();const v={next:+f.next.value},now=bg.get();if(!now)return;for(const k of['round','score','time']){if(!f[k].dataset.mine)continue;const s=f[k].value.trim();if(!/^\d{1,8}$/.test(s))return say('Whole numbers only.');v[k]=+s}
   if(v.round!==undefined&&(v.round>now.most||now.most===7&&v.round<1))return say(now.most===7?'Rounds go from 1 to 7.':'That round is too high.');if(v.score%5)return say('Scores go in steps of 5.');if(v.time>3600)return say('An hour is the most.');
   for(const i of f.elements)delete i.dataset.mine;bg.set(v);say('Set. This run stays off the leaderboard.');boss(bg)};
  setInterval(()=>{if(bx&&bx.isConnected&&bx.open)fill()},500);document.body.append(bx)}
 fill()}
function fill(){const v=bg.get(),f=bx.querySelector('form');if(!v)return;for(const k of['round','score','time','next'])if(!f[k].dataset.mine&&document.activeElement!==f[k])f[k].value=v[k];bx.querySelector('.rn').textContent=v.most===7?'Round (1 to 7)':'Answers so far'}
// ---------- things that block the site: bans, agreeing to the rules, verifying an email ----------
// The database checks all of this too. These popups only explain it.
const LEGALPAGE=/(rules|terms|privacy)(\.html)?$/.test(location.pathname),LOCKS=['cls','ban','agr','ver'];
// ---------- switches from the control room ----------
let info={},infoF=[],stamp;try{info=JSON.parse(localStorage.getItem('site-info'))||{}}catch(e){}
if(!API.site)info={};
function useInfo(i){info=i||{};ui.info=info;gsText();if(!beta()&&$('bta').open)$('bta').close();const b=info.banner,on=!!(b&&b.on&&b.text);let e=$('bnr');if(!e&&on){e=document.createElement('p');e.id='bnr';e.setAttribute('role','status');document.querySelector('header').after(e)}if(e){e.hidden=!on;e.textContent=on?b.text:''}for(const f of infoF)f(info)}
const loadInfo=()=>{if(API.site)API.site().then(i=>{useInfo(i);const n=i.reload||0;if(stamp===undefined)stamp=n;else if(n!==stamp&&!stale)stale='r'+n}).catch(()=>{})};
const shut=()=>{const g=ui.game?ui.game():'';if(user&&user.boss)return'';if(info.closed&&info.closed.on&&!RANK(user))return'all';return g&&(info.off||[]).includes(g)?'game':''};
$('cll').onclick=()=>{$('cls').close();signing=false;gateUI();openLogin()};$('cls').addEventListener('cancel',e=>e.preventDefault());
let nid=null;$('note').onclick=null;$('note').addEventListener('cancel',e=>e.preventDefault());
$('nok').onclick=()=>{$('note').close();if(!nid)return;if(nid.m){const id=nid.m;if(user)user.message=null;API.readMessage(id).then(()=>API.recheck()).catch(()=>{})}else keep('popup-seen',String(nid.p));nid=null};
function tellNote(){const m=user&&user.message,p=info.popup;if(m){nid={m:m.id};$('not').textContent='Message from the owner';$('nop').textContent=m.body}else if(p&&p.text&&keep('popup-seen')!==String(p.id)){nid={p:p.id};$('not').textContent=p.title||'Heads up';$('nop').textContent=p.text}else return false;$('note').showModal();return true}
const keep=(k,v,st=localStorage)=>{try{v===undefined?0:v===null?st.removeItem(k):st.setItem(k,v);return st.getItem(k)}catch(e){return null}};
const offSite=b=>!!b&&b.kind&&b.kind!=='soft';
let wantVer=false,drawnBan='';
// remembers a ban on this device, so logging out does not get around it
function banNote(){if(user)keep('ban-note',offSite(user.ban)?JSON.stringify({kind:user.ban.kind,until:user.ban.until}):null)}
function noted(){try{const n=JSON.parse(keep('ban-note'));if(!n)return null;if(n.until&&new Date(n.until)<new Date()){keep('ban-note',null);return null}return n}catch(e){return null}}
const softKey=b=>b.at+(b.appeal?b.appeal.status:'');
function need(){if(LEGALPAGE)return'';const z=shut();if(z){if($('pop').open||$('vfy').open)return'';$('clt').textContent=z==='all'?'Closed right now':'This game is off';$('clp').textContent=z==='all'?info.closed.text||'The site is closed for a bit. Come back soon.':'It is switched off for now. Try another one.';$('clg').hidden=z==='all';$('cll').hidden=z!=='all'||!!user;return'cls'}if(!user)return noted()&&!$('pop').open&&!$('vfy').open?'ban':'';const b=user.ban;
 if(b&&b.until&&new Date(b.until)<new Date()){user.ban=null;user.banned=false;banNote();API.recheck();return''}
 if(offSite(b))return'ban';if(!free())return $('agr').open?'agr':$('ver').open?'ver':'';
 if(!user.agreed)return API.agree?'agr':'';if(user.verify||wantVer&&user.verified===false)return'ver';wantVer=false;
 return b&&b.kind&&keep('soft-seen',undefined,sessionStorage)!==softKey(b)?'ban':''}
function gate(){const n=need();for(const k of LOCKS)if(k!==n&&$(k).open)$(k).close();if(!n)return false;
 if(!$(n).open){document.querySelectorAll('dialog[open]').forEach(d=>{if(d.id!=='upd')d.close()});if(n==='ver'){$('vem').textContent=user.email;$('vee').textContent='';$('vecx').hidden=$('velo').hidden=$('veh').hidden=false;if(user.verify)$('vecx').hidden=true;else $('velo').hidden=$('veh').hidden=true}if(n==='ban')drawnBan='';$(n).showModal()}
 if(n==='ban')drawBan();return true}
const dayt=t=>new Date(t).toLocaleString('en-US',{month:'long',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit'});
const span=t=>{let m=Math.max(1,Math.ceil((new Date(t)-Date.now())/60000));const d=m/1440|0,h=(m%1440)/60|0;return d?d+(d===1?' day':' days')+(h&&d<7?' '+h+' h':''):h?h+' h '+m%60+' min':m+' min'};
function drawBan(){const b=user?user.ban:noted();if(!b)return;const k=JSON.stringify([b,!!user,b.until?span(b.until):'']);if(k===drawnBan)return;drawnBan=k;const site=offSite(b),a=b.appeal;
 $('bat').textContent=!site?'Leaderboard ban':b.kind==='perm'?'Banned for good':'You are banned';
 $('bak').textContent=!user?'An account on this device is banned from the site. Log in to see why or to appeal.':!site?'Your scores are off the leaderboard. You can still play everything.':b.kind==='perm'?'This account cannot use the site anymore.':'This account cannot use the site until the ban ends.';
 const R=[['Type',{soft:'Soft ban',temp:'Duration ban',perm:'Permanent ban'}[b.kind]]];if(user){R.push(['Reason',b.reason||'No reason written']);R.push(['Since',dayt(b.at)])}R.push(['Ends',b.until?dayt(b.until)+', in '+span(b.until):'Never']);
 $('bai').replaceChildren(...R.flatMap(([x,y])=>[Object.assign(document.createElement('dt'),{textContent:x}),Object.assign(document.createElement('dd'),{textContent:y})]));
 $('baf').hidden=!user||!!a;$('baa').hidden=!a;if(a){$('bawt').textContent=a.status==='open'?'Sent. Waiting for an owner to read it.':a.status==='declined'?'Declined. The ban stays.'+(a.reply?' They said: '+a.reply:''):'Accepted.';$('baq').textContent='You wrote: '+a.body}
 $('bac').hidden=site;$('bal').hidden=!!user;$('bao').hidden=!user||!site}
$('baf').onsubmit=async e=>{e.preventDefault();if($('bas').disabled)return;$('bas').disabled=true;$('bae').textContent='';try{await API.appeal($('bab').value);$('bab').value='';if(user.ban&&!offSite(user.ban))keep('soft-seen',null,sessionStorage)}catch(x){$('bae').textContent=x.message}$('bas').disabled=false};
$('bac').onclick=()=>{if(user&&user.ban)keep('soft-seen',softKey(user.ban),sessionStorage);$('ban').close()};$('bal').onclick=()=>{$('ban').close();openLogin()};
for(const b of document.querySelectorAll('.lo'))b.onclick=()=>$('out').onclick();
for(const k of LOCKS){$(k).addEventListener('cancel',e=>e.preventDefault());$(k).onclick=null}
$('agf').onsubmit=async e=>{e.preventDefault();if($('agb').disabled)return;$('agb').disabled=true;$('age2').textContent='';try{await API.agree();gate()}catch(x){$('age2').textContent=x.message}$('agb').disabled=false};
$('vgo').onclick=()=>{$('acct').close();wantVer=true;gate()};$('vecx').onclick=()=>{wantVer=false;$('ver').close()};
let gw=0;const gtick=()=>{const s=Math.ceil((gw-Date.now())/1000);$('veg').disabled=s>0;$('veg').textContent=s>0?'SEND AGAIN, '+s:$('vec').hidden?'SEND THE CODE':'SEND AGAIN';if(s>0)setTimeout(gtick,500)};
$('veg').onclick=async()=>{gw=Date.now()+60000;gtick();$('vee').textContent='';try{await API.sendCode();$('vec').hidden=false;$('vee').textContent='Sent. Look in spam too.';$('vei').focus()}catch(x){gw=0;$('vee').textContent=x.message}gtick()};
$('vef').onsubmit=async e=>{e.preventDefault();if($('vec').hidden||$('veb').disabled)return;$('veb').disabled=true;$('vee').textContent='One sec…';try{await API.proveCode($('vei').value);$('vei').value='';$('vee').textContent='';wantVer=false;gate()}catch(x){$('vee').textContent=x.message}$('veb').disabled=false};
if(API.onStatus)API.onStatus(()=>{if(user&&user.out){user.out=false;$('out').onclick();return}banNote();gate()});
// ---------- patch notes: pop up once per update, and stay in the account menu ----------
const NL=window.NOTES||[];
function notes(){if($('acct').open)$('acct').close();$('pnl2').replaceChildren(...NL.map(n=>{const s=document.createElement('section'),e=(t,v,c)=>Object.assign(document.createElement(t),{textContent:v,className:c||''});s.append(e('h3',n.date));for(const[k,l]of Object.entries(n.list)){const u=e('ul','','pl');u.append(...l.map(x=>e('li',x)));s.append(e('b',k,'tagk'),u)}return s}));
 if(!$('pn').open)$('pn').showModal();$('pn').scrollTop=0;if(NL[0])try{localStorage.setItem('notes-seen',NL[0].id)}catch(e){}}
$('pgo').onclick=notes;$('pno').onclick=()=>$('pn').close();$('pgo').hidden=!NL.length;
// ---------- version check: an old page has to reload, but never in the middle of a question ----------
const VERSION='7f5603333c';
const free=()=>{try{return!ui.busy()}catch(e){return true}},quietNow=()=>free()&&!document.querySelector('dialog[open]');

async function check(){if(stale||!VERSION||!/^http/.test(location.protocol))return;try{const r=await fetch('assets/version.json?t='+Date.now(),{cache:'no-store'});if(!r.ok)return;const v=(await r.json()).v;
 // already reloaded for this one and still old: a cache is lagging, so do not trap anyone
 if(typeof v==='string'&&v&&v!==VERSION&&sessionStorage.getItem('reloaded')!==v)stale=v}catch(e){}}
$('upd').addEventListener('cancel',e=>e.preventDefault());$('upd').onclick=null;
$('upb').onclick=()=>{ui.beforeLogout();try{sessionStorage.setItem('reloaded',stale)}catch(e){}location.reload()};
useInfo(info);loadInfo();check();setInterval(()=>{if(!document.hidden)loadInfo();check()},60000);document.addEventListener('visibilitychange',()=>{if(!document.hidden){check();loadInfo()}});
let told=/(admin|control)(\.html)?$/.test(location.pathname);
setInterval(()=>{if(document.hidden||!ready)return;if(stale){if(free()&&!$('upd').open)$('upd').showModal();return}
 if(gate())return;
 if(quietNow()&&!/control(\.html)?$/.test(location.pathname)&&tellNote())return;
 if(!told&&quietNow()){told=true;let seen='';try{seen=localStorage.getItem('notes-seen')}catch(e){}if(NL[0]&&seen!==NL[0].id)notes()}},700);
let sure=false;const unsure=()=>{sure=false;$('del').textContent='Delete my account'};
$('del').onclick=async()=>{if(!sure){sure=true;$('del').textContent='Really? This erases your scores for good. Click again.';setTimeout(unsure,6000);return}
 try{await API.remove(user);$('acct').close();setUser(null)}catch(e){$('aerr').textContent=e.message}unsure()};
$('fg').onclick=async()=>{const m=$('em');if(!m.value||!m.checkValidity()){$('ge').textContent='Type your email up top first.';return m.focus()}
 $('ge').textContent='One sec…';try{await API.forgot(m.value);$('ge').textContent='If that email has an account, a reset link is on its way.'}catch(e){$('ge').textContent=e.message}};
if(API.onRecover)API.onRecover(()=>{if(!$('npw').open)$('npw').showModal()});
$('npf').onsubmit=async e=>{e.preventDefault();try{await API.newPassword($('np').value);$('np').value='';$('npw').close()}catch(x){$('ne').textContent=x.message}};
// ---------- ad blocker notice. Does nothing until ads are switched on in config.js ----------
const ads=(window.SITE||{}).ads||{};
if(ads.on&&!/(privacy|donate|admin|404)(\.html)?$/.test(location.pathname)){
 const bait=document.createElement('div');bait.className='adsbox ad-banner ad-placement textads banner-ads pub_300x250';bait.style.cssText='position:absolute;left:-999px;top:0;width:300px;height:250px';bait.innerHTML='&nbsp;';document.body.append(bait);
 setTimeout(()=>{const hit=!bait.isConnected||!bait.offsetHeight||getComputedStyle(bait).display==='none';bait.remove();if(!hit)return;
  const d=document.createElement('dialog');d.id='abk';d.innerHTML='<div class="dh"><h2>Ad blocker on</h2></div><p>The ads are what pays for this site. Turn your blocker off for this page, then press the button.</p><div class="row"><button class="btn gold" type="button">I TURNED IT OFF</button></div>';
  d.querySelector('button').onclick=()=>location.reload();
  if(ads.wall)d.addEventListener('cancel',e=>e.preventDefault());else{const b=document.createElement('button');b.className='btn';b.type='button';b.textContent='KEEP PLAYING';b.onclick=()=>d.close();d.querySelector('.row').append(b)}
  document.body.append(d);d.showModal();if(ads.wall)d.addEventListener('close',()=>d.showModal())},400)}
// numbers jump when they change, and the mascot moves when it talks
const seeing=(id,f)=>{const e=$(id);if(e){let was=e.textContent;new MutationObserver(()=>{if(e.textContent!==was){was=e.textContent;f(e)}}).observe(e,{childList:true,characterData:true,subtree:true})}},again=(e,c)=>{e.classList.remove(c);void e.offsetWidth;e.classList.add(c)};
for(const k of['worth','cars'])seeing(k,e=>again(e,'hit'));seeing('msg',()=>$('face')&&again($('face'),'talk'));
gateUI();
// after the page's own script has registered itself
setTimeout(()=>API.me().catch(()=>null).then(setUser));
return ui;
})();
