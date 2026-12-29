export const logbook=`# WFM | CAO — Projectlogboek
> Laatste update: 29 december 2026

## 1. Nu aan de beurt

| | Actuele stand |
|---|---|
| Huidige fase | Fase 4 |
| Laatst opgeleverd | Versie 0.19 |
| Laatst onafhankelijk goedgekeurd | Versie 0.18 |
| Volgende uitvoering | Stap 2 |
| Volgende controle | Sessie 07 |
| Nog niet toegestaan | Productie |

**Eerstvolgende actie:** Controle uitvoeren.

1 van 4 stappen opgeleverd

| Stap | Status | Actie |
|---|---|---|
| 1 | Opgeleverd | Controleren |
| 2 | Wacht | Later |

## 2. Roadmap

| Fase | Status | Mijlpaal |
|---|---|---|
| 1 | Afgerond | Plan |
| 2 | Afgerond | Rekenkern |
| 3 | Afgerond | Rooster |
| 4 | Actief | Controle |
| 5 | Voorstel | Pilot |

## 3. Sessies

| Sessie | Naam | Rol | Status |
|---|---|---|---|
| 07 | Test | Controle | Actief |

## 4. Opdrachten

### Test
~~~md
## Instructie
~~~

## 5. Geschiedenis

| Mijlpaal | Resultaat | Bewijs |
|---|---|---|
| Test | Goed | Mock |

## 6. Openstaande acties

| Actie | Wie | Wanneer |
|---|---|---|
| Test | Ryan | Vandaag |
`.replaceAll('~~~','```');
export const roadmap=JSON.stringify(Array.from({length:9},(_,i)=>[i===0?'CAO-regelregister':'Deelproject '+i,i%5,i?[i-1]:[],...Array.from({length:i===0?5:3},(_,j)=>'Mijlpaal '+(j+1)+'|Beoogd resultaat '+(j+1))]));
