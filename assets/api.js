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
const FATHOM=['general','pokemon','anime','games'];
let beat=null,liveT=0,liveAt=-1e4,fresh=null;
let me=null,timer=0,recover=null,recovering=false;
const client=new Promise((ok,no)=>{const s=document.createElement('script');s.src='assets/supabase.js';s.onerror=()=>no(Error('Could not load the login. Refresh to try again.'));
 s.onload=()=>{const c=supabase.createClient(cfg.supabaseUrl,cfg.supabaseKey);c.auth.onAuthStateChange(e=>{if(e==='PASSWORD_RECOVERY'){recovering=true;if(recover)recover()}});ok(c)};document.head.append(s)});
client.catch(()=>{});
const say=e=>{const m=e.message||'',c=e.code||'';
 if(c==='invalid_credentials'||/invalid login/i.test(m))return'Wrong email or password.';
 if(c==='email_not_confirmed'||/not confirmed/i.test(m))return'Confirm your email first. Check your inbox and spam.';
 if(c==='user_already_exists'||c==='email_exists'||/already registered/i.test(m))return'That email already has an account. Log in instead.';
 if(c==='weak_password')return'That password is too weak. Try a longer one.';
 if(c==='same_password')return'That is already your password.';
 if(c==='signup_disabled')return'New accounts are closed right now.';
 if(/rate_limit/.test(c)||/rate limit/i.test(m)||e.status===429)return'Too many tries. Wait a few minutes.';
 if(/saving new user/i.test(m))return'That username is taken.';
 if(/fetch|network/i.test(m))return'Could not reach the server. Check your internet.';
 return m||'That did not work. Try again.'};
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
async function enter(u){let s=null;try{s=await rpc('my_status')}catch(e){}s=s||{};if(!s.name)try{s.name=await rpc('my_name')}catch(e){}me={id:u.id,email:u.email,name:s.name||(u.user_metadata||{}).name||'Player',role:s.role||'',banned:!!s.banned,reason:s.reason||''};try{await pull(me.id)}catch(e){}return me}
const today=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')},home=()=>new URL('index.html',location.href).href.split('#')[0];
const api={
 cloud:true,
 async signup(f){f=clean(f);check(f);if(!await rpc('name_free',{p_name:f.name}))throw Error('That username is taken.');
  const{data,error}=await(await client).auth.signUp({email:f.email,password:f.password,options:{data:{name:f.name},emailRedirectTo:home()}});if(error)throw Error(say(error));
  if(!data.session)throw Error('Almost done. Check your email for a link, then log in.');return enter(data.user)},
 async login(f){f=clean(f);const{data,error}=await(await client).auth.signInWithPassword({email:f.email,password:f.password});if(error)throw Error(say(error));return enter(data.user)},
 async logout(){await flush();me=null;await(await client).auth.signOut({scope:'local'})},
 async me(){const{data}=await(await client).auth.getSession();return data.session?enter(data.session.user):null},
 async remove(u){await rpc('delete_account');clearTimeout(timer);me=null;const k=keys(u.id);[k.longhaul,k.fathom,'save-stamp-'+u.id,'save-dirty-'+u.id].forEach(drop);await(await client).auth.signOut({scope:'local'})},
 async forgot(email){const{error}=await(await client).auth.resetPasswordForEmail(email.trim().toLowerCase(),{redirectTo:home()});if(error)throw Error(say(error))},
 async newPassword(password){if(password.length<8)throw Error('Password needs at least 8 characters.');const{error}=await(await client).auth.updateUser({password});if(error)throw Error(say(error))},
 onRecover(f){recover=f;if(recovering)f()},
 async scores(game){const r=await rpc('leaderboard',{p_games:game==='fathom'?FATHOM:[game],p_day:today()});return r.map(x=>({id:game==='fathom'?x.user_id+':'+x.game:x.user_id,pack:x.game,name:x.name,best:x.best,cars:x.cars,day:x.day||'',dworth:x.dworth,dcars:x.dcars}))},
 async postScore(game,r){await rpc('post_score',{p_game:game==='fathom'?r.pack:game,p_best:r.best,p_answers:r.cars,p_day:r.day||null,p_score:r.dworth,p_count:r.dcars})},
 // what is on screen right now, for staff watching. At most one a second, and a ping so they show as online
 live(d,f){if(f)fresh=f;beat=d;if(!me||liveT)return;const go=()=>{liveT=0;if(!me||!beat||document.hidden)return;const x=beat,w=performance.now();rpc('put_live',{p_data:x}).catch(()=>{});liveAt=w};liveT=setTimeout(go,Math.max(60,1000-(performance.now()-liveAt)))},
 // staff tools. The database checks the role on every one of these
 staff:{players:(q,show,skip)=>rpc('admin_players',{p_search:q,p_show:show,p_skip:skip}),player:id=>rpc('admin_player',{p_id:id}),ban:(id,on,why)=>rpc('admin_ban',{p_id:id,p_on:on,p_reason:why}),rename:(id,name)=>rpc('admin_rename',{p_id:id,p_name:name}),clear:(id,game)=>rpc('admin_clear',{p_id:id,p_game:game}),role:(id,role)=>rpc('admin_role',{p_id:id,p_role:role}),log:()=>rpc('admin_log'),live:()=>rpc('admin_live'),watch:id=>rpc('admin_watch',{p_id:id}),unflag:id=>rpc('admin_unflag',{p_id:id}),joined:(id,at)=>rpc('owner_joined',{p_id:id,p_at:at}),best:(id,g,n,a)=>rpc('owner_best',{p_id:id,p_game:g,p_best:n,p_answers:a}),daily:(id,g,d,n,a)=>rpc('owner_daily',{p_id:id,p_game:g,p_day:d,p_score:n,p_answers:a}),
  // email and password go through a server function, the browser is not allowed to
  async account(id,what){const{error}=await(await client).functions.invoke('account',{body:{id,...what}});if(error){let m='';try{m=(await error.context.json()).error}catch(e){}throw Error(m||'Could not change the login. Try again.')}}},
 // called after every change; sends a few seconds later so a fast run is one upload
 push(){if(!me)return;try{write('save-dirty-'+me.id,true)}catch(e){return}clearTimeout(timer);timer=setTimeout(flush,4000)},
};
setInterval(()=>{if(me&&beat&&fresh&&!document.hidden&&performance.now()-liveAt>15000)api.live(fresh())},5000);
document.addEventListener('visibilitychange',()=>{if(document.hidden&&timer)flush()});
return api;
})();
