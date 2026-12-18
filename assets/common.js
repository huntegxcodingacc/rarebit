// Shared by every page: icons, sound, popups and the account button.
// Pages use UI.onUser(fn), UI.openLogin(), UI.beep(notes), UI.icon(name).
window.UI=(()=>{
const $=id=>document.getElementById(id);
document.body.insertAdjacentHTML('beforeend',`<dialog id="pop" aria-labelledby="gt"><form id="gate"><div class="dh"><h2 id="gt">Log in</h2><button type="button" class="btn ic x" aria-label="Close"></button></div>
 <label>Email<input id="em" type="email" autocomplete="email" maxlength="200" required></label>
 <label id="unl" hidden>Username (shows on the leaderboard)<input id="un" autocomplete="nickname" maxlength="24"></label>
 <label>Password<input id="pw" type="password" autocomplete="current-password" minlength="8" maxlength="200" required></label>
 <label class="ck" id="agel" hidden><input id="age" type="checkbox"><span>I am 13 or older and I am ok with the <a href="privacy.html" target="_blank">privacy page</a></span></label>
 <p id="ge" role="alert"></p>
 <div class="row"><button class="btn gold" id="gb">LOG IN</button><button class="btn" type="button" id="gs">MAKE AN ACCOUNT</button></div><button class="lk" type="button" id="fg" hidden>Forgot password?</button></form></dialog>
<dialog id="acct"><div class="dh"><h2 id="an"></h2><button type="button" class="btn ic x" aria-label="Close"></button></div><p id="ae"></p><p id="ab"></p><p id="bnd" hidden></p><a class="btn gold" id="adm" href="admin.html" hidden>ADMIN PANEL</a><p id="aerr" role="alert"></p><div class="row"><button class="btn grey" id="out">LOG OUT</button></div><button class="lk" type="button" id="del">Delete my account</button></dialog>
<dialog id="vfy" aria-labelledby="vt"><form id="vf"><div class="dh"><h2 id="vt">Check your email</h2><button type="button" class="btn ic x" aria-label="Close"></button></div><p>We sent a code to <b id="vm"></b>. Look in spam too.</p><label>Code<input id="vc" inputmode="numeric" autocomplete="one-time-code" maxlength="12" pattern="[0-9 ]{6,12}" title="The number from the email" required></label><p id="ve" role="alert"></p><div class="row"><button class="btn gold" id="vb">CONFIRM</button><button class="btn" type="button" id="vr">SEND AGAIN</button></div><button class="lk" type="button" id="vx">Wrong email?</button></form></dialog>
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
let user=null,ready=false,signing=false,working=false,subs=[];
const ui={icon,beep,summary:()=>'',beforeLogout(){},get user(){return user},get ready(){return ready},onUser(f){subs.push(f);if(ready)f(user)},openLogin};
function gateUI(){$('gt').textContent=signing?'Make an account':'Log in';$('gb').textContent=signing?'MAKE ACCOUNT':'LOG IN';$('gs').textContent=signing?'I HAVE ONE':'MAKE AN ACCOUNT';$('unl').hidden=!signing;$('un').required=$('age').required=signing;$('agel').hidden=!signing;$('fg').hidden=signing||!API.cloud;$('pw').autocomplete=signing?'new-password':'current-password';$('ge').textContent=''}
function openLogin(){if(!$('pop').open){$('ge').textContent='';$('pop').showModal();$('em').focus()}}
function setUser(u){user=u;ready=true;if(u&&$('pop').open)$('pop').close();$('pw').value='';const w=$('who');if(w){w.classList.toggle('gold',!u);w.classList.toggle('grey',!!u);w.title=u?'Logged in as '+u.name:'Log in'}subs.forEach(f=>f(u))}
$('gs').onclick=()=>{signing=!signing;gateUI();$('em').focus()};
$('gate').onsubmit=async e=>{e.preventDefault();if(working)return;working=true;$('gb').disabled=$('gs').disabled=true;$('ge').textContent='One sec…';
 try{const f={email:$('em').value,name:$('un').value,password:$('pw').value},u=await(signing?API.signup(f):API.login(f));signing=false;gateUI();setUser(u)}catch(err){if(err.verify)askCode(err.verify,$('pw').value);else $('ge').textContent=err.message||'That did not work. Try again.'}
 working=false;$('gb').disabled=$('gs').disabled=false};
// the code that proves an email is real
let vmail='',vpass='',vwait=0;
const vtick=()=>{const s=Math.ceil((vwait-Date.now())/1000);$('vr').disabled=s>0;$('vr').textContent=s>0?'SEND AGAIN, '+s:'SEND AGAIN';if(s>0)setTimeout(vtick,500)};
function askCode(mail,pass){vmail=mail;vpass=pass;$('vm').textContent=mail;$('vc').value='';$('ve').textContent='';$('ge').textContent='';$('pop').close();$('vfy').showModal();$('vc').focus();vwait=Date.now()+60000;vtick()}
$('vf').onsubmit=async e=>{e.preventDefault();if($('vb').disabled)return;$('vb').disabled=true;$('ve').textContent='One sec…';try{const u=await API.verify(vmail,$('vc').value,vpass);vpass='';signing=false;gateUI();$('vfy').close();setUser(u)}catch(x){$('ve').textContent=x.message}$('vb').disabled=false};
$('vr').onclick=async()=>{vwait=Date.now()+60000;vtick();try{await API.resend(vmail);$('ve').textContent='Sent. Use the newest one.'}catch(x){$('ve').textContent=x.message}};
$('vx').onclick=()=>{$('vfy').close();signing=true;gateUI();openLogin()};
if($('who'))$('who').onclick=()=>{if(!user)return openLogin();$('an').textContent=user.name;$('ae').textContent=user.email;$('ab').textContent=ui.summary();$('adm').hidden=!user.role;$('bnd').hidden=!user.banned;$('bnd').textContent='You are banned from the leaderboard.'+(user.reason?' Reason: '+user.reason:'');$('aerr').textContent='';$('acct').showModal()};
$('out').onclick=async()=>{ui.beforeLogout();try{await API.logout()}catch(e){}$('acct').close();setUser(null)};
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
gateUI();
// after the page's own script has registered itself
setTimeout(()=>API.me().catch(()=>null).then(setUser));
return ui;
})();
