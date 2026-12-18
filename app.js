'use strict';
const D=window.STUDIO_DATA,S=window.StudioStore,$=id=>document.getElementById(id);
const root=document.getElementById('view'),base=new Map(D.nodes.map(n=>[n.id,n])),sources=D.sources;
const labels={track:'learning path',subject:'subject',module:'module',topic:'topic',objective:'objective'};
const allowed={track:['subject','module','topic'],subject:['module','topic'],module:['module','topic'],topic:['objective'],objective:[]};
const masteryLabels=['Not started','Learning','Concept understood','Practical understanding','Interview ready'];
const navItems=[['dashboard','Dashboard','⌂'],['resources','Resource library','▤'],['notes','My notes','▧'],['bookmarks','Bookmarks','☆'],['revision','Revision','↻'],['interview','Interview preparation','◎'],['settings','Settings & backup','⚙']];
let page='dashboard',trackId=null,selected=null,tab='Syllabus',edit=false,showArchived=false,treeOpen=new Set(),nodes=new Map(),children=new Map(),counts=new Map(),updated=false,toastTimer,installEvent,searchTimer;
function e(tag,text,cls){const n=document.createElement(tag);if(text!==undefined&&text!==null)n.textContent=text;if(cls)n.className=cls;return n;}
function append(p,...cs){for(const c of cs.flat())if(c!==null&&c!==undefined)p.append(c);return p;}
function button(text,fn,cls='',title){const b=e('button',text,cls);b.type='button';if(title){b.title=title;b.setAttribute('aria-label',title);}b.addEventListener('click',fn);return b;}
function link(title,url){const a=e('a',title);if(S.urlOK(url)){a.href=url;a.target='_blank';a.rel='noopener noreferrer';}return a;}
function row(...cs){return append(e('div',null,'row'),...cs);}
function chip(t,green=false){return e('span',t,'chip'+(green?' green':''));}
function panel(...cs){return append(e('section',null,'card'),...cs);}
function progress(n,total,label){const p=e('progress');p.max=Math.max(1,total);p.value=n;p.setAttribute('aria-label',label||'Learning progress');return p;}
function toast(t){$('toast').textContent=t;$('toast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').hidden=true,3500);}
function pct(n,t){return t?Math.round(n/t*100):0;}
function localDate(){const d=new Date();return [d.getFullYear(),('0'+(d.getMonth()+1)).slice(-2),('0'+d.getDate()).slice(-2)].join('-');}
function getNode(id){return nodes.get(id);}
function getChildren(id,all=false){return (children.get(id)||[]).filter(n=>all||!isArchived(n.id));}
function ancestry(id){const result=[],seen=new Set();let n=getNode(id);while(n&&!seen.has(n.id)){seen.add(n.id);result.unshift(n);n=getNode(n.parent);}return result;}
function isArchived(id){return ancestry(id).some(n=>n.archived);}
function path(id){return ancestry(id).map(n=>n.title).join(' / ');}
function topTrack(id){return ancestry(id).find(n=>n.kind==='track')?.id||null;}
function validParent(n,parent){if(n.kind==='track')return parent===null;const p=getNode(parent);return !!p&&allowed[p.kind]?.includes(n.kind)&&n.id!==parent&&!ancestry(parent).some(x=>x.id===n.id);}
function rebuild(){
  nodes=new Map(D.nodes.map(n=>[n.id,{...n}]));
  const recs=S.records().filter(r=>r.type==='node');
  for(const r of recs){const b=base.get(r.id);if(b){const {kind,legacy,official,...patch}=r.patch;nodes.set(r.id,{...b,...patch});}else if(r.patch.kind&&r.patch.title&&Object.hasOwn(r.patch,'parent'))nodes.set(r.id,{id:r.id,...r.patch,custom:true});}
  // Repair invalid imported/multi-device edges without mutating stored data.
  // Default nodes fall back to their original parent; invalid custom nodes are hidden.
  for(const n of nodes.values()){if(!validParent(n,n.parent)){const b=base.get(n.id);if(b)n.parent=b.parent;else n.invalid=true;}}
  children=new Map();for(const n of nodes.values()){if(n.invalid||ancestry(n.id).some(x=>x.invalid))continue;const arr=children.get(n.parent)||[];arr.push(n);children.set(n.parent,arr);}
  for(const arr of children.values())arr.sort((a,b)=>(a.order??0)-(b.order??0)||a.title.localeCompare(b.title));
  counts=new Map();
  if(trackId&&!nodes.has(trackId)){trackId=null;page='dashboard';}if(selected&&!nodes.has(selected))selected=null;
}
function covered(id,seen=new Set()){if(counts.has(id))return counts.get(id);if(seen.has(id)||isArchived(id))return {done:0,total:0,topics:0,ready:0,legacy:0};seen.add(id);const n=getNode(id);if(!n||n.invalid)return {done:0,total:0,topics:0,ready:0,legacy:0};if(n.kind==='objective'){const x={done:S.progress(id,'done')?1:0,total:1,topics:0,ready:0,legacy:0};counts.set(id,x);return x;}
 const c={done:0,total:0,topics:0,ready:0,legacy:0};for(const ch of getChildren(id)){const x=covered(ch.id,seen);for(const k of Object.keys(c))c[k]+=x[k];}if(n.kind==='topic'){c.topics++;if(getMeta(id).mastery===4)c.ready++;if(n.legacy&&S.progress(id,'done'))c.legacy++;if(!c.total){c.total=1;c.done=S.progress(id,'done')?1:0;}}
 counts.set(id,c);return c;}
