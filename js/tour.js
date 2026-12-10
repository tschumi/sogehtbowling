/* Hoppi Galoppi Solutions – Einführung beim ersten Wurf: welche Schritte jemand noch sehen soll (ohne DOM, testbar mit `node --test`)
   Im Browser als window.HGTour, in Node per require('./js/tour.js'). Ablauf und Zeichnen stehen in game.js (Abschnitt Einführung).

   Gespeichert wird im localStorage, welche Schritte schon gesehen wurden: Kennungen, durch Komma getrennt.
   Wer schon gespielt hat, als es die Einführung noch nicht gab (alte Anleitung gesehen oder Bestmarke gespeichert), kennt die
   Grundschritte (basis) und sieht nur, was seither neu ist. Neue Schritte hinten anhängen: Wer die Einführung schon kennt,
   bekommt dann genau diesen Schritt, markiert mit „Neu“. */
(function(root,factory){
 if(typeof module==='object'&&module.exports)module.exports=factory();
 else root.HGTour=factory();
})(typeof self!=='undefined'?self:this,function(){
'use strict';

/* Reihenfolge der Schritte. basis: gab es schon in der alten Anleitung. Wer den Wurf-Schritt (mit Übungswurf) bekommt,
   erhält direkt danach 'los' (gross „Los geht's!“, nicht gespeichert); wer nur Neues sieht, nicht. Schritte nach 'los' sind
   keine Einführung mehr, sondern Hinweise im ersten Spiel (z.B. bier, wann genau: game.js).
   Wer noch gar nichts kennt, wird zuerst gefragt (hallo, nicht gespeichert): Einführung starten oder nicht (skip) */
const STEPS=[{id:'kugel',basis:true},{id:'wurf',basis:true},{id:'bier'}];
const KEY='hg-einfuehrung';       // Eintrag im localStorage
const OLD_KEYS=['hg-anleitung','hg-bestmarke']; // daran erkennt man, wer schon vor der Einführung gespielt hat

/* gespeicherter Wert → Liste der bekannten Kennungen (Unbekanntes und Kaputtes fällt weg) */
const parse=s=>typeof s==='string'?s.split(',').filter(id=>STEPS.some(x=>x.id===id)):[];

/* stored: Wert unter KEY (null = noch nie gesehen), old: hat schon vor der Einführung gespielt.
   Gibt {seen, steps} zurück: seen = jetzt als bekannt zu speichern, steps = zu zeigen [{id, neu}], evtl. mit 'los' am Schluss */
function plan(stored,old){
 const seen=stored!=null?parse(stored):old?STEPS.filter(x=>x.basis).map(x=>x.id):[];
 const neu=seen.length>0; /* „Neu“ nur für Leute, die schon etwas kennen (nicht nach einer abgebrochenen ersten Einführung) */
 const steps=STEPS.filter(x=>!seen.includes(x.id)).map(x=>({id:x.id,neu}));
 const w=steps.findIndex(x=>x.id==='wurf');if(w>=0)steps.splice(w+1,0,{id:'los',neu:false});
 if(!neu&&steps.length)steps.unshift({id:'hallo',neu:false});
 return {seen,steps};
}
/* „Nein danke“ auf die Frage hallo: Grundschritte gelten als gesehen, gezeigt wird nur noch, was nicht dazugehört
   (z.B. der Zielwasser-Hinweis im ersten Spiel). Gibt {seen, steps} wie plan zurück */
function skip(seen){
 const s=[...seen];STEPS.filter(x=>x.basis).forEach(x=>{if(!s.includes(x.id))s.push(x.id)});
 return {seen:s,steps:STEPS.filter(x=>!s.includes(x.id)).map(x=>({id:x.id,neu:false}))};
}
/* Schritt id als gesehen dazunehmen; gibt den neuen Wert zum Speichern zurück */
const mark=(seen,id)=>{if(STEPS.some(x=>x.id===id)&&!seen.includes(id))seen.push(id);return seen.join(',')};

return {STEPS,KEY,OLD_KEYS,parse,plan,skip,mark};
});
