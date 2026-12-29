export const clean = s => String(s ?? '').replace(/\\\|/g,'|').replace(/\*\*/g,'').replace(/\x60/g,'').replace(/^\s*[✅🔵🟡⚪⛔📦🎯🔀]\s*/u,'').trim();
export const esc = s => String(s ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function safeUrl(s){try{let u=new URL(s);return ['https:','http:'].includes(u.protocol)?esc(u.href):null}catch{return null}}
export function inline(s){
  const tokens=[];
  const raw=String(s??'').replace(/\\\|/g,'|').replace(/\x60([^\x60\n]+)\x60|\[([^\]\n]+)\]\(([^)\n]+)\)/g,(_,code,label,url)=>{
    const html=code!==undefined?'<code>'+esc(code)+'</code>':safeUrl(url)?'<a href="'+safeUrl(url)+'" target="_blank" rel="noopener noreferrer">'+esc(label)+'</a>':esc(label);
    return '\u0001'+(tokens.push(html)-1)+'\u0002';
  });
  return esc(raw).replace(/\*\*(.+?)\*\*/g,'<strong>$1</strong>').replace(/\u0001(\d+)\u0002/g,(_,i)=>tokens[Number(i)]??'');
}
function splitRow(s){
  return s.trim().replace(/^\|/,'').replace(/\|$/,'').split(/(?<!\\)\|/).map(x=>x.trim().replace(/\\\|/g,'|'));
}
export function tables(text){
  const lines=String(text??'').split('\n'), out=[];
  for(let i=0;i<lines.length;i++){
    if(!/^\s*\|/.test(lines[i])||!(/^\s*\|?\s*:?-{2,}/.test(lines[i+1]??'')))continue;
    const head=splitRow(lines[i]); const rows=[];
    i+=2;
    while(i<lines.length&&/^\s*\|/.test(lines[i])){rows.push(splitRow(lines[i]));i++}
    i--;out.push({head,rows});
  }
  return out;
}
export function parseLogbook(text){
  const raw=String(text??'').replace(/\r\n?/g,'\n').replace(/^\uFEFF/,'').trimEnd();
  if(!raw.trim())throw new Error('Het bestand is leeg.');
  if(raw.length>1500000)throw new Error('Het logboek is te groot (maximaal 1,5 MB).');
  let sections=[],preamble=[],current=null,inFence=false;
  for(const line of raw.split('\n')){
    if(/^\s*\x60{3}/.test(line))inFence=!inFence;
    const m=!inFence&&line.match(/^##\s+(?:(\d+)\.\s*)?(.+)$/);
    if(m){current={id:m[1]??'s'+sections.length,title:m[2].trim(),lines:[]};sections.push(current)}
    else if(current)current.lines.push(line);else preamble.push(line);
  }
  for(const section of sections)section.body=section.lines.join('\n').trim();
  const sec=(id,name)=>sections.find(s=>s.id===String(id))??sections.find(s=>s.title.toLowerCase().includes(name))??{id:String(id),title:name,body:''};
  const overview=sec(1,'nu aan de beurt'), roadmap=sec(2,'roadmap'),sessions=sec(3,'sessies'),tasks=sec(4,'opdrachten'),history=sec(5,'geschiedenis'),risks=sec(6,'openstaande');
  const overviewTables=tables(overview.body);
  const fields={};
  for(const [k,v] of overviewTables[0]?.rows??[])fields[clean(k).toLowerCase()]=v;
  const field=(k)=>Object.entries(fields).find(([key])=>key.includes(k))?.[1]??'';
  const action=overview.body.match(/\*\*Eerstvolgende actie[^*]*\*\*\s*([^\n]+)/i)?.[1]?.trim()??'Nog geen eerstvolgende actie geregistreerd.';
  const progress=overview.body.match(/(\d+)\s+van\s+(\d+)\s+(?:geplande\s+)?stappen/i);
  const stepTable=overviewTables[1]??{head:[],rows:[]};
  const taskParts=tasks.body.split(/^###\s+/m).slice(1);
  const taskItems=taskParts.map(part=>{
    const i=part.indexOf('\n'), title=part.slice(0,i<0?undefined:i).trim(), body=i<0?'':part.slice(i+1).trim();
    const m=body.match(/\x60{3}[\w-]*\s*\n([\s\S]*?)\n\x60{3}/);
    return {title,body,prompt:m?.[1]??'',before:m?body.slice(0,m.index).trim():body,after:m?body.slice(m.index+m[0].length).trim():''}
  });
  const title=preamble.find(l=>/^#\s/.test(l))?.replace(/^#\s*/,'')??'Projectlogboek';
  const date=raw.match(/Laatste update:\s*([^\n*]+)/i)?.[1]?.trim()??'Niet vermeld';
  if(!sections.length||!overviewTables[0]?.rows?.length)throw new Error('Dit bestand heeft niet de herkenbare indeling van het projectlogboek. Open het volledige Markdown-logboek en probeer opnieuw.');
  return {raw,title,date,preamble:preamble.join('\n'),sections,fields,field,action,progress:progress?{done:Number(progress[1]),total:Number(progress[2])}:null,stepTable,roadmap:tables(roadmap.body)[0]??{head:[],rows:[]},sessions:tables(sessions.body)[0]??{head:[],rows:[]},tasks:taskItems.filter(t=>t.prompt),decision:taskItems.find(t=>!t.prompt&&/beslis/i.test(t.title)),history:tables(history.body)[0]??{head:[],rows:[]},risks:tables(risks.body)[0]??{head:[],rows:[]},riskNote:risks.body.split('\n').filter(l=>l.trim()&&!l.trim().startsWith('|')).join('\n'),sessionNote:sessions.body.split('\n').filter(l=>l.trim()&&!l.trim().startsWith('|')).join('\n')};
}
export function tableHtml(table,rows=table.rows){
  if(!rows?.length)return '<div class="empty">Geen resultaten.</div>';
  return '<div class="table-wrapper"><table class="data-table"><thead><tr>'+table.head.map(t=>'<th scope="col">'+inline(t)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(c=>'<td>'+inline(c)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
}
export function markdown(text){
  const lines=String(text??'').split('\n');let out='',i=0;
  while(i<lines.length){
    const l=lines[i];if(!l.trim()){i++;continue}
    if(/^\s*\x60{3}/.test(l)){const buf=[];i++;while(i<lines.length&&!/^\s*\x60{3}/.test(lines[i]))buf.push(lines[i++]);i++;out+='<pre><code>'+esc(buf.join('\n'))+'</code></pre>';continue}
    if(/^\s*\|/.test(l)&&/^\s*\|?\s*:?-{2,}/.test(lines[i+1]??'')){const a=[l,lines[i+1]];i+=2;while(i<lines.length&&/^\s*\|/.test(lines[i]))a.push(lines[i++]);const t=tables(a.join('\n'))[0];out+=tableHtml(t);continue}
    const h=l.match(/^(#{1,6})\s+(.+)/);if(h){let n=Math.min(3,Math.max(2,h[1].length));out+='<h'+n+'>'+inline(h[2])+'</h'+n+'>';i++;continue}
    if(/^>\s*/.test(l)){const a=[];while(i<lines.length&&/^>\s*/.test(lines[i]))a.push(lines[i++].replace(/^>\s*/,''));out+='<blockquote>'+a.map(inline).join('<br>')+'</blockquote>';continue}
    if(/^\s*(?:[-*]\s+|\d+\.\s+)/.test(l)){const kind=/^\s*\d+\./.test(l)?'ol':'ul',r=kind==='ol'?/^\s*\d+\.\s+/:/^\s*[-*]\s+/;const a=[];while(i<lines.length&&r.test(lines[i]))a.push('<li>'+inline(lines[i++].replace(r,''))+'</li>');out+='<'+kind+'>'+a.join('')+'</'+kind+'>';continue}
    const p=[l];i++;while(i<lines.length&&lines[i].trim()&&!/^(?:#|>|\s*\||\s*\x60{3}|\s*[-*]\s+|\s*\d+\.\s+)/.test(lines[i]))p.push(lines[i++]);out+='<p>'+inline(p.join(' '))+'</p>';
  }
  return out;
}
