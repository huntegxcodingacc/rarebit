// Adds missing answers to the games from tools/additions.json. Run: node tools/apply.mjs   (--check changes nothing)
// Safe to run again: anything already in the games is skipped. One bad entry stops the whole run before any file is written.
import fs from 'fs';import path from 'path';import {fileURLToPath} from 'url';
const root=path.join(path.dirname(fileURLToPath(import.meta.url)),'..'),f=p=>path.join(root,p),read=p=>fs.readFileSync(f(p),'utf8');
const PACKS=['general','pokemon','anime','games','movies','tv','music','sports','animals','food','geography','minecraft','heroes','history'];
const add=JSON.parse(read('tools/additions.json')),bad=[],out={};let n=0,had=0;
const key=s=>String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^\p{L}\p{N}]+/gu,'');
const clean=(s,max,w)=>{if(typeof s!=='string'||s!==s.trim()||!s||s.length>max||/[<>`\\$\n\r\t]/.test(s)||/https?:|www\./i.test(s)){bad.push(`${w}: bad text ${JSON.stringify(s)}`);return false}return true};
const tier=(t,w)=>Number.isInteger(t)&&t>=0&&t<=5||(bad.push(`${w}: tier must be 0 (obvious) to 5 (almost nobody)`),false);
// ---------- Fathom: {"pack":"general","prompt":"Name a fruit","answer":"Yuzu","also":["yuzu fruit"],"tier":4} ----------
for(const id of PACKS){
 const file=`assets/packs/${id}.js`,src=read(file),at=src.indexOf('={',src.indexOf(').'+id))+1,P=JSON.parse(src.slice(at).trim().replace(/;$/,'')),head=src.slice(0,at),tail=/;\s*$/.exec(src)?src.slice(src.lastIndexOf(';')):'';let hit=0;
 for(const x of(add.fathom||[]).filter(x=>x.pack===id)){const w=`${id} / ${x.prompt}`,q=P.p.find(q=>q[0]===x.prompt);if(!q){bad.push(w+': no such prompt');continue}
  const also=x.also||[];if(![x.answer,...also].every(s=>clean(s,70,w)&&(!s.includes('=')||(bad.push(w+': no = allowed'),false)))||!tier(x.tier,w))continue;
  const names=v=>(typeof v==='number'?P.e[v]:v).split('='),same=v=>names(v).some(a=>key(a)===key(x.answer));let t=q[1].findIndex(l=>l.some(same));
  if(t<0){q[1][x.tier].push([x.answer,...also].join('='));hit++;continue}
  // the answer is there already, so only its other names can be new
  const i=q[1][t].findIndex(same),v=q[1][t][i],fresh=also.filter(a=>!names(v).some(b=>key(b)===key(a)));if(!fresh.length){had++;continue}
  if(typeof v==='number')P.e[v]=[...names(v),...fresh].join('=');else q[1][t][i]=[...names(v),...fresh].join('=');hit++}
 n+=hit;if(hit)out[file]=head+JSON.stringify(P)+tail}
for(const x of add.fathom||[])if(!PACKS.includes(x.pack))bad.push('no such pack: '+x.pack);
// ---------- Longhaul: {"answer":"Saturn","question":"Which planet has *Titan","tier":3} ----------
const load=bank=>{const w={};new Function('window',bank+'\n'+read('assets/match.js'))(w);return w.LONGHAUL};let bank=read('assets/bank.js'),L=load(bank),hit=0;
for(const x of add.longhaul||[]){const w=`longhaul / ${x.answer}`,a=L.bank.get(x.answer);if(!a){bad.push(w+': no such answer');continue}
 if(!clean(x.question,120,w)||!tier(x.tier,w))continue;if(!/(^| )\*[\p{L}\p{N}]/u.test(x.question)||/^[\d#@]/.test(x.question)){bad.push(w+': star the key words, and do not start with a number');continue}
 const words=x.question.replace(/\?+$/,''),plain=words.split(' ').map(s=>s[0]==='*'?s.slice(1).split('/')[0]:s).join(' ').replace(/_/g,' ')+'?';if(L.leaks(x.answer,plain)){bad.push(w+': gives the answer away');continue}
 if(a.facts.some(f=>key(f.text)===key(plain))){had++;continue}
 const ls=bank.split('\n'),s=ls.findIndex(l=>l.trim()==='@'+x.answer);let e=s+1;while(e<ls.length&&/^\d/.test(ls[e]))e++;ls.splice(e,0,(x.tier+1)+words);bank=ls.join('\n');a.facts.push({text:plain});hit++}
n+=hit;if(hit)out['assets/bank.js']=bank;
// ---------- check, then write ----------
if(!bad.length&&hit){L=load(bank);for(const x of add.longhaul||[]){const p=x.question.replace(/\?+$/,'').split(' ').map(s=>s[0]==='*'?s.slice(1).split('/')[0]:s).join(' ').replace(/_/g,' ');if(!L.judge(x.answer,p))bad.push(`longhaul / ${x.answer}: the game would not accept "${p}"`)}}
if(bad.length){console.error(bad.join('\n')+`\n${bad.length} problems. Nothing was changed.`);process.exit(1)}
if(!process.argv.includes('--check'))for(const[p,s]of Object.entries(out))fs.writeFileSync(f(p),s);
console.log(`${n} added, ${had} already there${process.argv.includes('--check')?' (check only, nothing written)':''}`);