function allTotals(){const a={done:0,total:0,topics:0,ready:0,legacy:0};for(const t of getChildren(null)){const c=covered(t.id);for(const k of Object.keys(a))a[k]+=c[k];}return a;}
function metaRecord(id){return {type:'meta',id,...getMeta(id)};}
function getMeta(id){const r=S.record('meta',id);return r&&!r.deleted?{mastery:r.mastery||0,review:r.review||'',remark:r.remark||'',questions:r.questions||[]}:{mastery:0,review:'',remark:'',questions:[]};}
// Study links use existing node IDs, including IDs from older versions.
const folded=new Set();
function rememberPage(){
 if(typeof history==='undefined')return;
 const hash=page==='track'?'#study/'+encodeURIComponent(selected||trackId):'#'+page;
 if(location.hash!==hash){try{history.pushState(null,'',hash);}catch{/* Embedded previews may restrict history. */}}
}
function restorePage(){
 const hash=location.hash||'';
 if(hash.startsWith('#study/')){
  let id;try{id=decodeURIComponent(hash.slice(7));}catch{return false;}
  const n=getNode(id);
  if(!n||n.invalid||!topTrack(id))return false;
  page='track';trackId=topTrack(id);selected=n.kind==='track'?null:id;tab='Syllabus';
  ancestry(id).forEach(x=>treeOpen.add(x.id));
 }else{
  page=navItems.find(([name])=>hash==='#'+name)?.[0]||'dashboard';trackId=null;selected=null;
 }
 $('search').value='';render();
 if(selected)focusLesson();
 return true;
}
window.addEventListener('popstate',()=>{if(!restorePage()){page='dashboard';trackId=null;selected=null;render();}});
function focusLesson(){
 const detail=$('detail');
 if(!detail)return;
 detail.focus?.({preventScroll:true});
 detail.scrollIntoView({block:'start'});
 const current=document.querySelector?.('.tree-label.selected'),tree=$('outline');
 if(current&&tree){
  const rect=current.getBoundingClientRect(),bounds=tree.getBoundingClientRect();
  if(rect.top<bounds.top||rect.bottom>bounds.bottom)tree.scrollTop+=rect.top-bounds.top-48;
 }
}
function selectPage(p){page=p;if(p!=='track'){selected=null;trackId=null;}$('search').value='';$('clear-search').hidden=true;rememberPage();render();window.scrollTo?.(0,0);}
function chooseTrack(id){page='track';trackId=id;selected=null;tab='Syllabus';$('search').value='';$('clear-search').hidden=true;rememberPage();render();window.scrollTo?.(0,0);}
function chooseNode(id,newTab='Syllabus'){
 const n=getNode(id),t=topTrack(id);if(!n||!t)return;
 if(n.kind==='track'){chooseTrack(id);return;}
 page='track';trackId=t;selected=id;tab=newTab;
 ancestry(id).forEach(x=>treeOpen.add(x.id));$('search').value='';$('clear-search').hidden=true;
 rememberPage();render();focusLesson();
}
function section(title,desc,...actions){const info=e('div');append(info,e('h1',title),desc?e('p',desc):null);return append(e('div',null,'section-head'),info,...actions);}
function updateNav(){
  const w=$('workspace-nav');w.replaceChildren();for(const [p,title,icon] of navItems){const b=button('',()=>selectPage(p),page===p?'active':'');append(b,append(e('span',null,'nav-label'),e('span',icon,'nav-icon'),e('span',title)));if(page===p)b.setAttribute('aria-current','page');w.append(b);}
  const tn=$('track-nav');tn.replaceChildren();for(const n of getChildren(null,edit&&showArchived)){if(isArchived(n.id)&&!(edit&&showArchived))continue;const c=covered(n.id),b=button('',()=>chooseTrack(n.id),page==='track'&&trackId===n.id?'active':'');append(b,append(e('span',null,'nav-label'),e('span','▱','nav-icon'),e('span',n.title)),e('small',pct(c.done,c.total)+'%'));tn.append(b);}
  $('edit-mode').setAttribute('aria-checked',String(edit));$('add-track').hidden=!edit;
}
function metric(label,value,desc,bar){const c=panel(e('small',label),e('strong',value),e('small',desc));c.classList.add('metric');if(bar)c.append(progress(...bar));return c;}
function dashboard(){
 const c=allTotals(), due=dueTopics(), links=S.records().filter(r=>r.type==='link'&&!isArchived(r.topic));
 root.append(section('Your learning dashboard','May 2027 interview preparation · work through the detailed objectives at your own pace.'));
 const metrics=append(e('div',null,'metrics'),metric('Syllabus completion',pct(c.done,c.total)+'%',c.done+' / '+c.total+' learning objectives',[c.done,c.total,'Overall completion']),metric('Interview ready',pct(c.ready,c.topics)+'%',c.ready+' / '+c.topics+' topics self-assessed',[c.ready,c.topics,'Interview readiness']),metric('Revision due',String(due.length),'Scheduled topics'),metric('Personal links',String(links.length),'Resources and external notes'));root.append(metrics);
 if(c.legacy)root.append(e('div',c.legacy+' original topics were completed in the previous version. Their original completion is retained; the new detailed objectives are tracked separately.','strip'));
 root.append(e('h2','Learning paths','list-title'));const grid=e('div',null,'track-grid');
 for(const t of getChildren(null)){const n=covered(t.id),b=button('',()=>chooseTrack(t.id),'track-card card');append(b,row(e('h3',t.title),chip(pct(n.done,n.total)+'%',true)),progress(n.done,n.total,t.title),e('small',n.done+' of '+n.total+' objectives · '+n.topics+' topics'));grid.append(b);}root.append(grid);
 const cisa=base.get(D.tracks.CISA);if(cisa){root.append(e('h2','CISA outline coverage','list-title'));const box=panel(e('p','Official topic mapping and exam weights. Coverage is based on the original detailed objectives, not edited or archived syllabus items.','muted'));
 const domainSubjects=D.nodes.filter(n=>n.parent===cisa.id&&n.kind==='subject'&&!n.title.startsWith('Secondary'));for(let i=0;i<domainSubjects.length;i++){const subject=domainSubjects[i],mods=D.nodes.filter(n=>n.parent===subject.id).map(n=>n.id),ts=D.nodes.filter(n=>mods.includes(n.parent)&&n.official&&n.kind==='topic');const done=ts.filter(n=>D.nodes.filter(o=>o.parent===n.id&&o.kind==='objective').every(o=>S.progress(o.id,'done'))).length;const x=e('div',null,'resource');append(x,row(e('strong',subject.title),e('small',done+'/'+ts.length+' topic areas')),progress(done,ts.length,subject.title));box.append(x);}
 const taskObjectives=D.nodes.filter(n=>n.kind==='objective'&&n.title.startsWith('Task ')&&n.parent.startsWith('cisa-tasks:')),done=taskObjectives.filter(n=>S.progress(n.id,'done')).length;box.append(append(e('div',null,'resource'),row(e('strong','Secondary task statements'),e('small',done+'/'+taskObjectives.length)),progress(done,taskObjectives.length,'CISA task statements')),append(e('div',null,'chips'),link('ISACA official exam outline ↗',sources.cisa.url),link('Official free practice quiz ↗',sources.cisaquiz.url),...curated(cisa).map(course=>link(course.title+' ↗',course.url))));root.append(box);}
}
function treeRow(n){
 const wrap=e('div'),r=e('div',null,'tree-row'),subs=getChildren(n.id,edit&&showArchived),open=treeOpen.has(n.id);
 if(subs.length){
  const toggle=button(open?'⌄':'›',()=>{open?treeOpen.delete(n.id):treeOpen.add(n.id);render();},'tree-toggle',(open?'Collapse ':'Expand ')+n.title);
  toggle.setAttribute('aria-expanded',String(open));r.append(toggle);
 }
 const c=covered(n.id),lb=button('',()=>chooseNode(n.id),'tree-label'+(selected===n.id?' selected':''));
 if(n.id===selected)lb.setAttribute('aria-current','page');
 append(lb,e('span',(n.archived?'[Archived] ':'')+n.title,'title'),e('small',n.kind==='objective'?(c.done?'✓':''):c.total?c.done+'/'+c.total:''));r.append(lb);
 if(edit)r.append(button('⋯',()=>nodeDialog(n.id),'icon inline-edit','Edit '+n.title));
 wrap.append(r);
 if(open&&subs.length){const sub=e('div',null,'tree-children');for(const ch of subs)sub.append(treeRow(ch));wrap.append(sub);}
 return wrap;
}
function outlinePanel(t){
 const tree=e('section',null,'tree-panel');tree.id='outline';if(tree.dataset)tree.dataset.track=t.id;
 const parents=[...nodes.values()].filter(n=>n.kind!=='track'&&n.kind!=='objective'&&topTrack(n.id)===t.id&&getChildren(n.id,edit&&showArchived).length);
 const expanded=parents.some(n=>treeOpen.has(n.id));
 tree.append(row(e('strong','Syllabus'),button(expanded?'Collapse all':'Expand all',()=>{
  for(const n of parents)expanded?treeOpen.delete(n.id):treeOpen.add(n.id);render();
 },'quiet')));
 if(t.id===D.coreTrack&&getNode(D.isoSubject)&&!isArchived(D.isoSubject)&&topTrack(D.isoSubject)!==t.id)
  tree.append(button(getNode(D.isoSubject).title+' ↗',()=>chooseNode(D.isoSubject),'shortcut','Open shared ISO syllabus in Compliance'));
 return tree;
}
function trackPage(){const t=getNode(trackId);if(!t){dashboard();return;}const all=covered(t.id);const actions=edit?[button('Edit path',()=>nodeDialog(t.id)),button('+ Add subject',()=>addDialog(t.id),'primary')]:[];root.append(section(t.title,all.done+' of '+all.total+' detailed objectives completed · '+all.topics+' topics',...actions),progress(all.done,all.total,t.title));
 // Keep the single path resource in view when opening a lesson scrolls to its detail panel.
 const detail=e('section',null,'detail-panel');
 detail.id='detail';detail.tabIndex=-1;
 const studying=selected&&topTrack(selected)===t.id;
 if(!isArchived(t.id)){
  const pathCourses=curated(base.get(t.id)||t);
  for(const course of pathCourses){
   const banner=e('section',null,'strip');
   const title=append(e('strong'),link('Open '+course.title+' ↗',course.url));
   if(studying){
    detail.append(append(banner,row(title,e('span',course.source==='roocisa'?'Full course · All 5 domains':'Full course'))));
   }else{
    root.append(append(banner,row(title,e('span',course.access))));
   }
  }
 }
 if(isArchived(t.id))root.append(e('div','This learning path is archived. Restore it from edit mode to include it in progress.','strip warn'));
 const layout=e('div',null,'study-layout');layout.style.marginTop='16px';const tree=outlinePanel(t);
 if(edit){const l=e('label',null,'muted'),cb=e('input');cb.type='checkbox';cb.checked=showArchived;cb.onchange=()=>{showArchived=cb.checked;render();};append(l,cb,' Show archived');tree.append(l);}
 for(const n of getChildren(t.id,edit&&showArchived))tree.append(treeRow(n));if(!getChildren(t.id).length)tree.append(e('p','No active subjects yet. Use edit mode to add one.','empty'));layout.append(tree);
 if(studying){renderDetail(detail,getNode(selected));}else{detail.append(e('h2','Choose a subject or topic'),e('p','Expand a subject to see its detailed syllabus. Open a topic for objectives, study materials, notes and interview practice.','description'));if(edit)detail.append(button('+ Add subject',()=>addDialog(t.id),'primary'));}
 layout.append(detail);root.append(layout);}
