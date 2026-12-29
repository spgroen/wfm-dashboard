import {parseLogbook,clean,esc,inline,markdown,tableHtml} from './parser.js';

// A workstream is only its locally imported Markdown. No project data is bundled,
// requested from a server, transmitted, or stored in the repository.
const byId=id=>document.getElementById(id);
const state={modules:new Map(),route:{kind:'home'},theme:'dark',filter:'all',search:''};
const STORAGE='projectcockpit.session.v1';
const TAB_NAMES={overview:'Overzicht',roadmap:'Roadmap',sessions:'Sessies',tasks:'Opdrachten',risks:'Aandachtspunten',history:'Historie',document:'Logboek'};
const nl=n=>new Intl.NumberFormat('nl-NL').format(n);
function normalize(s){return clean(s).toLowerCase()}
function moduleId(title){
  if(/\bcao\b/i.test(title))return 'cao';
  return normalize(title).replace(/projectlogboek|logboek/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,75)||'werkstroom';
}
function moduleName(title){return /\bcao\b/i.test(title)?'CAO-regelregister':clean(title).replace(/\s*[—–-]\s*(?:Project)?logboek\s*$/i,'').trim()||'Werkstroom'}
function ingest(raw,name){
  const doc=parseLogbook(raw);
  const id=moduleId(doc.title);
  const data={id,name:moduleName(doc.title),filename:name||'projectlogboek.md',doc};
  state.modules.set(id,data);
  return data;
}
function persist(){try{sessionStorage.setItem(STORAGE,JSON.stringify({theme:state.theme,modules:[...state.modules.values()].map(m=>({raw:m.doc.raw,filename:m.filename}))}))}catch{}}
function restore(){try{const x=JSON.parse(sessionStorage.getItem(STORAGE)||'null');if(x?.theme==='light'||x?.theme==='dark')state.theme=x.theme;for(const m of x?.modules||[]){try{ingest(m.raw,m.filename)}catch{}}}catch{}}
function parseRoute(){const p=location.hash.slice(1).replace(/^\/+/,'').split('/');return p[0]==='module'&&state.modules.has(p[1])?{kind:'module',id:p[1],tab:p[2] in TAB_NAMES?p[2]:'overview'}:{kind:'home'}}
function route(kind,id='',tab='overview'){state.route=kind==='module'&&state.modules.has(id)?{kind,id,tab:tab in TAB_NAMES?tab:'overview'}:{kind:'home'};state.search='';state.filter='all';const hash=state.route.kind==='module'?'#/module/'+encodeURIComponent(id)+'/'+state.route.tab:'#/';try{history.replaceState(null,'',hash)}catch{}render();byId('main').scrollTo({top:0});if(innerWidth<=1100)window.scrollTo({top:0})}
function notify(text){const t=byId('toast');t.textContent=text;t.classList.add('visible');clearTimeout(notify.timer);notify.timer=setTimeout(()=>t.classList.remove('visible'),2600)}
function notice(text){byId('notice').innerHTML=text?'<div class="state bad">'+esc(text)+'</div>':''}
function tone(input){const s=String(input??'');if(/✅|afgerond|afgesloten|opgeleverd|klaar|goedgekeurd|samengevoegd/i.test(s)&&!/nog niet|wacht|voorstel/i.test(s))return 'good';if(/🔵|actief|uitvoering|eerstvolgend|aansluitend|bouwen/i.test(s))return 'current';if(/🟡|wacht|voorgesteld|voorbereiden|beperking/i.test(s))return 'info';if(/⛔|blokkerend|no.go|kritiek/i.test(s))return 'bad';return 'neutral'}
function pill(label,t='neutral'){return '<span class="pill '+(t==='current'?'info':t)+'">'+esc(clean(label)||'Niet vermeld')+'</span>'}
function marker(t){return '<span class="row-marker '+t+'">'+(t==='good'?'✓':t==='current'?'●':t==='info'?'·':'○')+'</span>'}
function b(label,attrs='',cls=''){return '<button type="button" class="button '+cls+'" '+attrs+'>'+esc(label)+'</button>'}
function heading(s,action=''){return '<div class="panel-head"><h2>'+esc(s)+'</h2>'+action+'</div>'}
function section(s){return '<h2 class="heading">'+esc(s)+'</h2>'}
function panel(s,body,act='',cls=''){return '<section class="panel '+cls+'">'+heading(s,act)+body+'</section>'}
function kpi(label,value,caption){return '<div class="panel kpi"><span class="caps">'+esc(label)+'</span><div class="value">'+esc(value||'—')+'</div><span class="caption">'+esc(caption)+'</span></div>'}
function currentModule(){return state.modules.get(state.route.id)}
function version(s){return clean(s).match(/versie\s+[\d.]+/i)?.[0]??clean(s).split(',')[0]??'—'}
function safeField(d,key){return clean(d.field(key))||'—'}
function activeSessions(d){return d.sessions.rows.filter(r=>!/^afgerond$/i.test(clean(r[3])))}
function backlog(d){return d.risks.rows.filter(r=>/verbeterpunt|backlog/i.test(r.join(' ')))}
function readyAction(d){return d.risks.rows.filter(r=>!/verbeterpunt|backlog/i.test(r.join(' ')))}
function segmentBar(p){if(!p||p.total<1||p.total>100)return '<div class="caption">Geen stappentelling beschikbaar</div>';const done=Math.max(0,Math.min(p.total,p.done));return '<div class="segments" role="progressbar" aria-label="Technisch opgeleverde stappen" aria-valuenow="'+done+'" aria-valuemax="'+p.total+'">'+Array.from({length:p.total},(_,i)=>'<span class="segment '+(i<done?'done':i===done?'current':'')+'"></span>').join('')+'</div><div class="bar-label"><span>'+nl(done)+' van '+nl(p.total)+' stappen opgeleverd</span><strong>'+nl(Math.round(100*done/p.total))+'%</strong></div>'}
function row(name,details='',status='',t='neutral',last=''){return '<div class="row">'+marker(t)+'<div class="row-main"><strong>'+inline(name)+'</strong>'+(details?'<p>'+inline(details)+'</p>':'')+'</div>'+(status?pill(status,t):'')+last+'</div>'}
function moduleButton(m,label){return b(label,'data-module="'+esc(m.id)+'"','small')}
function moduleCard(m){const d=m.doc;return '<button class="module-card" data-module="'+esc(m.id)+'"><div class="module-title"><strong>'+esc(m.name)+'</strong>'+pill('Ingelezen','good')+'</div><div class="module-phase">'+esc(safeField(d,'huidige fase'))+'</div>'+segmentBar(d.progress)+'<div class="module-foot"><span>'+esc(version(d.field('laatst opgeleverd')))+' · '+esc(version(d.field('onafhankelijk goedgekeurd')))+' akkoord</span><span>Open werkstroom</span></div></button>'}
function shortFocus(d){const first=d.stepTable.rows.find(r=>tone(r[1])==='current');return first?(/^\d+$/.test(clean(first[0]))?'Stap '+clean(first[0]):clean(first[0])):safeField(d,'volgende uitvoering')}
function workflow(d){
  const next=d.stepTable.rows.filter(r=>tone(r[1])==='current');
  const first=next[0],second=next[1],check=d.stepTable.rows.find(r=>/controle/i.test(r[0]));
  const stepTitle=r=>/^\d+$/.test(clean(r[0]))?'Stap '+clean(r[0]):clean(r[0]);
  const cards=[{title:first?stepTitle(first):'Uitvoering',desc:first?clean(first[1]):'Volgende uitvoering',status:'current'}];
  if(second)cards.push({title:stepTitle(second),desc:clean(second[1]),status:'wait'});
  cards.push({title:check?clean(check[0]):'Onafhankelijke controle',desc:check?clean(check[1]):'Na oplevering',status:'wait'},{title:'GO / NO-GO',desc:'Volgend beslismoment',status:'neutral'});
  return '<div class="flow">'+cards.map((c,i)=>(i?'<span class="flow-arrow" aria-hidden="true">→</span>':'')+'<div class="flow-step '+c.status+'"><h3>'+esc(c.title)+'</h3><p>'+esc(c.desc)+'</p></div>').join('')+'</div>';
}
function taskPreview(d){return d.tasks.length?d.tasks.slice(0,3).map((t,i)=>row(t.title.replace(/^[^·]+·\s*/,''),'',/voorgesteld/i.test(t.before)?'Voorgesteld':'Opdracht','info')).join(''):'<p class="caption">Geen actuele opdrachten geregistreerd.</p>'}
function historyPreview(d,n=3){return [...d.history.rows].reverse().slice(0,n).map(r=>row(r[0],r[1],'','neutral')).join('')||'<p class="caption">Geen mijlpalen geregistreerd.</p>'}
function focusActions(d){return readyAction(d).slice(0,3).map(r=>'<div class="row"><span class="row-main"><strong>'+inline(r[0])+'</strong><p>'+inline(r[1]??'')+' · '+inline(r[2]??'')+'</p></span></div>').join('')||'<p class="caption">Geen acties geregistreerd.</p>'}
function emptyHome(){return '<div class="pageheading"><h1>Projectoverzicht</h1></div><section class="state empty-state"><h2>Projectlogboek inlezen</h2><p>Open een Markdown-logboek om voortgang, werksessies, acties en mijlpalen weer te geven.</p>'+b('MD-bestand kiezen','data-import','primary')+'<span class="caption">Geen projectgegevens vooraf geladen. Bestanden worden alleen in dit tabblad verwerkt.</span></section>'}
function home(){
 const mods=[...state.modules.values()];if(!mods.length)return emptyHome();
 const focus=mods.find(m=>tone(m.doc.field('huidige fase'))==='current')||mods[0],d=focus.doc;
 const active=mods.reduce((n,m)=>n+activeSessions(m.doc).length,0);
 const points=mods.reduce((n,m)=>n+backlog(m.doc).length,0);
 const single=mods.length===1;
 return '<div class="pageheading"><div><h1>Projectoverzicht</h1><p>'+esc(single?focus.name:'Ingelezen werkstromen')+' · '+esc(d.date)+'</p></div>'+b('Gegevens wissen','data-clear','small')+'</div>'+
 '<div class="grid kpis">'+kpi('Werkstromen',nl(mods.length),'Ingelezen')+kpi(single?'Stappen actuele fase':'Actieve sessies',single?(d.progress?nl(d.progress.done)+' / '+nl(d.progress.total):'—'):nl(active),single?'Technisch opgeleverd':'Uitvoering / controle')+kpi(single?'Laatst opgeleverd':'Verbeterpunten',single?version(d.field('laatst opgeleverd')):nl(points),single?'Technische versie':'Geregistreerd')+kpi(single?'Onafhankelijk akkoord':'Actuele opdrachten',single?version(d.field('onafhankelijk goedgekeurd')):nl(mods.reduce((n,m)=>n+m.doc.tasks.length,0)),single?'Gecontroleerde versie':'Ingelezen logboeken')+'</div>'+
 panel('Huidige focus — '+focus.name,workflow(d)+'<div class="row" style="margin-top:12px"><div class="row-main"><strong>'+esc(shortFocus(d))+'</strong><p>'+inline(d.action)+'</p></div>'+b('Opdrachten','data-module="'+esc(focus.id)+'" data-tab="tasks"','primary')+'</div>','<span class="caption">'+esc(safeField(d,'huidige fase'))+'</span>')+
 '<section>'+section('Werkstromen')+'<div class="grid equal">'+mods.map(moduleCard).join('')+'</div></section>'+
 '<div class="grid equal">'+panel('Aandachtspunten',focusActions(d),b('Alle punten','data-module="'+esc(focus.id)+'" data-tab="risks"','small'))+panel('Laatste mijlpalen',historyPreview(d),b('Historie','data-module="'+esc(focus.id)+'" data-tab="history"','small'))+'</div>'+
 (d.field('nog niet toegestaan')?'<div class="state"><strong>Toepassingsgrens</strong><p>'+inline(d.field('nog niet toegestaan'))+'</p></div>':'');
}
function steps(d){return '<div class="rows">'+(d.stepTable.rows.map(r=>row(/^\d+$/.test(clean(r[0]))?'Stap '+clean(r[0]):r[0],r[2],r[1],tone(r[1]))).join('')||'<p class="caption">Geen deelstappen geregistreerd.</p>')+'</div>'}
function sessionsPreview(d){let rs=activeSessions(d);return rs.map(r=>row('Sessie '+clean(r[0])+' · '+clean(r[2]),r[3],'', 'info')).join('')||'<p class="caption">Geen actieve sessies.</p>'}
function overview(m){const d=m.doc;return '<section class="panel"><div class="panel-head"><h2>'+esc(safeField(d,'huidige fase'))+'</h2>'+pill('Huidige fase','info')+'</div>'+segmentBar(d.progress)+'<div class="caption" style="margin-top:8px">'+inline(d.field('laatst opgeleverd'))+'</div></section>'+
 '<div class="grid kpis">'+kpi('Opgeleverd',version(d.field('laatst opgeleverd')),'Technische versie')+kpi('Gecontroleerd',version(d.field('onafhankelijk goedgekeurd')),'Onafhankelijk akkoord')+kpi('Actieve sessies',nl(activeSessions(d).length),'Geregistreerd')+kpi('Verbeterpunten',nl(backlog(d).length),'Op verbeterlijst')+'</div>'+
 panel('Volgende ontwikkelronde',workflow(d)+'<div class="row" style="margin-top:12px"><div class="row-main"><strong>Eerstvolgende actie</strong><p>'+inline(d.action)+'</p></div>'+b('Opdrachten','data-tab="tasks"','primary')+'</div>')+
 '<div class="grid equal">'+panel('Stappen',steps(d),b('Roadmap','data-tab="roadmap"','small'))+'<div class="grid">'+panel('Sessies',sessionsPreview(d),b('Alle sessies','data-tab="sessions"','small'))+panel('Open acties',focusActions(d),b('Alle punten','data-tab="risks"','small'))+'</div></div>'+
 (d.field('github')?panel('GitHub','<div>'+inline(d.field('github'))+'</div>'):'')+
 (d.field('nog niet toegestaan')?'<div class="state"><strong>Toepassingsgrens</strong><p>'+inline(d.field('nog niet toegestaan'))+'</p></div>':'');
}
function roadmap(m){const d=m.doc;return panel('Fasen','<div class="rows">'+d.roadmap.rows.map(r=>row(r[0],r[2],r[1],tone(r[1]))).join('')+'</div>')+panel('Stappen huidige fase',steps(d))}
function sessions(m){const d=m.doc;return '<div class="grid equal">'+d.sessions.rows.map(r=>panel('Sessie '+clean(r[0]),'<div class="row"><div class="row-main"><strong>'+esc(clean(r[1]))+'</strong><p>'+inline(r[2])+'</p><p>'+inline(r[3])+'</p></div>'+pill(/^afgerond$/i.test(clean(r[3]))?'Afgerond':'Actief',/^afgerond$/i.test(clean(r[3]))?'good':'info')+'</div>',!/^afgerond$/i.test(clean(r[3]))?b('Opdrachten','data-tab="tasks"','small'):'')).join('')+'</div>'}
function tasks(m){const d=m.doc;return '<div class="grid equal">'+d.tasks.map((t,i)=>'<article class="panel task-card"><div class="panel-head"><h2>'+esc(t.title)+'</h2></div>'+(/voorgesteld/i.test(t.before)?pill('Voorgesteld','info'):pill('Geregistreerd'))+'<pre>'+esc(t.prompt)+'</pre>'+b('Kopieer opdracht','data-copy="'+i+'"','primary')+(t.before||t.after?'<details><summary>Status en context</summary><div class="markdown">'+markdown(t.before+'\n\n'+t.after)+'</div></details>':'')+'</article>').join('')+'</div>'+(d.decision?panel(d.decision.title,'<div class="markdown">'+markdown(d.decision.body)+'</div>'):'')}
function filterRows(m,type){let q=state.search.toLowerCase();const source=type==='history'?[...m.doc.history.rows].reverse():m.doc.risks.rows;return source.filter(r=>normalize(r.join(' ')).includes(q)&&(type==='history'||state.filter==='all'||(state.filter==='backlog'?/verbeterpunt|backlog/i.test(r.join(' ')):!/verbeterpunt|backlog/i.test(r.join(' ')))) )}
function listSearch(m,type){const historyView=type==='history';return '<div class="filters"><input class="search" id="searchBox" aria-label="Zoeken" placeholder="'+(historyView?'Zoek mijlpaal…':'Zoek aandachtspunt…')+'" value="'+esc(state.search)+'">'+(!historyView?['all','actions','backlog'].map((f,i)=>'<button class="filter '+(f===state.filter?'active':'')+'" data-filter="'+f+'">'+['Alles','Acties','Verbeterlijst'][i]+'</button>').join(''):'')+'</div><div id="filteredList">'+filterList(m,type)+'</div>'}
function filterList(m,type){const rows=filterRows(m,type);if(type==='history')return '<div class="panel rows">'+(rows.map(r=>row(r[0],r[1]+' · '+(r[2]||''),'','neutral')).join('')||'<div class="empty">Geen resultaten.</div>')+'</div>';return tableHtml(m.doc.risks,rows)}
function documentPage(m){return '<section class="panel"><div class="panel-head"><h2>'+esc(m.doc.title)+'</h2>'+b('Download MD','data-download','small')+'</div><div class="caption">Laatste wijziging: '+esc(m.doc.date)+'</div>'+m.doc.sections.map(s=>'<details class="doc-section"><summary>'+esc(s.title)+'</summary><div class="markdown">'+markdown(s.body)+'</div></details>').join('')+'</section>'}
function moduleView(m){const t=state.route.tab;return '<div class="pageheading"><div><h1>'+esc(m.name)+'</h1><p>'+esc(m.doc.date)+'</p></div>'+b('Projectoverzicht','data-home','small')+'</div><div class="tabs" role="navigation" aria-label="Werkstroomnavigatie">'+Object.entries(TAB_NAMES).map(([id,name])=>'<button class="tab '+(t===id?'active':'')+'" data-tab="'+esc(id)+'" '+(t===id?'aria-current="page"':'')+'>'+esc(name)+'</button>').join('')+'</div>'+({overview,roadmap,sessions,tasks,risks:x=>listSearch(x,'risks'),history:x=>listSearch(x,'history'),document:documentPage}[t]||overview)(m)}
function render(){
  document.documentElement.dataset.theme=state.theme;
  byId('theme').textContent=state.theme==='dark'?'☀':'☾';byId('theme').setAttribute('aria-label',state.theme==='dark'?'Licht thema':'Donker thema');
  const m=currentModule();
  byId('appTitle').textContent=state.modules.size===1&&/\bWFM\b/i.test([...state.modules.values()][0].doc.title)?'WFM-projectdashboard':'Projectdashboard';
  byId('freshness').textContent=m?'Logboek · '+m.doc.date:state.modules.size===1?'Logboek · '+[...state.modules.values()][0].doc.date:state.modules.size?nl(state.modules.size)+' logboeken ingelezen':'Geen logboek geladen';
  byId('navigation').innerHTML='<button data-home class="nav-item '+(state.route.kind==='home'?'active':'')+'"><span class="nav-icon">▦</span><span class="label">Overzicht</span></button>';
  byId('workstreams').innerHTML=state.modules.size?[...state.modules.values()].map(x=>'<button data-module="'+esc(x.id)+'" class="nav-item '+(m?.id===x.id?'active':'')+'"><span class="nav-icon">▤</span><span class="label">'+esc(x.name)+'</span></button>').join(''):'<div class="caption" style="padding:6px 9px">Geen werkstromen</div>';
  byId('clear').disabled=!state.modules.size;
  byId('content').innerHTML=m?moduleView(m):home();
  if(byId('searchBox'))byId('searchBox').addEventListener('input',e=>{state.search=e.target.value;byId('filteredList').innerHTML=filterList(m,state.route.tab)});
}
async function loadFiles(files){let loaded=0;let problems=[];for(const f of files){try{if(f.size>1500000)throw Error('Bestand is te groot');const raw=await f.text();ingest(raw,f.name);loaded++}catch(e){problems.push(f.name+': '+e.message)}}persist();notice(problems.join(' · '));if(loaded){route('home');notify(nl(loaded)+' logboek'+(loaded===1?'':'en')+' ingelezen')}byId('file').value=''}
async function copy(text){try{await navigator.clipboard.writeText(text);notify('Opdracht gekopieerd')}catch{const t=document.createElement('textarea');t.value=text;t.style.position='fixed';t.style.opacity='0';document.body.append(t);t.select();const ok=document.execCommand('copy');t.remove();notify(ok?'Opdracht gekopieerd':'Niet gekopieerd; selecteer de tekst handmatig.')}}
function download(m){const url=URL.createObjectURL(new Blob([m.doc.raw+'\n'],{type:'text/markdown;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download=m.filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),2000)}
function clearLocal(){if(!state.modules.size)return;if(!confirm('Alleen de ingelezen gegevens in dit tabblad wissen? De originele bestanden blijven ongewijzigd.'))return;state.modules.clear();persist();notice('');route('home');notify('Ingelezen gegevens gewist')}
document.addEventListener('click',e=>{const el=e.target.closest('button');if(!el)return;const d=el.dataset;if(el.hasAttribute('data-home'))route('home');else if(d.module)route('module',d.module,d.tab||'overview');else if(d.tab&&currentModule())route('module',currentModule().id,d.tab);else if(el.hasAttribute('data-import'))byId('file').click();else if(el.hasAttribute('data-clear'))clearLocal();else if(el.hasAttribute('data-copy')){const t=currentModule()?.doc.tasks[Number(d.copy)];if(t)copy(t.prompt)}else if(el.hasAttribute('data-download')&&currentModule())download(currentModule());else if(d.filter){state.filter=d.filter;document.querySelectorAll('[data-filter]').forEach(x=>x.classList.toggle('active',x===el));byId('filteredList').innerHTML=filterList(currentModule(),state.route.tab)}});
byId('load').onclick=byId('addModule').onclick=()=>byId('file').click();byId('file').onchange=e=>loadFiles([...e.target.files]);
byId('clear').onclick=clearLocal;byId('theme').onclick=()=>{state.theme=state.theme==='dark'?'light':'dark';persist();render()};
window.addEventListener('hashchange',()=>{state.route=parseRoute();render()});
restore();state.route=parseRoute();render();
