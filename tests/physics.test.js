/* Tests für js/physics.js – ausführen mit: node --test
   Die Spielbarkeits-Tests werfen ein paar tausend Kugeln mit festem Zufall (immer gleiches Ergebnis)
   und schlagen fehl, wenn eine Änderung an TUNING das Spiel deutlich zu leicht oder zu schwer macht. */
const {test,describe}=require('node:test');
const assert=require('node:assert/strict');
const P=require('../js/physics.js');

/* Zufall mit festem Startwert */
function seeded(seed){
 let a=seed;
 return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
}
function gauss(rand){let u=0,v=0;while(!u)u=rand();while(!v)v=rand();return Math.sqrt(-2*Math.log(u))*Math.cos(2*Math.PI*v)}

/* Ein Wurf auf zehn frische Pins, bis alles ruhig ist (wie im Spiel: 20 Schritte ohne Bewegung) */
function roll(lane,tx,v,sx){
 lane.rack();lane.launch(tx,v,sx);
 let calm=0,n=0;
 while(calm<=20&&n++<3000){lane.step();calm=lane.moving()?0:calm+1}
 return lane.pins.filter(p=>p.d).length;
}

/* Strike-Quote für einen Zielpunkt (Abstand zur Mitte, abwechselnd links und rechts).
   start: Startpunkt der Kugel als Abstand zur Mitte, auf derselben Seite wie das Ziel (negativ = gegenüber).
   Der simulierte Spieler streut beim Zielen etwas und wirft unterschiedlich hart. */
function strikeRate(offset,throws=800,seed=7,start=0){
 const rand=seeded(seed),lane=P.createLane({rand});
 let strikes=0;
 for(let i=0;i<throws;i++){
  const side=i%2?1:-1;
  const tx=P.MID+side*offset+gauss(rand)*5,v=Math.max(5,Math.min(13,10+gauss(rand)*1.5));
  if(roll(lane,tx,v,P.MID+side*start)===10)strikes++;
 }
 return strikes/throws;
}

describe('Aufstellung',()=>{
 test('zehn stehende Pins im Dreieck 4-3-2-1, vorderster Pin in der Mitte',()=>{
  const lane=P.createLane({rand:seeded(1)});lane.rack();
  assert.equal(lane.pins.length,10);
  assert.ok(lane.pins.every(p=>!p.d));
  const rows=[...new Set(lane.pins.map(p=>p.y))];
  assert.deepEqual(rows.map(y=>lane.pins.filter(p=>p.y===y).length),[4,3,2,1]);
  const head=lane.pins.find(p=>p.y===P.HEAD_Y);
  assert.equal(head.x,P.MID);
 });
 test('Pins passen auf die Bahn',()=>{
  for(const [x] of P.SPOTS)assert.ok(x>66&&x<294,`Pin bei x=${x} liegt in der Rinne`);
 });
});

describe('Wurf',()=>{
 test('gleicher Zufall ergibt exakt den gleichen Wurf',()=>{
  const a=P.createLane({rand:seeded(5)}),b=P.createLane({rand:seeded(5)});
  roll(a,190,10);roll(b,190,10);
  assert.deepEqual(a.pins.map(p=>[p.x,p.y,p.d]),b.pins.map(p=>[p.x,p.y,p.d]));
 });
 test('Rinnenwurf trifft keinen Pin',()=>{
  const lane=P.createLane({rand:seeded(2)});
  assert.equal(roll(lane,332,10),0);
  assert.equal(lane.gutter,true);
 });
 test('Kugel ist nach dem Wurf weg und alles kommt zur Ruhe',()=>{
  const lane=P.createLane({rand:seeded(3)});
  roll(lane,185,12);
  assert.equal(lane.ball,null);
  assert.equal(lane.moving(),false);
 });
});

describe('Spielbarkeit (Simulation mit 800 Würfen pro Zielpunkt und Startpunkt)',()=>{
 const center=strikeRate(0),pocket=strikeRate(10),wide=strikeRate(20);
 const pct=x=>Math.round(x*100)+' %';
 test(`Tasche: Strike-Quote zwischen 25 und 55 % (aktuell ${pct(pocket)})`,()=>{
  assert.ok(pocket>=.25,`Strikes zu selten (${pct(pocket)}): TUNING.pinImpulse oder pocketCarry erhöhen`);
  assert.ok(pocket<=.55,`Strikes zu häufig (${pct(pocket)}): TUNING.pinImpulse oder pocketCarry senken`);
 });
 test(`Tasche lohnt sich mehr als die Mitte (${pct(pocket)} gegenüber ${pct(center)})`,()=>{
  assert.ok(pocket>center,'In echt bringt die Tasche mehr Strikes als ein frontaler Treffer: pocketCarry/headOnCarry prüfen');
 });
 test(`deutlich daneben gibt weniger Strikes als die Tasche (${pct(wide)} gegenüber ${pct(pocket)})`,()=>{
  assert.ok(wide<pocket);
 });
 test(`auch auf die Mitte bleibt ein Strike möglich (aktuell ${pct(center)})`,()=>{
  assert.ok(center>=.1,'Mitte zu schwer: headOnCarry erhöhen');
 });
 const angled=strikeRate(10,800,7,45),crossed=strikeRate(10,800,7,-45);
 test(`Winkel in die Tasche lohnt sich: Start auf der Taschenseite ${pct(angled)}, aus der Mitte ${pct(pocket)}`,()=>{
  assert.ok(angled>pocket,'Schräger Einschlag sollte mehr Strikes bringen: TUNING.angleCarry prüfen');
  assert.ok(angled<=pocket+.15,'Winkelbonus zu stark: TUNING.angleCarry senken');
 });
 test(`über die Bahn kreuzend gibt weniger Strikes (${pct(crossed)} gegenüber ${pct(pocket)})`,()=>{
  assert.ok(crossed<pocket);
 });
});