function actionTools(n){const tools=e('div',null,'detail-tools');if(edit){append(tools,button('Edit',()=>nodeDialog(n.id)),allowed[n.kind]?.length?button('+ Add '+(n.kind==='topic'?'objective':'child'),()=>addDialog(n.id),'primary'):null,button(n.archived?'Restore':'Archive',()=>archiveNode(n)),n.kind!=='track'?button('Move',()=>moveDialog(n)):null,button('↑',()=>reorder(n,-1),'','Move earlier'),button('↓',()=>reorder(n,1),'','Move later'),n.kind==='topic'?button('Duplicate',()=>duplicateTopic(n)):null,base.has(n.id)&&S.record('node',n.id)&&!S.record('node',n.id).deleted?button('Reset default',()=>resetNode(n)):null);}
 return tools;}
function renderDetail(p,n){const c=covered(n.id);p.append(lessonHeading(n));
 if(n.description)p.append(e('p',n.description,'description'));const tags=e('div',null,'chips');if(n.custom)tags.append(chip('Personal'));if(n.official)tags.append(chip('CISA outline',true));if(n.priority)tags.append(chip('Study priority · '+n.priority));if(isArchived(n.id))tags.append(chip('Archived'));if(tags.children.length)p.append(tags);
 if(n.kind!=='objective')p.append(append(e('div',null,'resource'),row(e('small',c.done+' / '+c.total+' objectives completed'),e('strong',pct(c.done,c.total)+'%')),progress(c.done,c.total,n.title)));
 if(n.legacy&&S.progress(n.id,'done'))p.append(e('div','Original topic marked complete in v2. New detailed objectives are not automatically marked complete.','strip'));
 const tools=actionTools(n);if(tools.children.length)p.append(tools);
 const tabs=['Syllabus','Resources','My notes'];if(n.kind==='topic'||n.kind==='objective')tabs.push('Interview & revision');if(!tabs.includes(tab))tab='Syllabus';
 const tb=e('div',null,'tabs');tb.setAttribute('role','tablist');for(const name of tabs){const b=button(name,()=>{tab=name;render();},tab===name?'active':'');b.setAttribute('role','tab');b.setAttribute('aria-selected',String(tab===name));tb.append(b);}p.append(tb);
 if(tab==='Syllabus')renderSyllabus(p,n);else if(tab==='Resources')renderResources(p,n);else if(tab==='My notes')renderNotes(p,n);else renderPractice(p,n);}
