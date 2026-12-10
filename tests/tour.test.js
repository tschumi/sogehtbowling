/* Tests für js/tour.js (Einführung beim ersten Wurf) – ausführen mit: node --test */
const {test,describe}=require('node:test');
const assert=require('node:assert/strict');
const T=require('../js/tour.js');

const ids=p=>p.steps.map(s=>s.id);
const ALL=T.STEPS.map(s=>s.id);
const FIRST=['hallo','kugel','wurf','los','bier']; /* „Los geht's!“ direkt nach dem Übungswurf, das Bier erst im Spiel */

describe('Einführung',()=>{
 test('wer zum ersten Mal kommt, sieht alle Schritte, nichts als neu markiert, „los“ nach dem Übungswurf',()=>{
  const p=T.plan(null,false);
  assert.deepEqual(ids(p),FIRST,'zuerst die Frage, ob man die Einführung will');
  assert.ok(p.steps.every(s=>!s.neu));
  assert.deepEqual(p.seen,[]);
 });
 test('wer schon vor der Einführung gespielt hat, sieht nur die neuen Schritte, markiert mit „Neu“',()=>{
  const p=T.plan(null,true);
  assert.deepEqual(ids(p),T.STEPS.filter(s=>!s.basis).map(s=>s.id),'ohne Übungswurf auch kein „Los geht\'s!“');
  assert.ok(p.steps.every(s=>s.neu));
  assert.deepEqual(p.seen,T.STEPS.filter(s=>s.basis).map(s=>s.id));
 });
 test('wer die Einführung kennt, sieht nur, was er noch nicht gesehen hat',()=>{
  assert.deepEqual(ids(T.plan('kugel,wurf',false)),['bier']);
  assert.deepEqual(ids(T.plan('kugel',false)),['wurf','los','bier'],'Übungswurf noch nicht gemacht: mit „Los geht\'s!“');
  assert.ok(T.plan('kugel,wurf',false).steps[0].neu);
  assert.deepEqual(ids(T.plan(ALL.join(','),true)),[]);
  assert.deepEqual(ids(T.plan(ALL.join(','),false)),[],'alles gesehen: keine Einführung');
 });
 test('angebrochene Einführung (leerer Eintrag) geht weiter, kaputte Werte stören nicht',()=>{
  assert.deepEqual(ids(T.plan('',false)),FIRST);
  assert.ok(T.plan('',false).steps.every(s=>!s.neu),'nach abgebrochener erster Einführung ist nichts „neu“');
  assert.deepEqual(T.parse('kugel,,quatsch,wurf'),['kugel','wurf']);
  assert.deepEqual(T.parse(null),[]);
 });
 test('wer die Einführung ablehnt, sieht nur, was nicht zu den Grundschritten gehört, ohne „Los geht\'s!“',()=>{
  const p=T.skip([]);
  assert.deepEqual(ids(p),T.STEPS.filter(s=>!s.basis).map(s=>s.id));
  assert.deepEqual(p.seen,T.STEPS.filter(s=>s.basis).map(s=>s.id));
  assert.ok(p.steps.every(s=>!s.neu));
  assert.deepEqual(ids(T.skip(['bier'])),[],'Bier schon gesehen: nichts mehr');
 });
 test('mark nimmt bekannte Schritte einmal dazu, „los“ und Unbekanntes nicht',()=>{
  const seen=[];
  assert.equal(T.mark(seen,'kugel'),'kugel');
  assert.equal(T.mark(seen,'kugel'),'kugel');
  assert.equal(T.mark(seen,'los'),'kugel');
  assert.equal(T.mark(seen,'hallo'),'kugel');
  assert.equal(T.mark(seen,'bier'),'kugel,bier');
 });
});