/* Strike-Quote mit Zielwasser: hand = Faktor auf das Zittern, L = Pegel (Schwanken). Der simulierte Spieler wirft mit viel Wucht
   auf die Tasche und lässt im Zufallsmoment los, Zittern und Schwanken wirken also wie im Spiel ohne Ausgleich durch gutes Timing */
function beerRate(hand,L,throws=1500,seed=11){
 const rand=seeded(seed),lane=P.createLane({rand}),T=P.TUNING;
 let strikes=0;
 for(let i=0;i<throws;i++){
  const side=i%2?1:-1,p=Math.min(1,.85+gauss(rand)*.1);
  const off=P.wobble(p,rand()*100,hand)+P.beerSway(L)*P.sway(rand()*100);
  if(roll(lane,P.MID+side*10+gauss(rand)*3+off,T.speedMin+(T.speedMax-T.speedMin)*p,P.MID)===10)strikes++;
 }
 return strikes/throws;
}
/* Erwartete Strike-Quote nach n Bier am Stück: alle Ausgänge der Wetten, gewichtet mit ihrer Wahrscheinlichkeit */
function expectedRate(n){
 let sum=0;
 for(let m=0;m<1<<n;m++){
  let s={L:0,hand:1},pr=1;
  for(let k=0;k<n;k++){const good=!!(m>>k&1),o=P.TUNING.beerOdds[Math.min(3,Math.floor(s.L))];pr*=good?o:1-o;s=P.drinkBeer(s,()=>good?0:1)}
  sum+=pr*beerRate(s.hand,s.L);
 }
 return sum;
}

describe('Zielwasser',()=>{
 test('die Chancen werden mit jedem Bier am Stück schlechter, Pausen machen sie wieder besser',()=>{
  const rand=seeded(4);let good=[0,0,0,0];const N=4000;
  for(let i=0;i<N;i++){let s={L:0,hand:1};for(let k=0;k<4;k++){const r=P.drinkBeer(s,rand);if(r.good)good[k]++;s=r}}
  good=good.map(g=>g/N);
  for(let k=1;k<4;k++)assert.ok(good[k]<good[k-1],`Bier ${k+1}: ${good[k]} nicht schlechter als Bier ${k}: ${good[k-1]}`);
  let s=P.drinkBeer({L:0,hand:1},()=>0);for(let i=0;i<4;i++)s=P.soberUp(s);
  assert.equal(Math.floor(s.L),0,'nach vier Würfen ohne Bier gilt wieder die Chance des ersten Biers');
  assert.ok(Math.abs(s.hand-1)<.15,'die Hand erholt sich');
 });
 test('gewonnen beruhigt, verloren zittert; geschwankt wird erst ab dem dritten Bier',()=>{
  assert.ok(P.drinkBeer({L:0,hand:1},()=>0).hand<1);
  assert.ok(P.drinkBeer({L:0,hand:1},()=>1).hand>1);
  assert.equal(P.beerSway(2),0);assert.ok(P.beerSway(3)>0);
  assert.equal(P.beerSway(99),P.TUNING.beerSwayMax);
 });
 const pct=x=>Math.round(x*100)+' %';
 const r=[0,1,2,3].map(expectedRate);
 test(`das erste Bier lohnt sich im Schnitt: ${pct(r[1])} Strikes gegenüber ${pct(r[0])} nüchtern`,()=>{
  assert.ok(r[1]>r[0],'TUNING.beerOdds[0] oder beerCalm erhöhen');
  assert.ok(r[1]<=r[0]+.12,'Zielwasser zu stark: beerCalm senken');
 });
 test(`drei Bier am Stück schaden im Schnitt: ${pct(r[3])} Strikes gegenüber ${pct(r[0])} nüchtern (zwei: ${pct(r[2])})`,()=>{
  assert.ok(r[3]<r[0],'beerSway erhöhen, beerSafe senken oder beerOdds verschlechtern');
 });
});