function studyButton(n){
 return button((n.archived?'[Archived] ':'')+n.title,()=>chooseNode(n.id),'study-link');
}
function lessonHeading(n){
 const crumb=e('nav',null,'crumb');crumb.setAttribute('aria-label','Learning path');
 for(const parent of ancestry(n.id).slice(0,-1))append(crumb,studyButton(parent),e('span',' / '));
 crumb.append(e('span',n.kind==='objective'?'Subtopic':labels[n.kind]));
 const saved=!!S.progress(n.id,'saved'),star=button(saved?'★':'☆',()=>S.setProgress(n.id,'saved',!saved),'quiet save-lesson','Bookmark '+labels[n.kind]);
 star.setAttribute('aria-pressed',String(saved));
 const heading=append(e('div'),crumb,row(e('h2',n.title),star));
 if(n.reference||(!n.custom&&['topic','objective'].includes(n.kind))){
  const ref=n.reference||(n.kind==='objective'&&getNode(n.parent)?.reference);
  heading.append(e('small',ref?'Study notes · '+ref:'Study notes','ref-label'));
 }
 return heading;
}
function completion(n){
 const cb=e('input');cb.type='checkbox';cb.checked=!!S.progress(n.id,'done');cb.disabled=isArchived(n.id);
 cb.setAttribute('aria-label','Complete '+n.title);
 cb.onchange=()=>S.setProgress(n.id,'done',cb.checked);return cb;
}
function outlineItem(n){
 const done=n.kind==='objective'&&S.progress(n.id,'done');
 const wrap=e('div',null,'lesson-item'+(done?' checked':''));
 if(n.kind==='objective')wrap.append(completion(n));
 const text=append(e('div',null,'grow'),studyButton(n));
 if(n.description)text.append(e('p',n.description));
 wrap.append(text);
 if(n.kind!=='objective'){const c=covered(n.id);wrap.append(chip(c.done+'/'+c.total,!!c.total&&c.done===c.total));}
 if(edit)wrap.append(button('⋯',()=>nodeDialog(n.id),'icon','Edit '+n.title));
 return wrap;
}
function disclosure(key,title,initial=true){
 const d=e('details',null,'study-group');
 d.open=initial?!folded.has(key):folded.has(key);
 d.ontoggle=()=>{if(!d.isConnected)return;if(d.open===initial)folded.delete(key);else folded.add(key);};
 d.append(e('summary',title));return d;
}
function inlineReading(p,n){
 const refs=curated(n).filter(r=>flag(n.id,r.source).status==='active');
 const personal=attached(n.id,'resource');
 if(!refs.length&&!personal.length)return;
 const box=e('section',null,'reading');box.append(e('h3','References and further reading'));
 for(const r of [...refs,...personal])box.append(append(e('div'),link(r.title+' ↗',r.url),e('small',r.access?r.access+' · '+r.status:'My resource')));
 p.append(box);
}
function renderSyllabus(p,n){
 const active=getChildren(n.id,edit&&showArchived);
 if(n.kind==='objective'){
  p.append(append(e('label',null,'objective'),completion(n),e('span','Subtopic completed')));
  const parent=getNode(n.parent);
  if(n.concepts?.length){
   const points=e('ul',null,'lesson-concepts');
   for(const idea of n.concepts)points.append(e('li',idea));
   append(p,e('h3','Key concepts','list-title'),points);
  }else if(parent?.description)append(p,e('h3','Topic context','list-title'),e('p',parent.description,'description'));
  inlineReading(p,n);
  const others=getChildren(n.parent).filter(o=>o.id!==n.id);
  if(others.length){
   const d=disclosure('related:'+n.id,'Other subtopics in this lesson ('+others.length+')',false);
   for(const o of others)d.append(append(e('div',null,'sibling'),studyButton(o)));
   p.append(d);
  }
  return;
 }
 if(n.kind==='topic'){
  if(active.length){p.append(e('h3','Key concepts and subtopics'));for(const o of active)p.append(outlineItem(o));}
  else p.append(append(e('label',null,'objective'),completion(n),e('span','Topic completed')));
 }else{
  for(const child of active){
   const children=getChildren(child.id,edit&&showArchived);
   if(child.kind==='module'){
    const c=covered(child.id),d=disclosure('module:'+child.id,child.title+' · '+c.done+'/'+c.total);
    d.append(progress(c.done,c.total,child.title));
    if(child.description)d.append(e('p',child.description,'description'));
    d.append(button('Open module →',()=>chooseNode(child.id),'quiet module-open','Open module '+child.title));
    for(const t of children){
     d.append(outlineItem(t));
     const lessons=getChildren(t.id,edit&&showArchived);
     if(t.kind==='topic'&&lessons.length){
      const preview=disclosure('preview:'+t.id,'Subtopics ('+lessons.length+')',false);
      preview.classList.add('preview');
      for(const lesson of lessons)preview.append(outlineItem(lesson));
      d.append(preview);
     }
    }
    p.append(d);
   }else{
    p.append(outlineItem(child));
    if(children.length){
     const d=disclosure('subtopics:'+child.id,'Subtopics ('+children.length+')',n.kind==='module');
     for(const o of children)d.append(outlineItem(o));p.append(d);
    }
   }
  }
  if(!active.length)p.append(e('div','No child topics yet.','empty'));
 }
 inlineReading(p,n);
}
function flagId(topic,source){return topic+'|'+source;}
function flag(topic,source){const f=S.record('flag',flagId(topic,source));return f&&!f.deleted?f:{status:'active',learned:false,favorite:false};}
function flagChange(topic,source,x){const f=flag(topic,source);S.setRecord({type:'flag',id:flagId(topic,source),topic,source,status:f.status,learned:f.learned,favorite:f.favorite,...x});}
function curated(n){
 return (n.sourceIds||[]).filter(id=>Object.hasOwn(sources,id)).map(source=>({...sources[source],source}));
}
function curatedBlock(n,r,showActions=true){const f=flag(n.id,r.source),block=e('div',null,'resource'+(f.status==='hidden'?' hidden-link':''));const title=f.status!=='active'?e('span',r.title,'resource-title'):link(r.title+' ↗',r.url);append(block,row(title,chip(f.status==='broken'?'Reported unavailable':f.status==='hidden'?'Hidden':f.learned?'Completed':'Reference',f.learned)),e('p',r.access||''),e('p',r.status||'Not individually verified'));
 if(showActions){const a=e('div',null,'actions');append(a,button(f.learned?'Mark unread':'Mark studied',()=>flagChange(n.id,r.source,{learned:!f.learned})),button(f.favorite?'★ Saved':'☆ Save',()=>flagChange(n.id,r.source,{favorite:!f.favorite})),button(f.status==='hidden'?'Unhide':'Hide',()=>flagChange(n.id,r.source,{status:f.status==='hidden'?'active':'hidden'})),button(f.status==='broken'?'Clear report':'Flag broken',()=>flagChange(n.id,r.source,{status:f.status==='broken'?'active':'broken'})),button('Add replacement',()=>linkDialog(n.id,'resource',null,r.title)));block.append(a);}return block;}
