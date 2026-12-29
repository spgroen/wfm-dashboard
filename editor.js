import {parseLogbook,markdown,esc} from './parser.js';

export const PLAN_PHASES=['Fundament','Werkvloer','Loonexport','Pilot','Livegang'];
export const PLAN_STATUSES=['Voorstel','Gepland','Actief','Afgerond','Geblokkeerd'];
export const derivedStatus=(i,j)=>i===0||(i===1&&j===0);
const requiredFields=['huidige fase','laatst opgeleverd','onafhankelijk goedgekeurd','volgende uitvoering','volgende controle','nog niet toegestaan'];
const maxSize=1500000;
const bad=v=>typeof v!=='string'||!v.trim()||/[|\r\n]/.test(v);
export function logbookSections(raw){
  const sections=[];let offset=0,fenced=false;
  for(const line of raw.match(/[^\n]*\n|[^\n]+$/g)||[]){
    if(/^\s*`{3}/.test(line))fenced=!fenced;
    const match=!fenced&&line.match(/^##\s+([^\r\n]+)/);
    if(match){if(sections.length)sections.at(-1).end=offset;sections.push({title:match[1].trim(),start:offset+line.length,end:raw.length})}
    offset+=line.length;
  }
  return sections;
}
export function replaceLogbookSection(raw,index,value){
  const sections=logbookSections(raw),part=sections[index];
  if(!part)throw Error('Kies een bestaand onderdeel.');
  if(!value.trim())throw Error('Een onderdeel mag niet volledig leeg zijn.');
  let fenced=false;
  for(const line of value.split('\n')){
    if(/^\s*`{3}/.test(line))fenced=!fenced;
    else if(!fenced&&/^##\s+/.test(line))throw Error('Maak geen nieuwe hoofdstukken in dit veld.');
  }
  if(fenced)throw Error('Sluit het codeblok af met drie backticks.');
  if(part.end<raw.length&&!value.endsWith('\n'))value+='\n\n';
  const next=raw.slice(0,part.start)+value+raw.slice(part.end);
  validateLogbook(raw,next);
  return next;
}
export function validateLogbook(original,candidate){
  const before=parseLogbook(original),after=parseLogbook(candidate);
  if(before.title!==after.title||logbookSections(original).map(x=>x.title).join('\n')!==logbookSections(candidate).map(x=>x.title).join('\n'))throw Error('De hoofdstukindeling moet hetzelfde blijven.');
  for(const field of requiredFields)if(before.field(field)&&!after.field(field))throw Error('Verplicht overzichtsveld ontbreekt: '+field+'.');
  if(before.progress&&(!after.progress||after.progress.total<1||after.progress.done>after.progress.total||after.progress.total>100))throw Error('De stappentelling is ongeldig.');
  for(const key of ['stepTable','roadmap','sessions','history','risks']){
    const old=before[key],now=after[key];
    if(old.head.length&&(old.head.join('\n')!==now.head.join('\n')||!now.rows.length&&old.rows.length))throw Error('De tabelindeling is gewijzigd: '+key+'.');
    const invalid=t=>t.rows.filter(r=>r.length!==t.head.length).length;
    if(invalid(now)>invalid(old))throw Error('Een tabelrij heeft een onjuist aantal kolommen: '+key+'.');
  }
  if(before.action!=='Nog geen eerstvolgende actie geregistreerd.'&&after.action==='Nog geen eerstvolgende actie geregistreerd.')throw Error('Vul de eerstvolgende actie in.');
  if(candidate.length>maxSize)throw Error('Het logboek is te groot.');
  return after;
}
export function parsePlan(raw){
  const plan=JSON.parse(raw);
  if(!Array.isArray(plan)||plan.length!==9)throw Error('Onverwachte roadmapindeling.');
  for(const [i,p] of plan.entries()){
    if(!Array.isArray(p)||p.length<4||bad(p[0])||!Number.isInteger(p[1])||!PLAN_PHASES[p[1]]||!Array.isArray(p[2])||p[2].some(j=>!Number.isInteger(j)||!plan[j]||j===i))throw Error('Ongeldig deelproject.');
    for(const [j,item] of p.slice(3).entries()){
      if(typeof item!=='string')throw Error('Ongeldige mijlpaal.');
      const [name,detail,status,...extra]=item.split('|');
      if(bad(name)||bad(detail)||extra.length||status!==undefined&&(!PLAN_STATUSES.includes(status)||derivedStatus(i,j)))throw Error('Ongeldige mijlpaalindeling.');
    }
  }
  return plan;
}
export function replacePlanProject(raw,index,values){
  const plan=parsePlan(raw),old=plan[index];
  if(!old||values.milestones.length!==old.length-3||bad(values.name)||!Number.isInteger(values.phase)||!PLAN_PHASES[values.phase])throw Error('Vul een geldige naam en fase in.');
  const milestones=values.milestones.map((m,j)=>{
    if(bad(m.name)||bad(m.detail))throw Error('Vul alle mijlpalen in; gebruik geen verticale streep of regeleinde.');
    const [oldName,oldDetail,oldStatus]=old[j+3].split('|');
    const status=derivedStatus(index,j)?undefined:m.status;
    if(status!==undefined&&!PLAN_STATUSES.includes(status))throw Error('Kies een geldige status.');
    // Preserve legacy two-part entries unless a status really changed.
    if(m.name===oldName&&m.detail===oldDetail&&(status===oldStatus||oldStatus===undefined&&status==='Voorstel'))return old[j+3];
    return m.name+'|'+m.detail+(!derivedStatus(index,j)&&status!==undefined?'|'+status:'');
  });
  const updated=[values.name,values.phase,old[2],...milestones];
  if(JSON.stringify(old)===JSON.stringify(updated))return raw;
  plan[index]=updated;
  const next=JSON.stringify(plan,null,2);
  parsePlan(next);
  return next;
}
export function createEditor({getRows,canEdit,save,reload,onSaved,currentView}){
  const $=id=>document.getElementById(id);
  const dialog=$('dashboardEditor'),trigger=$('editDashboard'),docSelect=$('editDocument'),itemSelect=$('editItem'),fields=$('editFields'),message=$('editStatus'),saveButton=$('editSave'),preview=$('editPreview');
  let base=null,docId='cao',item=0,dirty=false,saving=false,conflict=false,cycle=0;
  let sections=[],plan=[];
  const setMessage=(text,kind='')=>{message.textContent=text;message.dataset.kind=kind};
  function enable(){
    trigger.hidden=!canEdit();
    saveButton.disabled=!canEdit()||saving||!dirty||conflict;
    $('editCancel').disabled=saving;
    docSelect.disabled=saving;itemSelect.disabled=saving;
    for(const el of fields.querySelectorAll('input,textarea,select'))el.disabled=saving;
    $('editReload').hidden=!conflict||saving;
    $('editCopy').disabled=saving||!dirty;
  }
  const opts=(arr)=>arr.map((x,i)=>'<option value="'+i+'">'+esc(x)+'</option>').join('');
  function chooseItem(index=0){
    item=index;
    $('editPreviewWrap').hidden=docId!=='cao';
    dialog.classList.toggle('editing-plan',docId==='plan');
    if(docId==='cao'){
      const part=sections[item];
      fields.innerHTML='<label for="editMarkdown">Inhoud</label><p class="caption">Bewerk alleen dit onderdeel. Behoud de tabelkoppen, kolommen en Markdown-indeling.</p><textarea id="editMarkdown" class="edit-source" spellcheck="false" aria-describedby="editHelp"></textarea>';
      $('editMarkdown').value=base.body.slice(part.start,part.end);
      preview.innerHTML=markdown($('editMarkdown').value);
    }else{
      const p=plan[item];
      fields.innerHTML='<div class="edit-project"><label>Deelproject<input id="editName" maxlength="160" value="'+esc(p[0])+'"></label><label>Fase<select id="editPhase">'+opts(PLAN_PHASES)+'</select></label></div><p class="caption">Afhankelijkheden blijven gelijk: '+esc(p[2].map(j=>plan[j][0]).join(', ')||'Geen')+'.</p><div class="edit-milestones">'+p.slice(3).map((v,j)=>{
        const [name,detail,status]=v.split('|'),derived=derivedStatus(item,j);
        return '<fieldset class="edit-milestone"><legend>Mijlpaal '+(j+1)+'</legend><label>Naam<input id="editMilestoneName'+j+'" maxlength="200" value="'+esc(name)+'"></label><label>Beoogd resultaat<input id="editMilestoneDetail'+j+'" maxlength="500" value="'+esc(detail)+'"></label>'+(derived?'<p class="caption">Status komt uit het CAO-logboek.</p>':'<label>Status<select id="editMilestoneStatus'+j+'">'+PLAN_STATUSES.map(s=>'<option value="'+esc(s)+'" '+(s===(status||'Voorstel')?'selected':'')+'>'+esc(s)+'</option>').join('')+'</select></label>')+'</fieldset>';
      }).join('')+'</div>';
      $('editPhase').value=String(p[1]);
    }
    dirty=false;conflict=false;setMessage('');enable();
  }
  function loadDocument(id,desiredItem=0){
    const row=getRows().get(id);
    if(!row||!row.updated_at||typeof row.body!=='string')throw Error('Dit document is niet geladen.');
    docId=id;base={...row};
    docSelect.value=id;
    if(id==='cao'){sections=logbookSections(row.body);if(!sections.length)throw Error('Geen logboekonderdelen gevonden.');itemSelect.innerHTML=opts(sections.map(x=>x.title));$('editItemLabel').textContent='Onderdeel'}
    else{plan=parsePlan(row.body);itemSelect.innerHTML=opts(plan.map(p=>p[0]));$('editItemLabel').textContent='Deelproject'}
    desiredItem=Math.min(Math.max(0,desiredItem),itemSelect.options.length-1);
    itemSelect.value=String(desiredItem);chooseItem(desiredItem);
  }
  function build(){
    if(docId==='cao')return replaceLogbookSection(base.body,item,$('editMarkdown').value);
    return replacePlanProject(base.body,item,{name:$('editName').value,phase:Number($('editPhase').value),milestones:plan[item].slice(3).map((_,j)=>({name:$('editMilestoneName'+j).value,detail:$('editMilestoneDetail'+j).value,status:derivedStatus(item,j)?undefined:$('editMilestoneStatus'+j).value}))});
  }
  function refreshDirty(){
    dirty=true;
    try{dirty=build()!==base.body;}catch{}
    if(docId==='cao')preview.innerHTML=$('editMarkdown').value.length<=maxSize?markdown($('editMarkdown').value):'<p>Voorbeeld te groot.</p>';
    if(!conflict)setMessage(dirty?'Niet opgeslagen wijzigingen.':'');
    enable();
  }
  function discard(){return !dirty||window.confirm('Niet-opgeslagen wijzigingen weggooien?')}
  function clear(){
    cycle++;base=null;dirty=false;saving=false;conflict=false;sections=[];plan=[];fields.replaceChildren();preview.replaceChildren();setMessage('');enable();
  }
  function close(force=false){
    if(!force&&(saving||!discard()))return;
    if(dialog.open)dialog.close();clear();
  }
  trigger.onclick=()=>{
    if(!canEdit())return;
    try{
      const route=currentView();
      loadDocument(route.docId,route.item);
      dialog.showModal();
      docSelect.focus();
    }catch(error){setMessage(error.message,'bad');if(!dialog.open)dialog.showModal();}
  };
  docSelect.onchange=()=>{
    if(!discard()){docSelect.value=docId;return;}
    try{loadDocument(docSelect.value,0);}catch(error){setMessage(error.message,'bad');saveButton.disabled=true;}
  };
  itemSelect.onchange=()=>{
    if(!discard()){itemSelect.value=String(item);return;}
    chooseItem(Number(itemSelect.value));
  };
  fields.addEventListener('input',refreshDirty);
  fields.addEventListener('change',refreshDirty);
  dialog.addEventListener('cancel',e=>{e.preventDefault();close();});
  $('editCancel').onclick=()=>close();
  $('editReload').onclick=async()=>{
    if(saving||!discard())return;
    const myCycle=cycle;
    saving=true;enable();
    try{
      await reload();
      if(myCycle!==cycle)return;
      loadDocument(docId,item);setMessage('Nieuwste versie geladen.');
    }catch(error){if(myCycle===cycle)setMessage(error.message,'bad');}
    finally{if(myCycle===cycle){saving=false;enable();}}
  };
  $('editCopy').onclick=async()=>{
    try{const content=docId==='cao'?$('editMarkdown').value:build();await navigator.clipboard.writeText(content);setMessage('Concept gekopieerd.');}
    catch{setMessage('Kopiëren is niet gelukt; selecteer de tekst handmatig.','bad');}
  };
  saveButton.onclick=async()=>{
    if(saving||conflict||!canEdit()||!base)return;
    const myCycle=cycle;
    try{
      const body=build();if(body===base.body){dirty=false;enable();return;}
      saving=true;setMessage('Opslaan…');enable();
      const saved=await save(docId,base.updated_at,body);
      if(myCycle!==cycle)return;
      if(!saved){conflict=true;setMessage('Niet opgeslagen: het document is intussen gewijzigd of de machtiging is ingetrokken. Kopieer je concept en laad de nieuwste versie.','bad');return;}
      if(saved.id!==docId||saved.body!==body||!saved.updated_at||saved.updated_at===base.updated_at)throw Error('De opgeslagen versie kon niet worden bevestigd. Laad de nieuwste versie voordat je opnieuw opslaat.');
      dirty=false;onSaved(saved);close(true);
    }catch(error){if(myCycle===cycle)setMessage(error.message||'Opslaan mislukt. Je concept blijft behouden.','bad');}
    finally{if(myCycle===cycle){saving=false;enable();}}
  };
  return {
    update(){
      if(dialog.open&&base){
        const latest=getRows().get(docId);
        if(latest&&latest.updated_at!==base.updated_at&&!saving){
          if(dirty){conflict=true;setMessage('Er is een nieuwere versie. Je concept blijft behouden; sla niet over de nieuwere wijziging heen.','bad');}
          else try{loadDocument(docId,item);}catch(error){setMessage(error.message,'bad');}
        }
        if(!canEdit())setMessage('Schrijfrechten niet beschikbaar. Je kunt je concept kopiëren, maar niet opslaan.','bad');
      }
      enable();
    },
    reset(){close(true);trigger.hidden=true;},isSaving(){return saving;}
  };
}
