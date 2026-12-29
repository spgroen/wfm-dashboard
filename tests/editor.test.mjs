import test from 'node:test';
import assert from 'node:assert/strict';
import {logbookSections,replaceLogbookSection,parsePlan,replacePlanProject,derivedStatus} from '../editor.js';

import {logbook,roadmap} from './fixtures.mjs';
const candidate=(i,name='Nieuwe naam')=>{
 const p=JSON.parse(roadmap)[i];
 return {name:p[0],phase:p[1],milestones:p.slice(3).map((s,j)=>({name:j===1?name:s.split('|')[0],detail:s.split('|')[1],status:derivedStatus(i,j)?undefined:j===1?'Actief':'Voorstel'}))};
};

test('logboekkop in codeblok telt niet als hoofdstuk',()=>assert.equal(logbookSections(logbook).length,6));
test('bewerking verandert alleen het geselecteerde onderdeel',()=>{
 const parts=logbookSections(logbook),part=parts[5],out=replaceLogbookSection(logbook,5,logbook.slice(part.start,part.end).replace('Vandaag','Morgen'));
 assert.equal(out.slice(0,part.start),logbook.slice(0,part.start));assert.match(out,/Morgen/);
});
test('lege hoofdstukken, extra koppen en ongesloten fences worden geweigerd',()=>{
 for(const value of ['','## Nieuw hoofdstuk\nTekst','```md\nTest'])assert.throws(()=>replaceLogbookSection(logbook,5,value));
});
test('ongeldige tabelrij, ontbrekend overzichtsveld en te hoge progressie geweigerd',()=>{
 const p=logbookSections(logbook)[0],text=logbook.slice(p.start,p.end);
 for(const value of [text.replace('| Laatst opgeleverd | Versie 0.19 |\n',''),text.replace('1 van 4','5 van 4'),text.replace('| 1 | Opgeleverd | Controleren |','| 1 | Opgeleverd | Controleren | extra |')])assert.throws(()=>replaceLogbookSection(logbook,0,value));
});
test('roadmap behoudt andere projecten en afhankelijkheden',()=>{
 const out=replacePlanProject(roadmap,2,candidate(2)),before=JSON.parse(roadmap),after=parsePlan(out);
 assert.deepEqual(after.filter((_,i)=>i!==2),before.filter((_,i)=>i!==2));assert.deepEqual(after[2][2],before[2][2]);assert.equal(after[2][4],'Nieuwe naam|Beoogd resultaat 2|Actief');
});
test('CAO en gedeelde rekenkern hebben geen overschrijfbare status',()=>{
 const v=candidate(0);v.milestones[0].status='Afgerond';
 assert.equal(parsePlan(replacePlanProject(roadmap,0,v))[0][3].split('|').length,2);
 const shared=candidate(1);shared.milestones[0].status='Afgerond';
 assert.equal(parsePlan(replacePlanProject(roadmap,1,shared))[1][3].split('|').length,2);
});
test('ongeldige delimiter, status en mijlpaalstructuur worden geweigerd',()=>{
 assert.throws(()=>replacePlanProject(roadmap,2,candidate(2,'Naam|fout')));
 const v=candidate(2);v.milestones[1].status='Onbekend';assert.throws(()=>replacePlanProject(roadmap,2,v));
 assert.throws(()=>parsePlan('[]'));
});
test('ongewijzigd project blijft byte-identiek',()=>{
 const p=JSON.parse(roadmap)[2];const v={name:p[0],phase:p[1],milestones:p.slice(3).map(s=>({name:s.split('|')[0],detail:s.split('|')[1],status:'Voorstel'}))};
 assert.equal(replacePlanProject(roadmap,2,v),roadmap);
});