function personalBlock(r,context=false){const c=e('div',null,'resource');append(c,row(link(r.title+' ↗',r.url),chip(r.category||r.kind)),r.detail?e('p',r.detail):null,context?e('p',path(r.topic)):null);const a=e('div',null,'actions');append(a,button(r.learned?'Mark unread':'Mark studied',()=>S.setRecord({...r,learned:!r.learned})),button(r.favorite?'★ Saved':'☆ Save',()=>S.setRecord({...r,favorite:!r.favorite})),button('Edit',()=>linkDialog(r.topic,r.kind,r)),button('Remove',()=>{if(confirm('Remove this link from your workspace? The external document will not be deleted.'))S.setRecord({type:'link',id:r.id,deleted:true});},'danger'));c.append(a);return c;}
function attached(id,kind){return S.records().filter(r=>r.type==='link'&&r.topic===id&&r.kind===kind);}
function renderResources(p,n){p.append(row(e('h3','Study materials'),button('+ Add resource',()=>linkDialog(n.id,'resource'),'primary')));
 const originals=curated(n),mine=attached(n.id,'resource');if(originals.length){const hidden=[];for(const r of originals){if(flag(n.id,r.source).status==='hidden'){hidden.push(r);continue;}p.append(curatedBlock(n,r));}if(hidden.length){const d=e('details');d.append(e('summary',hidden.length+' hidden references'));hidden.forEach(r=>d.append(curatedBlock(n,r)));p.append(d);}}
 if(mine.length)p.append(e('h3','My resources','list-title'));for(const r of mine)p.append(personalBlock(r));}
function renderNotes(p,n){p.append(row(e('h3','External notes'),button('+ Attach note',()=>linkDialog(n.id,'note'),'primary')),e('p','Store detailed notes in Google Docs, OneNote, Drive, Notion or another service. Keep documents restricted; a link does not change permissions.','muted'));
 const mine=attached(n.id,'note');mine.forEach(r=>p.append(personalBlock(r)));if(!mine.length)p.append(e('p','No note links yet.','empty'));
 const old=S.progress(n.id,'note');if(old){p.append(e('h3','Previous notes (preserved)','list-title'),e('p',old,'legacy-note'),button('Copy previous notes',async()=>{try{await navigator.clipboard.writeText(old);toast('Copied.');}catch{toast('Select the text and copy it manually.');}}));}
 const m=getMeta(n.id);p.append(e('h3','Short remark','list-title'),e('p',m.remark||'None','muted'),button('Edit remark',()=>remarkDialog(n.id)));}
function questions(n){const objs=getChildren(n.id).filter(x=>x.kind==='objective');if(n.kind==='objective')return [{id:'q1',q:'Explain '+n.title+' in your own words and provide an example.'},{id:'q2',q:'What evidence or observable behavior would demonstrate your understanding?'}];let list=[{id:'q1',q:'Explain '+n.title+' from first principles, including its purpose and limitations.'},{id:'q2',q:'Describe how you would review or audit '+n.title+' in an organization. What evidence would support your conclusion?'},{id:'q3',q:'A control related to '+n.title+' is missing or ineffective. Explain business impact, a proportional treatment and verification of remediation.'}];if(objs.length)list.push({id:'q4',q:'Without notes, compare or explain these objectives: '+objs.slice(0,3).map(x=>x.title).join(' · ')+'.'});return list;}
function renderPractice(p,n){const m=getMeta(n.id);p.append(e('h3','Interview practice'),e('p','Original practice prompts based on this topic; no official exam question dumps.','muted'));for(const q of questions(n)){const a=e('div',null,'practice'),l=e('label',null,'objective'),cb=e('input');cb.type='checkbox';cb.checked=m.questions.includes(q.id);cb.onchange=()=>{const cur=metaRecord(n.id);cur.questions=cb.checked?[...new Set([...cur.questions,q.id])]:cur.questions.filter(x=>x!==q.id);S.setRecord(cur);};append(l,cb,e('span',q.q));a.append(l);p.append(a);}
 const grid=e('div',null,'review-grid'),level=e('select');masteryLabels.forEach((v,i)=>{const o=e('option',v);o.value=i;level.append(o);});level.value=m.mastery;level.onchange=()=>S.setRecord({...metaRecord(n.id),mastery:Number(level.value)});
 const date=e('input');date.type='date';date.value=m.review;date.onchange=()=>S.setRecord({...metaRecord(n.id),review:date.value});append(grid,append(e('label',null,'field'),'Self-assessed mastery',level),append(e('label',null,'field'),'Next revision date',date));p.append(grid);
 p.append(append(e('div',null,'detail-tools'),button('Revise tomorrow',()=>setReview(n.id,1)),button('Revise in 7 days',()=>setReview(n.id,7)),button('Clear date',()=>S.setRecord({...metaRecord(n.id),review:''}))));}
function setReview(id,days){const d=new Date();d.setDate(d.getDate()+days);const date=[d.getFullYear(),('0'+(d.getMonth()+1)).slice(-2),('0'+d.getDate()).slice(-2)].join('-');S.setRecord({...metaRecord(id),review:date});}
function topicList(items,emptyText,tabName='Syllabus'){const box=panel();for(const n of items){const c=covered(n.id),m=getMeta(n.id);const text=append(e('div',null,'grow'),e('strong',n.title),e('p',path(n.id),'muted'),e('small',c.done+'/'+c.total+' objectives · '+masteryLabels[m.mastery]+(m.review?' · Review '+m.review:'')));box.append(append(e('div',null,'list-row'),text,button('Open',()=>chooseNode(n.id,tabName,true))));}if(!items.length)box.append(e('p',emptyText,'empty'));return box;}
function activeTopics(){return [...nodes.values()].filter(n=>n.kind==='topic'&&!n.invalid&&!isArchived(n.id));}
function dueTopics(){const today=localDate();return activeTopics().filter(n=>getMeta(n.id).review&&getMeta(n.id).review<=today).sort((a,b)=>getMeta(a.id).review.localeCompare(getMeta(b.id).review));}
function libraryView(kind){const isNote=kind==='note';root.append(section(isNote?'My notes':'Resource library',isNote?'Your external documents, grouped by topic.':'Curated reference catalogue and your personal learning materials.'));
 const records=S.records().filter(r=>r.type==='link'&&r.kind===kind&&!isArchived(r.topic));const p=panel(row(e('h3',isNote?'Attached notes':'My resources'),button(isNote?'+ Attach note':'+ Add resource',()=>pickTopicLink(kind),'primary')));records.forEach(r=>p.append(personalBlock(r,true)));if(!records.length)p.append(e('div','No links yet. Add a link and choose its topic.','empty'));root.append(p);
 if(!isNote){root.append(e('h2','Curated reference catalogue','list-title'));const cat=panel();for(const [id,r] of Object.entries(sources)){const x=e('div',null,'resource');append(x,link(r.title+' ↗',r.url),e('p',r.access),e('p',r.status));cat.append(x);}root.append(cat);}
 if(isNote){const old=[...nodes.values()].filter(n=>S.progress(n.id,'note'));if(old.length){root.append(e('h2','Previous text notes','list-title'),topicList(old,'No previous notes','My notes'));}}}
