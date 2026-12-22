// Accounts, scores and saves. With Supabase filled in (assets/config.js) everything is shared and real.
// Without it, the site falls back to this browser's storage so it still runs for testing.
const API=(()=>{
const cfg=window.SITE||{},CLOUD=!!(cfg.supabaseUrl&&cfg.supabaseKey);
const read=(k,d)=>{try{return JSON.parse(localStorage.getItem(k))??d}catch(e){return d}};
const write=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch(e){throw Error('This browser is blocking storage, so accounts cannot be saved.')}};
const drop=k=>{try{localStorage.removeItem(k)}catch(e){}};
const clean=f=>({email:f.email.trim().toLowerCase(),name:(f.name||'').replace(/\s+/g,' ').trim(),password:f.password});
const check=f=>{if(!f.name)throw Error('Pick a username.');if(f.password.length<8)throw Error('Password needs at least 8 characters.')};

// ---------- this browser only ----------
const hex=a=>[...a].map(x=>x.toString(16).padStart(2,'0')).join(''),rnd=n=>hex(crypto.getRandomValues(new Uint8Array(n))),pub=u=>({id:u.id,name:u.name,email:u.email});
async function hash(password,salt){
 if(!window.crypto||!crypto.subtle)throw Error('Passwords need https. Open the site over https.');
 const k=await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveBits']);
 return hex(new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',iterations:600000,salt:Uint8Array.from(salt.match(/../g),h=>parseInt(h,16))},k,256)));
}
const local={
 cloud:false,
 async signup(f){f=clean(f);check(f);const salt=rnd(16),h=await hash(f.password,salt),users=read('longhaul-users',[]);
  if(users.some(u=>u.email===f.email))throw Error('That email already has an account. Log in instead.');
  if(users.some(u=>u.name.toLowerCase()===f.name.toLowerCase()))throw Error('That username is taken.');
  const u={id:rnd(8),email:f.email,name:f.name,salt,hash:h,created:new Date().toISOString()};users.push(u);write('longhaul-users',users);write('longhaul-session',u.id);return pub(u)},
 async login(f){f=clean(f);const u=read('longhaul-users',[]).find(u=>u.email===f.email);if(!u||await hash(f.password,u.salt)!==u.hash)throw Error('Wrong email or password.');write('longhaul-session',u.id);return pub(u)},
 async logout(){drop('longhaul-session')},
 async me(){const id=read('longhaul-session',null),u=read('longhaul-users',[]).find(u=>u.id===id);return u?pub(u):null},
 async remove(u){write('longhaul-users',read('longhaul-users',[]).filter(x=>x.id!==u.id));for(const g of['longhaul','fathom'])write(g+'-scores',read(g+'-scores',[]).filter(r=>r.id.split(':')[0]!==u.id));drop('longhaul-game-'+u.id);drop('fathom-'+u.id);drop('longhaul-session')},
 async scores(game){return read(game+'-scores',[])},
 async postScore(game,row){const a=read(game+'-scores',[]).filter(x=>x.id!==row.id);a.push(row);write(game+'-scores',a)},
 push(){},
};
if(!CLOUD)return local;

// ---------- Supabase ----------
const FATHOM=['general','pokemon','anime','games','movies','tv','music','sports','animals','food','geography','minecraft','heroes','history'];
// streaming: only while someone on staff is watching, so it costs nothing the rest of the time
let air=null,airAt=0,eyes=0,typedT=0,typedV='',onType=null;
const PRIV={config:{private:true,broadcast:{self:false}}};
async function tuneIn(){if(air||!me||performance.now()-airAt<0)return;const id=me.id,a=air={};try{const c=await client;await c.realtime.setAuth();if(air!==a)return;
 const drop=()=>{if(air!==a)return;air=null;airAt=performance.now()+60000;c.removeChannel(a.play);c.removeChannel(a.eye)},st=s=>{if(s==='CHANNEL_ERROR'||s==='TIMED_OUT')drop()};
 a.play=c.channel('play:'+id,PRIV).on('broadcast',{event:'type'},({payload})=>{if(onType&&payload)onType(String(payload.text||'').slice(0,120),String(payload.by||'Staff').slice(0,24)+(payload.role==='owner'?' (owner)':' (staff)'))}).on('broadcast',{event:'status'},recheck).subscribe(st);
 a.eye=c.channel('eye:'+id,PRIV).on('broadcast',{event:'hi'},({payload})=>{const was=eyes>performance.now();eyes=performance.now()+7000;send('echo',{t:payload&&payload.t});if(!was&&fresh)send('game',fresh())}).subscribe(st)}catch(e){if(air===a){air=null;airAt=performance.now()+60000}}}
function tuneOut(){const a=air;air=null;airAt=0;eyes=0;if(a&&a.play)client.then(c=>{c.removeChannel(a.play);if(a.eye)c.removeChannel(a.eye)})}
function send(event,payload){if(air&&air.play&&air.play.state==='joined')air.play.send({type:'broadcast',event,payload})}
let beat=null,liveT=0,liveAt=-1e4,fresh=null;
let me=null,timer=0,recover=null,recovering=false;
const client=new Promise((ok,no)=>{const s=document.createElement('script');s.src='/assets/supabase.js';s.onerror=()=>no(Error('Could not load the login. Refresh to try again.'));
 s.onload=()=>{const c=supabase.createClient(cfg.supabaseUrl,cfg.supabaseKey);c.auth.onAuthStateChange(e=>{if(e==='PASSWORD_RECOVERY'){recovering=true;if(recover)recover()}});ok(c)};document.head.append(s)});
client.catch(()=>{});
const say=e=>{const m=e.message||'',c=e.code||'';
 if(c==='invalid_credentials'||/invalid login/i.test(m))return'Wrong email or password.';
 if(c==='email_not_confirmed'||/not confirmed/i.test(m))return'Confirm your email first. Check your inbox and spam.';
 if(c==='otp_expired'||/token has expired|invalid token/i.test(m))return'Wrong or expired code. Check it, or send a new one.';
 if(c==='email_address_invalid')return'That email does not look real.';
 if(c==='email_address_not_authorized'||/sending .*email/i.test(m))return'Could not send the email right now. Try again later.';
 if(c==='user_already_exists'||c==='email_exists'||/already registered/i.test(m))return'That email already has an account. Log in instead.';
 if(c==='weak_password')return'That password is too weak. Try a longer one.';
 if(c==='same_password')return'That is already your password.';
 if(c==='signup_disabled')return'New accounts are closed right now.';
 if(/rate_limit/.test(c)||/rate limit/i.test(m)||e.status===429)return'Too many tries. Wait a few minutes.';
 if(/saving new user/i.test(m))return'That username is taken.';
 if(/fetch|network/i.test(m))return'Could not reach the server. Check your internet.';
 return m||'That did not work. Try again.'};
const unproven=email=>Object.assign(Error('Confirm your email first.'),{verify:email});
const rpc=async(f,a)=>{const{data,error}=await(await client).rpc(f,a);if(error)throw Error(say(error));return data};
const keys=id=>({longhaul:'longhaul-game-'+id,fathom:'fathom-'+id});
// two copies of the same run: keep the one with more answers, and the better record
const pick=(a,b)=>{if(!a||!b)return a||b;const x={...((a.n||0)>=(b.n||0)?a:b)},t=(a.best||0)>=(b.best||0)?a:b;x.best=t.best||0;x.bestN=t.bestN||0;return x};
const merge=(a,b)=>{const f={};for(const k of new Set([...Object.keys(a.fathom||{}),...Object.keys(b.fathom||{})]))f[k]=pick((a.fathom||{})[k],(b.fathom||{})[k]);return{longhaul:pick(a.longhaul,b.longhaul),fathom:f}};
const bundle=id=>{const k=keys(id);return{longhaul:read(k.longhaul,null),fathom:read(k.fathom,null)}};
async function pull(id){ // newest save wins; if both sides changed, they are merged
 const r=(await rpc('load_save'))[0],dirty=read('save-dirty-'+id,false);
 if(!r){if(bundle(id).longhaul||bundle(id).fathom)api.push();return}
 if(r.updated_at===read('save-stamp-'+id,null)&&!dirty)return;
 const d=dirty?merge(bundle(id),r.data):r.data,k=keys(id);
 if(d.longhaul)write(k.longhaul,d.longhaul);if(d.fathom)write(k.fathom,d.fathom);write('save-stamp-'+id,r.updated_at);if(dirty)api.push();
}
async function flush(){clearTimeout(timer);timer=0;if(!me||!read('save-dirty-'+me.id,false))return;const id=me.id;write('save-dirty-'+id,false);try{write('save-stamp-'+id,await rpc('put_save',{p_data:bundle(id)}))}catch(e){write('save-dirty-'+id,true)}}
// the version of the rules, terms and privacy policy everybody has to agree to. Change it and everybody gets asked again
const LEGAL='2026-12-19';
let want=LEGAL,onStatus=null;try{want=JSON.parse(localStorage.getItem('site-info')).legal||LEGAL}catch(e){}
const shape=s=>({role:s.role||'',banned:!!s.banned,reason:s.reason||'',ban:s.ban||null,agreed:s.agreed===undefined||s.agreed.includes(want),verified:s.verified,verify:!!s.verify,boss:!!s.boss,out:!!s.out,message:s.message||null,beta:s.beta||null});
async function status(){const s=await rpc('my_status')||{};if(s.verified===false&&await rpc('verify_me').catch(()=>false))Object.assign(s,await rpc('my_status'));return s}
async function recheck(){if(!me)return;const id=me.id;try{const s=await status();if(me&&me.id===id){Object.assign(me,shape(s));if(s.name)me.name=s.name;if(onStatus)onStatus()}}catch(e){}}
// one line in the owner's log per visit, with a rough place (region and country)
let arrived=false;
async function arrive(){if(arrived)return;arrived=true;let w={};try{const r=await fetch('/api/where',{signal:AbortSignal.timeout(3000)});if(r.ok)w=await r.json()}catch(e){}rpc('log_visit',{p_region:String(w.region||''),p_country:String(w.country||'')}).catch(()=>{})}
// answers go to the log a few at a time
let heard=[],heardT=0;
// the play server logs answers itself now
const hear=()=>{clearTimeout(heardT);heardT=0;heard=[];return Promise.resolve()};
async function enter(u){let s=null;try{s=await status()}catch(e){}s=s||{};if(!s.name)try{s.name=await rpc('my_name')}catch(e){}me={id:u.id,email:u.email,name:s.name||(u.user_metadata||{}).name||'Player',...shape(s)};arrive();try{await pull(me.id)}catch(e){}return me}
const today=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')},home=()=>new URL('/',location.href).href.split('#')[0];
// can anybody get mail at that address? Only says no when it is sure. The code is the real proof
async function realMail(email){try{const r=await fetch('/api/mail?d='+encodeURIComponent(email.split('@')[1]||''),{signal:AbortSignal.timeout(5000)});return!r.ok||(await r.json()).ok!==false}catch(e){return true}}
// the play server: picks prompts, runs the clock, judges answers. off: how far the server clock is ahead of this one
let skew=0;
async function play(body){const c=await client;let r;for(let i=0;i<2;i++){const t0=Date.now();r=await c.functions.invoke('play',{body});if(!r.error){const d=r.data;if(d&&d.now)skew=d.now-(t0+Date.now())/2;return d}let m='',st=0;try{st=r.error.context.status;m=(await r.error.context.json()).error}catch(e){}if(st!==409||i)throw Error(m||'Lost the connection. Try again.')}}
const api={
 play,serverNow:()=>Date.now()+skew,
 cloud:true,
 async signup(f){f=clean(f);check(f);if(!await realMail(f.email))throw Error('Nobody can get mail at '+f.email.split('@')[1]+'. Check the spelling, or use a real email.');if(!await rpc('name_free',{p_name:f.name}))throw Error('That username is taken. If it is yours, log in instead.');
  const{data,error}=await(await client).auth.signUp({email:f.email,password:f.password,options:{data:{name:f.name,agreed:want},emailRedirectTo:home()}});if(error)throw Error(say(error));
  if(data.session)return enter(data.user);
  if(data.user&&data.user.identities&&!data.user.identities.length)throw Error('That email already has an account. Log in instead.');
  throw unproven(f.email)},
 // the code from the email. The password is set again here, so whoever owns the inbox owns the account
 async verify(email,code,password){const c=await client,{data,error}=await c.auth.verifyOtp({email,token:code.replace(/\D/g,''),type:'email'});if(error)throw Error(say(error));if(password)try{await c.auth.updateUser({password})}catch(e){}return enter(data.user)},
 async resend(email){const{error}=await(await client).auth.resend({type:'signup',email});if(error)throw Error(say(error))},
 async login(f){f=clean(f);const{data,error}=await(await client).auth.signInWithPassword({email:f.email,password:f.password});if(error&&(error.code==='email_not_confirmed'||/not confirmed/i.test(error.message))){await api.resend(f.email).catch(()=>{});throw unproven(f.email)}if(error)throw Error(say(error));return enter(data.user)},
 async logout(){tuneOut();await Promise.all([flush(),hear(),rpc('log_out').catch(()=>{})]);arrived=false;me=null;await(await client).auth.signOut({scope:'local'})},
 async me(){const{data}=await(await client).auth.getSession();return data.session?enter(data.session.user):null},
 async remove(u){tuneOut();await api.look.tidy(u.id).catch(()=>{});await rpc('delete_account');clearTimeout(timer);me=null;const k=keys(u.id);[k.longhaul,k.fathom,'save-stamp-'+u.id,'save-dirty-'+u.id].forEach(drop);await(await client).auth.signOut({scope:'local'})},
 async forgot(email){const{error}=await(await client).auth.resetPasswordForEmail(email.trim().toLowerCase(),{redirectTo:home()});if(error)throw Error(say(error))},
 async newPassword(password){if(password.length<8)throw Error('Password needs at least 8 characters.');const{error}=await(await client).auth.updateUser({password});if(error)throw Error(say(error))},
 onRecover(f){recover=f;if(recovering)f()},
 async scores(game){const r=await rpc('leaderboard',{p_games:game==='fathom'?FATHOM:[game],p_day:today()});return r.map(x=>({id:game==='fathom'?x.user_id+':'+x.game:x.user_id,pack:x.game,name:x.name,best:x.best,cars:x.cars,day:x.day||'',dworth:x.dworth,dcars:x.dcars}))},
 async postScore(game,r){await rpc('post_score',{p_game:game==='fathom'?r.pack:game,p_best:r.best,p_answers:r.cars,p_day:r.day||null,p_score:r.dworth,p_count:r.dcars})},
 // what is on screen right now, for staff watching. At most one a second, and a ping so they show as online
 async site(){const i=await rpc('site_info');try{localStorage.setItem('site-info',JSON.stringify(i))}catch(e){}const w=i.legal||LEGAL;if(w!==want){want=w;recheck()}return i},
 betaApply:async(d,v,w)=>{await rpc('beta_apply',{p_discord:d,p_device:v,p_why:w});await recheck()},
 readMessage:id=>rpc('read_message',{p_id:id}),
 boss:{room:()=>rpc('boss_room'),set:(k,v)=>rpc('boss_set',{p_key:k,p_value:v}),tweak:(game,prompt,answer,also,tier,kind)=>rpc('boss_tweak',{p_game:game,p_prompt:prompt,p_answer:answer,p_also:also,p_tier:tier,p_kind:kind}),untweak:id=>rpc('boss_untweak',{p_id:id}),message:(id,t)=>rpc('boss_message',{p_id:id,p_text:t}),kick:id=>rpc('boss_kick',{p_id:id}),remove:async id=>{await api.look.tidy(id).catch(()=>{});return rpc('boss_delete_user',{p_id:id})},money:()=>rpc('boss_money'),moneySet:(k,v)=>rpc('boss_money_set',{p_key:k,p_value:v}),give:(id,tier,months,coins)=>rpc('boss_give',{p_id:id,p_tier:tier||null,p_months:months??null,p_coins:coins||0}),item:(id,i,n)=>rpc('boss_item',{p_id:id,p_item:i,p_count:n}),match:(t,n)=>rpc('boss_match',{p_txn:t,p_name:n}),wipe:w=>rpc('boss_wipe',{p_what:w}),backup:()=>rpc('boss_backup'),note:(id,date,list)=>rpc('boss_note',{p_id:id,p_date:date,p_list:list}),unnote:id=>rpc('boss_unnote',{p_id:id}),version:v=>rpc('boss_version',{p_version:v}),release:v=>rpc('boss_release',{p_version:v})},
 onStatus(f){onStatus=f},recheck,
 async agree(){await rpc('agree',{p_version:want});if(me)me.agreed=true},
 appeal:async t=>{await rpc('send_appeal',{p_body:t});await recheck()},
 // a code sent to the account's own email
 async sendCode(){const{error}=await(await client).auth.signInWithOtp({email:me.email,options:{shouldCreateUser:false,emailRedirectTo:home()}});if(error)throw Error(say(error))},
 async proveCode(code){const{error}=await(await client).auth.verifyOtp({email:me.email,token:code.replace(/\D/g,''),type:'email'});if(error)throw Error(say(error));await recheck();if(!me.verified)throw Error('That did not work. Send a new code and try again.')},
 onType(f){onType=f},
 heard(x){if(!me)return;heard.push(x);if(heard.length>=40)hear();else if(!heardT)heardT=setTimeout(hear,4000)},
 ideas:{send:(t,b)=>rpc('send_suggestion',{p_topic:t,p_body:b}),mine:()=>rpc('my_suggestions')},
 typing(v){if(eyes<performance.now())return;typedV=String(v).slice(0,120);if(!typedT)typedT=setTimeout(()=>{typedT=0;send('box',{v:typedV})},70)},
 live(d,f){if(f)fresh=f;tuneIn();if(eyes>performance.now())send('game',d);beat=d;if(!me||liveT)return;const go=()=>{liveT=0;if(!me||!beat||document.hidden)return;const x=beat,w=performance.now();rpc('put_live',{p_data:x}).catch(e=>{if(/banned/.test(e.message))recheck()});liveAt=w};liveT=setTimeout(go,Math.max(60,1000-(performance.now()-liveAt)))},
 // staff tools. The database checks the role on every one of these
 staff:{reports:s=>rpc('staff_reports',{p_show:s}),strip:async(id,what,ref,yes)=>{const f=await rpc('staff_strip',{p_id:id,p_what:what,p_ref:ref||0,p_yes:yes});await api.look.drop(f).catch(()=>{})},players:(q,show,skip)=>rpc('admin_players',{p_search:q,p_show:show,p_skip:skip}),player:id=>rpc('admin_player',{p_id:id}),ban:(id,kind,minutes,why)=>rpc('owner_ban',{p_id:id,p_kind:kind,p_minutes:minutes,p_reason:why}),unban:id=>rpc('owner_unban',{p_id:id}),appeals:(show,before)=>rpc('staff_appeals',{p_show:show,p_before:before||null}),answerAppeal:(id,yes,reply)=>rpc('owner_answer_appeal',{p_id:id,p_yes:yes,p_reply:reply||''}),emails:(done,q,before)=>rpc('owner_emails',{p_done:done,p_search:q,p_before:before||null}),verify:(id,on)=>rpc('owner_verify',{p_id:id,p_on:on}),beta:(show,q,before)=>rpc('owner_beta',{p_show:show,p_search:q,p_before:before||null}),answerBeta:(id,yes,reply)=>rpc('owner_answer_beta',{p_id:id,p_yes:yes,p_reply:reply||''}),codesWork:()=>rpc('owner_codes_work'),verifyRule:on=>rpc('owner_verify_rule',{p_on:on}),rename:(id,name)=>rpc('admin_rename',{p_id:id,p_name:name}),clear:(id,game)=>rpc('admin_clear',{p_id:id,p_game:game}),role:(id,role)=>rpc('admin_role',{p_id:id,p_role:role}),log:()=>rpc('admin_log'),live:()=>rpc('admin_live'),watch:id=>rpc('admin_watch',{p_id:id}),unflag:id=>rpc('admin_unflag',{p_id:id}),counts:()=>rpc('panel_counts'),logs:(show,q,before)=>rpc('owner_logs',{p_show:show,p_search:q,p_before:before||null}),ideas:(show,before)=>rpc('staff_suggestions',{p_show:show,p_before:before||null}),askIdea:id=>rpc('staff_ask_suggestion',{p_id:id}),answerIdea:(id,yes)=>rpc('owner_answer_suggestion',{p_id:id,p_yes:yes}),askBan:(id,kind,minutes,why)=>rpc('staff_ask_ban',{p_id:id,p_reason:why,p_kind:kind,p_minutes:minutes}),bans:()=>rpc('staff_ban_requests'),answerBan:(id,yes)=>rpc('owner_answer_ban',{p_id:id,p_yes:yes}),type:(id,text)=>rpc('admin_type',{p_id:id,p_text:text}),
  // listens to one player. got(kind, data): game, box or lag in seconds. Returns a function that stops it
  tune(id,got){let off=false,play,eye,tick;client.then(async c=>{await c.realtime.setAuth();if(off)return;const hi=()=>{if(eye.state==='joined'&&!document.hidden)eye.send({type:'broadcast',event:'hi',payload:{t:Date.now()}})};
   play=c.channel('play:'+id,PRIV).on('broadcast',{event:'game'},m=>got('game',m.payload)).on('broadcast',{event:'box'},m=>got('box',m.payload)).on('broadcast',{event:'echo'},m=>{const t=m.payload&&+m.payload.t;if(t)got('lag',(Date.now()-t)/2000)}).subscribe(s=>{if(s==='SUBSCRIBED'&&eye)hi()});
   eye=c.channel('eye:'+id,PRIV).subscribe(s=>{if(s==='SUBSCRIBED')hi()});tick=setInterval(hi,3000)}).catch(()=>{});
   return()=>{off=true;clearInterval(tick);client.then(c=>{if(play)c.removeChannel(play);if(eye)c.removeChannel(eye)})}},joined:(id,at)=>rpc('owner_joined',{p_id:id,p_at:at}),best:(id,g,n,a)=>rpc('owner_best',{p_id:id,p_game:g,p_best:n,p_answers:a}),daily:(id,g,d,n,a)=>rpc('owner_daily',{p_id:id,p_game:g,p_day:d,p_score:n,p_answers:a}),
  // email and password go through a server function, the browser is not allowed to
  async account(id,what){const{error}=await(await client).functions.invoke('account',{body:{id,...what}});if(error){let m='';try{m=(await error.context.json()).error}catch(e){}throw Error(m||'Could not change the login. Try again.')}}},
 // profiles, coins, shop, hints and the Pro chat
 look:{wallet:()=>rpc('my_wallet'),shop:()=>rpc('shop'),buyItem:id=>rpc('buy_item',{p_item:id}),buyHint:(k,n)=>rpc('buy_hint',{p_kind:k,p_count:n}),useHint:(k,g)=>rpc('use_hint',{p_kind:k,p_game:g}),newRun:g=>rpc('new_run',{p_game:g}).catch(()=>{}),save:d=>rpc('save_page',{p_data:d}),
  looks:ids=>rpc('looks',{p_ids:ids}),page:n=>rpc('player_page',{p_name:n}),report:(id,what,ref,why)=>rpc('send_report',{p_id:id,p_what:what,p_ref:ref||0,p_why:why}),list:b=>rpc('chat_list',{p_before:b||null}),say:t=>rpc('send_chat',{p_body:t}),
  async upload(name,blob){const{error}=await(await client).storage.from('looks').upload(name,blob,{contentType:blob.type,cacheControl:'31536000'});if(error)throw Error(/row-level|policy/i.test(error.message)?'You cannot upload that right now.':/size/i.test(error.message)?'That file is too big. 4 MB is the most.':say(error))},
  // throws away a player's pictures, all of them or only the ones nothing points at
  async tidy(id,keep=()=>false){const b=(await client).storage.from('looks'),{data}=await b.list(id,{limit:100}),l=(data||[]).filter(f=>!keep(f.name)).map(f=>id+'/'+f.name);if(l.length)await b.remove(l)},
  async drop(l){l=(l||[]).filter(Boolean);if(l.length)await(await client).storage.from('looks').remove(l)},
  // new messages as they happen. Returns a function that stops it
  hear(got,gone,state){let off=false,ch;client.then(async c=>{await c.realtime.setAuth();if(off)return;ch=c.channel('chat',PRIV).on('broadcast',{event:'msg'},m=>got(m.payload)).on('broadcast',{event:'gone'},m=>gone(+m.payload.id)).subscribe(s=>state&&state(s))}).catch(()=>{});return()=>{off=true;if(ch)client.then(c=>c.removeChannel(ch))}}},
 // called after every change; sends a few seconds later so a fast run is one upload
 push(){if(!me)return;try{write('save-dirty-'+me.id,true)}catch(e){return}clearTimeout(timer);timer=setTimeout(flush,4000)},
};
setInterval(()=>{if(me&&beat&&fresh&&!document.hidden&&performance.now()-liveAt>15000)api.live(fresh())},5000);
setInterval(()=>{if(me&&!document.hidden)recheck()},60000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&me)recheck();if(document.hidden){if(timer)flush();if(heardT)hear()}});
return api;
})();
