'use strict';
/* UID-scoped storage and Firestore sync. Existing v2 progress document IDs and
   fields are preserved. Workspace changes are independent records. */
window.StudioStore = (() => {
  const PREFIX='grc-studio-v3:', OLD='grc-studio-v2:';
  // Use the original owner-only topics collection and its existing note field.
  // Reserved prefix cannot collide with the original syllabus topic IDs.
  const WORKSPACE_PREFIX='grc-v3-workspace:';
  const progressKey=k=>validKey(k)&&!k.startsWith(WORKSPACE_PREFIX);
  const progressFields=['done','note','saved'];
  const recordSizeOK=r=>{try{return encodeURIComponent(JSON.stringify(r)).replace(/%[0-9A-F]{2}/g,'x').length<=11000;}catch{return false;}};
  const dict=()=>Object.create(null);
  const emptyPart=()=>({items:dict(),queue:dict()});
  const empty=()=>({p:emptyPart(),w:emptyPart()});
  let state=empty(), account='guest', user=null, sdk=null, db=null, auth=null;
  let ready={p:false,w:false}, errors={p:'',w:''}, busy={p:false,w:false}, stops=[], gen=0, timers={}, storageOK=true, configured=false, authError='', authReady=false;
  let onChange=()=>{},onStatus=()=>{};
  const isObj=x=>x&&typeof x==='object'&&!Array.isArray(x);
  const validKey=k=>{try{return typeof k==='string'&&k.length>0&&k.length<=350&&!['__proto__','constructor','prototype'].includes(k)&&encodeURIComponent(k).length<=1200;}catch{return false;}};
  const isText=(x,max=1000)=>typeof x==='string'&&x.length<=max;
  const urlOK=x=>{try{const u=new URL(x);return (u.protocol==='https:'||u.protocol==='http:')&&!u.username&&!u.password&&x.length<=3000;}catch{return false;}};
  const pValid=(f,v)=>f==='note'?isText(v,12000):['done','saved'].includes(f)&&typeof v==='boolean';
  const uuid=()=>crypto.randomUUID?.()||Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
  const rev=()=>uuid();
  const nodeKinds=['track','subject','module','topic','objective'];
  const fields=['title','description','parent','order','priority','archived','kind','sourceIds','official','legacy'];
  function cleanRecord(k,r){
    if(!validKey(k)||encodeURIComponent(WORKSPACE_PREFIX+k).length>1400||!isObj(r)||!['node','link','flag','meta'].includes(r.type))return null;
    if(k!==r.type+':'+r.id||!validKey(r.id))return null;
    const out={type:r.type,id:r.id};
    if(r.deleted===true)return {...out,deleted:true};
    if(r.type==='node'){
      if(!isObj(r.patch))return null;
      const p={};
      for(const f of fields){let v=r.patch[f];
        if(f==='title'&&isText(v,280)&&v.trim())p.title=v.trim();
        if(f==='description'&&isText(v,8000))p.description=v;
        if(f==='parent'&&(v===null||validKey(v)))p.parent=v;
        if(f==='order'&&Number.isFinite(v)&&Math.abs(v)<1e12)p.order=v;
        if(f==='priority'&&['Critical','High','Medium','Optional lab'].includes(v))p.priority=v;
        if(f==='archived'&&typeof v==='boolean')p.archived=v;
        if(f==='kind'&&nodeKinds.includes(v))p.kind=v;
        if(f==='sourceIds'&&Array.isArray(v))p.sourceIds=v.filter(x=>isText(x,80)).slice(0,30);
        if((f==='official'||f==='legacy')&&typeof v==='boolean')p[f]=v;
      }
      out.patch=p;
    }else if(r.type==='link'){
      if(!validKey(r.topic)||!isText(r.title,240)||!r.title.trim()||!urlOK(r.url))return null;
      Object.assign(out,{topic:r.topic,title:r.title.trim(),url:r.url,kind:r.kind==='note'?'note':'resource',category:isText(r.category,80)?r.category:'Other',detail:isText(r.detail,500)?r.detail:'',learned:r.learned===true,favorite:r.favorite===true});
    }else if(r.type==='flag'){
      if(!validKey(r.topic)||!isText(r.source,100)||!['hidden','broken','active'].includes(r.status))return null;
      Object.assign(out,{topic:r.topic,source:r.source,status:r.status,learned:r.learned===true,favorite:r.favorite===true});
    }else{
      if(!validKey(r.id))return null;
      Object.assign(out,{mastery:Number.isInteger(r.mastery)&&r.mastery>=0&&r.mastery<=4?r.mastery:0,review:/^\d{4}-\d{2}-\d{2}$/.test(r.review||'')?r.review:'',remark:isText(r.remark,500)?r.remark:'',questions:Array.isArray(r.questions)?r.questions.filter(x=>isText(x,160)).slice(0,25):[]});
    }
    return recordSizeOK(out)?out:null;
  }
  function safeProgress(x){const o=dict();if(isObj(x))for(const [k,r] of Object.entries(x)){if(!progressKey(k)||!isObj(r))continue;const v={};for(const f of progressFields)if(pValid(f,r[f]))v[f]=r[f];if(Object.keys(v).length)o[k]=v;}return o;}
  function safeRecords(x){const o=dict();if(isObj(x))for(const [k,r] of Object.entries(x)){const v=cleanRecord(k,r);if(v)o[k]=v;}return o;}
  function normalize(s){
    const a=empty();if(!isObj(s))return a;
    a.p.items=safeProgress(s.p?.items);a.w.items=safeRecords(s.w?.items);
    if(isObj(s.p?.queue))for(const [k,patch] of Object.entries(s.p.queue)){if(!progressKey(k)||!isObj(patch))continue;for(const f of progressFields){const x=patch[f];if(isObj(x)&&pValid(f,x.v)){a.p.queue[k]??={};a.p.queue[k][f]={v:x.v,rev:isText(x.rev,200)?x.rev:rev()};}}}
    if(isObj(s.w?.queue))for(const [k,q] of Object.entries(s.w.queue)){const v=cleanRecord(k,q?.v);if(v)a.w.queue[k]={v,rev:isText(q.rev,200)?q.rev:rev()};}
    return a;
  }
  function getLocal(key){try{return JSON.parse(localStorage.getItem(key));}catch{return null;}}
  function load(k){
    const current=getLocal(PREFIX+k);if(current)return normalize(current);
    const old=getLocal(OLD+k);if(old&&isObj(old.items))return normalize({p:{items:old.items,queue:old.queue||{}},w:emptyPart()});
    const s=empty();if(k==='guest'){const older=getLocal('grc-studio-v1');if(older?.done&&older?.notes){for(const id of new Set([...Object.keys(older.done),...Object.keys(older.notes),...Object.keys(older.saved||{})])){if(!validKey(id))continue;const r={};if(pValid('done',older.done[id]))r.done=older.done[id];if(pValid('note',older.notes[id]))r.note=older.notes[id];if(pValid('saved',older.saved?.[id]))r.saved=older.saved[id];s.p.items[id]=r;}}}return s;
  }
  function persist(k=account,s=state){try{localStorage.setItem(PREFIX+k,JSON.stringify(s));storageOK=true;}catch{storageOK=false;}onStatus(status());}
  function status(){return {user,account,configured,authReady,authError,storageOK,online:navigator.onLine,ready:{...ready},errors:{...errors},pending:Object.keys(state.p.queue).length+Object.keys(state.w.queue).length};}
  function progress(id,field){return state.p.items[id]?.[field]??(field==='note'?'':false);}
  function record(type,id){return state.w.items[type+':'+id];}
  function records(){return Object.values(state.w.items).filter(r=>!r.deleted);}
  function setProgress(id,field,value,quiet=false){if(!progressKey(id)||!pValid(field,value))return false;state.p.items[id]??={};state.p.items[id][field]=value;if(user){state.p.queue[id]??={};state.p.queue[id][field]={v:value,rev:rev()};}if(!quiet)changed('p');return true;}
  function setRecord(r,quiet=false){const k=r?.type+':'+r?.id,v=cleanRecord(k,r);if(!v)return false;state.w.items[k]=v;if(user)state.w.queue[k]={v,rev:rev()};if(!quiet)changed('w');return true;}
  function changed(part){persist();onChange('local');if(!part||part==='p')schedule('p',100);if(!part||part==='w')schedule('w',100);}
  function schedule(part,ms=150){clearTimeout(timers[part]);if(user&&!errors[part])timers[part]=setTimeout(()=>flush(part),ms);}
  
  function applySnapshot(part,snap,epoch){
    if(epoch!==gen||snap.metadata.fromCache||snap.metadata.hasPendingWrites)return;
    const next=dict(),current=state[part];for(const d of snap.docs){let k;try{k=decodeURIComponent(d.id);}catch{continue;}if(!validKey(k.startsWith(WORKSPACE_PREFIX)?k.slice(WORKSPACE_PREFIX.length):k))continue;
      const data=d.data();const workspace=k.startsWith(WORKSPACE_PREFIX);if(part==='p'&&!workspace){const v={};for(const f of progressFields)if(pValid(f,data[f]))v[f]=data[f];if(Object.keys(v).length)next[k]=v;}
      else if(part==='w'&&workspace){try{const key=k.slice(WORKSPACE_PREFIX.length),v=cleanRecord(key,JSON.parse(data.note));if(v)next[key]=v;}catch{}}
    }
    for(const [k,patch] of Object.entries(current.queue)){if(part==='p'){next[k]??={};for(const [f,p] of Object.entries(patch))next[k][f]=p.v;}else next[k]=patch.v;}
    const changed=JSON.stringify(next)!==JSON.stringify(current.items);current.items=next;ready[part]=true;errors[part]='';persist();if(changed)onChange('remote');schedule(part,100);
  }
  async function flush(part){
    if(!user||!sdk||busy[part]||!ready[part]||errors[part]||!navigator.onLine||!Object.keys(state[part].queue).length)return;
    const epoch=gen,uid=user.uid,stored=state,partState=stored[part],batch=sdk.writeBatch(db),sent=Object.entries(partState.queue).slice(0,80).map(([k,p])=>[k,JSON.parse(JSON.stringify(p))]);busy[part]=true;
    for(const [k,patch] of sent){const ref=sdk.doc(db,'users',uid,'topics',encodeURIComponent(part==='w'?WORKSPACE_PREFIX+k:k));if(part==='p'){const values={};for(const [f,p] of Object.entries(patch))values[f]=p.v;batch.set(ref,values,{merge:true});}else batch.set(ref,{note:JSON.stringify(patch.v)});}
    try{await batch.commit();if(epoch!==gen)return;for(const [k,patch] of sent){const q=partState.queue[k];if(!q)continue;if(part==='w'){if(q.rev===patch.rev)delete partState.queue[k];}else{for(const [f,p] of Object.entries(patch))if(q[f]?.rev===p.rev)delete q[f];if(!Object.keys(q).length)delete partState.queue[k];}}persist();}
    catch(e){if(epoch===gen){errors[part]=e.code||'Cloud write failed';onStatus(status());}}
    finally{if(epoch===gen){busy[part]=false;onStatus(status());if(!errors[part]&&Object.keys(state[part].queue).length)schedule(part,150);}}
  }
  function attach(){const epoch=gen;const stop=sdk.onSnapshot(sdk.collection(db,'users',user.uid,'topics'),{includeMetadataChanges:true},snap=>{for(const p of ['p','w'])applySnapshot(p,snap,epoch);},e=>{if(epoch===gen){for(const p of ['p','w']){errors[p]=e.code||'Cloud read failed';ready[p]=false;}onStatus(status());}});stops.push(stop);}
  function switchAccount(u){gen++;for(const s of stops)s();stops=[];for(const p of ['p','w'])clearTimeout(timers[p]);user=u;account=u?'user:'+u.uid:'guest';state=load(account);ready={p:false,w:false};busy={p:false,w:false};errors={p:'',w:''};persist();onChange('account');if(user)attach();}
  function retry(){if(user)switchAccount(user);else if(configured&&!authReady)location.reload();}
  function exportBackup(){return {version:3,progress:state.p.items,workspace:state.w.items};}
  function parseBackup(raw){if(!isObj(raw))throw Error('Invalid backup');if(raw.version===3){if(!isObj(raw.progress)||!isObj(raw.workspace))throw Error('Invalid version 3 backup');const w=safeRecords(raw.workspace);if(Object.keys(w).length!==Object.keys(raw.workspace).length)throw Error('Backup contains unsupported or oversized workspace records; review it before importing.');return {p:safeProgress(raw.progress),w};}
    if(!isObj(raw.done)||!isObj(raw.notes))throw Error('Not a GRC Learning Studio backup');const p=dict(),w=dict();for(const k of new Set([...Object.keys(raw.done),...Object.keys(raw.notes),...Object.keys(raw.saved||{})])){if(k.startsWith(WORKSPACE_PREFIX)){try{const key=k.slice(WORKSPACE_PREFIX.length),v=cleanRecord(key,JSON.parse(raw.notes[k]));if(v)w[key]=v;}catch{}continue;}if(!progressKey(k))continue;p[k]={};for(const [f,v] of [['done',raw.done[k]],['note',raw.notes[k]],['saved',raw.saved?.[k]]])if(pValid(f,v))p[k][f]=v;}return {p,w};}
  function merge(b){for(const [id,r] of Object.entries(b.p))for(const [f,v] of Object.entries(r))setProgress(id,f,v,true);for(const r of Object.values(b.w))setRecord(r,true);changed();}
  function guestAvailable(){const g=load('guest');return Object.keys(g.p.items).length+Object.keys(g.w.items).length>0;}
  function mergeGuest(){const g=load('guest');merge({p:g.p.items,w:g.w.items});}
  async function init(ch,st){onChange=ch;onStatus=st;state=load('guest');persist();onChange('init');
    window.addEventListener('online',()=>{if(user&&(errors.p||errors.w))retry();else{onStatus(status());schedule('p',0);schedule('w',0);}});window.addEventListener('offline',()=>onStatus(status()));
    const cfg=window.FIREBASE_CONFIG||{};if(!cfg.apiKey||!cfg.authDomain||!cfg.projectId||!cfg.appId){authError='Firebase web configuration missing';onStatus(status());return;}
    configured=true;onStatus(status());try{const base='https://www.gstatic.com/firebasejs/11.10.0/';const [a,b,c]=await Promise.all([import(base+'firebase-app.js'),import(base+'firebase-auth.js'),import(base+'firebase-firestore.js')]);sdk={...b,...c};const app=a.initializeApp(cfg);auth=b.getAuth(app);db=c.getFirestore(app);await b.setPersistence(auth,b.browserLocalPersistence);authReady=true;b.onAuthStateChanged(auth,switchAccount,e=>{authError=e.code||'Authentication unavailable';onStatus(status());});onStatus(status());}catch(e){authError=e.code||'Firebase SDK unavailable';onStatus(status());console.warn(e);}
  }
  async function login(){if(!authReady)throw Error('Firebase not ready');await sdk.signInWithPopup(auth,new sdk.GoogleAuthProvider());}
  async function logout(){if(auth)await sdk.signOut(auth);}
  return {init,progress,record,records,setProgress,setRecord,changed,status,retry,exportBackup,parseBackup,merge,guestAvailable,mergeGuest,login,logout,uuid,urlOK};
})();