function bookmarks(){root.append(section('Bookmarks','Topics and resources saved for later review.'));root.append(e('h2','Topics','list-title'),topicList([...nodes.values()].filter(n=>!n.invalid&&!isArchived(n.id)&&S.progress(n.id,'saved')),'No bookmarked topics yet.'));const p=panel(e('h3','Saved links'));let count=0;for(const r of S.records()){if(r.type==='link'&&r.favorite&&!isArchived(r.topic)){p.append(personalBlock(r,true));count++;}if(r.type==='flag'&&r.favorite&&!isArchived(r.topic)){const n=getNode(r.topic),ref=n&&curated(n).find(x=>x.source===r.source);if(ref){p.append(e('p',path(n.id),'muted'),curatedBlock(n,ref));count++;}
 else if(n){
  const label=D.previousTitles?.[r.source]||'Earlier reference';
  p.append(append(e('div',null,'resource'),e('strong',label),e('p',path(n.id)),e('p','Saved from an earlier edition. This link is no longer in the verified collection.'),row(button('View materials',()=>chooseNode(n.id,'Resources')),button('Unsave',()=>flagChange(n.id,r.source,{favorite:false})))));
  count++;
 }}}if(!count)p.append(e('p','No saved links.','empty'));root.append(e('h2','Resources','list-title'),p);}
function revision(){const due=dueTopics(),future=activeTopics().filter(n=>getMeta(n.id).review>localDate()).sort((a,b)=>getMeta(a.id).review.localeCompare(getMeta(b.id).review));root.append(section('Revision','Schedule review dates on topic workspaces. Dates use this device’s local calendar.'),e('h2','Due now · '+due.length,'list-title'),topicList(due,'Nothing due today.','Interview & revision'),e('h2','Upcoming','list-title'),topicList(future,'Set a review date on a topic to see it here.','Interview & revision'));}
function interview(){const topics=activeTopics();root.append(section('Interview preparation','Practise conceptual and scenario questions, then record your own readiness. This is not an exam pass prediction.'));const c=allTotals();root.append(append(e('div',null,'metrics'),metric('Interview ready',c.ready+'/'+c.topics,'Self-assessed'),metric('Practise again',String(topics.filter(n=>getMeta(n.id).mastery<4&&getMeta(n.id).mastery>0).length),'In progress')));for(const t of getChildren(null)){const group=topics.filter(n=>topTrack(n.id)===t.id);const d=panel(e('h3',t.title));for(const n of group){const x=getMeta(n.id);d.append(append(e('div',null,'list-row'),append(e('div',null,'grow'),e('strong',n.title),e('small',masteryLabels[x.mastery]+' · '+x.questions.length+' prompts practised')),button('Practise',()=>chooseNode(n.id,'Interview & revision',true))));}root.append(append(e('details',null,'card'),e('summary',t.title+' · '+group.length+' topics'),d));}}
function settings(){const s=S.status();root.append(section('Settings & backup','Your personal workspace is separate from the original curriculum.'));const g=e('div',null,'settings-grid');append(g,panel(e('h3','Cloud account'),e('p',s.user?s.user.email||'Google account':'Guest mode · changes are local','muted'),button(s.user?'Retry synchronization':'Google sign-in',()=>s.user?S.retry():login(),'primary'),s.user&&S.guestAvailable()?button('Merge guest workspace',()=>{if(confirm('Merge guest changes into the signed-in workspace? Matching included records will replace current values.')){S.mergeGuest();toast('Guest workspace merged.');}}):null),
 panel(e('h3','Backup & restore'),e('p','Export completion, existing text notes, syllabus overrides, resources, external note links and revision records. Keep backups private.','muted'),row(button('Export workspace JSON',exportBackup,'primary'),button('Restore / merge JSON',()=>$('backup-file').click()))),
 panel(e('h3','Archive and restore'),e('p','Archived branches remain in your workspace; completion and linked resources are not deleted.','muted'),...archivedList()),
 panel(e('h3','Default curriculum'),e('p','Changes to individual default items can be reset through Edit mode. Your original progress IDs are preserved.','muted'),e('p','Default: '+D.nodes.filter(n=>n.kind==='topic').length+' topics · '+D.nodes.filter(n=>n.kind==='objective').length+' objectives · '+Object.keys(sources).length+' curated references.'),link('Official CISA outline ↗',sources.cisa.url)));
 root.append(g);}
function archivedList(){const a=[...nodes.values()].filter(n=>n.archived);if(!a.length)return [e('p','No archived syllabus items.','muted')];return a.map(n=>row(append(e('div',null,'grow'),e('strong',n.title),e('p',path(n.id),'muted')),button('Restore',()=>patchNode(n.id,{archived:false}))));}
function searchView(q){const lower=q.toLowerCase(),terms=lower.split(/\s+/).filter(Boolean),match=v=>terms.every(t=>v.toLowerCase().includes(t));root.append(section('Search results','Across all learning paths, resource titles, personal links and notes.'));let n=0;const box=panel();const results=[...nodes.values()].filter(x=>!x.invalid&&!isArchived(x.id)&&match([x.title,x.description||'',x.reference||'',...(x.concepts||[]),path(x.id),S.progress(x.id,'note'),getMeta(x.id).remark].join(' '))).slice(0,180);for(const x of results){n++;box.append(append(e('div',null,'list-row'),append(e('div',null,'grow'),e('strong',x.title),e('p',path(x.id),'muted')),button('Open',()=>chooseNode(x.id,'Syllabus',true))));}
 for(const r of S.records().filter(r=>r.type==='link'&&!isArchived(r.topic)&&match([r.title,r.url,r.detail,path(r.topic)].join(' ')))){n++;box.append(personalBlock(r,true));}for(const r of Object.values(sources).filter(r=>match([r.title,r.url,r.access].join(' ')))){n++;box.append(append(e('div',null,'resource'),link(r.title+' ↗',r.url),e('p',r.access),e('p',r.status)));}if(!n)box.append(e('p','No matches. Try a broader search.','empty'));root.append(e('p',n+' results (up to 180 syllabus items shown).','muted'),box);}
