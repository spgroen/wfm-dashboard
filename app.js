import {parseLogbook,clean,esc,inline,markdown,tableHtml} from './parser.js';
import {createEditor,PLAN_PHASES,parsePlan} from './editor.js?v=6';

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
function notify(text){const t=byId('toast');t.textContent=text;t.classList.add('visible');clearTimeout(notify.timer);notify.timer=setTimeout(()=>t.classList.remove('visible'),2600)}
function notice(text){byId('notice').innerHTML=text?'<div class="state bad">'+esc(text)+'</div>':''}
function tone(input){const s=String(input??'');if(/⛔|blokkerend|geblokkeerd|no[ -]?go|kritiek|niet (?:goedgekeurd|afgerond|opgeleverd|klaar|samengevoegd)/i.test(s))return 'bad';if(/✅|afgerond|afgesloten|opgeleverd|klaar|goedgekeurd|samengevoegd/i.test(s)&&!/nog niet|wacht|voorstel/i.test(s))return 'good';if(/🔵|actief|uitvoering|eerstvolgend|aansluitend|bouwen/i.test(s))return 'current';if(/🟡|wacht|voorgesteld|voorbereiden|beperking/i.test(s))return 'info';if(/⛔|blokkerend|no.go|kritiek/i.test(s))return 'bad';return 'neutral'}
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
async function copy(text){try{await navigator.clipboard.writeText(text);notify('Opdracht gekopieerd')}catch{const t=document.createElement('textarea');t.value=text;t.style.position='fixed';t.style.opacity='0';document.body.append(t);t.select();const ok=document.execCommand('copy');t.remove();notify(ok?'Opdracht gekopieerd':'Niet gekopieerd; selecteer de tekst handmatig.')}}
function download(m){const url=URL.createObjectURL(new Blob([m.doc.raw+'\n'],{type:'text/markdown;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download=m.filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),2000)}
const phases=PLAN_PHASES
let plan=[],versionId='',token='',epoch=0,syncGeneration=0,editAllowed=false,rowsById=new Map()
const api='https://qxzfypsvtfsqnkgokapu.supabase.co',key='sb_publishable_GUUCVmJ9zEzpB7V-TmoqkA_JZ4rUVzR'
const go=(path,title,cls='button')=>'<button class="'+cls+'" data-to="'+path+'">'+title+'</button>'
function status(i,j){
 if(i===1&&j===0)return status(0,1)
 if(i!==0)return plan[i][j+3]?.split('|')[2]||'Voorstel'
 const r=state.modules.get('cao').doc.roadmap.rows.find(r=>clean(r[0]).startsWith(String(j+1)))
 return clean(r?.[1])||'Onbekend'
}
function counts(i){
 const a=plan[i].slice(3).map((_,j)=>status(i,j))
 return [a.filter(x=>tone(x)==='good').length,a.length,a.includes('Geblokkeerd')?'Geblokkeerd':a.includes('Actief')?'Actief':a.every(x=>tone(x)==='good')?'Afgerond':a.includes('Voorstel')?'Voorstel':'Gepland']
}
function bar(n,t){return '<div class="meter"><progress value="'+n+'" max="'+t+'"></progress><small>'+n+' / '+t+'</small></div>'}
function tile(i){
 const [n,t,s]=counts(i),p=plan[i]
 return go('p/'+i,'<span><strong>'+esc(p[0])+'</strong><small>'+esc(p.slice(3).find((_,j)=>tone(status(i,j))!=='good')?.split('|')[0]||'Afgerond')+'</small></span>'+bar(n,t)+pill(s,tone(s))+'<span>›</span>','project')
}
function title(t,sub,action=''){return '<div class="pageheading"><div><h1>'+esc(t)+'</h1><p>'+esc(sub)+'</p></div>'+action+'</div>'}
function roadmapViews(path,all,unique,lanes,highlights){
 const [_,view='tijdlijn',arg]=path.split('/')
 const tabs={tijdlijn:'Tijdlijn',samenhang:'Samenhang',stromen:'Werkstromen',mijlpalen:'Mijlpalen',voortgang:'Voortgang'}
 const selected=Object.hasOwn(tabs,view)?view:'tijdlijn'
 const nav='<nav class="rm-tabs" aria-label="Roadmapweergave">'+Object.entries(tabs).map(([id,label])=>go('map/'+id,label,'button '+(id===selected?'primary':''))).join('')+'</nav>'
 const ids=plan.map((p,i)=>i).sort((a,b)=>plan[a][1]-plan[b][1])
 const before=i=>plan[i][2].filter(j=>plan[j])
 const after=i=>ids.filter(j=>before(j).includes(i))
 const open=i=>before(i).filter(j=>counts(j)[0]<counts(j)[1])
 const name=i=>esc(plan[i][0])
 const next=i=>all.find(x=>x.i===i && x.kind!=='good')
 const card=i=>{
   const [n,t,s]=counts(i)
   return go('p/'+i,'<strong>'+name(i)+' ↗</strong>'+pill(s,tone(s))+'<small>'+esc(next(i)?.label||'Afgerond')+'</small>'+bar(n,t),'rm-card')
 }
 const note=t=>'<p class="rm-note">'+t+'</p>'
 const wrap=(h,body)=>nav+panel(h,body)
 if(selected==='tijdlijn'){
   const columns=phases.map((p,k)=>'<section>'+go('phase/'+k,esc(p)+' ›','rm-phase')+ids.filter(i=>plan[i][1]===k).map(card).join('')+'</section>')
   return wrap('Planning per fase',note('Lees van links naar rechts. Elke kaart toont de eerstvolgende open mijlpaal. De kolombreedte zegt niets over de duur.')+'<div class="rm-grid">'+columns.join('')+'</div>')+highlights
 }
 if(selected==='samenhang'){
   const i=ids.includes(Number(arg))?Number(arg):ids[0]
   const pick=j=>go('map/samenhang/'+j,name(j),'button small '+(j===i?'primary':''))
   const group=(title,list,empty)=>'<section><h3>'+title+'</h3>'+ (list.map(j=>go('map/samenhang/'+j,'<strong>'+name(j)+'</strong><small>'+esc(counts(j)[2])+'</small>','rm-card')).join('')||note(empty))+'</section>'
   const children=new Set([i])
   for(const j of children)after(j).forEach(k=>children.add(k))
   const indirect=ids.filter(j=>j!==i&&children.has(j)&&!after(i).includes(j))
   return wrap('Wat hangt van elkaar af?', '<div class="rm-tabs">'+ids.map(pick).join('')+'</div>'+
    '<div class="rm-flow">'+group('Vereist',before(i),'Geen voorganger')+'<section><h3>Geselecteerd</h3>'+card(i)+'</section>'+group('Direct vervolg',after(i),'Geen vervolg')+'</div>'+
    (indirect.length?'<h3>Indirect afhankelijk</h3><div class="rm-tabs">'+indirect.map(pick).join('')+'</div>':'')+note('Kies een buur om de keten verder te volgen. Een koppeling geeft geen bevestigde blokkade aan.'))
 }
 if(selected==='stromen'){
   const groups=['In uitvoering','Geen open voorganger','Open voorgangers','Afgerond']
   const lane=i=>!next(i)?3:all.some(x=>x.i===i&&x.kind==='current'&&!(i===1&&x.j===0))?0:open(i).length?2:1
   return wrap('Parallelle werkstromen',note('Projecten zonder open voorganger kunnen mogelijk tegelijk starten. Capaciteit en goedkeuring zijn hierin niet meegenomen.')+
    '<div class="rm-grid rm-four">'+groups.map((label,k)=>{
     const items=ids.filter(i=>lane(i)===k)
     return '<section><h3>'+label+' · '+items.length+'</h3>'+items.map(i=>card(i)+(open(i).length?go('map/samenhang/'+i,'Nog open · '+open(i).map(name).join(', ')+' →','rm-link'):'')).join('')+(!items.length?note('Geen projecten'):'')+'</section>'
    }).join('')+'</div>')
 }
 if(selected==='mijlpalen'){
   const filters={alle:'Alle',current:'Actief',good:'Afgerond',open:'Open'}
   const key=Object.hasOwn(filters,arg)?arg:'alle'
   const matches=k=>unique.filter(x=>k==='alle'||(k==='open'?x.kind!=='good':x.kind===k))
   return wrap('Mijlpalen', '<div class="rm-tabs">'+Object.entries(filters).map(([k,t])=>go('map/mijlpalen/'+k,t+' · '+matches(k).length,'button small '+(key===k?'primary':''))).join('')+'</div>'+note('De gedeelde rekenkern telt één keer in de filters.')+
   (key==='alle'?lanes:matches(key).map(x=>go('p/'+x.i,'<strong>'+esc(x.label)+'</strong> '+pill(x.s,x.kind)+'<small>'+name(x.i)+' · '+esc(x.detail)+'</small>','rm-card')).join('')||note('Geen mijlpalen in deze selectie.')))
 }
 return wrap('Voortgang per deelproject',note('Elk segment is één mijlpaal. Groen is afgerond, blauw is actief. De gedeelde rekenkern staat in beide rijen en telt bovenaan één keer.')+ids.map(i=>{
   const [n,t,s]=counts(i)
   return '<div class="rm-row">'+go('p/'+i,name(i)+' ›','rm-link')+'<div>'+all.filter(x=>x.i===i).map(x=>'<button data-to="p/'+i+'" class="rm-seg '+x.kind+'" title="'+esc(x.label+' · '+x.s)+'" aria-label="'+esc(x.label+' · '+x.s)+'">'+(x.kind==='good'?'✓':x.kind==='current'?'●':'–')+'</button>').join('')+'</div><strong>'+n+'/'+t+' · '+Math.round(n/t*100)+'%</strong></div>'
 }).join(''))
}
function board(path){
 const d=state.modules.get('cao').doc
 const full=path==='map'||path.startsWith('map/'),f=Number(path.split('/')[1])
 const ids=plan.map((_,i)=>i)
 if(path.startsWith('p/')&&plan[f]){
 const [name,phase,deps,...items]=plan[f], [n,t,s]=counts(f)
 const links=a=>a.map(i=>go('p/'+i,esc(plan[i][0]),'button small')).join(' ')
 return title(name,phases[phase]+' · '+s,go('map','← Centrale roadmap'))+
 '<div class="grid equal"><div>'+panel('Mijlpalen',bar(n,t)+'<div class="line">'+items.map((v,j)=>{
 const [h,c]=v.split('|'),a=status(f,j)
 return '<article class="'+tone(a)+'"><strong>'+esc(h)+'</strong> '+pill(a,tone(a))+'<p>'+esc(c)+'</p></article>'
 }).join('')+'</div>')+'</div><div class="grid">'+panel('Samenhang','<div class="chain">'+(links(deps)||'Startpunt')+'<b>↓</b><strong>'+esc(name)+'</strong><b>↓</b>'+(links(ids.filter(i=>plan[i][2].includes(f)))||'In gebruik')+'</div>')+
 (f===0?panel('Actuele fase',segmentBar(d.progress)+steps(d),go('module/cao/overview','Logboek openen')):panel('Beoogd resultaat',esc(items.at(-1).split('|')[1])))+'</div></div>'
 }
 const all=ids.flatMap(i=>plan[i].slice(3).map((v,j)=>{
   const [label,detail]=v.split('|'),s=status(i,j)
   return {i,j,label,detail,s,kind:tone(s),phase:plan[i][1]}
 }))
 const unique=all.filter(x=>x.i!==1||x.j!==0)
 const finished=unique.filter(x=>x.kind==='good')
 const active=unique.filter(x=>x.kind==='current')
 const phase=path.startsWith('phase/')&&phases[f]
 const rail='<div class="journey">'+phases.map((p,j)=>{
   const group=unique.filter(x=>x.phase===j),n=group.filter(x=>x.kind==='good').length
   const now=group.some(x=>x.kind==='current'),done=n===group.length
   return go('phase/'+j,'<span class="station">'+(done?'✓':j+1)+'</span><strong>'+esc(p)+'</strong><small>'+(now?'Nu · ':done?'Klaar · ':'')+n+' / '+group.length+' klaar</small>','stop '+(now?'now':done?'past':'')+(phase&&f===j?' chosen':''))
 }).join('')+'</div>'
 const focus=active[0],last=finished.at(-1),goal=unique.find(x=>x.i===7&&x.kind!=='good')||unique.find(x=>x.i===8&&x.kind!=='good')
 function highlight(x,label,mode){
  if(!x)return '<div class="panel"><small>'+label+'</small>Geen mijlpaal gemeld</div>'
  return go('p/'+x.i,'<span class="caps">'+label+' ↗</span><strong>'+esc(x.label)+'</strong><span>'+esc(x.detail)+'</span>'+(mode==='now'&&x.i===0?segmentBar(d.progress):'<small>'+esc(plan[x.i][0])+' · '+esc(x.s)+'</small>'),'panel brief '+mode)
 }
 const highlights='<div class="briefs">'+highlight(last,'Opgeleverd','past')+highlight(focus,'Nu in uitvoering','now')+highlight(goal,'Doel','future')+'</div>'
 const head=title(phase||(full?'Centrale roadmap':'Projectoverzicht'),'WFM · '+d.date,go(full?'':'map',full?'Overzicht':'Hele roadmap →','button primary'))
 const strip=panel('Van fundament tot livegang',rail,'<span class="caption">'+finished.length+' van '+unique.length+' mijlpalen afgerond · inclusief voorstellen</span>')
 if(!full&&!phase)return head+highlights+panel('Eerstvolgende actie',inline(d.action),go('module/cao/tasks','Opdrachten →'))+strip+panel('Actieve deelprojecten',ids.filter(i=>active.some(x=>x.i===i)).map(tile).join('')||'Geen actieve deelprojecten')
 function track(i){
  const [n,t]=counts(i)
  return '<div class="track">'+go('p/'+i,'<strong>'+esc(plan[i][0])+' ›</strong>'+bar(n,t),'trackname')+'<div class="stones">'+all.filter(x=>x.i===i).map(x=>{
    const shared=i===1&&x.j===0
    return go('p/'+i,'<span>'+esc(x.label)+'</span><small>'+esc(shared?'Gedeeld met CAO':x.s)+'</small>','stone '+x.kind)
  }).join('')+'</div></div>'
 }
 const lanes=phases.map((name,j)=>phase&&f!==j?'':'<section class="lane">'+go('phase/'+j,esc(name)+' ›','lanehead')+ids.filter(i=>plan[i][1]===j).map(track).join('')+'</section>').join('')
 if(full)return head+strip+roadmapViews(path,all,unique,lanes,highlights)
 return head+strip+panel('Mijlpalen per deelproject',lanes,'<span class="caption">Volgorde per rij · gedeelde rekenkern telt één keer</span>')
}
function render(){
 if(!plan.length)return
 const path=location.hash.slice(2),[,id,tab]=path.split('/')
 const m=path.startsWith('module/')&&state.modules.get(id)
 state.route=m?{kind:'module',id,tab:Object.hasOwn(TAB_NAMES,tab)?tab:'overview'}:{kind:'home'}
 byId('navigation').innerHTML=['Overzicht','Centrale roadmap','CAO-logboek'].map((t,i)=>go(['','map','module/cao/overview'][i],t,'nav-item '+([!path,path==='map'||path.startsWith('map/')||path.startsWith('phase/'),m][i]?'active':''))).join('')
 byId('workstreams').innerHTML=plan.map(([name],i)=>go('p/'+i,esc(name),'nav-item '+(path==='p/'+i?'active':''))).join('')
 byId('content').innerHTML=m?moduleView(m):board(path)
 if(byId('searchBox'))byId('searchBox').oninput=e=>{state.search=e.target.value;byId('filteredList').innerHTML=filterList(m,state.route.tab)}
}
document.addEventListener('click',e=>{
 const el=e.target.closest('button');if(!el)return
 const d=el.dataset,m=currentModule()
 if(d.to!==undefined||d.home!==undefined||d.tab)location.hash='/'+(d.to??(d.tab?'module/cao/'+d.tab:''))
 if(d.copy!==undefined&&m)copy(m.doc.tasks[+d.copy].prompt)
 if(d.download!==undefined&&m)download(m)
 if(d.filter){state.filter=d.filter;render()}
})
onhashchange=()=>{state.search='';state.filter='all';render();byId('main').scrollTop=0;window.scrollTo(0,0)}
byId('theme').onclick=()=>{document.documentElement.dataset.theme=state.theme=state.theme==='dark'?'light':'dark';byId('theme').textContent=state.theme==='dark'?'☀':'☾'}
const request=(path,body)=>fetch(api+path,{method:body?'POST':'GET',headers:{apikey:key,'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:body?JSON.stringify(body):undefined,cache:'no-store',redirect:'error',signal:AbortSignal.timeout(12000)})
const editor=createEditor({
 getRows:()=>rowsById,
 canEdit:()=>editAllowed&&!!token,
 currentView:()=>{
  const path=location.hash.slice(2);
  if(path.startsWith('module/cao/')){
   const tab=path.split('/')[2],map={overview:0,roadmap:1,sessions:2,tasks:3,history:4,risks:5,document:0};
   return {docId:'cao',item:map[tab]??0};
  }
  return {docId:'plan',item:path.startsWith('p/')?Number(path.split('/')[1])||0:0};
 },
 save:async(id,expected,body)=>{
  const stamp=epoch;syncGeneration++;
  let response;
  try{response=await request('/rest/v1/rpc/wfm_dashboard_save',{p_id:id,p_expected_updated_at:expected,p_body:body})}
  catch{throw Error('Geen bevestiging van de server. Je concept blijft behouden; laad eerst de nieuwste versie.')}
  if(stamp!==epoch)throw Error('De sessie is beëindigd. Log opnieuw in.');
  if(response.status===401||response.status===403){editAllowed=false;editor.update();throw Error('Geen geldige schrijfmachtiging. Je concept is niet opgeslagen.')}
  if(!response.ok)throw Error('Opslaan mislukt op de server. Je concept blijft behouden.')
  const result=await response.json();
  if(stamp!==epoch)throw Error('De sessie is beëindigd. Log opnieuw in.');
  if(!Array.isArray(result)||result.length>1)throw Error('Onverwacht antwoord bij opslaan.');
  return result[0]??null;
 },
 reload:async()=>{
  const stamp=epoch,generation=++syncGeneration;
  const response=await request('/rest/v1/wfm_dashboard?select=id,body,updated_at&order=id')
  if(!response.ok)throw Error('Nieuwste versie laden is mislukt.');
  const rows=await response.json();
  if(stamp!==epoch||generation!==syncGeneration)throw Error('Sessie gewijzigd. Probeer opnieuw.');
  acceptRows(rows);
 },
 onSaved:saved=>{
  if(!rowsById.has(saved.id))throw Error('Onverwacht opgeslagen document.');
  syncGeneration++;
  const rows=[...rowsById.values()].map(row=>row.id===saved.id?saved:row);
  acceptRows(rows);
  notify('Wijzigingen opgeslagen');
 }
})
function lock(msg=''){
 epoch++;syncGeneration++;editAllowed=false;rowsById.clear();editor.reset();plan=[];token='';versionId='';state.modules.clear();state.search='';notice('')
 document.body.classList.add('locked')
 for(const id of ['workstreams','navigation','freshness','toast'])byId(id).textContent=''
 byId('content').innerHTML='<form class="panel login"><h1>WFM-dashboard</h1><label>Zakelijk e-mailadres<input required type="email" autocomplete="username"></label><label>Wachtwoord<input required type="password" minlength="10" autocomplete="current-password"></label><button class="button primary">Inloggen</button><button class="button" value="new">Eerste keer · account aanmaken</button><div role="status">'+esc(msg)+'</div></form>'
 const form=document.querySelector('form')
 form.onsubmit=async e=>{
 e.preventDefault();const signup=e.submitter?.value==='new',out=form.lastElementChild
 const data={email:form.elements[0].value.trim(),password:form.elements[1].value}
 form.querySelectorAll('button').forEach(x=>x.disabled=true);out.textContent='Even geduld…'
 try{
 const r=await request('/auth/v1/'+(signup?'signup':'token?grant_type=password'),data)
 if(!r.ok)throw Error()
 const a=await r.json()
 if(!a.access_token)return lock('Controleer je e-mail. Bevestig je adres en kom hier terug om in te loggen.')
 token=a.access_token;form.reset();await sync()
 }catch{lock('Aanmelden mislukt. Controleer je gegevens of vraag de beheerder om toegang.')}
 }
}
byId('load').onclick=()=>{request('/auth/v1/logout?scope=local',{}).catch(()=>{});lock('Uitgelogd')}
function acceptRows(rows){
 const read=id=>rows.find(x=>x.id===id).body
 const rev=JSON.stringify(rows);
 if(rev!==versionId){
  const nextPlan=parsePlan(read('plan'));
  ingest(read('cao'),'projectlogboek.md');
  plan=nextPlan;rowsById=new Map(rows.map(row=>[row.id,row]));render();versionId=rev;document.body.classList.remove('locked');
 }
 byId('freshness').textContent='Bijgewerkt om '+new Date().toLocaleTimeString('nl-NL');
}
let busyStamp=null;
async function sync(){
 if(!token||busyStamp===epoch||editor.isSaving())return
 const stamp=epoch,generation=syncGeneration;busyStamp=stamp
 try{
  const r=await request('/rest/v1/wfm_dashboard?select=id,body,updated_at&order=id')
  if(!r.ok)throw Error()
  const rows=await r.json();if(stamp!==epoch||generation!==syncGeneration)return;
  // A missing/unavailable capability endpoint never grants edit rights.
  let allowed=false;
  try{
   const capability=await request('/rest/v1/rpc/wfm_dashboard_can_edit',{})
   allowed=capability.ok&&(await capability.json())===true;
  }catch{}
  if(stamp!==epoch||generation!==syncGeneration)return;
  editAllowed=allowed;acceptRows(rows);editor.update();
 }catch{if(stamp===epoch&&generation===syncGeneration)lock('Geen toegang of verbinding. Log opnieuw in.')}
 finally{if(busyStamp===stamp)busyStamp=null;}
}
setInterval(()=>{if(!document.hidden)sync()},60000)
document.addEventListener('visibilitychange',()=>{if(!document.hidden)sync()})
window.addEventListener('pagehide',()=>lock())
try{sessionStorage.removeItem(STORAGE)}catch{}
lock()
