/* 帳號和同步。網頁其他部分只用 cloud.get / set / user / start / renderClass。
   登入和資料庫用 Firebase，全部在 api 這一段。 */
window.cloud=(()=>{
const raw=(k,d)=>{try{return JSON.parse(localStorage.getItem(k))??d}catch{return d}},put=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch{}};
const SES='cn101-session',KEYS=['practiced','tries','finals','bank'],GUEST='cn101-';
const ses=raw(SES,null),user=ses?.user??null,PRE=user?`cn101-u-${user.id}-`:GUEST;   // 每個帳號在瀏覽器裡分開放，換人登入不會混在一起
const blank=()=>({practiced:{},tries:{},finals:{},bank:[]}),clone=x=>JSON.parse(JSON.stringify(x)),same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const local=(p=PRE)=>{const e=blank();return Object.fromEntries(KEYS.map(k=>[k,raw(p+k,e[k])]))},setLocal=s=>KEYS.forEach(k=>put(PRE+k,s[k]));

/* ---- 資料庫（Firebase）：換服務時改這一段 ---- */
const FB=window.CHN101_FB,DOCS=`projects/${FB.projectId}/databases/(default)/documents`,FS='https://firestore.googleapis.com/v1/';
const http=async(url,method='GET',body,token)=>{
 const r=await fetch(url,{method,headers:{'Content-Type':typeof body==='string'?'application/x-www-form-urlencoded':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:typeof body==='string'?body:body&&JSON.stringify(body),signal:AbortSignal.timeout(12000)});
 return{status:r.status,data:await r.json().catch(()=>null)}};
let fresh=null;   // 同時有好幾個要求時只換一次登入碼
async function token(){   // 登入碼一小時過期，快到期就換新的；帳號被停用或改密碼時回傳 null
 if(ses.until>Date.now()+6e4)return ses.token;
 return fresh??=(async()=>{const r=await http('https://securetoken.googleapis.com/v1/token?key='+FB.apiKey,'POST','grant_type=refresh_token&refresh_token='+encodeURIComponent(ses.refresh));
  if(r.status===400||r.status===403)return null;if(r.status!==200)throw 0;
  Object.assign(ses,{token:r.data.id_token,refresh:r.data.refresh_token,until:Date.now()+r.data.expires_in*1e3});if(raw(SES,null)?.user.id===user.id)put(SES,ses);return ses.token})().finally(()=>fresh=null)}
const db=async(path,method,body)=>{const t=await token();return t?http(FS+path,method,body,t):{status:401}};
const num=x=>typeof x==='number'&&x>=0&&x<1e14,obj=x=>x&&typeof x==='object'&&!Array.isArray(x)?x:{},okId=x=>typeof x==='string'&&/^[\w-]{1,40}$/.test(x);
const pick=(o,f)=>Object.fromEntries(Object.entries(obj(o)).filter(([k,v])=>okId(k)&&f(v)));
function clean(txt){   // 讀進來的資料先整理，格式不對的丟掉
 let d;try{d=obj(JSON.parse(txt))}catch{d={}}
 return{practiced:Object.fromEntries(Object.entries(obj(d.practiced)).filter(([k])=>okId(k)).map(([k,w])=>[k,pick(w,num)])),tries:pick(d.tries,num),
  finals:pick(d.finals,f=>num(obj(f).at)&&num(f.dur)&&num(f.no)),bank:Array.isArray(d.bank)?[...new Set(d.bank.filter(okId))]:[]}}
const api={
 async login(id,password){
  id=id.trim().toLowerCase();if(!okId(id))return{status:403};
  const r=await http('https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key='+FB.apiKey,'POST',{email:`${id}@${FB.projectId}.firebaseapp.com`,password:password.trim().toLowerCase(),returnSecureToken:true});
  if(r.status!==200)return{status:/TOO_MANY/.test(r.data?.error?.message)?429:r.status===400?403:r.status};
  return{status:200,data:{token:r.data.idToken,refresh:r.data.refreshToken,until:Date.now()+r.data.expiresIn*1e3,user:{id:r.data.localId,role:/^teacher\d$/.test(r.data.localId)?'teacher':'student'}}}},
 // rev 是文件的更新時間；存的時候如果已經被別台裝置改過，資料庫會拒絕，就重讀再合併
 async load(){const r=await db(`${DOCS}/progress/${user.id}`);
  return r.status===404?{status:200,data:{rev:null,data:blank()}}:r.status===200?{status:200,data:{rev:r.data.updateTime,data:clean(r.data.fields?.json?.stringValue)}}:r},
 async save(rev,data){const r=await db(`${DOCS}:commit`,'POST',{writes:[{update:{name:`${DOCS}/progress/${user.id}`,fields:{json:{stringValue:JSON.stringify(data)}}},currentDocument:rev?{updateTime:rev}:{exists:false}}]});
  if(r.status===409||/FAILED_PRECONDITION|ALREADY_EXISTS|ABORTED/.test(r.data?.error?.status)){const n=await api.load();return n.status===200?{status:409,data:n.data}:n}
  return r.status===200?{status:200,data:{rev:r.data.writeResults[0].updateTime??r.data.commitTime}}:r},
 async classList(){const[a,b]=await Promise.all(['roster','progress'].map(c=>db(`${DOCS}/${c}?pageSize=300`)));
  const bad=[a,b].find(r=>r.status!==200);if(bad)return bad;
  const id=d=>d.name.split('/').pop(),got=new Map((b.data.documents??[]).map(d=>[id(d),clean(d.fields?.json?.stringValue)]));
  return{status:200,data:(a.data.documents??[]).map(d=>({id:id(d),password:d.fields.password?.stringValue??'',data:got.get(id(d))??blank()}))}}};

/* 三方合併：base 是上次同步的內容。兩台裝置各自的新進度都保留。 */
function merge(base,mine,theirs){
 const m=clone(theirs);
 for(const[w,ws]of Object.entries(mine.practiced))for(const[id,t]of Object.entries(ws)){const o=(m.practiced[w]??={});o[id]=Math.min(o[id]??t,t)}
 for(const[w,n]of Object.entries(mine.tries)){const add=n-(base.tries[w]??0);if(add>0)m.tries[w]=(m.tries[w]??0)+add}
 for(const w of new Set([...Object.keys(mine.finals),...Object.keys(base.finals)])){
  const a=mine.finals[w],b=base.finals[w],c=m.finals[w];if(same(a,b))continue;
  if(!a){if(same(b,c))delete m.finals[w]}else if(!c||a.at>=c.at)m.finals[w]=a}
 m.bank=[...m.bank.filter(x=>mine.bank.includes(x)||!base.bank.includes(x)),...mine.bank.filter(x=>!base.bank.includes(x)&&!m.bank.includes(x))];
 return m}

let state='saved',timer=0,running=null;
const label={saved:'Saved',saving:'Saving…',offline:'Not saved yet. Will retry.',expired:'Please sign in again'};
const show=s=>{state=s;const e=document.getElementById('sync');if(e){e.textContent=label[s];e.className=s}};
const synced=()=>user?.role==='student';
const dirty=()=>{const b=raw(PRE+'base',null);return!b||!same(b.data,local())};
async function once(){
 let got=await api.load();
 for(let i=0;i<5;i++){
  if(got.status===401)return'expired';if(got.status!==200&&got.status!==409)return'offline';
  const base=raw(PRE+'base',null)?.data??blank(),mine=local(),m=merge(base,mine,got.data.data);let rev=got.data.rev;
  if(!same(m,got.data.data)){show('saving');const r=await api.save(rev,m);if(r.status===409){got=r;continue}if(r.status!==200)return r.status===401?'expired':'offline';rev=r.data.rev}
  // 存的時候學生可能又錄了新的，再合併一次
  const now=local(),next=merge(mine,now,m);put(PRE+'base',{rev,data:m});setLocal(next);
  if(!same(next,now))adopt();
  if(!same(next,m))soon(300);
  return'saved'}
 return'offline'}
let redraw=0;
// 資料馬上換成最新的（不然舊資料會被當成學生刪掉了）；正在錄音時晚一點才重畫畫面
function adopt(){const p=cloud.page;if(!p)return;p.apply(local());clearTimeout(redraw);const go=()=>{if(p.busy())redraw=setTimeout(go,1500);else p.redraw()};go()}
function sync(){if(!synced())return Promise.resolve('saved');
 return running??=once().catch(()=>'offline').then(s=>{running=null;show(s);if(s==='offline')soon(15000);return s})}
function soon(ms=800){clearTimeout(timer);timer=setTimeout(sync,ms)}

/* ---- 登入、登出 ---- */
const E=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
function dialog(html){const d=document.createElement('dialog');d.className='acd';d.innerHTML=html;document.body.append(d);d.onclose=()=>d.remove();d.showModal();return d}
const FORM=`<p class="testnote">Use the account and password your teacher gave you.</p><form><label>Account<input name="id" autocomplete="username" autocapitalize="none" spellcheck="false" placeholder="chn101-00" required></label><label>Password<input name="pw" type="password" autocomplete="current-password" autocapitalize="none" required></label><label class="tog"><input type="checkbox" name="see"> Show password</label><p class="msg warn" role="alert"></p><button class="btn rec" data-go>Sign in</button></form><p class="testnote">Forgot your password? Ask your teacher.</p>`;
function bindForm(f){
 const say=t=>f.querySelector('[role=alert]').textContent=t,go=f.querySelector('[data-go]');
 f.see.onchange=()=>f.pw.type=f.see.checked?'text':'password';
 f.onsubmit=async e=>{e.preventDefault();say('');go.disabled=true;go.textContent='Signing in…';
  try{const r=await api.login(f.elements.id.value,f.pw.value);
   if(r.status===200){put(SES,r.data);location.hash=r.data.user.role==='teacher'?'#class':location.hash==='#class'?'#lessons':location.hash;return location.reload()}
   say(r.status===403?'That account and password do not match. Check them and try again.':r.status===429?'Too many tries. Wait a few minutes, then try again.':'Could not sign in. Try again.')}
  catch{say('Could not reach the server. Check your internet connection and try again.')}
  go.disabled=false;go.textContent='Sign in'}}
const signIn=()=>bindForm(dialog('<h2>Sign in</h2>'+FORM).querySelector('form'));   // 登入過期時用
// 沒登入：整頁只顯示登入，網頁其他部分藏起來（cloud.css 的 .gate）
if(!user)document.documentElement.classList.add('gate');
function gate(){
 const m=document.createElement('main');m.id='gate';
 m.innerHTML=`<div class="brand">Duke University Chinese Program <span class="nb">语音口语训练平台</span><small>CHN 101 pronunciation practice</small></div><section class="acd"><h1>Sign in</h1>${FORM}</section><p class="testnote">Your teacher can see which words you practiced and when. Your recordings are not uploaded.</p>`;
 document.body.prepend(m);bindForm(m.querySelector('form'));if(matchMedia('(pointer:fine)').matches)m.querySelector('input').focus()}

const clearMine=()=>Object.keys(localStorage).filter(k=>k.startsWith(PRE)).forEach(k=>localStorage.removeItem(k));
async function signOut(){
 if(synced()&&dirty()){const s=await sync();
  if(s!=='saved'||dirty()){const d=dialog('<h2>Some practice is not saved yet</h2><p>We could not reach your account. If you sign out now, your latest practice on this device will be lost.</p><div class="btns"><button class="btn small" data-x>Stay signed in</button><button class="btn small danger" data-go>Sign out anyway</button></div>');
   d.querySelector('[data-x]').onclick=()=>d.close();d.querySelector('[data-go]').onclick=leave;return}}
 leave()}
function leave(){clearTimeout(timer);clearMine();localStorage.removeItem(SES);if(location.hash==='#class')location.hash='#lessons';location.reload()}   // 公用電腦：登出就把這個人的資料從瀏覽器清掉

/* 登入前在這台裝置練過的進度：問過才放進帳號 */
function offerGuest(){
 const g=local(GUEST),n=Object.values(g.practiced).reduce((a,w)=>a+Object.keys(w).length,0);
 if(raw(PRE+'asked',false)||(!n&&!g.bank.length&&!Object.keys(g.finals).length))return;
 const d=dialog(`<h2>Is this your practice?</h2><p>Someone practiced on this device without signing in: <b>${n}</b> word${n===1?'':'s'} practiced, <b>${g.bank.length}</b> in My Word Bank.</p><p>Add it to your account only if it is yours.</p><div class="btns"><button class="btn small" data-x>Not mine</button><button class="btn small rec" data-go>Add to my account</button></div>`);
 const done=()=>{put(PRE+'asked',true);d.close()};d.querySelector('[data-x]').onclick=done;
 d.querySelector('[data-go]').onclick=()=>{setLocal(merge(blank(),g,local()));KEYS.forEach(k=>localStorage.removeItem(GUEST+k));done();adopt();soon(0)}}

function account(){
 const a=document.getElementById('acct');
 a.innerHTML=`<div class="who"><b>${E(user.id)}</b>${synced()?'<span id="sync" role="status"></span>':''}</div><button class="btn small" id="aOut">Sign out</button>`;
 document.getElementById('aOut').onclick=signOut;document.getElementById('tabClass').hidden=user.role!=='teacher'}
async function start(){
 user?account():gate();
 addEventListener('storage',e=>{if(e.key===SES)location.reload();else if(synced()&&KEYS.some(k=>e.key===PRE+k))adopt()});   // 另一個分頁登入或登出
 if(!synced())return;
 show('saving');const s=await sync();
 if(s==='expired'){const d=dialog('<h2>Please sign in again</h2><p>Your sign-in has expired. Your practice on this device is kept and will be saved after you sign in.</p><div class="btns"><button class="btn small rec" data-go>Sign in</button></div>');d.querySelector('[data-go]').onclick=()=>{d.close();signIn()};return}
 offerGuest();
 addEventListener('online',()=>soon(0));document.addEventListener('visibilitychange',()=>soon(document.hidden?0:200))}

/* ---- 老師頁面 ---- */
let rows=null,part='all',names=new Map(),seePw=false,unsaved=false;   // names：帳號 → 姓名，老師輸入或從檔案讀進來，只留在這個分頁的記憶體，不上傳也不存
const who=s=>names.get(s.id)??'';
function readNames(txt){
 const sep=['\t',';',','].find(c=>txt.split(/\r?\n/)[0].includes(c))??',',out=[];let row=[''],q=false;
 for(let i=0;i<txt.length;i++){const c=txt[i];if(q){if(c==='"'&&txt[i+1]==='"'){row[row.length-1]+='"';i++}else if(c==='"')q=false;else row[row.length-1]+=c}
  else if(c==='"')q=true;else if(c===sep)row.push('');else if(c==='\n'){out.push(row);row=['']}else if(c!=='\r')row[row.length-1]+=c}
 out.push(row);const head=out[0].map(x=>x.replace(/^\ufeff/,'').trim().toLowerCase()),a=head.indexOf('account'),n=head.indexOf('student name');
 return a<0||n<0?null:new Map(out.slice(1).map(r=>[(r[a]??'').trim().toLowerCase(),(r[n]??'').trim()]).filter(r=>r[0]&&r[1]))}
const last=d=>Math.max(0,...Object.values(d.practiced).flatMap(w=>Object.values(w)),...Object.values(d.finals).map(f=>f.at));
const sum=(d,w)=>{const p=d.practiced[w.id]??{},ts=w.words.filter(x=>p[x]).map(x=>p[x]),n=ts.length;return{n,all:n===w.words.length,rec:n?Math.max(d.tries[w.id]??0,n):0,from:n?Math.min(...ts):0,to:n?Math.max(...ts):0,fin:d.finals[w.id]}};
function table(){
 const P=cloud.page,when=t=>t?P.fmtWhen(t):'–',fin=f=>f?`${P.fmtTime(f.dur)} · ${P.fmtWhen(f.at)}`:'–';
 if(part==='all'){const total=P.WEEKS.reduce((a,w)=>a+w.words.length,0);return{head:['Account','Last practice','Parts complete','Words practiced','Recordings','Oral assignments','Word bank'],
  rows:rows.map(s=>{const a=P.WEEKS.map(w=>sum(s.data,w)),t=k=>a.reduce((x,y)=>x+y[k],0);return[s,when(last(s.data)),`${a.filter(x=>x.all).length}/${a.length}`,`${t('n')}/${total}`,t('rec'),`${a.filter(x=>x.fin).length}/${a.length}`,s.data.bank.length]})}}
 const w=P.WEEKS.find(x=>x.id===part);
 return{head:['Account','Words practiced','Recordings','Started','Completed',P.finName(w)],rows:rows.map(s=>{const x=sum(s.data,w);return[s,`${x.n}/${w.words.length}`,x.rec,when(x.from),x.all?when(x.to):x.n?'In progress':'Not started',fin(x.fin)]})}}
function csv(){
 const t=table();file([['Account',...(names.size?['Student name']:[]),...t.head.slice(1)],...t.rows.map(([s,...r])=>[s.id,...(names.size?[who(s)]:[]),...r])],`class_${part}.csv`)}
function file(data,name){
 const q=v=>{v=String(v).replace(/^–$/,'');if(/^[=+\-@\t\r]/.test(v))v="'"+v;return`"${v.replace(/"/g,'""')}"`};
 const txt='\ufeff'+data.map(r=>r.map(q).join(',')).join('\r\n');   // 17/17 在試算表會變日期，下面改寫成 17 of 17
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([txt.replace(/"(\d+)\/(\d+)"/g,'"$1 of $2"')],{type:'text/csv'}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1e4)}
function detail(s){
 const P=cloud.page,when=t=>t?P.fmtWhen(t):'–';
 const d=dialog(`<h2>${E(who(s)||s.id)}</h2>${who(s)?`<p>${E(s.id)}</p>`:''}<div class="tablewrap"><table class="cls"><thead><tr><th>Part</th><th>Words</th><th>Recordings</th><th>Completed</th><th>Oral assignment</th></tr></thead><tbody>${P.WEEKS.map(w=>{const x=sum(s.data,w);return`<tr class="${x.all?'all':''}"><th scope="row">${E(w.title)}</th><td>${x.n}/${w.words.length}</td><td>${x.rec}</td><td>${x.all?when(x.to):x.n?'In progress':'–'}</td><td>${x.fin?P.fmtTime(x.fin.dur)+' · '+when(x.fin.at):'–'}</td></tr>`}).join('')}</tbody></table></div>
 <h3>My Word Bank (${s.data.bank.length})</h3><p class="wb">${s.data.bank.map(id=>P.byId[id]).filter(Boolean).map(w=>`<span>${w.noHz?'':`<span class="hz">${E(w.h)}</span> `}<span class="py">${E(w.noHz?w.h:w.p)}</span></span>`).join('')||'Empty'}</p><div class="btns"><button class="btn small" data-x>Close</button></div>`);
 d.classList.add('wide');const t=d.querySelector('h2');t.tabIndex=-1;t.focus();d.scrollTop=0;d.querySelector('[data-x]').onclick=()=>d.close()}
addEventListener('beforeunload',e=>{if(unsaved)e.preventDefault()});   // 姓名還沒存檔就要離開時提醒
function renderClass(app){
 const P=cloud.page;
 if(user?.role!=='teacher'){app.innerHTML='<h1>Class</h1><div class="empty">Only the teacher can see this page.</div>';return}
 app.innerHTML=`<h1>Class</h1><div class="bar"><label class="pick">Show <select id="cPart"><option value="all">All parts</option>${(P?.WEEKS??[]).map(w=>`<option value="${w.id}">${E(P.partName(w))}</option>`).join('')}</select></label><button class="btn small" id="cRe">Refresh</button><button class="btn small" id="cCsv" disabled>Download progress</button><label class="tog"><input type="checkbox" id="cPw"> Show passwords</label></div><div class="bar names"><button class="btn small" id="cSave" disabled>Save account list</button><label class="btn small" id="cNames">Open account list<input type="file" accept=".csv,.txt,text/csv" class="sr"></label></div><p class="msg" id="cMsg" aria-live="polite">Names are not stored on this site. Type them below, then save the account list to your computer. Next time, open that file to see the names again.</p><div id="cT" aria-live="polite">Loading…</div><p class="estnote">Click an account to see every part. These numbers show practice, not how accurate the pronunciation is.</p>`;
 const g=id=>document.getElementById(id);g('cPart').value=part;
 const draw=()=>{if(!g('cT')||!rows)return;const t=table();g('cCsv').disabled=g('cSave').disabled=false;
  g('cT').innerHTML=rows.length?`<div class="tablewrap"><table class="cls"><thead><tr>${[t.head[0],'Password','Student name',...t.head.slice(1)].map(h=>`<th scope="col">${E(h)}</th>`).join('')}</tr></thead><tbody>${t.rows.map(([s,...r])=>`<tr><th scope="row"><button class="linkbtn" data-s="${E(s.id)}">${E(s.id)}</button></th><td class="pw">${seePw?E(s.password):'••••'}</td><td><input class="nm" data-n="${E(s.id)}" value="${E(who(s))}" placeholder="Add name" autocomplete="off" maxlength="80" aria-label="Student name for ${E(s.id)}"></td>${r.map(v=>`<td>${E(v)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`:'<div class="empty">No students yet.</div>';
  g('cT').querySelectorAll('.nm').forEach(i=>i.oninput=()=>{const v=i.value.trim();v?names.set(i.dataset.n,v):names.delete(i.dataset.n);unsaved=true;g('cMsg').textContent='Names are not stored on this site. Click Save account list to keep them.'});
  g('cT').querySelectorAll('[data-s]').forEach(b=>b.onclick=()=>detail(rows.find(s=>s.id===b.dataset.s)))};
 const load=async()=>{try{const r=await api.classList();if(r.status!==200)throw r.status;rows=r.data;draw()}catch(e){if(g('cT'))g('cT').innerHTML=`<p class="msg warn">${e===401?'Please sign out and sign in again.':'Could not load the class. Click Refresh to try again.'}</p>`}};
 g('cPart').onchange=e=>{part=e.target.value;draw()};g('cRe').onclick=load;g('cCsv').onclick=csv;g('cPw').checked=seePw;g('cPw').onchange=e=>{seePw=e.target.checked;draw()};
 g('cSave').onclick=()=>{file([['Account','Password','Student name'],...rows.map(s=>[s.id,s.password,who(s)])],'chn101_accounts.csv');unsaved=false;g('cMsg').textContent='Account list saved to your computer. It contains passwords, so keep it private.'};
 g('cNames').querySelector('input').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;const m=f.size<1e6?readNames(await f.text()):null,say=t=>g('cMsg').textContent=t;
  if(!m)return say('Could not read that file. Save your list as CSV, with the columns Account and Student name.');
  if(!m.size)return say('No names found. Fill in the Student name column, save as CSV, then choose the file again.');
  names=m;unsaved=false;const hit=(rows??[]).filter(who).length;say(`Showing names for ${hit} of ${(rows??[]).length} accounts. Nothing was uploaded.`);draw()};
 draw();load()}

return{user,get:(k,d)=>raw(PRE+k,d),set(k,v){put(PRE+k,v);if(synced()&&KEYS.includes(k)){if(state!=='expired')show('saving');soon()}},start,renderClass,merge,sync,page:null}
})();