function render(){const tree=$('outline'),offset=tree?.dataset?.track===trackId?tree.scrollTop:0;rebuild();updateNav();root.replaceChildren();const q=$('search').value.trim();$('clear-search').hidden=!q;if(q){searchView(q);return;}if(page==='dashboard')dashboard();else if(page==='track'){trackPage();const tree=$('outline');if(tree)tree.scrollTop=offset;}else if(page==='resources')libraryView('resource');else if(page==='notes')libraryView('note');else if(page==='bookmarks')bookmarks();else if(page==='revision')revision();else if(page==='interview')interview();else settings();}
/* Editing dialogs are separate from learning mode, and never change stable IDs. */
function inputField(label,control,help){return append(e('label',null,'field'),e('span',label),control,help?e('small',help):null);}
function input(type,value='',max=280){const x=e('input');x.type=type;x.value=value;if(type==='text'||type==='url')x.maxLength=max;return x;}
function select(options,value){const x=e('select');for(const [id,label] of options){const o=e('option',label);o.value=id;x.append(o);}if(value!==undefined)x.value=value;return x;}
function area(value='',max=3000){const x=e('textarea');x.value=value;x.maxLength=max;return x;}
function openDialog(title,content,submit,saveLabel='Save'){const d=$('dialog');$('dialog-title').textContent=title;$('dialog-body').replaceChildren(content);$('dialog-submit').textContent=saveLabel;$('dialog-form').onsubmit=event=>{event.preventDefault();try{const ok=submit();if(ok!==false){d.close();toast('Saved to your workspace.');}}catch(err){toast(err.message||'Unable to save.');}};if(!d.open)d.showModal();}
function patchNode(id,patch,quiet=false){const existing=S.record('node',id);const ok=S.setRecord({type:'node',id,patch:{...(existing&&!existing.deleted?existing.patch:{}),...patch}},quiet);if(!ok)toast('Could not save: shorten the description or other fields.');return ok;}
function nodeDialog(id){const n=getNode(id);if(!n)return;const title=input('text',n.title);title.required=true;const description=area(n.description||''),priority=select(['Critical','High','Medium','Optional lab'].map(x=>[x,x]),n.priority||'High');const f=e('div',null,'formgrid');append(f,inputField('Title',title),inputField('Description / expected knowledge',description),n.kind==='topic'?inputField('Priority',priority):null,e('p','Renaming preserves your existing completion and attached links.','muted'));const actions=e('div',null,'detail-tools');append(actions,button(n.archived?'Restore':'Archive',()=>{$('dialog').close();archiveNode(n);}),n.kind!=='track'?button('Move',()=>{$('dialog').close();moveDialog(n);}):null,button('Move earlier',()=>{$('dialog').close();reorder(n,-1);}),button('Move later',()=>{$('dialog').close();reorder(n,1);}),n.kind==='topic'?button('Duplicate',()=>{$('dialog').close();duplicateTopic(n);}):null,base.has(n.id)?button('Reset default',()=>{$('dialog').close();resetNode(n);}):null);f.append(actions);openDialog('Edit '+labels[n.kind],f,()=>{if(!title.value.trim())throw Error('Enter a title');return patchNode(id,{title:title.value.trim(),description:description.value,...(n.kind==='topic'?{priority:priority.value}:{})});});}
function addDialog(parent=null){const par=getNode(parent),kinds=parent===null?['track']:allowed[par?.kind]||[];if(!kinds.length)return;const kind=select(kinds.map(k=>[k,labels[k]]),kinds[0]),title=input('text');title.required=true;const description=area(),priority=select(['Critical','High','Medium','Optional lab'].map(x=>[x,x]),'High'),f=e('div',null,'formgrid');append(f,inputField('Item type',kind),inputField('Title',title),inputField('Description / objective detail (optional)',description),inputField('Priority (for topics)',priority));openDialog(parent===null?'New learning path':'Add to '+par.title,f,()=>{if(!title.value.trim())throw Error('Enter a title');const id='custom:'+S.uuid(),siblings=getChildren(parent,true),order=siblings.length?Math.max(...siblings.map(x=>x.order??0))+10:0;const ok=patchNode(id,{kind:kind.value,title:title.value.trim(),description:description.value,parent,order,priority:priority.value,sourceIds:[]});if(ok){rebuild();if(kind.value==='track')chooseTrack(id);else chooseNode(id,'Syllabus');}return ok;},'Create');}
function archiveNode(n){if(n.archived){patchNode(n.id,{archived:false});return;}if(confirm('Archive "'+n.title+'" and hide its descendants from the active syllabus? Progress and links are retained.')){patchNode(n.id,{archived:true});if(!showArchived&&selected===n.id)selected=null;render();}}
function resetNode(n){if(!base.has(n.id))return;if(confirm('Restore the original title, placement and description? Personal progress, links and any added child items remain.'))S.setRecord({type:'node',id:n.id,deleted:true});}
function reorder(n,delta){const siblings=getChildren(n.parent,true),i=siblings.findIndex(x=>x.id===n.id),j=i+delta;if(j<0||j>=siblings.length){toast('Already at the end of this group.');return;}const ordered=[...siblings];[ordered[i],ordered[j]]=[ordered[j],ordered[i]];ordered.forEach((x,k)=>{if(x.order!==k*10)patchNode(x.id,{order:k*10},true);});S.changed('w');}
function moveDialog(n){const possible=[...nodes.values()].filter(p=>!p.invalid&&!isArchived(p.id)&&allowed[p.kind]?.includes(n.kind)&&p.id!==n.id&&!ancestry(p.id).some(x=>x.id===n.id));if(!possible.length){toast('No compatible destination.');return;}const dest=select(possible.map(p=>[p.id,path(p.id)]),n.parent),f=append(e('div',null,'formgrid'),inputField('New parent',dest),e('p','The item ID, children, completion and personal links remain unchanged.','muted'));openDialog('Move '+n.title,f,()=>{if(!possible.some(p=>p.id===dest.value)||!validParent(n,dest.value))throw Error('Invalid destination');const siblings=getChildren(dest.value,true);const ok=patchNode(n.id,{parent:dest.value,order:siblings.length?Math.max(...siblings.map(x=>x.order??0))+10:0});if(ok){rebuild();chooseNode(n.id);}return ok;},'Move');}
function duplicateTopic(n){if(!confirm('Duplicate this topic and its current objectives? Personal progress and links will not be copied.'))return;const id='custom:'+S.uuid(),siblings=getChildren(n.parent,true);patchNode(id,{kind:'topic',title:n.title+' (copy)',description:n.description||'',parent:n.parent,order:siblings.length?Math.max(...siblings.map(x=>x.order??0))+10:0,priority:n.priority||'High',sourceIds:n.sourceIds||[]},true);getChildren(n.id).filter(x=>x.kind==='objective').forEach(o=>patchNode('custom:'+S.uuid(),{kind:'objective',title:o.title,description:o.description||'',sourceIds:o.sourceIds||[],parent:id,order:o.order||0},true));S.changed('w');rebuild();chooseNode(id);}
function linkDialog(id,kind,existing=null,replacement=''){const n=getNode(id);if(!n){toast('Select a topic first.');return;}const title=input('text',existing?.title||'',240),url=input('url',existing?.url||'',3000),cat=select((kind==='note'?['Google Docs','Google Drive','OneNote','Notion','OneDrive','GitHub','Other']:['Official reference','Video course','Book / PDF','Article','GitHub','Practical lab','Practice questions','Other']).map(x=>[x,x]),existing?.category||(kind==='note'?'Google Docs':'Other')),detail=area(existing?.detail||(replacement?'Replacement for '+replacement:''),500);title.required=true;url.required=true;const f=append(e('div',null,'formgrid'),e('p',path(id),'muted'),inputField('Title',title),inputField('URL',url,'HTTPS recommended; external permissions remain unchanged.'),inputField('Type',cat),inputField('Relevant section, timestamp or short remarks',detail));openDialog(existing?'Edit link':kind==='note'?'Attach external note':'Add study resource',f,()=>{if(!title.value.trim()||!S.urlOK(url.value.trim()))throw Error('Enter a title and valid HTTP/HTTPS URL');const ok=S.setRecord({type:'link',id:existing?.id||S.uuid(),topic:id,title:title.value.trim(),url:url.value.trim(),kind,category:cat.value,detail:detail.value,learned:existing?.learned||false,favorite:existing?.favorite||false});if(!ok)throw Error('Link could not be saved');return true;});}
function pickTopicLink(kind){const options=[...nodes.values()].filter(n=>n.kind!=='track'&&!n.invalid&&!isArchived(n.id)).map(n=>[n.id,path(n.id)]);if(!options.length){toast('Add a syllabus topic first.');return;}const target=select(options),f=append(e('div',null,'formgrid'),inputField('Attach to',target));openDialog('Select syllabus item',f,()=>{const id=target.value;$('dialog').close();setTimeout(()=>linkDialog(id,kind),0);return false;},'Continue');}
function remarkDialog(id){const remark=area(getMeta(id).remark,500),f=append(e('div',null,'formgrid'),inputField('Short remark (500 characters)',remark));openDialog('Edit short remark',f,()=>S.setRecord({...metaRecord(id),remark:remark.value}));}
function exportBackup(){const a=e('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(S.exportBackup(),null,2)],{type:'application/json'}));a.download='grc-studio-backup-'+localDate()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);toast('Backup exported.');}
$('backup-file').onchange=async ev=>{try{const file=ev.target.files[0];if(!file)return;if(file.size>15*1024*1024)throw Error('Backup exceeds 15 MB');const data=S.parseBackup(JSON.parse(await file.text()));if(confirm('Merge '+Object.keys(data.p).length+' progress records and '+Object.keys(data.w).length+' workspace records? Matching fields will be replaced.')){S.merge(data);toast('Backup merged.');}}catch(err){toast(err.message||'Invalid backup');}finally{ev.target.value='';}};
$('dialog-close').onclick=$('dialog-cancel').onclick=()=>$('dialog').close();
$('edit-mode').onclick=()=>{edit=!edit;showArchived=false;try{localStorage.setItem('grc-edit-mode',edit?'1':'0');}catch{}render();};
$('add-track').onclick=()=>addDialog(null);
$('search').addEventListener('input',()=>{clearTimeout(searchTimer);searchTimer=setTimeout(render,130);});
$('clear-search').onclick=()=>{$('search').value='';render();};
function theme(dark){document.body.classList.toggle('dark',dark);$('theme').textContent=dark?'Light mode':'Dark mode';try{localStorage.setItem('grc-studio-v2:theme',dark?'dark':'light');}catch{}}
try{theme(localStorage.getItem('grc-studio-v2:theme')==='dark');edit=localStorage.getItem('grc-edit-mode')==='1';}catch{}
$('theme').onclick=()=>theme(!document.body.classList.contains('dark'));
function status(s){$('login').hidden=!!s.user;$('login').disabled=!s.authReady;$('logout').hidden=!s.user;$('account-status').textContent=s.user?s.user.email||'Signed in':'Guest';$('retry').hidden=!s.user||(!s.errors.p&&!s.errors.w);
 let message;if(!s.storageOK)message='Local storage unavailable. Export a backup before closing.';else if(s.authError&&!s.user)message='Local mode · '+s.authError;else if(!s.user)message=s.configured?'Guest mode · this device only. Sign in to sync.':'Local mode · Firebase config missing.';else if(s.errors.w||s.errors.p)message='Cloud sync issue · '+[s.errors.p?'progress: '+s.errors.p:'',s.errors.w?'workspace: '+s.errors.w:''].filter(Boolean).join('; ')+'. Local edits retained. Retry synchronization; if it persists, check your existing Firebase access.';else if(!s.online)message='Offline · '+s.pending+' pending records';else if(s.pending)message=s.pending+' records waiting to sync…';else if(s.ready.p&&s.ready.w)message='Cloud synced';else message='Connecting to cloud…';$('sync').textContent=message;}
async function login(){try{$('login').disabled=true;await S.login();}catch(err){toast('Sign-in: '+(err.code||err.message));}finally{$('login').disabled=!S.status().authReady;}}
$('login').onclick=login;$('logout').onclick=async()=>{if(S.status().pending&&!confirm('Some changes have not synced. They remain queued locally until you sign in again. Continue?'))return;try{await S.logout();}catch(err){toast(err.message);}};$('retry').onclick=()=>S.retry();
window.addEventListener('beforeinstallprompt',ev=>{ev.preventDefault();installEvent=ev;$('install').hidden=false;});$('install').onclick=async()=>{if(installEvent){await installEvent.prompt();installEvent=null;$('install').hidden=true;}};window.addEventListener('appinstalled',()=>$('install').hidden=true);
if('serviceWorker' in navigator&&['https:','http:'].includes(location.protocol)&&!new URLSearchParams(location.search).has('test'))navigator.serviceWorker.register('./sw.js').catch(console.warn);
S.init(reason=>{
 if(reason==='account'||reason==='init'){
  page='dashboard';selected=null;trackId=null;treeOpen.clear();folded.clear();$('search').value='';
  rebuild();if(restorePage())return;
 }
 if(reason==='remote'&&!selected&&location.hash?.startsWith('#study/')){
  rebuild();if(restorePage())return;
 }
 render();
},status);
