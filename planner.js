// Full planner. Ported from the Apps Script planner; look and cards unchanged, saving rebuilt.
import { api, read, write, slot, partOf, dayIntoSnap, take, settle, bare, autoUpdate, queue, asOps, intoSnap, entryBody, onLeave, Failed, asFault, hold, release, refused, isHeld, plainChange, waitingSince, keepMoney } from './net.js';
import { diff, AREAS, defaultSettings, newDay, pack, unpack, changed, stamp, tap, ready, land, unsend, drop, join } from './merge.js';
import { morph, confetti, weekWin, native, pill, faultText, statusPanel, panelNow } from './ui.js';
import { hrs, hmOf, slept, applyOps, byDay, streaks, greeting, nearDay } from './logic.js';
import { light, band, dawn } from './scene.js';
import { calInit, calOn, calCheck, calTick, calAwake, calWeek, calDay, lanes, laneCss, calLine, calConnect, calMenu, calStop, calEvent, calBell } from './calendar.js';
import { LOOKS, UNIT, GYM_SIZES, SIZES, lookOf, growth, streakOf, lifeLine, scene, finished, insights, CLEAR } from './grow.js';
// .html redraws a card in place, changing only what differs
Object.defineProperty(Element.prototype,'html',{set(h){morph(this,h)}});
// While this page is open it sends its own changes; the quick view sends them only when no planner is open.
if(navigator.locks)navigator.locks.request('lt-planner',()=>new Promise(()=>{})).catch(()=>{});
addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
const LS='lt.plan',LT='lt.timer';
const SHK='lt.plan.sheet';
const COLORS=['#a78bfa','#ffb347','#ff5e7e','#8fd16a','#5ec8ff','#b28dff','#e8e2dc'];
const DOW=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
const MON=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const $=s=>document.getElementById(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad=n=>String(n).padStart(2,'0');
const keyOf=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const parseKey=k=>{const[y,m,d]=k.split('-').map(Number);return new Date(y,m-1,d)};
const addDays=(d,n)=>{const x=new Date(d.getFullYear(),d.getMonth(),d.getDate());x.setDate(x.getDate()+n);return x};
const monday=d=>addDays(d,-((d.getDay()+6)%7));
const uid=()=>Math.random().toString(36).slice(2,9);
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const num=v=>{const n=parseFloat(v);return isFinite(n)?n:0};

let S;
function load(){try{S=JSON.parse(localStorage.getItem(LS))}catch(e){S=null}
  if(!S||typeof S!=='object'||!S.settings)S={v:1,settings:defaultSettings(),days:{}};
  unpack(S);const d=defaultSettings();for(const k in d)if(S.settings[k]==null)S.settings[k]=d[k];
  for(const a of AREAS)if(S.settings.areas[a]==null)S.settings.areas[a]=5;
}
/** What Today knows and this copy does not yet: its newest answer from the Sheet, and the changes that still wait there. Both screens then agree before Google has answered.
    Marked as a little older than the Sheet's own copy, so the first full read, right after this, always replaces it. */
function fromToday(){const sn=read('lt.snap'),ops=queue().filter(o=>o.k&&/^(well|top|set|cup|todo|carry)$/.test(o.type));if(!sn||!sn.habits)return;
  for(const k of new Set([...Object.keys(sn.days),...ops.map(o=>o.k)])){const id='d-'+k,b=S.base[id],own=ops.filter(o=>o.k===k),was=b&&b._t>sn.now?nearDay(b):sn.days[k];if(!own.length&&!(was&&'water' in was))continue;
    const d=applyOps({sessions:[],days:was?{[k]:was}:{}},own).days[k],o={...newDay(),...b,_t:(b&&b._t)||0,_f:{...(b&&b._f)}};for(const f in d)o[{well:'ateWell',w:'_w'}[f]||f]=d[f];
    for(const x of own){const n=partOf(x);if(n)o._f[n]=Math.max(o._f[n]||0,x.at)}
    if(!diff(b,o,newDay())&&!diff(o,{...newDay(),...b},newDay()))continue;land(S,id,o);S.base[id]._t=o._t-1}}
load();fromToday();

let todayKey=keyOf(new Date());
const peek=k=>S.days[k]||null;
function day(k){if(!S.days[k])S.days[k]=newDay();const d=S.days[k],n=newDay();for(const x in n)if(d[x]==null)d[x]=n[x];return d}
const T=()=>day(todayKey);let planOff=0;const pKey=()=>planOff?keyOf(addDays(parseKey(todayKey),1)):todayKey;const P=()=>day(pKey());

/* ---------- saving & sync ---------- */
const dirty=new Set();let pTimer=0;
function persist(){clearTimeout(pTimer);pTimer=setTimeout(()=>{if(flushing||keyBad||!dirty.size)saveLocal();flush()},350)}
function touchDay(k=todayKey){day(k)._t=Date.now();touched('d-'+k)}
function touchSet(){S.settings._t=Date.now();touched('settings')}
function touched(k){stamp(S,k,Date.now());dirty.add(k);persist()}

/* ---------- sync: only what changed is sent, and changes from other devices are merged in ---------- */
const conf=read('lt.conf');if(!conf)location.replace('./');
const who=()=>SH&&SH.name?', '+esc(SH.name):'';
class Refused extends Error{}
async function api2(body,ms){const r=await api(conf,body,ms);if(r.ok)return r;if(r.error==='key'){keyBad=true;setSync();throw new Error('key')}if(r.error==='refused')throw new Refused(r.why);throw new Failed('sheet',r.why)}
let keyBad=false,loading=false;
let SH=null,flushing=false,retryT=0,saveFails=0;
const isWater=h=>/water/i.test(h.opt+' '+h.name);
const objFor=k=>k==='settings'?S.settings:S.days[k.slice(2)];
const changes=k=>changed(S,k);
const packed=()=>JSON.stringify(pack(S,keyOf(addDays(new Date(),-400))));
const saveLocal=()=>{try{localStorage.setItem(LS,packed());for(const x of refused())if(x.p&&!changes(x.k))release(x.key);const now=waitingDocs(),was=read('lt.since')||{};localStorage.setItem('lt.pwait',String(Q10.length+now.length));if(now.length)write('lt.since',Object.fromEntries(now.map(k=>[k,was[k]||Date.now()])));else localStorage.removeItem('lt.since')}catch(e){toast('This device is out of storage.')}};
/** What still has to be sent for a day. The very change the Sheet refused is not: it is kept apart until the day changes or you send it again. */
const todo=k=>{const p=changes(k);return p&&!isHeld(k,p)?p:null};
const waitingDocs=()=>['settings',...Object.keys(S.days).map(k=>'d-'+k)].filter(todo);
const unsent=()=>Q10.length+waitingDocs().length;
let solo=0;
async function flush(){if(flushing||keyBad||!dirty.size)return;const docs=[];
  for(const k of [...dirty]){if(docs.length>=(solo?1:40))break;dirty.delete(k);if(todo(k))docs.push(ready(S,k))}   // the Sheet takes 60 days at a time
  saveLocal();if(!docs.length){setSync(true,'save');return}
  flushing=true;setSync();clearTimeout(retryT);let ok=false;
  try{const r=await api2({action:'plan.save',docs});ok=true;saveFails=0;let show=false;
    for(const [k,,j] of r.store){const was=objFor(k),d=docs.find(d=>d.k===k),o=JSON.parse(j),n=land(S,k,o,d);dayIntoSnap(k,o);release(k);if(changes(k))dirty.add(k);if(diff(was,n,{})||diff(n,was,{}))show=true;addedUp(k,d&&d.p,was,n)}
    saveLocal();if(show)safeRender();}
  catch(e){if(e instanceof Refused){ok=true;if(docs.length>1){solo=docs.length;docs.forEach(d=>dirty.add(d.k))}else{const [{k}]=docs;unsend(S,k);const p=changes(k);if(p)hold(k,{k,p},e.message);else release(k);saveLocal();toast('Not saved: '+e.message)}}else{   // one day it cannot take must not hold back the others: they go one by one
    docs.forEach(d=>dirty.add(d.k));setSync(false,'save',e);retryT=setTimeout(flush,Math.min(60000,2000*2**Math.min(saveFails++,5)))}}
  finally{flushing=false;if(solo&&docs.length===1)solo--;if(ok)setSync(true,'save');if(ok&&dirty.size)setTimeout(flush,300)}}
let fresh=false,epoch=0;                                      // fresh: the Sheet answered since this page opened. epoch: counts confirmed entries
/** Days, entries and reading fail apart: a read that works must not hide a save that does not. Any answer proves the connection is back. */
const faults={},KEY=new Failed('key'),trouble=()=>keyBad?KEY:faults.save||faults.entry||faults.load||null,waits=()=>unsent()+queue().length;
function setSync(ok,part,e){if(ok===true){delete faults[part];for(const k in faults)if(/net|slow/.test(faults[k].kind))delete faults[k]}if(ok===false)faults[part]=asFault(e);
  const f=trouble(),[word,dot]=pill(keyBad?'bad':f?'off':!fresh||flushing||q10run?'busy':'ok',waits(),f,refused().length);$('syncT').textContent=word;$('sync').className='sync '+(dot||'on');panelNow()}
const savePanel=()=>statusPanel(()=>({n:waits(),since:waitingSince(),fault:trouble(),bad:refused()}),{
  now:async()=>{q10try=saveFails=0;clearTimeout(retryT);clearTimeout(q10T);await Promise.all([sendAll(),q10pump(),refreshSheet()])},
  again:async x=>{const o=plainChange(x);release(x.key);if(x.type){write(slot(o),o);refreshSheet()}else if(x.kind){Q10.push(o);q10save();q10paint();q10pump()}else{dirty.add(x.k);saveLocal();flush()}setSync()},
  forget:async x=>{release(x.key);if(x.p){drop(S,x.k);saveLocal();renderAll()}setSync()}});
let pendingRender=false;
function applyRemote(rows){let redraw=false;
  for(const [k,t,j] of rows||[]){if(k!=='settings'&&!/^d-\d{4}-\d\d-\d\d$/.test(k))continue;let o;try{o=JSON.parse(j)}catch(e){continue}
    if(S.base[k]&&(S.base[k]._t||0)>=(o._t||t))continue;                 // an answer older than what we already have
    const mine=changes(k),was=objFor(k),n=land(S,k,o);dayIntoSnap(k,o);if(mine){release(k);if(changes(k))dirty.add(k)}if(!was||diff(was,n,{})||diff(n,was,{}))redraw=true;addedUp(k,mine,was,n)}
  saveLocal();if(redraw)safeRender()}
function safeRender(){const a=document.activeElement;if(a&&/INPUT|TEXTAREA|SELECT/.test(a.tagName)&&a.type!=='checkbox'&&a.type!=='range'){pendingRender=true;return}renderAll()}
document.addEventListener('focusout',()=>{if(pendingRender)setTimeout(()=>{const a=document.activeElement;if(!(a&&/INPUT|TEXTAREA|SELECT/.test(a.tagName))){pendingRender=false;renderAll()}},50)});
// The app was pointed at another Sheet: what this device remembers of the old one must not win over the new one.
function moved(sh){if(SH&&sh&&!!SH.test!==!!sh.test)for(const k in S.base)S.base[k]._t=0}
function setSheet(sh,cached){if(!sh)return;moved(sh);$('testTag').hidden=!sh.test;const prev=SH;if(!sh.money&&prev&&prev.money)sh.money=prev.money;SH=sh;if(!cached){try{localStorage.setItem(SHK,JSON.stringify(sh))}catch(e){}celebrate(prev,sh)}gApply();if(!cached)ritCheck();const a=document.activeElement,typing=a&&a.closest&&a.closest('#c-habits form');
  if(!typing)rHabits();rHero();rLT();rMoney();rLearn();if(!(a&&a.closest&&a.closest('#c-gym,#c-food')&&/^(INPUT|SELECT)$/.test(a.tagName)))rGym();rRituals();rDate();rWeek();rHeat();rGrow()}
// A failed read is tried again soon, and at once when the connection returns.
// Everything is read when the planner opens and every half hour; in between only what was saved since the newest copy here, with ten minutes to spare.
let fullAt=0;const newest=()=>Object.values(S.base).reduce((m,o)=>Math.max(m,+o._t||0),0);
async function refreshSheet(){if(loading||keyBad)return;loading=true;lastRef=Date.now();
  try{const w=take();if(w.length){const r=await api2({action:'sync',ops:bare(w)});settle(w,r.results).forEach(m=>toast('One change could not be saved: '+m));const{results,...snap}=r;write('lt.snap',keepMoney(snap,read('lt.snap')))}
    let all=Date.now()-fullAt>1800000;const e0=epoch,ask=()=>api2(all?{action:'plan.load'}:{action:'plan.load',since:newest()-600000},all?45000:20000);let r=await ask();
    if(!all&&SH&&!!SH.test!==!!r.sheet.test){all=true;r=await ask()}   // another Sheet: what is new here means nothing there
    fresh=true;if(all)fullAt=Date.now();moved(r.sheet);applyRemote(r.store);if(e0===epoch&&!q10run)setSheet(r.sheet);setSync(true,'load');flush()}   // numbers read before an entry landed are old: that entry's own answer brings newer ones
  catch(e){lastRef=Date.now()-38000;setSync(false,'load',e)}finally{loading=false}}
let lastRef=0;
/** Also what another tab left waiting. */
const sendAll=()=>{waitingDocs().forEach(k=>dirty.add(k));return flush()};
const awake=()=>{active=Date.now();q10try=0;saveFails=0;sendAll();q10pump();if(Date.now()-lastRef>5000)refreshSheet();calAwake()};
addEventListener('focus',awake);addEventListener('online',awake);
setInterval(()=>{if(document.visibilityState==='visible'&&Date.now()-lastRef>(Date.now()-active<120000?15000:45000))refreshSheet();if(document.visibilityState==='visible'&&fresh&&!keyBad)calTick(Date.now()-active<120000)},5000);
let active=Date.now();document.addEventListener('pointerdown',()=>{active=Date.now()},true);
/* which day the ticks on a card are for: today unless another of the last 7 days is picked. Back to today at midnight. */
let PICK={};const pickOf=w=>{if(PICK.t!==todayKey)PICK={t:todayKey};return PICK[w]||todayKey};
const lastDays=()=>Array.from({length:7},(_,i)=>keyOf(addDays(parseKey(todayKey),-i)));
const dayName=k=>{const d=parseKey(k);return k===todayKey?'Today':k===keyOf(addDays(parseKey(todayKey),-1))?'Yesterday':DOW[(d.getDay()+6)%7]+' '+d.getDate()};
const onDay=k=>{const n=dayName(k);return /^[TY]\w+day$/.test(n)?n.toLowerCase():'on '+n};
const dayPills=(sel,act,w)=>`<div class="pills gdays">${lastDays().map(k=>`<button class="pill ${sel===k?'on':''}" data-a="${act}" ${w?`data-w="${w}"`:''} data-v="${k}" aria-pressed="${sel===k}">${dayName(k)}</button>`).join('')}</div>`;
/** A habit on the picked day. at: the date its tick is stored under (the night before, for sleep). */
function habOn(h,k){if(k===todayKey)return{at:h.date,today:h.today,done:h.done,mine:h.mine};const x=h.days&&h.days[k];return x?{at:x[0],today:x[1],done:x[2],mine:x[3]}:{at:'',today:false,done:false,mine:false}}
function tickHabit(h,on,date=h.date){const i=Q10.findIndex(o=>o.kind==='tick'&&!o.sent&&o.args.date===date&&o.args.habit===h.opt);if(i>=0)Q10.splice(i,1);
  Q10.push({cid:'t'+uid()+uid(),kind:'tick',args:{date,habit:h.opt,on,at:Date.now()}});q10save();q10paint();q10pump()}
/** The glass that reaches the target ticks the water habit, and the day remembers that the app did it (wTick). Only such a tick is taken back with a glass, never one made by hand. */
function waterHabit(was){const d=T(),full=S.settings.waterTarget,up=was<full&&d.water>=full,down=was>=full&&d.water<full,h=SH&&SH.habits.find(isWater);
  if(!h||!h.today||h.prev)return;
  if(up&&!h.done){d.wTick=true;touchDay();tickHabit(h,true)}
  else if(down&&d.wTick){d.wTick=false;touchDay();if(h.mine)tickHabit(h,false)}}
/** Glasses of two devices came together: that can reach the target too, without anyone tapping the last one. Not on a day where wTick was set before: there the app has done its part, or the hand decided. */
function addedUp(k,mine,was,n){if(mine&&mine.add&&was&&k==='d-'+todayKey&&n.water>was.water&&!(n._f&&n._f.wTick))waterHabit(was.water)}
/* ---------- helpers ---------- */
function toast(m){const t=$('toast');t.textContent=m;t.classList.add('show');clearTimeout(toast.t);toast.t=setTimeout(()=>t.classList.remove('show'),2200)}
function celebrate(a,b){if(!a||!a.w||!b||!b.w)return;
  const qa=(a.habits||[]).find(h=>h.quit),qb=(b.habits||[]).find(h=>h.quit);
  const hit=(+b.w.badges_done||0)>(+a.w.badges_done||0)||(+b.w.level||0)>(+a.w.level||0)||(qa&&qb&&qb.streak>qa.streak&&[7,30,90].includes(qb.streak));
  if(!hit)return;confetti();
  toast((+b.w.level||0)>(+a.w.level||0)?'Level up: '+(b.w.level_title||'Level '+b.w.level):qb&&qa&&qb.streak>qa.streak&&[7,30,90].includes(qb.streak)?qb.streak+' '+qt('many')+'. That\'s real.':'New badge unlocked')}
document.documentElement.dataset.sky=light().sky;
function rHero(){const el=$('c-hero');if(!el)return;const now=new Date(),g=greeting(now.getHours());document.documentElement.dataset.sky=light().sky;
  const date=now.toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long'});
  if(!SH){el.html=`${band()}<div class="hgreet">${g}${who()}</div><div class="mut">${date}</div>${'<div class="skel" style="margin-top:14px"><i style="width:40%"></i></div>'}`;return}
  const hs=SH.habits.filter(x=>x.today&&!x.quit),hd=hs.filter(x=>x.done).length,q=SH.habits.find(x=>x.quit),w=SH.w||{},d=T(),wt=S.settings.waterTarget||8;
  const xpP=clamp((+w.xp_pct||0)/100,0,1),m=SH.money&&SH.money.w;
  const ring=(p,id,big,small)=>`<div class="hr"><div class="hring">${ringSVG(76,8,p,id)}<b>${big}</b></div><span>${small}</span></div>`;
  const line=hs.length&&hd===hs.length?'Every habit done today. Nice work.':q&&q.done?qt('hero'):hs.length?`${hs.length-hd} habit${hs.length-hd===1?'':'s'} left for today.`:'A fresh day. Start small.';
  el.html=`${band()}<div class="herow"><div class="hleft"><div class="mut hdate">${date}</div><div class="hgreet">${g}${who()}</div><div class="hline">${line}</div></div>
   <div class="hrings">${ring(hs.length?hd/hs.length:0,'hgA',`${hd}/${hs.length}`,'Habits')}${ring(d.water/wt,'hgB',`${d.water}/${wt}`,'Water')}${ring(xpP,'hgC',`L${+w.level||1}`,'XP')}${q?ring(clamp(q.streak/([7,30,90].find(x=>x>q.streak)||90),0,1),'hgD',`<span class="flame">🔥</span>${q.streak}`,esc(qt('ring'))):''}${m?ring(+m['Budget']?clamp((+m['Everyday']||0)/(+m['Budget']),0,1):0,'hgE',Math.round(((+m['Everyday']||0)/(+m['Budget']||1))*100)+'%','Budget'):''}</div></div>`}
/* Learning: courses, books, videos, anything. The list is in the Sheet; what is still on its way is put on top of it (lApply). */
const LST=[['in progress','Doing now'],['not started','Planned'],['want','Someday'],['completed','Finished'],['dropped','Stopped']];
const lWord=st=>(LST.find(x=>x[0]===st)||LST[1])[1],lSame=(a,b)=>String(a).trim().toLowerCase()===String(b).trim().toLowerCase();
const hf=x=>{x=Math.round((+x||0)*100)/100;return x&&x<1?Math.round(x*60)+' min':(x%1?x.toFixed(x*4%1?2:1).replace(/0$/,''):x)+' h'};
const df=k=>{if(!k)return '';const p=k.split('-');return new Date(+p[0],+p[1]-1,+p[2]).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'})};
const lOf=n=>{const L=SH&&SH.learn;return L?(L.list||L.inProgress).find(c=>lSame(c.name,n)):null};
function lStudied(L,c,h,k){if(c)c.spent=(c.spent||0)+h;if(!q10wk(k))return;L.hoursWeek+=h;if(c)c.week+=h}
function lApply(L,x){const at=L.list.findIndex(c=>lSame(c.name,x.add?x.set.name:x.course));
  if(x.add){if(at>=0)return;const c={name:'',platform:'',status:'',progress:null,target:'',hours:null,week:0,spent:0,notes:'',...x.set};L.list.push(c);if(x.spent)lStudied(L,c,x.spent,x.day)}
  else if(at>=0){if(x.del)L.list.splice(at,1);else Object.assign(L.list[at],x.set)}}
function lTally(L){const of=st=>L.list.filter(c=>c.status===st);L.inProgress=of('in progress');L.done=of('completed').length;L.total=L.list.length;L.next=[...of('not started'),...of('want')].filter(c=>c.target>=todayKey).sort((a,b)=>a.target<b.target?-1:1)[0]||null}
function lSend(args,label){Q10.push({cid:'k'+uid()+uid(),kind:'course',args:{...args,at:Date.now()},label});q10save();q10paint();q10pump()}
function rLearn(){const el=$('c-learn');if(!el)return;
  if(!SH){el.html='<div class="lbl">Learning</div><div class="skel"><i style="width:62%"></i><i></i></div>';return}
  const L=SH.learn;if(!L){el.html='<div class="lbl">Learning</div><div class="empty">The learning tab isn\'t in your sheet.</div>';return}
  const own=!!L.list;                                         // an older API sends no list: then nothing can be added
  const items=L.inProgress.map(c=>{const p=c.progress==null?null:clamp(c.progress,0,1),late=c.target&&c.target<todayKey,n=`data-c="${esc(c.name)}"`;
    return `<div class="lc"><div class="spread">${own?`<button class="lcn" data-a="ledit" ${n}>${esc(c.name)}</button>`:`<b class="lcn">${esc(c.name)}</b>`}<span class="mut lcp">${p==null?'progress not given':Math.round(p*100)+'%'}</span></div>
    <div class="mut lcm">${[esc(c.platform),c.target?`target ${df(c.target)}${late?' (passed)':''}`:'no target date',c.week?hf(c.week)+' this week':''].filter(Boolean).join(' · ')}</div>
    ${p==null?'':`<div class="track"><div class="fill" style="width:${p*100}%"></div></div>`}
    <div class="acts"><button class="btn sm" data-a="study" ${n} data-h="0.5">+30 min</button><button class="btn sm" data-a="study" ${n} data-h="1">+1 h</button>${own?`<button class="btn sm" data-a="ltime" ${n} aria-label="Log another amount of time">Other</button><button class="btn sm" data-a="lfin" ${n}>Finished</button>`:''}</div></div>`}).join('');
  el.html=`<div class="spread lbl"><span>Learning</span></div>
   <div class="lhead"><div><div class="big2">${hf(L.hoursWeek)}</div><div class="mut" style="font-size:13px">studied this week</div></div><div><div class="big2">${L.inProgress.length}</div><div class="mut" style="font-size:13px">in progress</div></div><div><div class="big2" id="lDone">${L.done}<span class="mut" style="font-size:16px"> / ${L.total}</span></div><div class="mut" style="font-size:13px">done</div></div></div>
   <div class="lgrid">${items||'<div class="empty">Nothing in progress right now.</div>'}</div>
   ${L.next?`<div class="row2 mut lnext"><span>Next up: ${esc(L.next.name)}</span><span>${df(L.next.target)}</span></div>`:''}
   <div class="acts">${own?`<button class="btn sm pri" data-a="ladd">Add something you learn</button><button class="btn sm" data-a="lall">See all ${L.total}</button>`:''}<a class="btn sm" href="${esc(L.url)}" target="_blank" rel="noopener">Open learning tab</a></div>`}
/** Everything on the list, by where you are with it. */
function learnAll(){const L=SH.learn,by=(a,b)=>(a.target||'9')<(b.target||'9')?-1:1;
  openSheet(`<h3>Everything you learn</h3>${LST.map(([st,w])=>{const c=L.list.filter(c=>c.status===st||(st==='not started'&&!LST.some(x=>x[0]===c.status)));if(st==='not started')c.sort(by);
    return c.length?`<div class="llist"><div class="mut lgr">${w} <span>${c.length}</span></div>${c.map(c=>`<button class="lrow" data-a="ledit" data-c="${esc(c.name)}"><b>${esc(c.name)}</b><span class="mut">${[esc(c.platform),st==='completed'?(/^Finished \d{1,2} \w{3} \d{4}/.exec(c.notes)||[''])[0]:st!=='dropped'&&c.target?'by '+df(c.target):'',c.spent?hf(c.spent)+' studied':''].filter(Boolean).join(' · ')}</span></button>`).join('')}</div>`:''}).join('')}
   <div class="acts"><button class="btn" data-close>Close</button><button class="btn pri" data-a="ladd">Add</button></div>`)}
const FIN=/^(Finished|Earned) \d{1,2} \w{3} \d{4}\.?\s*/;
/** Add (no name) or edit. st: opens with that status already picked. */
function learnSheet(name,st){const L=SH&&SH.learn;if(!L||!L.list)return;const c=name?lOf(name):null;if(name&&!c)return;
  const was=c?c.status:'',opt=(on,html)=>`<div data-on="${on}">${html}</div>`,pct=c&&c.progress!=null?Math.round(c.progress*100):null;
  openSheet(`<h3>${c?'Edit':'Add something you learn'}</h3><form data-f="learn" class="lform" novalidate>
   <label>What<input name="name" maxlength="160" autocomplete="off" value="${esc(c?c.name:'')}" placeholder="A course, a book, a video, a workshop"></label>
   <label>Where, optional<input name="platform" maxlength="80" autocomplete="off" list="lwhere" value="${esc(c?c.platform:'')}" placeholder="Udemy, YouTube, at work"></label><datalist id="lwhere">${[...new Set(L.list.map(x=>x.platform).filter(Boolean))].map(x=>`<option value="${esc(x)}">`).join('')}</datalist>
   <div class="lst${c?'':' four'}" role="group" aria-label="Where you are with it">${LST.filter(x=>c||x[0]!=='dropped').map(([v,w])=>`<button type="button" class="pill" data-a="lst" data-v="${v}">${w}</button>`).join('')}</div>
   ${opt('in progress',`<label><span>Progress: <span id="lPct">${pct==null?'not given':pct+'%'}</span></span><input type="range" name="pct" min="0" max="100" step="5" value="${pct||0}" style="--p:${pct||0}%"></label>`)}
   ${was==='completed'?'':opt('completed',`<div class="two"><label>Finished on<input type="date" name="day" max="${todayKey}" value="${todayKey}"></label>${c?'':'<label>Hours you spent, optional<input name="spent" inputmode="decimal" autocomplete="off" placeholder="e.g. 3"></label>'}</div>${c?'':'<small class="mut">The hours count as studied on that day.</small>'}`)}
   ${opt('in progress,not started,want',`<div class="two"><label>Finish by, optional<input type="date" name="target" value="${esc(c?c.target:'')}"></label><label>Hours it takes, optional<input name="hours" inputmode="decimal" autocomplete="off" value="${c&&c.hours!=null?c.hours:''}"></label></div>`)}
   <label>Notes, optional<textarea name="notes" rows="2" maxlength="560">${esc(c?c.notes:'')}</textarea></label>
   <div class="acts">${c?`<button type="button" class="btn danger" data-a="ldel" data-c="${esc(c.name)}">Remove</button>`:''}<button type="button" class="btn" data-close>Cancel</button><button class="btn pri">Save</button></div></form>`);
  const f=$('sheet').querySelector('form');f.course=c;f.elements.pct.addEventListener('input',e=>{const x=e.target;x.touched=true;x.style.setProperty('--p',x.value+'%');$('lPct').textContent=x.value+'%'});lPick(st||was||'in progress')}
function lPick(st){const f=$('sheet').querySelector('form');f.st=st;f.querySelectorAll('.lst .pill').forEach(b=>{const on=b.dataset.v===st;b.classList.toggle('on',on);b.setAttribute('aria-pressed',on)});f.querySelectorAll('[data-on]').forEach(x=>{x.hidden=!x.dataset.on.split(',').includes(st)})}
function learnSave(f){const c=f.course,st=f.st,v=n=>{const x=f.elements[n];return x&&!x.closest('[data-on][hidden]')?x.value.trim():null},set={},name=v('name').replace(/\s+/g,' ');
  const number=(n,min,max,why)=>{const t=v(n);if(!t)return null;const x=+t.replace(',','.');if(!(x>=min&&x<=max)){toast(why);f.elements[n].focus();throw f}return Math.round(x*100)/100};
  const put=(k,x)=>{if(c?c[k]!==x:x!==''&&x!=null)set[k]=x};
  if(!name){toast('Give it a name.');f.elements.name.focus();return}
  const same=lOf(name);if(same&&same!==lOf(c?c.name:'')){toast('"'+same.name+'" is already in your list.');return}
  try{
    put('name',name);put('platform',v('platform'));put('status',st);if(v('hours')!=null)put('hours',number('hours',.1,2000,'Write the hours as a number.'));if(v('target')!=null)put('target',v('target'));if(f.elements.pct.touched&&v('pct')!=null)put('progress',+v('pct')/100);
    let notes=v('notes');const newly=st==='completed'&&(!c||c.status!==st),day=v('day')||todayKey,spent=newly&&!c?number('spent',.08,500,'Write the hours you spent as a number.'):null;
    if(newly&&day>todayKey){toast('That day is still to come.');return}
    if(newly){put('progress',1);notes=('Finished '+df(day).replace('Sept','Sep')+'. '+notes.replace(FIN,'')).trim()}else if(c&&c.status==='completed'&&st!=='completed')notes=notes.replace(FIN,'');
    put('notes',notes);closeSheet();if(!Object.keys(set).length)return;
    lSend(c?{course:c.name,set}:{add:true,set,...(spent?{spent,day}:{})},(c?'Change: ':'New: ')+name);
    if(newly){pop($('lDone'));const n=SH.learn.done;toast('Finished: '+name+(n>1?'. That makes '+n+'.':'.'))}else toast(c?'Saved: '+name:'Added: '+name);
  }catch(e){if(e!==f)throw e}}
function learnTime(name){const c=lOf(name);if(!c)return;openSheet(`<h3>Time on ${esc(c.name)}</h3><form data-f="ltime" class="lform" novalidate><div class="two"><label>Hours<input name="h" inputmode="decimal" autocomplete="off" placeholder="0"></label><label>Minutes<input name="m" inputmode="numeric" autocomplete="off" placeholder="0"></label></div><label>Day<input type="date" name="day" max="${todayKey}" value="${todayKey}"></label><div class="acts"><button type="button" class="btn" data-close>Cancel</button><button class="btn pri">Save</button></div></form>`);$('sheet').querySelector('form').course=c}
function learnTimeSave(f){const n=k=>+(f.elements[k].value.trim().replace(',','.')||0),h=Math.round((n('h')+n('m')/60)*100)/100,day=f.elements.day.value||todayKey;if(!(h>=.08&&h<=12)){toast('Log between 5 minutes and 12 hours.');return}if(day>todayKey){toast('That day is still to come.');return}closeSheet();study(f.course.name,h,day)}
function study(name,hours,date){Q10.push({cid:'s'+uid()+uid(),kind:'study',args:{course:name,hours,date}});q10save();q10paint();toast('Logged '+hf(hours)+' on '+name);q10pump()}
function ringSVG(size,stroke,pct,id){const r=(size-stroke)/2,c=2*Math.PI*r,o=c*(1-clamp(pct,0,1));
  return `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" style="transform:rotate(-90deg)"><defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#a78bfa"/><stop offset="1" stop-color="#f472b6"/></linearGradient></defs><circle cx="${size/2}" cy="${size/2}" r="${r}" fill="none" stroke="rgba(255,255,255,.07)" stroke-width="${stroke}"/><circle class="ring" cx="${size/2}" cy="${size/2}" r="${r}" fill="none" stroke="url(#${id})" stroke-width="${stroke}" stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${o}" style="filter:drop-shadow(0 0 6px rgba(167,139,250,.55))"/></svg>`}
function listProgress(d){const hs=SH?SH.habits.filter(h=>h.today):[];const tops=d.top.filter(x=>x.t.trim());
  let tot=tops.length+d.todos.length+hs.length,done=tops.filter(x=>x.done).length+d.todos.filter(x=>x.done).length+hs.filter(h=>h.done).length;return tot?done/tot:0}
const histOf=k=>(SH&&SH.hist&&SH.hist[k])||[0,0,0];


const fmtDate=d=>d.toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long',year:'numeric'});

/* ---------- TODAY cards ---------- */
function rDate(){const now=new Date(),g=greeting(now.getHours()),p=listProgress(P()),pd=planOff?addDays(now,1):now;
  $('c-date').dataset.sky=planOff?'dawn':light().sky;$('c-date').html=`${band(planOff?dawn():light())}<div class="over"><button class="pill ${planOff?'':'on'}" data-a="pday" data-v="0" aria-pressed="${!planOff}">Today</button><button class="pill ${planOff?'on':''}" data-a="pday" data-v="1" aria-pressed="${!!planOff}">Tomorrow</button></div><div class="spread" style="align-items:flex-end;flex:1"><div><div class="dayhuge"><span>${MON[pd.getMonth()].toUpperCase()}</span>${pd.getDate()}</div><div class="greet" style="margin-top:14px">${g}${who()}</div><div class="mut" style="font-size:13px">${planOff?'Planning tomorrow, ':''}${pd.toLocaleDateString('en-GB',{weekday:'long'})}</div></div><div class="ringwrap">${ringSVG(118,11,p,'gD')}<div class="in"><b>${Math.round(p*100)}%</b><i>list done</i></div></div></div>`}
function rTop(){const d=P(),n=d.top.filter(x=>x.done).length;
  $('c-top').html=`<div class="lbl">Top 3 <b>${n}/3</b></div><div>${d.top.map((x,i)=>`<div class="item ${x.done?'done':''}"><input type="checkbox" class="chk" data-a="top" data-i="${i}" ${x.done?'checked':''} aria-label="Priority ${i+1} done"><span class="fit" data-v="${esc(x.t)}"><textarea rows="1" class="inline" data-a="topt" data-i="${i}" placeholder="Priority ${i+1}" aria-label="Priority ${i+1}" enterkeyhint="done">${esc(x.t)}</textarea></span></div>`).join('')}</div>`}
function rPlan(){const d=P(),gc=calDay(pKey()),whole=gc.filter(e=>e.all);const segs=[['Morning',0,12],['Afternoon',12,17],['Evening',17,24]];const items=[...allBlocks(d).map(b=>({id:b.id,time:b.start,title:b.title})),...gc.filter(e=>!e.all).map(e=>({gc:e,time:e.s,title:e.t}))].sort((a,b)=>a.time.localeCompare(b.time));
  $('c-plan').html=`<div class="lbl">${planOff?'Tomorrow':'Today'}'s plan <b>${items.length||''}</b></div>${whole.length?`<div class="whole"><span class="mut">All day</span>${whole.map(e=>`<button data-a="gev" data-i="${e.i}" style="border-left-color:${e.col}">${esc(e.t)}</button>`).join('')}</div>`:''}${segs.map(([n,a,b])=>{const its=items.filter(x=>{const hh=parseInt(x.time)||0;return hh>=a&&hh<b});return `<div class="seg"><h4>${n}</h4>${its.length?its.map(x=>x.gc?`<div class="blk gc" style="border-color:${x.gc.col}"><time>${esc(x.time)}</time><button class="txt" data-a="gev" data-i="${x.gc.i}">${esc(x.title)}</button></div>`:`<div class="blk"><time>${esc(x.time)}</time><span class="txt">${esc(x.title)}</span><button class="x" data-a="delplan" data-id="${x.id}" aria-label="Delete">×</button></div>`).join(''):`<div class="empty" style="padding-left:16px">Nothing yet</div>`}</div>`}).join('')}<form class="planadd" data-f="plan"><input type="time" name="time" required value="09:00" aria-label="Time"><input name="title" placeholder="Add a time block" required aria-label="Title"><button class="btn pri" aria-label="Add">+</button></form>`}
function rWater(){const d=T(),t=S.settings.waterTarget,p=clamp(d.water/t,0,1),h=78*p;
  $('c-water').html=`<div class="lbl">Water <b>${d.water}/${t}</b></div><div class="water"><svg class="glass" viewBox="0 0 70 96"><defs><clipPath id="gc"><path d="M8 6 L62 6 L56 90 Q55 94 51 94 L19 94 Q15 94 14 90 Z"/></clipPath><linearGradient id="gw" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c084fc"/><stop offset="1" stop-color="#f472b6"/></linearGradient></defs><g clip-path="url(#gc)"><rect x="0" y="${94-h}" width="70" height="${h+2}" fill="url(#gw)" style="transition:y .6s cubic-bezier(.2,.8,.2,1),height .6s cubic-bezier(.2,.8,.2,1)"/></g><path d="M8 6 L62 6 L56 90 Q55 94 51 94 L19 94 Q15 94 14 90 Z" fill="none" stroke="rgba(255,255,255,.35)" stroke-width="2.5"/></svg><div style="display:flex;flex-direction:column;gap:10px;flex:1"><div class="big">${d.water}<small>glasses</small></div><div class="row"><button class="wbtn" data-a="water" data-v="-1" aria-label="Remove a glass">−</button><button class="wbtn p" data-a="water" data-v="1" aria-label="Add a glass">+</button></div></div></div><div class="dots">${Array.from({length:Math.max(t,d.water)},(_,i)=>`<i class="${i<d.water?'on':''}"></i>`).join('')}</div>`}
function rSleep(){const d=T(),base=new Date(),days=[];for(let i=6;i>=0;i--){const dd=addDays(base,-i),x=peek(keyOf(dd));days.push({d:dd,v:x&&x.sleep!=null?x.sleep:null,t:i===0})}
  const max=Math.max(10,...days.map(x=>x.v||0)),vals=days.filter(x=>x.v!=null),avg=vals.length?(vals.reduce((a,b)=>a+b.v,0)/vals.length):0;
  $('c-sleep').html=`<div class="lbl">Sleep <b>${vals.length?'7-day avg '+hrs(avg):''}</b></div><div class="spread"><div class="big">${d.sleep!=null?hrs(d.sleep):'–'}<small>last night</small></div></div><form class="addrow" data-f="sleep"><label class="hm"><input name="h" inputmode="numeric" value="${hmOf(d.sleep)[0]}" placeholder="Hours" aria-label="Hours slept" autocomplete="off" enterkeyhint="done"><i>h</i></label><label class="hm"><input name="m" inputmode="numeric" value="${hmOf(d.sleep)[1]}" placeholder="Min" aria-label="and minutes" autocomplete="off" enterkeyhint="done"><i>min</i></label><button class="btn pri">Log</button></form><div class="bars">${days.map(x=>`<div><b>${x.v!=null?hrs(x.v).replace(' ',''):''}</b><span class="${x.v!=null?'has':''} ${x.t?'today':''}" style="height:${x.v!=null?Math.max(6,x.v/max*70):6}px"></span><em>${DOW[(x.d.getDay()+6)%7][0]}</em></div>`).join('')}</div>`}
function rHabits(){const pk=pickOf('hab'),hs=SH?SH.habits.filter(h=>!h.quit).map(h=>({...h,...habOn(h,pk)})):[],ap=hs.filter(h=>h.today),n=ap.filter(h=>h.done).length;
  $('c-habits').html=`<div class="lbl">Habits <b>${SH?n+'/'+ap.length:''}</b></div>${SH?dayPills(pk,'hday','hab'):''}<div>${!SH?'<div class="skel"><i style="width:62%"></i><i></i><i style="width:80%"></i></div>':hs.length?hs.map(h=>{const lock=!h.today||(h.done&&!h.mine),s=h.streak,note=!h.today?(pk===todayKey?'not today':'not that day'):h.done&&!h.mine?'logged in form':h.prev?(pk===todayKey?'last night':'the night before'):'';return `<div class="hab ${h.done?'done':''} ${h.today?'':'off'}"><input type="checkbox" class="chk" data-a="hab" data-slot="${h.slot}" data-d="${h.at}" ${h.done?'checked':''} ${lock?'disabled':''} aria-label="${esc(h.name)} done ${onDay(pk)}"><span class="txt">${esc(h.name)}${note?`<small class="mut">${note}</small>`:''}</span><span class="streak ${s>=3?'hot':''}" title="Current streak · best ${h.best}">${s} ${s===1?'day':'days'}</span></div>`}).join(''):'<div class="empty">No habits yet.</div>'}</div>${SH&&SH.habits.length<8?'<form class="addrow" data-f="hab"><input name="n" placeholder="New habit" required maxlength="60" aria-label="New habit"><button class="btn pri">Add</button></form>':''}<div class="mut" style="font-size:12px">Gym counts from your logged sessions. To rename a habit, change its name in column A of the Sheet's Settings tab, never the text in column B: its streak hangs on that. To remove one, empty columns A to E of its row.</div>`}
/** What is done and what is left. Which workout comes next is never suggested. */
function gymLine(w){const n=+w.gym_done||0,g=+w.gym_goal||3,left=g-n;return w.trained_today==='yes'?'✓ Trained today: '+w.today_session:left>0?`${left} session${left===1?'':'s'} to go this week`:`✓ Week done: ${n} of ${g} sessions`}
function rLT(){const el=$('c-lt');if(!el)return;const w=SH&&SH.w;if(!w){el.html='<div class="lbl">Life Tracker</div><div class="skel"><i style="width:62%"></i><i></i><i style="width:80%"></i></div>';return}
  const pct=clamp((+w.xp_pct||0)/100,0,1),left=Math.max((+w.xp_next||0)-(+w.xp||0),0),mis=[gymLine(w).replace(/week$/,'week. You choose which.'),String(w.mission_alert||'')].filter(Boolean),hs=SH.habits.filter(h=>!h.quit),q=SH.habits.find(h=>h.quit);
  el.html=`<div class="spread lbl"><span>Life Tracker</span></div><div class="ltgrid"><div><div class="lvl">Level ${+w.level||1} · ${esc(w.level_title||'')}</div><div class="track"><div class="fill" style="width:${pct*100}%"></div></div><div class="mut" style="font-size:13px">${+w.xp||0} XP · ${left} to ${esc(w.next_title||'')} · +${+w.week_xp||0} this week</div><div style="font-size:13px">🏅 ${+w.badges_done||0}/${+w.badges_total||0} badges · next: ${esc(w.next_badge||'')}</div><div class="mut" style="font-size:13px">🔥 ${+w.sessions_total||0} sessions · gym streak ${+w.gym_streak_weeks||0} wk · week score ${+w.week_score||0}</div></div><div><div class="lbl" style="margin:0">Today's mission</div>${mis.map(m=>`<div class="mis ${/^✓/.test(m)?'ok':''}">${esc(m)}</div>`).join('')}</div><div><div class="lbl" style="margin:0">Streaks</div>${hs.length?hs.map(h=>`<div class="sk ${h.risk?'risk':''}"><span>${esc(h.name)}${h.risk?' ⚠️':''}</span><span><b>${h.streak}</b> <span class="mut">best ${h.best}</span></span></div>`).join(''):'<div class="empty">No habits yet.</div>'}</div></div>${q?quitHTML(q):''}`}
const qt=k=>String(SH&&SH.quitText&&SH.quitText[k]||'');
function quitHTML(q){const pk=pickOf('quit'),x=habOn(q,pk),say=qt('tick').replace(/today$/,onDay(pk)),s=q.streak,ms=[7,30,90].map(m=>`<span class="${q.best>=m?'':'mut'}">${q.best>=m?'✓':'○'} ${m} days</span>`).join(' · '),
  msg=esc(q.done?qt('done'):q.risk?qt('risk'):s?qt('on'):qt('zero'));
  return `<div class="quit"><div class="spread"><span class="lbl" style="margin:0">🛡️ ${esc(q.name)}</span><span><b style="font-size:20px">${s}</b> <span class="mut">${esc(s===1?qt('one'):qt('many'))} · best ${q.best}</span></span></div>${dayPills(pk,'hday','quit')}<label class="spread" style="gap:10px;cursor:pointer"><span>${esc(say)}</span><input type="checkbox" class="chk" data-a="hab" data-slot="${q.slot}" data-d="${x.at}" ${x.done?'checked':''} ${!x.today||(x.done&&!x.mine)?'disabled':''} aria-label="${esc(say)}"></label><div class="mut" style="font-size:13px">${msg}</div><div style="font-size:12px">${ms}</div></div>`}
function rMoney(){const el=$('c-money');if(!el)return;const m=SH&&SH.money;
  el.hidden=!m;if(!m){el.html='<div class="lbl">Money</div><div class="skel"><i style="width:62%"></i><i></i><i style="width:80%"></i></div>';return}
  const n=x=>Math.round(+x||0).toLocaleString('fr-FR'),acts=`<div class="acts"><a class="btn sm pri" href="./">+ Log expense</a><a class="btn sm" href="${esc(m.url)}" target="_blank" rel="noopener">Open Money Tracker</a></div>`;
  if(m.error||!m.w){el.html=`<div class="lbl">Money</div><div class="empty">I couldn't read your Money Tracker just now (${esc(m.error||'no data')}).</div>${acts}`;return}
  const w=m.w,mk=String(w['Month key']||''),mon=mk.length===6?new Date(+mk.slice(0,4),+mk.slice(4)-1,1).toLocaleDateString('en-GB',{month:'long',year:'numeric'}):'This month';
  const ev=+w['Everyday']||0,bud=+w['Budget']||0,left=+w['Budget left (everyday)']||0,should=+w['Should be at']||0,p=bud?clamp(ev/bud,0,1):0;
  const pace=bud?(ev<=should?'On pace':'Ahead of pace'):'';
  const tops=[1,2,3].map(i=>({c:w['Top '+i],s:+w['Top '+i+' spent']||0,b:+w['Top '+i+' budget']||0})).filter(x=>x.c);
  const warn=[1,2,3,4,5,6].map(i=>({c:w['Watch '+i],st:String(w['Watch '+i+' status']||'')})).filter(x=>x.c&&/over/i.test(x.st));
  const gT=+w['Goal target']||0,gS=+w['Goal saved']||0;
  el.html=`<div class="spread lbl"><span>Money · ${esc(mon)}</span></div>
  <div class="mon" style="display:flex;flex-direction:column;gap:8px">
   <div class="spread" style="align-items:flex-end"><div><div class="big2">${n(ev)} <small class="mut" style="font-size:14px">/ ${n(bud)} MAD</small></div><div class="mut" style="font-size:13px">everyday spending vs budget</div></div><div style="text-align:right;font-size:13px"><b class="${ev>should?'over':''}">${pace}</b><div class="mut">${n(left)} left · ${n(w['Safe per day'])}/day · ${n(w['Days left'])} days</div></div></div>
   <div class="track"><div class="fill" style="width:${p*100}%"></div></div>
   <div class="row2 mut"><span>All spending this month, big purchases included</span><b>${n(w['Spent'])} MAD</b></div>
   <div class="mchart">${tops.map(x=>{const mx=Math.max(x.s,x.b,1),ov=x.b&&x.s>x.b;return `<div class="mbar"><div class="row2"><span>${esc(x.c)}</span><span class="${ov?'over':''}">${n(x.s)}${x.b?' / '+n(x.b):''}</span></div><div class="mtrack"><div class="mfill ${ov?'ov':''}" style="width:${clamp(x.s/mx,0,1)*100}%"></div>${x.b?`<div class="mbud" style="left:${clamp(x.b/mx,0,1)*100}%"></div>`:''}</div></div>`}).join('')}</div>${+w['Spent last month']?`<div class="row2 mut"><span>Last month, all spending</span><span>${n(w['Spent last month'])} MAD</span></div>`:''}
   ${warn.length?`<div style="font-size:13px">⚠️ ${warn.map(x=>esc(x.c)+' '+esc(x.st.toLowerCase())).join(' · ')}</div>`:''}
   ${gT?`<div class="row2"><span>🎯 ${esc(w['Goal']||'Savings goal')}</span><span>${n(gS)} / ${n(gT)}</span></div><div class="track" style="height:6px"><div class="fill" style="width:${clamp(gS/gT,0,1)*100}%"></div></div>`:''}
   ${+w['Bills left to pay']?`<div class="row2 mut"><span>Bills left to pay</span><span>${n(w['Bills left to pay'])} MAD</span></div>`:''}
   ${acts}</div>`}
const GYM={type:'',min:60,feel:0,prot:'',meal:true,kg:'',plate:[],day:''},GDEF={Push:60,Pull:45,Legs:60,Cardio:30};let lastLog=null; const FOODS=[['Protein',[['chicken','Chicken breast','100 g cooked',31],['turkey','Turkey breast','100 g cooked',29],['beef','Lean beef','100 g cooked',26],['kefta','Kefta (minced beef)','100 g cooked',24],['tuna','Tuna, canned','1 can (120 g)',28],['sardines','Sardines','100 g',25],['salmon','Salmon','100 g',22],['fish','White fish','100 g',20],['eggs','Egg','1 large',6],['greek','Greek yogurt','1 pot (150 g)',15],['yogurt','Plain yogurt','1 pot (110 g)',4],['milk','Milk','1 glass (250 ml)',8],['jben','Fresh cheese (jben)','50 g',7],['whey','Whey shake','1 scoop (30 g)',24]]],['Carbs',[['rice','Rice','1 plate (200 g cooked)',5],['pasta','Pasta','1 plate (200 g cooked)',12],['bread','Bread (khobz)','half a loaf (100 g)',9],['oats','Oats','50 g',7],['potato','Potatoes','200 g',4],['lentils','Lentils','1 plate (200 g cooked)',18],['chickpeas','Chickpeas','150 g cooked',13],['beans','White beans (loubia)','200 g cooked',14]]],['Other',[['pb','Peanut butter','2 tbsp (32 g)',8],['almonds','Almonds','a handful (30 g)',6],['banana','Banana','1 medium',1]]]];const FOOD={};FOODS.forEach(g=>g[1].forEach(f=>FOOD[f[0]]={n:f[1],p:f[2],g:f[3]})); function gTotal(){return Math.round(GYM.plate.reduce((s,x)=>s+(FOOD[x.k]?FOOD[x.k].g*x.q:0),0)+(+GYM.prot||0))} function gNote(){return GYM.plate.filter(x=>FOOD[x.k]).map(x=>FOOD[x.k].n+(x.q!==1?' x'+x.q:'')).concat(+GYM.prot?['other '+Math.round(+GYM.prot)+' g']:[]).join(', ')} function gPlateHtml(){return `<div class="glog"><select data-a="gfood" aria-label="Add a food to this meal"><option value="">+ Add a food…</option>${FOODS.map(g=>`<optgroup label="${g[0]}">${g[1].map(f=>`<option value="${f[0]}">${esc(f[1])} · ${esc(f[2])} · ${f[3]} g protein</option>`).join('')}</optgroup>`).join('')}</select>${GYM.plate.map((x,i)=>{const f=FOOD[x.k];return f?`<div class="spread" style="font-size:13px"><span>${esc(f.n)} <span class="mut">${esc(f.p)}</span></span><span class="gq"><button class="btn sm" data-a="gq" data-i="${i}" data-v="-0.5" aria-label="Less ${esc(f.n)}">−</button><b>${x.q}</b><button class="btn sm" data-a="gq" data-i="${i}" data-v="0.5" aria-label="More ${esc(f.n)}">+</button><span class="mut" style="min-width:40px;text-align:right">${Math.round(f.g*x.q)} g</span></span></div>`:''}).join('')}<div class="grow"><span class="mut">Other protein</span><input type="number" inputmode="numeric" min="0" max="300" placeholder="g" value="${esc(GYM.prot)}" data-a="gprot" aria-label="Other protein in grams"></div><div class="spread"><label class="gchk"><input type="checkbox" data-a="gmeal" ${GYM.meal?'checked':''}>counts as a meal</label><span><b id="gtot">${gTotal()}</b> <span class="mut">g protein</span></span></div><button class="btn pri" data-a="glog" data-k="food">Log meal</button></div>`} const PK='lt.p.';let Q10=Object.keys(localStorage).filter(k=>k.startsWith(PK)).sort().map(read).filter(Boolean);let q10run=false,q10try=0,q10T=0,q10seq=0,known=new Set(Q10.map(o=>o.n));
function q10save(){const now=new Set();for(const o of Q10){if(!o.n)o.n=String(Date.now()).padStart(14,'0')+'-'+String(++q10seq).padStart(4,'0')+uid();now.add(o.n);write(PK+o.n,o)}for(const n of known)if(!now.has(n))localStorage.removeItem(PK+n);known=now;localStorage.setItem('lt.pwait',String(unsent()))}
function q10wk(k){const m=keyOf(monday(parseKey(todayKey)));return k>=m&&k<=todayKey}
/** Until the Sheet answers, the copy on this device may be from an earlier day. Its ticks, meals and sessions belong to that day: today starts empty, and a tap lands on today. */
function roll(w){const was=SH.at?keyOf(new Date(SH.at)):todayKey,gone=Math.round((parseKey(todayKey)-parseKey(was))/864e5);if(gone<1)return;
  const due=(h,k)=>{const n=(parseKey(k).getDay()+6)%7;return h.applies==='Workdays'?n<5:h.applies==='Weekends'?n>4:true};
  for(const h of SH.habits){if(h.log!=null&&h.log.endsWith('0'))h.asked=h.log.length-1;for(let i=gone-1;i>=0;i--){const k=keyOf(addDays(parseKey(todayKey),-i)),at=h.prev?keyOf(addDays(parseKey(k),-1)):k;h.date=at;if(h.days&&!h.days[k])h.days[k]=[at,due(h,at),false,false];if(h.log!=null)h.log+=!i&&due(h,at)?'0':'-'}
    h.today=due(h,todayKey);h.done=h.mine=h.risk=false}
  w.trained_today='no';w.today_session='';w.today_meals=0;w.mission_alert='';
  if(+monday(parseKey(was))!==+monday(parseKey(todayKey))){w.gym_done=w.week_xp=w.week_score=0;w.week_done='//////';if(SH.learn){SH.learn.hoursWeek=0;(SH.learn.list||SH.learn.inProgress).forEach(c=>{c.week=0})}}}
function gApply(){if(!SH||!SH.w)return;if(!SH._w0){SH._w0=Object.assign({},SH.w);SH._h0=structuredClone(SH.habits);SH._l0=structuredClone(SH.learn||null)}SH.habits=structuredClone(SH._h0);SH.learn=structuredClone(SH._l0);const w=Object.assign({},SH._w0);roll(w);const mon=monday(parseKey(todayKey)),ops=quickLogs();
 // the quick view may know newer sessions than these numbers: count from its copy, then add what is still on its way
 const sn=read('lt.snap'),newer=sn&&sn.sessions&&!!sn.test===!!SH.test&&sn.now>(SH.at||0)&&keyOf(monday(new Date(sn.now)))===keyOf(mon);let had=null;
 if(newer){had=new Set(sn.sessions.map(x=>x[2]));const by=byDay(applyOps(sn,queue()).sessions),dn=DOW.map((_,i)=>by[keyOf(addDays(mon,i))]||[]);w.gym_done=dn.flat().length;w.week_done=dn.map(x=>x.join('+')).join('/');w.trained_today=(by[todayKey]||[]).length?'yes':'no';w.today_session=(by[todayKey]||[]).join(', ')}
 const dnOf=()=>{const a=String(w.week_done||'').split('/');while(a.length<7)a.push('');return a};
 [...ticked(),...[...quickTicks(),...(newer?[]:ops),...Q10].sort((a,b)=>a.n<b.n?-1:1)].forEach(o=>{if(o.cancel||(newer&&o.kind==='workout'&&had.has(o.args.ts)===!o.undo))return;const g=o.kind,x=o.args||{},dk=x.date||todayKey,sign=o.undo?-1:1;
  if(g==='workout'&&q10wk(dk)){w.gym_done=Math.max(0,(+w.gym_done||0)+sign);const dn=dnOf(),i=Math.round((parseKey(dk)-mon)/864e5);if(i>=0&&i<7){const t=String(dn[i]).replace(/^✓\s*/,'').split(/[+\s]+/).filter(Boolean);if(sign>0)t.push(x.type);else{const j=t.lastIndexOf(x.type);if(j>=0)t.splice(j,1)}dn[i]=t.join('+')}w.week_done=dn.join('/');
   if(dk===todayKey){if(sign>0){w.trained_today='yes';w.today_session=x.type}else if(!dn[(parseKey(todayKey)-mon)/864e5|0])w.trained_today='no'}}
  else if(g==='food'&&x.meal&&dk===todayKey)w.today_meals=Math.max(0,(+w.today_meals||0)+sign);
  else if(g==='weight'&&sign>0)w.weight_last=x.kg
  else if(g==='tick')SH.habits.forEach(h=>{if(h.opt===x.habit)for(const k in h.days)if(h.days[k][0]===x.date)h.days[k][2]=h.days[k][3]=x.on;if(h.opt===x.habit&&h.log)growTick(h,x.date,x.on);if(h.opt===x.habit&&h.date===x.date){if(x.on!==h.done)h.streak=Math.max(0,h.streak+(x.on?1:-1));h.done=h.mine=x.on}})
  else if(g==='study'&&SH.learn)lStudied(SH.learn,lOf(x.course),x.hours,dk)
  else if(g==='course'&&SH.learn&&SH.learn.list)lApply(SH.learn,x)});
 if(SH.learn&&SH.learn.list)lTally(SH.learn);
 SH.w=w}
const quickLogs=()=>queue().filter(o=>o.type==='log'||o.type==='unlog').map(o=>({n:o.id,kind:'workout',undo:o.type==='unlog',args:{type:o.t,date:o.k,ts:o.ts}}));
/** Habits ticked on Today: those the Sheet has but these numbers do not know yet, and those still on their way. */
const ticked=()=>{const sn=read('lt.snap');if(!sn||!sn.habits||!!sn.test!==!!SH.test||!(sn.now>(SH.at||0)))return [];return sn.habits.flatMap(x=>{const h=SH.habits.find(h=>h.opt===x.h);return h?Object.values(h.days||{}).filter(([at,,done,mine])=>at>=keyOf(addDays(new Date(sn.now),-2))&&!x.f.includes(at)&&x.t.includes(at)!==!!mine).map(([at])=>({kind:'tick',args:{habit:x.h,date:at,on:x.t.includes(at)}})):[]})};
const quickTicks=()=>queue().filter(o=>o.type==='tick').map(o=>({n:o.id,kind:'tick',args:{habit:o.h,date:o.k,on:o.on}}));
/** Every session this device knows of, sent or not. */
const sessions=()=>applyOps(read('lt.snap')||{sessions:[],goal:3},[...queue(),...asOps(Q10.filter(o=>!o.cancel))]).sessions;
function q10paint(){try{gApply();rHabits();rLearn();rGym();rHero();rLT();rRituals();rDate();rWeek();rGrow()}catch(e){}}
function q10label(kind,a){if(a._lab)return a._lab;let l=kind==='workout'?a.type+' '+(+a.min)+' min':kind==='weight'?String(a.kg).replace(',','.')+' kg':((a.meal?'Meal':'Snack')+(+a.prot?', '+(+a.prot)+' g protein':''));if(a.date&&a.date!==todayKey){const d=parseKey(a.date);l+=' ('+DOW[(d.getDay()+6)%7]+' '+d.getDate()+')'}return l}
function q10check(kind,a){if(kind==='workout'){const m=+a.min;if(!(m>=5&&m<=300))return 'Minutes should be between 5 and 300.'}else if(kind==='weight'){const w=+String(a.kg).replace(',','.');if(!(w>=30&&w<=250))return 'Weight should be between 30 and 250 kg.'}else if(kind==='food'){if(!(+a.prot)&&!a.meal)return 'Add some protein or tick meal.'}return ''}
let lastTs=0,tapped={};
/** The second half of a double tap on the same button. */
const twice=k=>{const n=Date.now(),t=n-(tapped[k]||0)<600;if(!t)tapped[k]=n;return t};
const logged=k=>{const i=Math.round((parseKey(k)-monday(parseKey(todayKey)))/864e5),w=SH&&SH.w;return [...(byDay(sessions())[k]||[]),...(w&&i>=0&&i<7?String(String(w.week_done||'').split('/')[i]||'').replace(/^✓\s*/,'').split(/[+\s]+/):[])]};
function gLog(kind,args,btn){const bad=q10check(kind,args);if(bad){toast(bad);return}const a=Object.assign({},args);a.date=a.date||todayKey;
 if(twice(kind+(args._lab||'')))return;
 if(kind==='workout'&&logged(a.date).includes(a.type)){toast(a.type+' is already logged '+(a.date===todayKey?'for today':onDay(a.date).replace(/^y/,'for y'))+'.');return}
 a.ts=Math.max(Date.now(),lastTs+1);lastTs=a.ts;const cid='c'+Date.now().toString(36)+Math.random().toString(36).slice(2,7),label=q10label(kind,a);
 Q10.push({cid:cid,kind:kind,args:a,label:label});q10save();lastLog={cid:cid,label:label,k:kind,args:a};
 if(kind==='food'&&!args._lab){GYM.prot='';GYM.plate=[]}if(kind==='weight')GYM.kg='';if(kind==='workout'){GYM.type='';GYM.feel=0;GYM.day=''}
 q10paint();toast('Saved: '+label);try{navigator.vibrate&&navigator.vibrate(8)}catch(e){}q10pump()}
function gUndoTap(){const L=lastLog;if(!L)return;lastLog=null;const op=Q10.find(o=>o.cid===L.cid);
 if(op&&!op.sent)Q10.splice(Q10.indexOf(op),1);else Q10.push({cid:'u'+Date.now().toString(36),undo:true,kind:L.k,args:L.args,label:L.label});
 q10save();q10paint();toast('Removed: '+L.label);q10pump()}
async function q10pump(){if(q10run||keyBad)return;q10run=true;clearTimeout(q10T);let later=false;
 while(Q10.length){const op=Q10[0];
  if(op.cancel&&!op.sent){Q10.shift();q10save();continue}
  op.sent=true;q10save();setSync();
  try{if(op.undo){const sh=(await api2(entryBody(op))).sheet;epoch++;Q10.shift();q10save();intoSnap(op);if(sh)setSheet(sh)}
   else{const r=await api2(entryBody(op));epoch++;Q10.shift();q10save();if(!r.older)intoSnap(op);
    if(op.cancel){Q10.unshift({n:op.n+'u',cid:'u'+op.cid,undo:true,kind:op.kind,args:op.args,id:r.id,ts:r.ts,label:op.label});q10save()}
    else if(lastLog&&lastLog.cid===op.cid){lastLog.id=r.id;lastLog.ts=r.ts}
    if(r.sheet)setSheet(r.sheet);if(r.pending)later=true}
   q10try=0}
  catch(e){const m=String(e&&e.message||e);
   if(e instanceof Refused&&(op.cancel||hold(op.n,op,m))){Q10.shift();q10save();if(lastLog&&lastLog.cid===op.cid)lastLog=null;toast('Not saved: '+m);q10paint();refreshSheet();continue}
   q10try++;q10save();q10run=false;setSync(false,'entry',e);q10paint();q10T=setTimeout(q10pump,Math.min(60000,1500*2**Math.min(q10try,6)));return}}
 q10run=false;setSync(true,'entry');q10paint();if(later)setTimeout(()=>refreshSheet(),5000)}
const GOAL_PM=3; function gUndo(food){return lastLog&&((lastLog.k==='food')===food)?`<div class="spread mut" style="font-size:12px"><span>Saved: ${esc(lastLog.label)}</span><button class="btn sm" data-a="gundo">Undo</button></div>`:''} const GYMRE=/\b(gym|push|pull|legs?|leg day|workout|cardio|training|train)\b/i; function gPlanned(k){return allBlocks(peek(k)).some(b=>GYMRE.test(b.title||''))} function gSess(k){return ((SH&&SH.hist&&SH.hist[k])||[0,0,0])[2]} function gWeek(w){const mon=monday(parseKey(todayKey)),dn=String(w.week_done||'').split('/');return `<div class="gweek">${DOW.map((d,i)=>{const k=keyOf(addDays(mon,i)),done=dn[i]||(gSess(k)?'✓':''),past=k<=todayKey,miss=past&&!done&&gPlanned(k);return `<div class="gwd ${done?'on':''} ${k===todayKey?'now':''}"><span>${d}</span><b>${done?'✓ '+esc(done.replace(/^✓\s*/,'')||'').replace(/[+\s]+/g,'<br>'):miss?'<button class="btn sm" data-a="gday" data-v="'+k+'">Log it</button>':''}</b></div>`}).join('')}</div>${DOW.some((d,i)=>{const k=keyOf(addDays(mon,i));return k<todayKey&&!(dn[i]||gSess(k))&&gPlanned(k)})?'<div class="mut" style="font-size:12px;margin-top:6px">You planned gym on a day with no workout logged. Tap Log it if you went.</div>':''}`} const gDays=()=>dayPills(GYM.day||todayKey,'gday'); function rGym(){const w=SH&&SH.w,sk='<div class="skel"><i style="width:62%"></i><i></i><i style="width:80%"></i></div>';if(!w){$('c-gym').html='<div class="lbl">Gym this week</div>'+sk;$('c-food').html='<div class="lbl">Protein meals today</div>'+sk;return} const done=+w.gym_done||0,goal=+w.gym_goal||3,m=+w.today_meals||0,wkey=keyOf(monday(parseKey(todayKey)));if(rGym.wk===wkey)weekWin(wkey,rGym.n,done,goal,streaks(sessions(),goal,todayKey).current);rGym.wk=wkey;rGym.n=done; $('c-gym').html=`<div class="spread lbl"><span>Gym this week</span></div><div class="gtop"><div><div class="gbig"><b>${done}</b> <span class="mut">/ ${goal} sessions</span></div><div class="gdots">${Array.from({length:Math.max(goal,done)},(_,i)=>`<i class="${i<done?'on':''}"></i>`).join('')}</div><div class="mut" style="font-size:13px;margin-top:8px">${done>goal?'Good week ✓ +'+(done-goal)+' extra':done>=goal?'Good week ✓':(w.trained_today==='yes'?'Trained today ✓ '+esc(w.today_session||''):esc(gymLine(w)))}</div>${gWeek(w)}</div><div class="glog">${gDays()}<div class="pills">${['Push','Pull','Legs','Cardio'].map(t=>`<button class="pill ${GYM.type===t?'on':''}" data-a="gtype" data-v="${t}" aria-pressed="${GYM.type===t}">${t}</button>`).join('')}</div><div class="grow"><span class="mut">Minutes</span><input type="number" inputmode="numeric" min="5" max="300" value="${esc(GYM.min)}" data-a="gmin" aria-label="Workout minutes"><span class="gfeel"><span class="mut">Felt</span>${[1,2,3,4,5].map(n=>`<button class="btn sm ${GYM.feel===n?'pri':''}" data-a="gfeel" data-v="${n}" aria-label="Felt ${n} out of 5">${n}</button>`).join('')}</span></div><button class="btn pri" data-a="glog" data-k="workout">${GYM.day&&GYM.day!==todayKey?'Log workout for '+DOW[(parseKey(GYM.day).getDay()+6)%7]+' '+parseKey(GYM.day).getDate():'Log workout'}</button><div class="grow"><span class="mut">Weight</span><input type="number" inputmode="decimal" step="0.1" min="30" max="250" placeholder="kg" value="${esc(GYM.kg)}" data-a="gkg" aria-label="Bodyweight in kg"><button class="btn sm" data-a="glog" data-k="weight">Log</button>${w.weight_last?`<span class="mut">last ${esc(w.weight_last)} kg</span>`:''}</div></div></div>${gUndo(false)}`; $('c-food').html=`<div class="lbl">Protein meals today</div><div class="gpm"><span class="gbig"><b>${m}</b> <span class="mut">/ ${GOAL_PM}</span></span><button class="btn pri" data-a="gpm" ${m>=GOAL_PM?'disabled':''}>${m>=GOAL_PM?'Done for today ✓':'+ Protein meal'}</button></div><div class="mut" style="font-size:13px">One tap for each meal with protein. No grams needed.</div><button class="btn sm" data-a="gpick">${GYM.open?'Hide the food list':'Pick foods (optional)'}</button>${GYM.open?gPlateHtml():''}${gUndo(true)}`} 
  
  
function rRead(){const b=S.settings.book,p=b.total?clamp(b.pages/b.total,0,1):0;
  $('c-read').html=`<div class="lbl">Reading <b>${Math.round(p*100)}%</b></div><input data-a="btitle" value="${esc(b.title)}" placeholder="Current book title" aria-label="Book title"><div class="spread"><div class="big" style="font-size:38px">${b.pages}<small>/ ${b.total} pages</small></div></div><div class="track"><div class="fill" style="width:${p*100}%"></div></div><div class="mini"><label>Pages read<input type="number" inputmode="numeric" data-a="bpages" value="${b.pages}" min="0"></label><label>Total pages<input type="number" inputmode="numeric" data-a="btotal" value="${b.total}" min="1"></label></div><div class="row" style="gap:6px"><button class="btn sm" data-a="bplus" data-v="10">+10 pages</button><button class="btn sm" data-a="bplus" data-v="25">+25</button></div>`}
function rCheck(){const d=T();const r=(k,lab)=>`<div><div class="spread" style="margin-bottom:6px"><span style="font-weight:600">${lab}</span><span class="mut" style="font-size:13px">${d[k]?d[k]+'/5':'not rated'}</span></div><div class="rate">${[1,2,3,4,5].map(v=>`<button class="${d[k]===v?'on':''}" data-a="rate" data-k="${k}" data-v="${v}">${v}</button>`).join('')}</div></div>`;
  $('c-check').html=`<div class="lbl">Evening check-in</div>${r('mood','Mood')}${r('energy','Energy')}`}
const gymToday=()=>!!((SH&&SH.w&&SH.w.trained_today==='yes')||(T().gym&&T().gym.trained===true));function ritFor(k,g){const dw=new Date(k+'T12:00:00').getDay(),wk=dw>0&&dw<6;return ((SH&&SH.rit)||[]).filter(r=>r.on==='all'||(r.on==='wd'&&wk)||r.on===dw).map(r=>Object.assign({},r,{req:!r.opt&&!(r.gym&&(g||!wk))}))}const gymOn=k=>k===todayKey?gymToday():histOf(k)[2]>0||!!(peek(k)&&peek(k).gym&&peek(k).gym.trained);
/** What the count of a day was made from: its ticked rituals, and whether there was a workout. */
const ritOf=k=>{const r=day(k).rit;return Object.keys(r).filter(i=>r[i]).sort().join()+(gymOn(k)?'+gym':'')};
function ritCount(k){const d=day(k),rq=ritFor(k,gymOn(k)).filter(r=>r.req),n=rq.filter(r=>d.rit[r.id]).length;d.ritOK=rq.length>0&&n===rq.length;d.ritN=n+'/'+rq.length;d.ritS=ritOf(k);touchDay(k)}
function ritSave(k){ritCount(k);rRituals()}
/** A workout changes what its day asks for, on whichever screen or device it was logged or removed. So does a tick from another device. Only such days are counted again: a routine that changes later must not rewrite the past. */
function ritCheck(){if(SH.today!==todayKey||!SH.rit)return;for(const k in S.days){const d=S.days[k];if(d.ritN&&k<=todayKey&&(d.ritS==null?k===todayKey:d.ritS!==ritOf(k)))ritCount(k)}}
function ritStreak(){let s=0,miss=0;const t=new Date();t.setHours(12,0,0,0);for(let i=1;i<400;i++){const x=new Date(t);x.setDate(t.getDate()-i);const p=peek(keyOf(x));if(p&&p.ritOK){s++;miss=0}else if(++miss>=2)break}return s+(T().ritOK?1:0)}function rRituals(){const el=$('c-rit');if(!el)return;const pk=pickOf('rit'),now=pk===todayKey,d={...newDay(),...peek(pk)},g=gymOn(pk),L=ritFor(pk,g),rq=L.filter(r=>r.req),n=rq.filter(r=>d.rit[r.id]).length,ok=rq.length>0&&n===rq.length,s=ritStreak(),y=new Date();y.setDate(y.getDate()-1);const py=peek(keyOf(y)),slip=now&&s>0&&!ok&&!(py&&py.ritOK);  const msg=ok?'All done for '+(now?'today':dayName(pk).replace('Yesterday','yesterday'))+'. Nice.':slip?"Yesterday slipped, and that's fine. Finish today and the streak keeps going.":d.minDay?'Minimum day: the short versions count as a full day.':'Tick them as you go. The optional ones never break anything.';  el.html=`<div class="spread lbl"><span>Rituals <b>${n}/${rq.length}</b></span><span class="mut" style="font-size:13px">🔥 ${s} ${s===1?'day':'days'}</span></div>${dayPills(pk,'hday','rit')}<label class="hab" style="cursor:pointer"><span class="txt"><b>Minimum day</b> <span class="mut" style="font-size:13px">rough day? short versions count</span></span><input type="checkbox" class="chk" data-a="minday" ${d.minDay?'checked':''} aria-label="Minimum day"></label><div>${L.map(r=>`<label class="hab ${d.rit[r.id]?'done':''}" style="cursor:pointer"><input type="checkbox" class="chk" data-a="rit" data-id="${r.id}" ${d.rit[r.id]?'checked':''} aria-label="${esc(r.n)}"><span class="txt"><b>${esc(r.n)}</b> <span class="mut" style="font-size:13px">${esc(r.w)}</span><br><span class="mut" style="font-size:13px">${esc(d.minDay?r.b:r.f)}</span></span>${r.req?'':`<small class="mut">${r.gym&&g?'gym day':'optional'}</small>`}</label>`).join('')}</div><div class="mut" style="font-size:13px;margin-top:8px">${msg}</div>`}function rTodo(){const d=P(),n=d.todos.filter(x=>x.done).length;
  $('c-todo').html=`<div class="lbl">To-do <b>${d.todos.length?n+'/'+d.todos.length:''}</b></div><div>${d.todos.length?d.todos.map(x=>`<div class="item ${x.done?'done':''}"><input type="checkbox" class="chk" data-a="todo" data-id="${x.id}" ${x.done?'checked':''} aria-label="Done"><span class="txt">${esc(x.t)}</span><button class="x" data-a="deltodo" data-id="${x.id}" aria-label="Delete">×</button></div>`).join(''):'<div class="empty">Nothing on the list.</div>'}</div><form class="addrow" data-f="todo"><input name="t" placeholder="Add a to-do" required aria-label="New to-do"><button class="btn pri">Add</button></form>`}
function rLine(){const d=T(),past=Object.keys(S.days).filter(k=>k<todayKey&&S.days[k].line&&S.days[k].line.trim()).sort().reverse().slice(0,7);
  $('c-line').html=`<div class="lbl">One line a day</div><input data-a="line" maxlength="200" value="${esc(d.line)}" placeholder="Today in one line…" aria-label="Today's line"><div class="lines">${past.length?past.map(k=>{const dd=parseKey(k);return `<div><time>${dd.getDate()} ${MON[dd.getMonth()]}</time><span>${esc(S.days[k].line)}</span></div>`}).join(''):'<div class="empty" style="border:0">Your last 7 lines will show here.</div>'}</div>`}

/* focus timer */
let TM={dur:S.settings.focusMin*60,left:S.settings.focusMin*60,end:0,run:false,logged:0};
try{const s=JSON.parse(localStorage.getItem(LT));if(s&&s.dur){TM=Object.assign(TM,s)}}catch(e){}
const tLeft=()=>TM.run?Math.max(0,(TM.end-Date.now())/1000):TM.left;
function saveTM(){try{localStorage.setItem(LT,JSON.stringify(TM))}catch(e){}}
/** The minutes and what was counted (S.tm) are kept in one step: a planner that is opened again, or open twice, must neither count them a second time nor lose them.
    Each minute counts for the day it ran on: a timer can run past midnight, or be found finished the next morning. */
function logFocus(){const o=S.tm;if(o&&o.end===TM.end&&o.logged>TM.logged)TM.logged=o.logged;const done=Math.floor(TM.dur-tLeft());if(done<=TM.logged)return;
  for(let s=TM.logged;s<done;){const t=new Date(TM.end-(TM.dur-s)*1000),k=keyOf(t),n=Math.min(done-s,Math.max(1,Math.ceil((new Date(t.getFullYear(),t.getMonth(),t.getDate()+1)-t)/1000))),d=day(k);d.focusSec=(d.focusSec||0)+n;touchDay(k);s+=n}
  TM.logged=done;S.tm={end:TM.end,logged:done};saveLocal();saveTM()}
function rFocus(){const l=tLeft(),p=TM.dur?l/TM.dur:0,m=Math.floor(l/60),s=Math.floor(l%60),fm=Math.round((T().focusSec||0)/60);
  $('c-focus').html=`<div class="lbl">Focus timer <b>${fm} min today</b></div><div class="timer"><div class="tring">${ringSVG(180,12,p,'gT')}<div class="in"><b id="tNum">${pad(m)}:${pad(s)}</b><i>${TM.run?'focusing':l<=0?'done':TM.left<TM.dur?'paused':'ready'}</i></div></div><div class="tctl"><button class="btn pri" data-a="tgo">${TM.run?'Pause':l<TM.dur&&l>0?'Resume':'Start'}</button><button class="btn" data-a="treset">Reset</button></div><label class="tset">Minutes <input type="number" inputmode="numeric" min="1" max="240" data-a="tmin" value="${Math.round(TM.dur/60)}"></label></div>`}
function tick(){if(!TM.run)return;const l=tLeft();const n=$('tNum');if(n)n.textContent=pad(Math.floor(l/60))+':'+pad(Math.floor(l%60));
  const c=document.querySelector('#c-focus circle.ring');if(c){const len=parseFloat(c.getAttribute('stroke-dasharray'));c.setAttribute('stroke-dashoffset',len*(1-l/TM.dur))}
  if(l<=0){logFocus();TM.run=false;TM.left=0;saveTM();rFocus();rDate();chime();toast('Focus session done. Nice work.')}else if(TM.dur-l-TM.logged>=60){logFocus();rFocus()}}
setInterval(tick,500);
function chime(){try{const A=new (window.AudioContext||window.webkitAudioContext)();[0,.25,.5].forEach((t,i)=>{const o=A.createOscillator(),g=A.createGain();o.frequency.value=[660,880,990][i];g.gain.setValueAtTime(.0001,A.currentTime+t);g.gain.exponentialRampToValueAtTime(.2,A.currentTime+t+.02);g.gain.exponentialRampToValueAtTime(.0001,A.currentTime+t+.4);o.connect(g).connect(A.destination);o.start(A.currentTime+t);o.stop(A.currentTime+t+.45)})}catch(e){}try{navigator.vibrate&&navigator.vibrate([200,100,200])}catch(e){}}

function renderToday(){rHero();rLT();rMoney();rLearn();rDate();rTop();rPlan();rWater();rSleep();rFocus();rHabits();rGym();rRead();rCheck();rRituals();rTodo();rLine();
  const dm=$('dump');if(document.activeElement!==dm)dm.value=P().dump||''}

/* ---------- WEEK ---------- */
let wStart=monday(new Date());const H0=6,H1=24,HP=44;
/** On a phone only half the week fits: bring today into view, next to the hours. */
function toNow(){const c=$('cal'),d=c.querySelector('.dcol.now');if(!d)return;const h=c.querySelector('.hours').offsetWidth;c.scrollLeft=d.offsetLeft-h-(c.clientWidth-h-d.offsetWidth)/2}
function weekBlocks(){const out=[];for(let i=0;i<7;i++){const k=keyOf(addDays(wStart,i)),x=peek(k);allBlocks(x).forEach(b=>out.push(Object.assign({},b,{k,i})))}return out}
function toMin(t){const[a,b]=(t||'0:0').split(':').map(Number);return a*60+(b||0)} const hm=m=>pad(Math.floor(m/60))+':'+pad(m%60);const endOf=s=>hm(Math.min(toMin(s)+60,1439)); function allBlocks(x){if(!x)return[];const out=(x.blocks||[]).slice();(x.plan||[]).forEach(p=>{const s=p.time||'09:00';out.push({id:p.id,title:p.title,start:s,end:endOf(s),color:COLORS[0]})});return out} function dropBlock(x,id){x.blocks=(x.blocks||[]).filter(z=>z.id!==id);x.plan=(x.plan||[]).filter(z=>z.id!==id)}
/* ---------- the win of the week ----------
   One line a week: one thing shipped or learned. Kept with the settings, under the Monday of its week, so every week is on every device and two weeks never overwrite each other.
   The box stands on Plan from Friday to Sunday. On Week it stands for the week shown, with the other weeks under it. */
let winAll=false;const wins=()=>S.settings.wins||{},winOf=k=>String(wins()[k]||'');
function winBox(k,name){const t=esc(winOf(k));return `<div class="winbox"><span class="fit" data-v="${t}"><textarea rows="1" data-a="win" data-w="${k}" maxlength="200" placeholder="One thing you shipped or learned" aria-label="${name}" enterkeyhint="done">${t}</textarea></span></div>`}
function rWin(){const now=new Date(),here=keyOf(monday(now)),k=keyOf(wStart),name=k===here?"This week's win":'Win of that week',c=$('c-win'),old=Object.keys(wins()).filter(x=>x!==k&&winOf(x).trim()).sort().reverse();
  c.hidden=(now.getDay()+6)%7<4;c.html=c.hidden?'':`<div class="lbl">This week's win</div>${winBox(here,"This week's win")}`;
  $('c-wins').html=`<div class="lbl">${k>here?'Your wins':name} <b>${old.length>5?`<button class="link" data-a="winall" aria-expanded="${winAll}">${winAll?'Show fewer':'Show all '+old.length}</button>`:''}</b></div>${k>here?'':winBox(k,name)}<div class="lines">${old.length?old.slice(0,winAll?old.length:5).map(x=>{const d=addDays(parseKey(x),4);return `<div><time>${d.getDate()} ${MON[d.getMonth()]}${now-d<300*864e5?'':' '+d.getFullYear()}</time><span>${esc(winOf(x))}</span></div>`}).join(''):'<div class="empty" style="border:0">Your other weeks will show here.</div>'}</div>`}
function rWeek(){rWin();const end=addDays(wStart,6);$('wTitle').textContent=`${wStart.getDate()} ${MON[wStart.getMonth()]} – ${end.getDate()} ${MON[end.getMonth()]} ${end.getFullYear()}`;
  $('calLine').html=calLine();const bl=weekBlocks(),hrs=[],gc=[0,1,2,3,4,5,6].map(i=>calDay(keyOf(addDays(wStart,i))));for(let h=H0;h<H1;h++)hrs.push(h);
  let html=`<div class="calin"><div class="ch"></div>`;
  for(let i=0;i<7;i++){const dd=addDays(wStart,i);html+=`<div class="ch ${keyOf(dd)===todayKey?'now':''}">${DOW[i]}<b>${dd.getDate()}</b></div>`}
  if(gc.some(l=>l.some(e=>e.all)))html+=`<div class="ad adl">all day</div>${gc.map(l=>`<div class="ad">${l.filter(e=>e.all).map(e=>`<button data-a="gev" data-i="${e.i}" style="border-left-color:${e.col}">${esc(e.t)}</button>`).join('')}</div>`).join('')}`;
  html+=`<div class="hours">${hrs.map(h=>`<div>${h===H0?'':pad(h)+':00'}</div>`).join('')}</div>`;
  const now=new Date();
  for(let i=0;i<7;i++){const dd=addDays(wStart,i),k=keyOf(dd);html+=`<div class="dcol ${k===todayKey?'now':''}" data-day="${i}" style="height:${(H1-H0)*HP}px">`;
    if(k===todayKey){const m=now.getHours()*60+now.getMinutes()-H0*60;if(m>=0)html+=`<div class="nowline" style="top:${m/60*HP}px"></div>`}
    const box=(a,z)=>{const s=clamp(toMin(a)-H0*60,0,(H1-H0)*60),e=clamp(toMin(z)-H0*60,0,(H1-H0)*60),h=Math.max(20,(e-s)/60*HP);return{top:Math.min(s/60*HP,(H1-H0)*HP-h),h}};
    lanes([...bl.filter(b=>b.i===i).map(b=>({b,...box(b.start,b.end)})),...gc[i].filter(e=>!e.all).map(e=>({e,...box(e.s,e.z)}))]).forEach(x=>{const b=x.b,e=x.e,at=`top:${x.top}px;height:${x.h}px;${laneCss(x)}`,how=(x.n>1?' duo':'')+(x.h<30?' low':''),when=(a,z)=>`<small>${esc(a)}<span>–${esc(z)}</span></small>`;
      html+=e?`<button class="ev gc${how}" data-a="gev" data-i="${e.i}" style="${at}border-left-color:${e.col}">${esc(e.t)}${when(e.s,e.z)}</button>`:`<button class="ev${how}" data-a="editblk" data-k="${b.k}" data-id="${b.id}" style="${at}background:${COLORS.includes(b.color)?b.color:'#a78bfa'}">${esc(b.title)}${GYMRE.test(b.title||'')&&gSess(b.k)?' ✓':''}${when(b.start,b.end)}</button>`});
    html+=`</div>`}
  $('cal').html=html+'</div>';
  // stats
  let hDone=0,hPos=0,sl=[],wa=[],gym=0,foc=0;
  for(let i=0;i<7;i++){const k=keyOf(addDays(wStart,i));if(k>todayKey)continue;const hh=histOf(k);hDone+=hh[0];hPos+=hh[1];gym+=hh[2];const x=peek(k);if(!x)continue;if(x.sleep!=null)sl.push(x.sleep);if(x.water)wa.push(x.water);foc+=Math.round((x.focusSec||0)/60)}
  const avg=(a,u,l)=>a.length?[(a.reduce((p,c)=>p+c,0)/a.length).toFixed(1),u,l,`over ${a.length} day${a.length===1?'':'s'}`]:['–','',l,'nothing logged'];
  const st=[hPos?[Math.round(hDone/hPos*100),'%','Habits completed',`${hDone} of ${hPos}`]:['–','','Habits completed','nothing due yet'],avg(sl,'h','Average sleep'),avg(wa,'gl','Water average'),[gym,'','Gym sessions',''],[foc,'min','Focus minutes','']];
  $('wStats').html=st.map(([v,u,l,n])=>`<div class="stat"><div class="big">${v}<small>${u}</small></div><p>${l}</p>${n?`<span>${n}</span>`:''}</div>`).join('');
}
function blockSheet(k,id){let b=null;if(id){const x=peek(k);b=allBlocks(x).find(z=>z.id===id)||null}
  const dIdx=b?((parseKey(k).getDay()+6)%7):((new Date().getDay()+6)%7);let col=b?b.color:COLORS[0];
  openSheet(`<h3>${b?'Edit block':'New block'}</h3><form id="bf" style="display:flex;flex-direction:column;gap:12px"><label>Title<input name="title" required value="${esc(b?b.title:'')}" placeholder="Deep work, gym, meeting…"></label><label>Day<select name="day">${DOW.map((d,i)=>{const dd=addDays(wStart,i);return `<option value="${i}" ${i===dIdx?'selected':''}>${d} ${dd.getDate()} ${MON[dd.getMonth()]}</option>`}).join('')}</select></label><div class="two"><label>Start<input type="time" name="start" required value="${esc(b?b.start:'09:00')}"></label><label>End<input type="time" name="end" required value="${esc(b?b.end:'10:00')}"></label></div><label>Colour<div class="sw">${COLORS.map(c=>`<button type="button" data-c="${c}" class="${c===col?'on':''}" style="background:${c}" aria-label="Colour ${c}"></button>`).join('')}</div></label>${calBell(b)}<div class="acts">${b?'<button type="button" class="btn danger" id="bdel">Delete</button>':''}<button type="button" class="btn" data-close>Cancel</button><button class="btn pri">${b?'Save':'Add'}</button></div></form>`);
  const f=$('bf');f.querySelectorAll('.sw button').forEach(x=>x.onclick=()=>{col=x.dataset.c;f.querySelectorAll('.sw button').forEach(y=>y.classList.toggle('on',y===x))});
  if(b)$('bdel').onclick=()=>{const x=day(k);dropBlock(x,id);touchDay(k);closeSheet();rWeek();rPlan()};
  f.onsubmit=e=>{e.preventDefault();const fd=new FormData(f),st=fd.get('start'),en=fd.get('end');if(toMin(en)<=toMin(st)){toast('End time must be after start');return}
    const nk=keyOf(addDays(wStart,+fd.get('day'))),nb={id:id||uid(),title:String(fd.get('title')).trim(),start:st,end:en,color:col},rem=fd.get('rem');
    if(rem==null||rem===''){if(b&&b.rem!=null)nb.rem=b.rem}else if(b||+rem!==10)nb.rem=+rem;
    if(b){const x=day(k);dropBlock(x,id);touchDay(k)}day(nk).blocks.push(nb);touchDay(nk);closeSheet();rWeek();rPlan()}}

/* ---------- 2027 ---------- */
function rAreas(){const a=S.settings.areas;$('areas').html=AREAS.map(n=>`<div class="area"><span>${n}</span><input type="range" min="1" max="10" step="1" value="${a[n]}" data-a="area" data-k="${n}" style="--p:${(a[n]-1)/9*100}%" aria-label="${n} score"><output>${a[n]}</output></div>`).join('');rAvg();rRadar()}
function rAvg(){const a=S.settings.areas;$('areaAvg').textContent='avg '+(AREAS.reduce((s,n)=>s+a[n],0)/8).toFixed(1)}
function rRadar(){const a=S.settings.areas,c=200,R=140,pt=(i,v)=>{const ang=-Math.PI/2+i*2*Math.PI/8;return[c+Math.cos(ang)*R*v/10,c+Math.sin(ang)*R*v/10]};
  let g='<defs><radialGradient id="rg"><stop offset="0" stop-color="#f472b6" stop-opacity=".55"/><stop offset="1" stop-color="#a78bfa" stop-opacity=".35"/></radialGradient></defs>';
  for(let l=2;l<=10;l+=2)g+=`<polygon points="${AREAS.map((_,i)=>pt(i,l).join(',')).join(' ')}" fill="none" stroke="rgba(255,255,255,${l===10?.14:.07})"/>`;
  AREAS.forEach((n,i)=>{const[x,y]=pt(i,10);g+=`<line x1="${c}" y1="${c}" x2="${x}" y2="${y}" stroke="rgba(255,255,255,.07)"/>`;const[lx,ly]=pt(i,11.9);g+=`<text x="${lx}" y="${ly}" fill="#c9c2bc" font-size="13" font-weight="600" text-anchor="middle" dominant-baseline="middle">${n}</text>`});
  g+=`<polygon points="${AREAS.map((n,i)=>pt(i,a[n]).join(',')).join(' ')}" fill="url(#rg)" stroke="#a78bfa" stroke-width="2.5" stroke-linejoin="round" style="filter:drop-shadow(0 0 10px rgba(167,139,250,.5))"/>`;
  AREAS.forEach((n,i)=>{const[x,y]=pt(i,a[n]);g+=`<circle cx="${x}" cy="${y}" r="4.5" fill="#fff" stroke="#f472b6" stroke-width="2"/>`});$('radar').html=g}
function rHeat(){const Y=Math.max(2027,new Date().getFullYear()),y0=new Date(Y,0,1);$('heatT').textContent=Y+' · habits completed per day';let html='<div class="heatin">';const off=(y0.getDay()+6)%7;let col=0,lastM=-1;
  // month labels row + squares column by column
  const cells=[];for(let i=0;i<off;i++)cells.push(null);for(let d=new Date(y0);d.getFullYear()===Y;d=addDays(d,1))cells.push(new Date(d));
  for(let i=0;i<cells.length;i+=7){const wk=cells.slice(i,i+7),first=wk.find(Boolean);let lab='';if(first){const m=wk.filter(Boolean).find(x=>x.getDate()===1)||(i===0?first:null);if(m&&m.getMonth()!==lastM){lab=MON[m.getMonth()];lastM=m.getMonth()}}
    html+=`<div class="hm">${lab}</div>`;for(let j=0;j<7;j++){const d=wk[j];if(!d){html+='<div></div>';continue}const k=keyOf(d),hh=histOf(k),n=hh[0],r=hh[1]?n/hh[1]:0,l=n===0?0:r<.34?1:r<.67?2:r<1?3:4;html+=`<button class="sq ${l?'l'+l:''} ${k===todayKey?'td':''}" data-k="${k}" data-n="${n}" data-t="${hh[1]}" aria-label="${k}: ${n} habits"></button>`}
    col++}
  $('heat').html=html+'</div>'}
function heatInfo(el){const d=parseKey(el.dataset.k),n=+el.dataset.n,t=+el.dataset.t;return `${d.toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'short',year:'numeric'})} · ${n}/${t} habits`}
function rGoals(){const g=S.settings.goals;$('c-goals').html=`<div class="lbl">2027 goals <b>${g.length?Math.round(g.reduce((s,x)=>s+x.pct,0)/g.length)+'% overall':''}</b></div><div>${g.length?g.map(x=>`<div class="goal"><div class="spread"><input class="inline" data-a="goalname" data-id="${x.id}" value="${esc(x.name)}" aria-label="Goal"><span class="pc">${x.pct}%</span><button class="x" data-a="delgoal" data-id="${x.id}" aria-label="Delete goal">×</button></div><div class="track"><div class="fill" style="width:${x.pct}%"></div></div><input type="range" min="0" max="100" step="5" value="${x.pct}" data-a="goalpct" data-id="${x.id}" style="--p:${x.pct}%" aria-label="Progress"></div>`).join(''):'<div class="empty">No goals yet.</div>'}</div><form class="addrow" data-f="goal"><input name="n" placeholder="Add a 2027 goal" required aria-label="New goal"><button class="btn pri">Add</button></form>`}
function render2027(){rAreas();rHeat();rGoals()}


/* ---------- GROW: a picture per habit that follows its streak, with one life to spare ---------- */
const growTick=(h,date,on)=>{const i=h.log.length-1-Math.round((parseKey(h.date)-parseKey(date))/864e5);if(i<0||i>=h.log.length||(h.log[i]==='1')===!!on)return;h.log=h.log.slice(0,i)+(on?'1':'0')+h.log.slice(i+1);h.total=Math.max(0,h.total+(on?1:-1))};
const lookFor=h=>lookOf(h,S.settings.look||{}),lower=s=>s.charAt(0).toLowerCase()+s.slice(1);
/** On which days of the calendar a habit was done: true, false, or null when it was not due. */
const habitDay=(h,k)=>{const i=h.log.length-1-Math.round((parseKey(todayKey)-parseKey(k))/864e5),c=h.log[i];return c==='1'?true:c==='0'?false:null};
const nPieces=(look,n)=>n+' '+UNIT[look][n===1?0:1];
/** asked: a day that was open in the copy on this device and is over now. It may be ticked on another one: no life is lost until the Sheet has answered. */
const runOf=h=>{const i=h.asked,r=streakOf(h.log[i]==='0'?h.log.slice(0,i)+'-'+h.log.slice(i+1):h.log,h.streak);return{...r,full:Math.max(r.full,growth(h.best).full)}},inRow=n=>n===1?'1 day':n+' days';
const HEART='<svg viewBox="0 0 24 24"><path d="M12 21C5 15.500 2 12 2 8a5.500 5.500 0 0 1 10-3.200A5.500 5.500 0 0 1 22 8c0 4-3 7.500-10 13Z"/></svg>';
/** The two lives of a streak. No streak, no lives to show. */
const hearts=r=>r.n?`<span class="ghearts ${r.last?'one':r.saved?'safe':''}" aria-hidden="true">${HEART+HEART}</span>`:'';
/** What a card has to say about its streak: one life left, saved, or back to zero. */
function lifeSay(h,r){const best=Math.max(h.best,r.lost);
  if(r.last)return['one','One life left',!h.today?'Next time decides. Be there.':h.prev?'Did it last night? Tick it and the streak is safe.':lifeLine(Math.round(parseKey(todayKey)/864e5)+h.slot)];
  if(r.saved)return['safe','Life back!',`${inRow(r.n)} in a row. Keep going.`];
  if(!r.n&&r.lost)return['zero','Back to zero',`${inRow(r.lost)} gone. Start again${h.today?' today':''}${best>1?` and beat your best, ${best}`:''}.`];
  return null}
function growCard(o){const r=o.run,g=growth(r?r.n:o.total,o.sizes),left=g.of-g.n,say=o.say,full=r?r.full:g.full;
  return `<div class="gcard ${o.done?'fed':''} ${r&&r.last?'dry':''} ${say?'l-'+say[0]:''}"><button class="gpic" data-a="gopen" data-id="${o.id}" aria-label="Open ${esc(o.name)}">${scene(o.look,g,o.id,nPieces(o.look,g.n))}${r?hearts(r):''}${full?`<em>🏅 ${full}</em>`:''}</button>
   <div class="gname"><b>${esc(o.name)}</b>${o.action}</div>${say?`<div class="glife ${say[0]}"><b>${say[1]}</b><span>${esc(say[2])}</span></div>`:''}<div class="track"><div class="fill" style="width:${g.p*100}%"></div></div>
   <small class="mut">${o.done?'Fed today. ':''}${g.n} of ${g.of} ${o.word||'days in a row'}${left<=3?`, ${left} to go!`:''}</small></div>`}
const gymTotal=()=>sessions().length;
function rGrow(){const el=$('c-grow');if(go.at!=='grow')return;if(!SH){el.html='<div class="lbl">Your world</div><div class="skel"><i style="width:62%"></i><i></i></div>';return}
  const hs=SH.habits.filter(h=>h.log!=null),due=hs.filter(h=>h.today),fed=due.filter(h=>h.done).length,gt=gymToday(),pieces=hs.reduce((s,h)=>s+h.total,0)+gymTotal(),runs=hs.map(runOf),low=hs.filter((h,i)=>runs[i].last&&h.today).length;
  const cards=hs.map((h,i)=>growCard({id:h.slot,name:h.name,look:lookFor(h),run:runs[i],say:lifeSay(h,runs[i]),done:h.done,action:h.today?`<input type="checkbox" class="chk" data-a="hab" data-g="1" data-slot="${h.slot}" data-d="${h.date}" ${h.done?'checked':''} ${h.done&&!h.mine?'disabled':''} aria-label="${esc(h.name)} done${h.prev?' last night':' today'}">`:'<span class="mut">not today</span>'}));
  cards.push(growCard({id:'gym',name:'Gym',look:'mountain',total:gymTotal(),sizes:GYM_SIZES,word:'sessions',done:gt,action:gt?'<span class="gok">✓</span>':'<a class="btn sm" href="./#gym">Log</a>'}));
  el.html=`<div class="lbl">Your world <b>${pieces} done in all</b></div><div class="mut gsay">${due.length&&fed===due.length?'Everything is fed today. Look at it grow.':low?`${low===1?'One streak is':low+' streaks are'} on the last life. Save ${low===1?'it':'them'} today.`:'Every day adds a piece. Miss once and you have one life left. Miss twice in a row and it starts again.'}</div><div class="ggrid">${cards.join('')}</div>`;rYear();rTips()}
function growSheet(id){const gym=id==='gym',h=gym?null:SH&&SH.habits.find(x=>x.slot===+id);if(!gym&&!h)return;
  const look=gym?'mountain':lookFor(h),sizes=gym?GYM_SIZES:SIZES,r=gym?null:runOf(h),say=gym?null:lifeSay(h,r),g=growth(gym?gymTotal():r.n,sizes),full=gym?g.full:r.full,by=gym?byDay(sessions()):null,on=k=>gym?((by[k]||[]).length>0||null):habitDay(h,k);
  const wk=monday(parseKey(todayKey)),from=addDays(wk,-7*19);let dots='',n30=0,d30=0;
  for(let i=0;i<140;i++){const k=keyOf(addDays(from,i)),v=k>todayKey?undefined:on(k);dots+=`<i class="${v===undefined?'off':v?'y':v===false?'n':''} ${k===todayKey?'now':''}" title="${k}"></i>`}
  for(let i=0;i<30;i++){const v=on(keyOf(addDays(parseKey(todayKey),-i)));if(v!=null&&!(i===0&&!v)){d30++;if(v)n30++}}
  const shelf=Array.from({length:Math.min(full,6)},(_,i)=>finished(look,full-1-i,'s',sizes)).join('');
  const box=(b,t)=>`<div><b>${b}</b><small class="mut">${t}</small></div>`,st=gym?streaks(sessions(),+(SH.w||{}).gym_goal||3,todayKey):null;
  openSheet(`<div class="gbigpic">${scene(look,g,'big')}</div><h3>${gym?'Gym':esc(h.name)}</h3><div class="mut" style="font-size:14px">${nPieces(look,g.n)} of ${g.of}. ${g.of-g.n} more${gym?'':' in a row'} to finish this one.${gym?'':` Done ${h.total===1?'once':h.total+' times'} in all.`}</div>${say?`<div class="glife ${say[0]}"><b>${say[1]}</b><span>${esc(say[2])}</span></div>`:''}
   <div class="gstats">${gym?box(st.current,'week streak')+box(st.best,'best weeks')+box(n30,'days in the last 30'):box(r.n,'day streak')+box(Math.max(h.best,r.n,r.lost),'best streak')+box((d30?Math.round(n30/d30*100):0)+'%','last 30 days')}</div>
   ${shelf?`<div class="lbl">Finished <b>${full}</b></div><div class="gshelf">${shelf}</div>`:''}<div class="lbl">Last 20 weeks</div><div class="gdots20" role="img" aria-label="${n30} days in the last 30">${dots}</div>
   ${gym?'':`<div class="lbl">Change the picture</div><div class="glooks">${Object.keys(LOOKS).map(l=>`<button data-a="glook" data-id="${id}" data-v="${l}" class="${l===look?'on':''}" aria-pressed="${l===look}">${scene(l,{n:14,of:21,full:0,p:14/21},'l'+l)}<span>${LOOKS[l]}</span></button>`).join('')}</div>`}<button class="btn" data-close>Close</button>`)}
/** A finished picture is worth a small party, and so is a streak saved on its last life. */
function growWin(h,on,date){if(!on||!h||h.log==null)return;const r=runOf(h),g=growth(r.n);if(h.log[h.log.length-1-Math.round((parseKey(h.date)-parseKey(date))/864e5)]!=='1')return;
  if(g.n===0&&g.full){confetti();toast(LOOKS[lookFor(h)]+' finished! A new one starts tomorrow.')}else if(r.saved&&date===h.date){confetti();toast(`Life back! ${inRow(r.n)} in a row.`)}}

/* the year in colours */
let YM='habits';
const YEARS={habits:['Habits',k=>{const h=histOf(k);return h[1]&&h[0]?h[0]/h[1]:h[1]&&k<todayKey?0:null},k=>histOf(k)[0]+' of '+histOf(k)[1]+' habits'],
 mood:['Mood',k=>{const d=peek(k);return d&&d.mood?d.mood/5:null},k=>'mood '+peek(k).mood+' of 5'],energy:['Energy',k=>{const d=peek(k);return d&&d.energy?d.energy/5:null},k=>'energy '+peek(k).energy+' of 5'],
 sleep:['Sleep',k=>{const d=peek(k);return d&&d.sleep!=null?clamp((d.sleep-3)/5,0,1):null},k=>hrs(peek(k).sleep)+' of sleep'],water:['Water',k=>{const d=peek(k);return d&&d.water?clamp(d.water/(S.settings.waterTarget||8),0,1):null},k=>peek(k).water+' glasses'],
 focus:['Focus',k=>{const d=peek(k);return d&&d.focusSec>=60?clamp(d.focusSec/7200,.05,1):null},k=>Math.round(peek(k).focusSec/60)+' focus minutes']};
const lvl=v=>v==null?'':v<=0?'z':v<.35?'l1':v<.65?'l2':v<.95?'l3':'l4';
let yearAt='',YS='';
function rYear(){const el=$('c-year');if(!el)return;const [,val,say]=YEARS[YM],from=addDays(monday(parseKey(todayKey)),-52*7);let cells='',m0=-1,n=0;
  for(let w=0;w<53;w++){const m=addDays(from,w*7).getMonth();cells+=`<div class="hm">${m!==m0&&w<51?MON[m]:''}</div>`;m0=m;for(let i=0;i<7;i++){const k=keyOf(addDays(from,w*7+i));if(k>todayKey){cells+='<div></div>';continue}const v=val(k);if(v!=null)n++;cells+=`<button class="sq ${lvl(v)} ${k===todayKey?'td':''} ${k===YS?'sel':''}" data-a="ypick" data-k="${k}" tabindex="-1" aria-label="${k}${v!=null?': '+say(k):''}"></button>`}}
  const pick=YS&&YS<=todayKey?YS:todayKey,has=val(pick)!=null;
  el.html=`<div class="lbl">Your year in colours <b>${n} ${n===1?'day':'days'}</b></div><div class="pills gdays">${Object.keys(YEARS).map(k=>`<button class="pill ${k===YM?'on':''}" data-a="yset" data-v="${k}" aria-pressed="${k===YM}">${YEARS[k][0]}</button>`).join('')}</div><div class="heat" id="yheat"><div class="heatin">${cells}</div></div><div class="mut" style="font-size:13px">${esc(dayName(pick))}${pick>=keyOf(addDays(parseKey(todayKey),-1))?'':' '+MON[parseKey(pick).getMonth()]}: ${has?say(pick):'nothing logged'}</div>`;
  if(yearAt!==YM&&$('v-grow').classList.contains('on')){yearAt=YM;$('yheat').scrollLeft=1e5}}

/* what goes together */
function rTips(){const el=$('c-tips');if(!el||!SH)return;const d=T(),rated=Object.keys(S.days).filter(k=>S.days[k].mood).length;
  const facts=[...SH.habits.filter(h=>h.log!=null).map(h=>({name:'“'+h.name+'” done',on:k=>k===todayKey&&!h.done?null:habitDay(h,k)})),{name:'a gym session',on:k=>k===todayKey&&!gymToday()?null:gymOn(k)},{name:'7 h of sleep or more',on:k=>{const x=peek(k);return x&&x.sleep!=null?x.sleep>=7:null}}];
  const first=todayKey.slice(0,8)+'01',next=new Date(+first.slice(0,4),+first.slice(5,7),1),again=`Next look on 1 ${next.toLocaleDateString('en-GB',{month:'long'})}.`,past=Object.entries(S.days).filter(([k])=>k<first),seen=past.filter(([,x])=>x.mood).length,found=insights(Object.fromEntries(past),facts),rate=`<div class="rate">${[1,2,3,4,5].map(v=>`<button class="${d.mood===v?'on':''}" data-a="rate" data-k="mood" data-v="${v}" aria-label="Mood ${v} of 5" aria-pressed="${d.mood===v}">${['😞','😕','😐','🙂','😄'][v-1]}</button>`).join('')}</div>`;
  el.html=`<div class="lbl">What goes together</div>${found.length?found.map(x=>`<div class="gtip"><b>${x.a>x.b?'▲':'▼'} ${x.word} ${x.a.toFixed(1)}</b> on days with ${esc(x.name)}, ${x.b.toFixed(1)} without <small class="mut">(${x.n} days)</small></div>`).join('')+`<div class="mut" style="font-size:12px">A pattern in your own days, not proof that one causes the other. ${again}</div>`:`<div class="mut" style="font-size:14px">Rate your mood each day. This card stays quiet until a habit clearly goes with your better days.</div><div class="track"><div class="fill" style="width:${clamp(rated/CLEAR,0,1)*100}%"></div></div><div class="mut" style="font-size:13px">${rated<CLEAR?`${rated} day${rated===1?'':'s'} rated, about ${CLEAR-rated} to go`:`No clear link in the ${seen} days you rated before ${new Date().toLocaleDateString('en-GB',{month:'long'})}. ${again}`}</div>`}<div class="gmood"><span>How is today?</span>${rate}</div>`}

function renderAll(){renderToday();rWeek();render2027();rGrow()}

/* ---------- events ---------- */
const pop=el=>{if(!el)return;el.classList.remove('pop');void el.offsetWidth;el.classList.add('pop')};
document.addEventListener('change',e=>{const t=e.target,a=t.dataset.a;if(!a)return;const d=T();
  if(a==='top'){const d=P();d.top[+t.dataset.i].done=t.checked;touchDay(pKey());rTop();rDate()}
  else if(a==='hab'){const h=SH&&SH.habits.find(z=>z.slot===+t.dataset.slot);if(h&&t.dataset.d){if(d.wTick&&isWater(h)&&t.dataset.d===h.date){d.wTick=false;touchDay()}   // from here on the hand decides
    tickHabit(h,t.checked,t.dataset.d);growWin(SH.habits.find(z=>z.slot===h.slot),t.checked,t.dataset.d);const pk=t.dataset.g?todayKey:pickOf(h.quit?'quit':'hab');if(pk!==todayKey)toast((t.checked?'Ticked':'Unticked')+' for '+dayName(pk).replace('Yesterday','yesterday'))}}
  else if(a==='rit'||a==='minday'){const k=pickOf('rit'),x=day(k);if(a==='rit')x.rit[t.dataset.id]=t.checked;else x.minDay=t.checked;ritSave(k)}else if(a==='gmeal'){GYM.meal=t.checked}else if(a==='gfood'){const k=t.value;if(FOOD[k]){const x=GYM.plate.find(z=>z.k===k);if(x)x.q+=1;else GYM.plate.push({k,q:1})}rGym()}else if(a==='todo'){const d=P(),x=d.todos.find(z=>z.id===t.dataset.id);if(x)x.done=t.checked;touchDay(pKey());rTodo();rDate()}
  else if(a==='tmin'){const m=clamp(Math.round(num(t.value))||40,1,240);if(!TM.run){TM.dur=TM.left=m*60;TM.logged=0;saveTM()}S.settings.focusMin=m;touchSet();rFocus()}

  else if(a==='bpages'||a==='btotal'){const b=S.settings.book;if(a==='bpages')b.pages=Math.max(0,Math.round(num(t.value)));else b.total=Math.max(1,Math.round(num(t.value)));touchSet();rRead()}
});
document.addEventListener('input',e=>{const t=e.target,a=t.dataset.a,d=T();
  if(t.id==='dump'){const d=P();d.dump=t.value;touchDay(pKey());$('dumpSaved').textContent='saved';clearTimeout(rDate.ds);rDate.ds=setTimeout(()=>$('dumpSaved').textContent='',1200);return}
  if(!a)return;
  if(a==='gmin'){GYM.min=t.value;return}if(a==='gprot'){GYM.prot=t.value;const g=$('gtot');if(g)g.textContent=gTotal();return}if(a==='gkg'){GYM.kg=t.value;return} if(a==='topt'){const d=P();d.top[+t.dataset.i].t=t.value;touchDay(pKey());clearTimeout(rDate.tt);rDate.tt=setTimeout(rDate,400)}


  else if(a==='btitle'){S.settings.book.title=t.value;touchSet()}
  else if(a==='line'){d.line=t.value;touchDay()}
  else if(a==='win'){S.settings.wins={...wins(),[t.dataset.w]:t.value};touchSet();rWin()}
  else if(a==='area'){const v=+t.value;S.settings.areas[t.dataset.k]=v;t.style.setProperty('--p',(v-1)/9*100+'%');t.nextElementSibling.textContent=v;touchSet();rAvg();rRadar()}
  else if(a==='goalname'){const g=S.settings.goals.find(z=>z.id===t.dataset.id);if(g){g.name=t.value;touchSet()}}
  else if(a==='goalpct'){const g=S.settings.goals.find(z=>z.id===t.dataset.id);if(g){g.pct=+t.value;t.style.setProperty('--p',g.pct+'%');const w=t.closest('.goal');w.querySelector('.pc').textContent=g.pct+'%';w.querySelector('.fill').style.width=g.pct+'%';touchSet()}}
});
document.addEventListener('click',e=>{const t=e.target.closest('[data-a],[data-tab],[data-close]');if(!t)return;
  if(t.dataset.close!=null){closeSheet();return}
  if(t.dataset.tab){e.preventDefault();go(t.dataset.tab);return}
  const a=t.dataset.a,d=T();
  if(a==='water'){const was=d.water;tap(S,'d-'+todayKey,+t.dataset.v,uid());touchDay();rWater();pop(document.querySelector('#c-water .big'));waterHabit(was)}
  else if(a==='delplan'){const d=P();dropBlock(d,t.dataset.id);touchDay(pKey());rPlan();rWeek()}else if(a==='pday'){planOff=+t.dataset.v?1:0;$('dump').value=P().dump||'';rDate();rTop();rPlan();rTodo()}

  else if(a==='deltodo'){const d=P();d.todos=d.todos.filter(x=>x.id!==t.dataset.id);touchDay(pKey());rTodo();rDate()}
  else if(a==='study'){const c=lOf(t.dataset.c),hh=+t.dataset.h;if(c&&!twice('study'+c.name+hh))study(c.name,hh,todayKey)}
  else if(a==='ladd')learnSheet()
  else if(a==='lall')learnAll()
  else if(a==='ledit')learnSheet(t.dataset.c)
  else if(a==='lfin')learnSheet(t.dataset.c,'completed')
  else if(a==='ltime')learnTime(t.dataset.c)
  else if(a==='lst')lPick(t.dataset.v)
  else if(a==='ldel'){const n=t.dataset.c;confirmSheet('"'+esc(n)+'" leaves your list. The hours you logged for it stay in your Sheet.',()=>{lSend({course:n,del:true},'Remove: '+n);toast('Removed: '+n)})}
  else if(a==='sheetref'){if(keyBad){localStorage.removeItem('lt.conf');location.replace('./');return}if(trouble()||waits()||refused().length){savePanel();return}t.disabled=true;refreshSheet().then(()=>{t.disabled=false;toast(trouble()?faultText(trouble())+' Showing the last copy.':'Updated from your sheet')})} else if(a==='hday'){pickOf(t.dataset.w);PICK[t.dataset.w]=t.dataset.v;({hab:rHabits,quit:rLT,rit:rRituals})[t.dataset.w]()} else if(a==='gday'){GYM.day=t.dataset.v===todayKey?'':t.dataset.v;rGym();const b=document.querySelector('#c-gym [data-k="workout"]');if(b&&b.scrollIntoView)b.scrollIntoView({block:'nearest',behavior:'smooth'})} else if(a==='gtype'){GYM.type=t.dataset.v;GYM.min=GDEF[GYM.type]||45;rGym()} else if(a==='gfeel'){const n=+t.dataset.v;GYM.feel=GYM.feel===n?0:n;rGym()} else if(a==='glog'){const k=t.dataset.k;if(k==='workout'&&!GYM.type)toast('Pick Push, Pull, Legs or Cardio first.');else if(k==='workout')gLog('workout',{type:GYM.type,min:+GYM.min,feel:GYM.feel,date:GYM.day||undefined},t);else if(k==='food')gLog('food',{prot:gTotal(),meal:GYM.meal,note:gNote()},t);else if(k==='weight')gLog('weight',{kg:GYM.kg},t)} else if(a==='gq'){const i=+t.dataset.i,x=GYM.plate[i];if(x){x.q=Math.round((x.q+ +t.dataset.v)*2)/2;if(x.q<=0)GYM.plate.splice(i,1)}rGym()} else if(a==='gpm'){gLog('food',{prot:0,meal:true,note:'Protein meal',_lab:'Protein meal'},t)} else if(a==='gpick'){GYM.open=!GYM.open;rGym()} else if(a==='gundo'){if(!lastLog)return;t.disabled=true;gUndoTap();return}


  else if(a==='winall'){winAll=!winAll;rWin()}
  else if(a==='bplus'){const b=S.settings.book;b.pages=Math.min(b.total,b.pages+ +t.dataset.v);touchSet();rRead()}
  else if(a==='rate'){const k=t.dataset.k,v=+t.dataset.v;d[k]=d[k]===v?0:v;touchDay();rCheck();rTips();if(YM===k)rYear()}
  else if(a==='gopen')growSheet(t.dataset.id)
  else if(a==='glook'){const h=SH.habits.find(x=>x.slot===+t.dataset.id);if(h){S.settings.look={...S.settings.look,[h.opt]:t.dataset.v};touchSet();rGrow();growSheet(t.dataset.id)}}
  else if(a==='yset'){YM=t.dataset.v;rYear()}
  else if(a==='ypick'){YS=t.dataset.k;rYear()}
  else if(a==='tgo'){if(TM.run){logFocus();TM.left=tLeft();TM.run=false}else{if(tLeft()<=0){TM.left=TM.dur;TM.logged=0}TM.end=Date.now()+TM.left*1000;TM.run=true}saveTM();rFocus()}
  else if(a==='treset'){if(TM.run)logFocus();TM.run=false;TM.left=TM.dur;TM.logged=0;saveTM();rFocus();rDate()}
  else if(a==='editblk')blockSheet(t.dataset.k,t.dataset.id)
  else if(a==='gev')calEvent(t.dataset.i)
  else if(a==='calgo')calConnect()
  else if(a==='calmenu')calMenu()
  else if(a==='calstop')calStop()
  else if(a==='calnow'){closeSheet();calCheck().then(()=>toast(calOn()?'Google Calendar checked':'Google Calendar did not answer'))}
  else if(a==='delgoal'){S.settings.goals=S.settings.goals.filter(x=>x.id!==t.dataset.id);touchSet();rGoals()}
});
document.addEventListener('submit',e=>{const f=e.target,k=f.dataset.f;if(!k)return;e.preventDefault();const fd=new FormData(f),d=T();if(k==='todo'||k==='goal'||k==='plan')f.reset();
  if(k==='plan'){const title=String(fd.get('title')).trim();if(!title)return;const d=P(),st=fd.get('time')||'09:00';d.blocks.push({id:uid(),title,start:st,end:endOf(st),color:COLORS[0]});touchDay(pKey());rPlan();rWeek()}
  else if(k==='sleep'){const v=slept(fd.get('h'),fd.get('m'));if(v===undefined){toast('Numbers only: hours and minutes');return}d.sleep=v;touchDay();rSleep();rWeek();[f.elements.h.value,f.elements.m.value]=hmOf(v);toast(v==null?'Sleep cleared':'Logged '+hrs(v)+' of sleep')}
  else if(k==='hab'){const n=String(fd.get('n')).trim();if(!n)return;const b=f.querySelector('button');b.disabled=true;api2({action:'plan.habit',name:n}).then(r=>{const sh=r.sheet;f.reset();b.disabled=false;setSheet(sh);toast('Habit added to your sheet')}).catch(e=>{b.disabled=false;toast('Not added. '+(e instanceof Refused?e.message:faultText(asFault(e))))})}
  else if(k==='todo'){const n=String(fd.get('t')).trim();if(!n)return;const d=P();d.todos.push({id:uid(),t:n,done:false});touchDay(pKey());rTodo();rDate();setTimeout(()=>{const i=document.querySelector('#c-todo input[name=t]');i&&i.focus()},0)}
  else if(k==='learn')learnSave(f)
  else if(k==='ltime')learnTimeSave(f)
  else if(k==='goal'){const n=String(fd.get('n')).trim();if(!n)return;S.settings.goals.push({id:uid(),name:n,pct:0});touchSet();rGoals()}
});
$('wPrev').onclick=()=>{wStart=addDays(wStart,-7);rWeek();calWeek()};
$('wNext').onclick=()=>{wStart=addDays(wStart,7);rWeek();calWeek()};
$('wToday').onclick=()=>{wStart=monday(new Date());rWeek();toNow()};
$('wAdd').onclick=()=>blockSheet(null,null);
$('cal').addEventListener('dblclick',e=>{const c=e.target.closest('.dcol');if(!c||e.target.closest('.ev'))return;blockSheet(null,null)});

/* heatmap tooltip: hover + tap */
const tip=$('tip');let selSq=null;
function showTip(el,x,y){tip.textContent=heatInfo(el);tip.classList.add('show');const w=tip.offsetWidth;tip.style.left=clamp(x-w/2,8,innerWidth-w-8)+'px';tip.style.top=Math.max(8,y-40)+'px'}
$('heat').addEventListener('pointerover',e=>{const s=e.target.closest('.sq');if(!s||e.pointerType==='touch')return;const r=s.getBoundingClientRect();showTip(s,r.left+r.width/2,r.top)});
$('heat').addEventListener('pointerout',e=>{if(e.pointerType!=='touch')tip.classList.remove('show')});
$('heat').addEventListener('click',e=>{const s=e.target.closest('.sq');if(!s)return;if(selSq)selSq.classList.remove('sel');selSq=s;s.classList.add('sel');$('heatInfo').textContent=heatInfo(s);const r=s.getBoundingClientRect();showTip(s,r.left+r.width/2,r.top);clearTimeout(showTip.t);showTip.t=setTimeout(()=>tip.classList.remove('show'),1800)});
$('heat').addEventListener('scroll',()=>tip.classList.remove('show'));

/* sheets */
function openSheet(h){$('sheet').innerHTML=h;$('modal').classList.add('open');setTimeout(()=>{const i=$('sheet').querySelector('input:not([type=time]),textarea');i&&innerWidth>700&&i.focus()},50)}
function closeSheet(){$('modal').classList.remove('open')}
$('modal').addEventListener('click',e=>{if(e.target.id==='modal')closeSheet()});
addEventListener('keydown',e=>{if(e.key==='Escape')closeSheet()});
function confirmSheet(msg,ok){openSheet(`<h3>Are you sure?</h3><p class="mut" style="margin:0">${msg}</p><div class="acts"><button class="btn" data-close>Cancel</button><button class="btn pri" id="cok">Yes, go ahead</button></div>`);$('cok').onclick=()=>{closeSheet();ok()}}

/* export / import */
$('exportBtn').onclick=()=>{saveLocal();copySheet(JSON.stringify({v:1,settings:S.settings,days:S.days}))};
function copySheet(json){openSheet(`<h3>Your backup</h3><p class="mut" style="margin:0;font-size:14px">Copy this text and keep it in Notes or a file. Paste it into Import to restore.</p><textarea id="cpTx" rows="8" readonly style="font-size:12px">${esc(json)}</textarea><div class="acts"><button class="btn" data-close>Close</button><button class="btn pri" id="cpBtn">Copy</button></div>`);
  $('cpBtn').onclick=async()=>{try{await navigator.clipboard.writeText(json);toast('Copied')}catch(e){const t=$('cpTx');t.select();toast('Select all and copy')}}}
$('codeBtn').onclick=()=>confirmSheet('This copies your private connection code. Anyone who has it can open and change your tracker, so paste it only in your own app.',async()=>{try{await navigator.clipboard.writeText(conf.id+'.'+conf.key);toast('Code copied')}catch(e){toast('This browser did not allow copying')}});
$('importBtn').onclick=()=>{openSheet(`<h3>Import a backup</h3><p class="mut" style="margin:0;font-size:14px">This replaces the planner's days and settings with the backup and saves them to your sheet. Habit ticks and gym data stay as they are.</p><button class="btn" id="pickF">Choose a .json file</button><label>Or paste the backup text<textarea id="impTx" rows="6" placeholder='{"v":1,…}' style="font-size:12px"></textarea></label><div class="acts"><button class="btn" data-close>Cancel</button><button class="btn pri" id="impGo">Import</button></div>`);$('pickF').onclick=()=>$('fileIn').click();$('impGo').onclick=()=>doImport($('impTx').value)};
$('fileIn').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;doImport(await f.text())};
function doImport(txt){let o;try{o=JSON.parse(txt)}catch(e){toast('That file isn’t a valid backup');return}
  if(!o||typeof o!=='object'||!o.settings||typeof o.days!=='object'){toast('That file isn’t a planner backup');return}
  const now=Date.now();o.settings=Object.assign(defaultSettings(),o.settings);o.settings._t=now;for(const k in o.days){if(!/^\d{4}-\d\d-\d\d$/.test(k)){delete o.days[k];continue}o.days[k]._t=now}
  S={v:1,settings:o.settings,days:o.days,base:S.base,at:{},taps:{}};for(const a of AREAS)if(S.settings.areas[a]==null)S.settings.areas[a]=5;
  dirty.add('settings');for(const k in S.days)dirty.add('d-'+k);persist();closeSheet();renderAll();toast('Backup imported')}

/* tabs & routing */
function go(tab,push=true){const names={life:'Life',grow:'Grow',today:'Plan',week:'Week',more:'More',y2027:'2027'};if(!names[tab])tab='life';if(tab===go.at){if(push)scrollTo({top:0,behavior:'smooth'});return}
  if(go.at)go.y[go.at]=scrollY;go.at=tab;$('title').textContent=names[tab];document.querySelectorAll('#tabbar a').forEach(b=>b.dataset.tab===(tab==='y2027'?'more':tab)?b.setAttribute('aria-current','page'):b.removeAttribute('aria-current'));document.querySelectorAll('.view').forEach(v=>v.classList.toggle('on',v.id==='v-'+tab));
  if(push&&location.hash!=='#'+tab)history.replaceState(null,'','#'+tab);if(tab==='week'){rWeek();toNow()}if(tab==='grow'){yearAt='';rGrow()}scrollTo(0,go.y[tab]||0)}
go.y={};
addEventListener('hashchange',()=>go(location.hash.slice(1),false));

/* day rollover */
function newToday(){const k=keyOf(new Date());if(k===todayKey)return false;todayKey=k;planOff=0;wStart=monday(new Date());gApply();return true}
setInterval(()=>{if(newToday()){renderAll();if(go.at==='week')toNow();refreshSheet()}else{rDate()}},60000);
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'){const turned=newToday();renderAll();if(turned&&go.at==='week')toNow();refreshSheet();q10try=0;q10pump();calAwake()}else{saveLocal();flush()}});
addEventListener('pagehide',saveLocal);
// Entries are marked as sent: an undo after coming back must then reach the Sheet too. Of several ticks of one habit only the last counts.
onLeave(()=>keyBad?null:conf,()=>{const same=o=>o.kind==='tick'?o.args.date+o.args.habit:o,out=Q10.filter((o,i)=>!(o.cancel&&!o.sent)&&!(o.kind==='tick'&&Q10.slice(i+1).some(x=>same(x)===same(o))));
  out.forEach(o=>{o.sent=true});if(out.length)q10save();const docs=waitingDocs().slice(0,40).map(k=>ready(S,k));if(docs.length)saveLocal();   // also what is on its way: that request may die with the page
  return [...(docs.length?[{action:'plan.save',docs}]:[]),...out.map(entryBody)]});

try{const c=read(SHK);if(c&&c.habits)setSheet(c,true)}catch(e){}
renderAll();go(location.hash.slice(1)||'life',false);
let lateT=0;
addEventListener('storage',e=>{if(/^lt\.(bad|q|e)\./.test(e.key||''))setSync();if(e.key===LS){const o=read(LS);if(!o||!o.days)return;unpack(o);for(const k of ['settings',...Object.keys(o.days).map(x=>'d-'+x)])join(S,k,o,flushing||dirty.has(k));if(o.tm&&!(S.tm&&S.tm.end===o.tm.end&&S.tm.logged>o.tm.logged))S.tm=o.tm;setSync();safeRender();clearTimeout(lateT);if(waitingDocs().length)lateT=setTimeout(sendAll,4000)}   // the tab that made a change sends it. Still waiting 4 seconds later: that tab was closed, so this one does
  if(e.key===LT){const s=read(LT);if(s&&s.dur){TM=s;rFocus()}}});   // started, paused or reset in another tab
for(const k of ['settings',...Object.keys(S.days).map(x=>'d-'+x)])if(todo(k))dirty.add(k);
calInit({ask:b=>api(conf,b,45000),apply:applyRemote,toast,esc,open:openSheet,sure:confirmSheet,week:()=>[wStart,addDays(wStart,6)].map(keyOf),usual:()=>[addDays(monday(new Date()),-7),addDays(monday(new Date()),34)].map(keyOf),
  draw(){const a=document.activeElement;if(a&&/INPUT|TEXTAREA|SELECT/.test(a.tagName)&&a.closest('#c-plan')){pendingRender=true;return}rWeek();rPlan()}});
if(conf){setSync();flush();q10pump();refreshSheet().then(()=>{if(!keyBad&&fresh)calCheck()})}
native();autoUpdate();
