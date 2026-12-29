/* Run with Puppeteer installed; isolated local fixture, no real Supabase calls. */
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {logbook,roadmap} from './fixtures.mjs';
const require=createRequire(import.meta.url);
const puppeteer=require('puppeteer');
const root=new URL('../',import.meta.url);
const allowedFiles=new Set(['index.html','app.js','editor.js','parser.js','style.css','tokens.css']);
let browser;
try{
 browser=await puppeteer.launch({headless:true,pipe:true, ...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{}),args:['--disable-dev-shm-usage',...(process.env.CI?['--no-sandbox']:[])]});
 const url='https://wfm-editor-fixture.test/';
 const page=await browser.newPage();await page.setViewport({width:1280,height:840});
 const errors=[];page.on('pageerror',err=>errors.push(err.message));
 let editorAllowed=true,forceConflict=false,failCapability=false,saves=0;
 let rows=[{id:'cao',body:logbook,updated_at:'2026-12-29T12:00:00.000000Z'},{id:'plan',body:roadmap,updated_at:'2026-12-29T12:00:00.000000Z'}];
 await page.setRequestInterception(true);
 page.on('request',async request=>{
  if(request.url().startsWith(url)){
    const name=new URL(request.url()).pathname.slice(1)||'index.html';
    if(!allowedFiles.has(name)){await request.respond({status:404});return}
    const contents=await readFile(new URL(name,root));
    await request.respond({status:200,contentType:name.endsWith('.html')?'text/html':name.endsWith('.css')?'text/css':'text/javascript',body:contents});return
  }
  if(!request.url().startsWith('https://qxzfypsvtfsqnkgokapu.supabase.co/')){await request.abort();return}
  const path=new URL(request.url()).pathname;const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'apikey,content-type,authorization','Access-Control-Allow-Methods':'GET,POST,OPTIONS','Content-Type':'application/json'};
  let status=200,body;
  if(request.method()==='OPTIONS')return request.respond({status:204,headers});
  if(path==='/auth/v1/token')body={access_token:'synthetic-fixture-token'};
  else if(path==='/auth/v1/logout')body={};
  else if(path==='/rest/v1/wfm_dashboard')body=rows;
  else if(path==='/rest/v1/rpc/wfm_dashboard_can_edit'){status=failCapability?404:200;body=editorAllowed;}
  else if(path==='/rest/v1/rpc/wfm_dashboard_save'){
   const data=JSON.parse(request.postData()),row=rows.find(x=>x.id===data.p_id);
   if(forceConflict){forceConflict=false;row.updated_at='2026-12-29T12:10:00.000001Z';row.body=row.id==='cao'?row.body.replace('Vandaag','Morgen'):row.body;body=[];}
   else if(!editorAllowed||!row||row.updated_at!==data.p_expected_updated_at)body=[];
   else{row.body=data.p_body;row.updated_at='2026-12-29T12:11:00.00000'+(++saves)+'Z';body=[row];}
  }else{status=404;body={}}
  await request.respond({status,headers,body:JSON.stringify(body)});
 });
 async function login(){
  await page.goto(url+'#/p/2');await page.waitForSelector('form.login input[type=email]');
  await page.type('form.login input[type=email]','fixture@example.test');await page.type('form.login input[type=password]','synthetic-password');
  await page.click('form.login button.primary');await page.waitForFunction(()=>!document.body.classList.contains('locked'));
 }
 const dialogOpen=()=>page.$eval('#dashboardEditor',e=>e.open);
 const fill=async(sel,text)=>{await page.$eval(sel,(e,v)=>{e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}));},text)};
 await login();assert.equal(await page.$eval('#editDashboard',e=>e.hidden),false);
 await page.click('#editDashboard');assert.equal(await dialogOpen(),true);assert.equal(await page.$eval('#editItem',e=>e.value),'2');
 await fill('#editMilestoneName1','Nieuwe mijlpaal');await page.select('#editMilestoneStatus1','Actief');await page.click('#editSave');
 await page.waitForFunction(()=>!document.querySelector('#dashboardEditor').open);assert.match(rows[1].body,/Nieuwe mijlpaal\|Beoogd resultaat 2\|Actief/);assert.match(await page.$eval('#content',e=>e.textContent),/Nieuwe mijlpaal/);
 // Confirm the five roadmap views and all nine project routes continue rendering.
 const routes=[['map/tijdlijn','Planning per fase'],['map/samenhang','Wat hangt van elkaar af?'],['map/stromen','Parallelle werkstromen'],['map/mijlpalen','Mijlpalen'],['map/voortgang','Voortgang per deelproject'],...Array.from({length:9},(_,i)=>['p/'+i,i===0?'CAO-regelregister':'Deelproject '+i]),['module/cao/overview','Volgende ontwikkelronde'],['module/cao/roadmap','Stappen huidige fase'],['module/cao/sessions','Sessie 07'],['module/cao/risks','Vandaag'],['module/cao/document','Download MD']];
 for(const [path,label] of routes){
  await page.evaluate(p=>location.hash='/'+p,path);
  await page.waitForFunction((p,l)=>location.hash==='#/'+p&&document.querySelector('#content')?.textContent.includes(l),{},path,label);
 }
 await page.evaluate(()=>location.hash='/module/cao/risks');await page.waitForFunction(()=>document.querySelector('#searchBox')!==null);
 await page.click('#editDashboard');assert.equal(await page.$eval('#editItem',e=>e.value),'5');
 const original=await page.$eval('#editMarkdown',e=>e.value);await fill('#editMarkdown',original.replace('Vandaag','Vrijdag'));forceConflict=true;
 await page.click('#editSave');await page.waitForFunction(()=>document.querySelector('#editStatus').textContent.includes('Niet opgeslagen'));
 assert.equal(await dialogOpen(),true);assert.match(await page.$eval('#editMarkdown',e=>e.value),/Vrijdag/);assert.equal(await page.$eval('#editSave',e=>e.disabled),true);
 page.once('dialog',d=>d.accept());await page.click('#editReload');await page.waitForFunction(()=>document.querySelector('#editMarkdown').value.includes('Morgen'));
 const newer=await page.$eval('#editMarkdown',e=>e.value);await fill('#editMarkdown',newer.replace('Morgen','Maandag'));await page.click('#editSave');await page.waitForFunction(()=>!document.querySelector('#dashboardEditor').open);
 assert.match(rows[0].body,/Maandag/);assert.equal(saves,2);
 // Cancellation preserves the online row.
 await page.click('#editDashboard');const after=await page.$eval('#editMarkdown',e=>e.value);await fill('#editMarkdown',after.replace('Maandag','Woensdag'));
 page.once('dialog',d=>d.accept());await page.click('#editCancel');assert.equal(await dialogOpen(),false);assert.match(rows[0].body,/Maandag/);
 // Read-only login and unavailable capability are fail-closed.
 await page.click('#load');editorAllowed=false;await login();assert.equal(await page.$eval('#editDashboard',e=>e.hidden),true);
 await page.click('#load');editorAllowed=true;failCapability=true;await login();assert.equal(await page.$eval('#editDashboard',e=>e.hidden),true);
 assert.deepEqual(errors,[]);
 console.log('PASS browser: editor, two save workflows, stale conflict, reload, cancellation, read-only and missing capability, 19 routes');
}finally{await browser?.close();}
