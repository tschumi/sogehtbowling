/* Hoppi Galoppi Solutions – Bowling-Spiel (Canvas)

   Aufbau:
   - physics.js  Kugel, Pins, Zusammenstösse (ohne Grafik)
   - rules.js    Zählung, Frame-Ablauf, Spruchauswahl
   - comics.js   Comic-Einblendungen (Strike, Spare, Sprechblase, Abschluss-Stern)
   - game.js     (diese Datei) Ablauf eines Wurfs, Pinsetter, Zeichnen, Eingabe */
(()=>{

/* ========== Grundlagen ========== */

const P=window.HGPhysics,TUNING=P.TUNING,{W,H,MID,SPOTS,HEAD_Y}=P;
const {marks,scores,total,nextStep,spruchKey,createSay,rating,bestmarke}=window.HGRules;

const canvas=document.getElementById('lane'),ctx=canvas.getContext('2d');
const dpr=Math.min(window.devicePixelRatio||1,2);
canvas.width=W*dpr;canvas.height=H*dpr;ctx.scale(dpr,dpr);

const $=id=>document.getElementById(id);
const toast=$('toast'),overlay=$('pow'),laneWrap=document.querySelector('.lw'),shareBtn=$('share');
const R=(a,b)=>a+Math.random()*(b-a);
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const REDUCED=matchMedia('(prefers-reduced-motion:reduce)').matches;

/* ========== Einstellungen ==========
   Ablauf und Grafik. Das Spielgefühl (Schwierigkeit, Physik, Ziehen, Zittern) steht in TUNING in physics.js.
   Zeiten in Millisekunden (…_MS), Dauern in Schritten (…_STEPS, 60 pro Sekunde), Lagen und Grössen in Bahn-Einheiten:
   Bahn 360 × 560, Holz von x=64 bis 296, Mitte 180; in y: Kopfpin 168, Zielpfeile 308–364, Foul-Linie 482. */

/* Kugel auf der Bahn und Eingabe */
const BALL_Y=P.BALL_START_Y;        // y der Kugel vor dem Wurf
const SPOT_MIN=84,SPOT_MAX=276;     // so weit lässt sie sich seitlich verschieben
const GRAB=30;                      // Trefferzone um die Kugel und um die Mulde im Rücklauf
const GRAB_MOVE=6;                  // ab so viel Bewegung wird die Kugel aus dem Rücklauf gezogen statt angeklickt
const DOUBLE_TAP_MS=350;            // Doppeltipp auf die Kugel: zurück in die Mitte
const TARGET_MIN=28,TARGET_MAX=332; // Ziel-x beim Wurf wird darauf begrenzt
const KMH=2.8;                      // Umrechnung Tempo → km/h in der Anzeige

/* Meldungen */
const HINT_MS=3500;                 // Hinweisband ohne Kugel; ein Klick schliesst es vorher
const MSG_MS={big:[4500,50],bubble:[2600,42]}; // Spruch nach dem Wurf (Stern bzw. Sprechblase): Grundzeit + pro Zeichen
const RESET_DELAY_MS=900;           // so lange nach dem Spruch, bis der Pinsetter loslegt
const SETTLE_STEPS=20;              // so lange muss alles ruhig sein, bevor der Wurf gezählt wird

/* Pinsetter */
const TABLE_DOWN=44;                // Tisch unten: Pins abgesetzt
const TABLE_UP=TABLE_DOWN-HEAD_Y-30;// Tisch oben: ganz ausserhalb des Bildes
const TABLE_SPEED=2.2,RAKE_SPEED=6; // Tempo von Tisch und Rechen pro Schritt

/* Umgefallene Pins (nur Grafik, die Physik bleibt unberührt) */
const FALL_MIN=1.25;                // gefallene Pins liegen mindestens so schräg (Bogenmass, ≈ 72°), sonst sähen sie stehend aus
const FALL_STEPS=REDUCED?1:12;      // in so vielen Schritten kippen sie auf diese Schräge

/* Kugelrücklauf rechts neben der Bahn */
const RET_X=340,RET_HOOD_Y=432,RET_RACK_Y=528; // Mitte der Schiene, Haube, Mulde
const UNDER_STEPS=REDUCED?40:50;    // unterirdisch unterwegs (mindestens)
const ROLL_STEPS=REDUCED?1:55;      // von der Haube in die Mulde rollen
const PICK_STEPS=REDUCED?1:18;      // gezogene Kugel gleitet an ihren Platz
/* Kugel per Klick aus dem Rücklauf holen: anheben, rechts über die Bahn tragen und mit etwas Schwung
   fallen lassen. Seitwärts wird sie ab dem Loslassen gleichmässig langsamer, bis sie an ihrem Platz steht;
   dabei schlägt sie auf, hüpft zweimal nach (der erste Hüpfer trägt weiter) und rollt aus. */
const DROP_X=270;                   // hier wird sie über der Bahn losgelassen
const DROP={lift:12,fall:12,hop1:18,hop2:12,roll:48}; // Dauer der Abschnitte (Schritte); roll: Ausrollen nach dem zweiten Hüpfer
const DROP_HOPS=[.5,.22];           // Höhe der zwei Nachhüpfer (1 = Fallhöhe)
const DROP_SCALE=.45,DROP_SHADOW=10; // Grösse in der Luft, Schattenversatz
/* Aufschlag (Erdbeben): Der Boden bebt, die Bahn federt kurz zusammen, Ringe laufen los, die Pins wackeln mit.
   …_FADE: nach so vielen Schritten ist die Wirkung auf gut einen Drittel abgeklungen */
const DROP_HIT=[1,.6,.4];           // Stärke der drei Aufschläge: Fall, erster und zweiter Hüpfer
const DROP_SHAKE=6.5,DROP_SHAKE_FADE=9;   // so weit bebt der Boden beim ersten Aufschlag (Bahn-Einheiten)
const DROP_SQUASH=.025,DROP_SQUASH_FADE=4;// so stark federt die Bahn zusammen (Anteil, um die Kugel herum)
const DROP_RINGS=3,DROP_RING_GAP=5; // Ringe pro Aufschlag, Abstand zwischen ihnen (Schritte)
const DROP_RING=24,DROP_RING_GROW=3.4; // Dauer eines Rings (Schritte), Grösse am Ende (× Kugelradius)
const DROP_PIN_WOBBLE=.1,DROP_PIN_FADE=14; // so stark wackeln die Pins mit (Bogenmass)

/* Logo auf der Bahn, wie bei echten Bahnen unter der Oberfläche (oder beim Eishockey unter dem Eis).
   Zwischen Zielpfeilen und Foul-Linie, ohne Claim, Feenstaub statisch. */
const LANE_LOGO={
 x:180,         // Mitte des Logos, waagrecht (kleiner = nach links)
 bottom:456,    // Unterkante des Logos ohne Feenstaub (kleiner = weiter nach oben)
 w:176,         // Breite des Logos (ohne Feenstaub), die Höhe passt sich an
 alpha:.24,     // Deckkraft: wie stark das Logo durch den Lack scheint
 dustAlpha:.00, // Deckkraft des Feenstaubs (weiss auf hellem Holz braucht mehr)
 brown:true,    // true = in Brauntönen (wie eingelegt ins Holz), false = Originalfarben
 diamond:false, // true = mit Raute, false = ohne
 pins:true,     // true = mit Kugel und Pins, false = nur Schriftzug
 dark:[160,110,58],light:[255,236,200] // Brauntöne: Helligkeit des Logos wird auf diese Skala abgebildet
};

/* Zielwasser: Harasse mit sechs Flaschen links neben der Bahn, leicht von oben gesehen. Ein Klick nimmt eine volle Flasche heraus
   (der Kronkorken springt ab), getrunken wird zum Spieler hin, die leere kommt zurück in ihr Fach. Das nächste Bier gibt es nach
   dem nächsten Wurf. Wie viele Bier es waren, zeigen die leeren Flaschen. Die Wirkung (ruhige Hand, Schwanken) steht in TUNING in physics.js */
const CRATE={x:20,y:537,cols:2,rows:3,pitch:13,wall:1.4}; // Harasse: Mitte (20 = zwischen Bildrand und Bahnrand), y der Bodenmitte,
                                    // Fächer quer und in die Tiefe, Abstand der Fächer, Wandstärke
const CRATE_COLORS=['#e0661a','#ff8a33','#9c4510']; // Kunststoff in der Seitenfarbe: Wände, Rand, innen
const CRATE_HIT={l:-24,t:-64,r:22,b:20};  // Trefferzone um die Harasse (ab x/y oben)
const BEER_CAM=47*Math.PI/180;      // Blick auf Harasse und Flaschen: so weit von oben (0 = auf Augenhöhe, 90° = senkrecht)
const BEER_PERSP=272;               // Abstand der Kamera: kleiner = stärkere Perspektive
const BEER_STEPS=REDUCED?{rise:1,drink:1,back:1}:{rise:22,drink:45,back:22}; // herausnehmen, trinken, zurückstellen (Schritte)
const BEER_TIP=60*Math.PI/180;      // so weit wird beim Trinken zum Spieler geneigt
const BEER_HAND={size:1.3,up:10,z:2};// Flasche in der Hand: Grösse, Höhe über dem Rand, so weit vor der Front
const BEER_CAP_STEPS=30;            // so lange fliegt der Kronkorken (nicht bei reduzierter Bewegung)
const BEER_EASE=.012;               // so schnell kommt die Wirkung nach dem Trinken (Anteil pro Schritt, ≈ 1 s bis zur Hälfte)
/* Doppelbild der Pins (nur Grafik): blendet ab Pegel from ein, voll eine Einheit darüber (also ab dem 3. Bier am Stück).
   Versatz seitlich und nach unten (Bahn-Einheiten), Deckkraft, Tempo des langsamen Hin und Her (bei reduzierter Bewegung steht es still) */
const BEER_GHOST={from:2,dx:11,dy:3,alpha:.5,speed:.9};

const MAX_PARTICLES=400;            // Obergrenze für Funken und Feenstaub

/* Einführung beim ersten Wurf (welche Schritte: tour.js, Texte: content.json unter einfuehrung) */
const BEER_TIP_FRAME=2;            // Zielwasser-Hinweis (Schritt bier) erst ab diesem Frame, also nach dem ersten richtigen Frame
const TOUR_TAP_MIN_MS=1500;        // so lange sind Zielwasser-Hinweis und „Los geht's!“ mindestens zu sehen, bevor ein Tipp auf die Bahn sie schliesst
const TOUR_EDGE=4;                 // Zettel bleiben so viele Pixel innerhalb der Bahn (kleine Bildschirme)
const TOUR_DELAY_MS=1200;           // so lange, nachdem die Bahn zu sehen und ihr Licht angesprungen ist (Flackern 0.6 s), bis der erste Schritt kommt
const TOUR_MARK={kugel:{x:RET_X,y:RET_RACK_Y,rx:17,ry:17}}; // Ring um die Kugel im Rücklauf
const TOUR_ARROW={bier:{x:CRATE.x,y:CRATE.y-64,len:32,w:22,bob:8,steps:50}}; // Pfeil von oben auf die Harasse (zu wenig Platz für einen Ring):
                                    // Spitze, Länge, Breite der Spitze, wippt so weit, eine Runde in Schritten
const TOUR_RING={grow:4,steps:70,color:'255,138,51'}; // Ring: pulsiert so weit hinaus, eine Runde in Schritten, Farbe (RGB)
const TOUR_SWIPE={y:440,len:110,side:14,steps:130,phase:[.12,.22,.62,.8],hand:1,ring:10,burst:26,trail:.38};
 // Wisch-Geste: Start deutlich vor der Foul-Linie (482; dahinter fasst man die Kugel an statt zu werfen), so weit nach vorne,
 // so weit seitlich, eine Runde in Schritten; phase: Anteile der Runde, bis zu denen der Finger erscheint, drückt, zieht und
 // nach dem Loslassen ausblendet (danach Pause); hand: Grösse des Fingers (1 = etwa 48 hoch), ring: Ring beim Drücken (Radius),
 // burst: so weit geht der Ring beim Loslassen auf, trail: Deckkraft der Spur
/* Zettel mit dem Text: Spitze zeigt auf diese Stelle, Zettel links (l), rechts (r) oder oberhalb (t) davon */
const TOUR_TIP={hallo:()=>({x:W/2,y:H*.52,side:'c'}),kugel:()=>({x:RET_X-22,y:RET_RACK_Y,side:'l'}),bier:()=>({x:CRATE.x+24,y:CRATE.y-62,side:'r'}),
 wurf:()=>({x:clamp(spotX+TOUR_SWIPE.side,110,250),y:TOUR_SWIPE.y-TOUR_SWIPE.len-14,side:'t'})};

/* Bestmarke und Teilen am Spielende */
const BEST_KEY='hg-bestmarke';      // Eintrag im localStorage mit der persönlichen Bestmarke (nur in diesem Browser)
const RECORD_SPARKS=6,RECORD_SPARK_N=28,RECORD_SPARK_MS=220; // neuer Rekord: so viele Funkenregen, je so viele Funken, im Abstand von
const SHARE_DONE_MS=2200;           // so lange steht „Bild kopiert!“ o.ä. auf dem Teilen-Knopf, wenn das Gerät kein Teilen-Menü hat

/* Sprüche, Bewertung, Rekord- und Teilen-Texte kommen aus content.json (geladen von site.js) */
let sprueche={},wertung=[],rekordTexte=[],teilen='',einf={};
(window.HG_CONTENT||Promise.resolve({})).then(c=>{
 if(c&&c.sprueche)sprueche=c.sprueche;
 if(c&&Array.isArray(c.endwertung))wertung=c.endwertung;
 if(c&&Array.isArray(c.rekord))rekordTexte=c.rekord;
 if(c&&typeof c.teilen==='string')teilen=c.teilen;
 if(c&&c.einfuehrung)einf=c.einfuehrung;
}).catch(()=>{});
const say=createSay(()=>sprueche);

/* ========== Spielzustand ========== */

/* Ablauf eines Wurfs: READY → ROLLING → (SCORING) → SHOWING → READY */
const READY=0,ROLLING=1,SCORING=2,SHOWING=3;
/* Pinsetter nach dem Wurf: NONE → PENDING (Meldung erscheint) → RUNNING (Pinsetter arbeitet) → NONE */
const RESET_NONE=0,RESET_PENDING=1,RESET_RUNNING=2;

const particles=[];
const lane=P.createLane({fx:{trail,burst}});
let state=READY,reset=RESET_NONE;
let settle=0;          // Schritte, in denen sich nichts mehr bewegt hat
let lastV=9;           // Tempo des letzten Wurfs (für Tempo-Sprüche)
let tick=0;            // Schrittzähler (für das Wackeln der Pins)
let frames=[],frameNo=1,ballInFrame=1,gameOver=false,finalScore=0;
let rekordAlt=null;    // bisherige Bestmarke, wenn dieses Spiel sie übertroffen hat, sonst null
let msgOpen=false,msgTimer=0;
let throws=0;          // Würfe seit dem Laden (für die Einführung)
let practice=false;    // nächster Wurf ist der Übungswurf der Einführung (zählt nicht)
/* Zielwasser: goal = Pegel (Anzahl Bier, baut pro Wurf ohne Bier ab), hand = Faktor auf das Zittern (1 = nüchtern, siehe
   HGPhysics.drinkBeer); L und H = aktuelle Wirkung davon (folgen goal und hand langsam),
   slots = Fächer der Harasse ('full', 'empty' oder 'out' = gerade in der Hand), act = Flasche in Bewegung {i: Fach, t: Schritte},
   locked = schon getrunken, erst nach dem nächsten Wurf wieder; unlock = beim nächsten READY freigeben,
   fresh = seit dem letzten Wurf getrunken, img = vorgezeichnete Harasse */
const beer={goal:0,L:0,hand:1,H:1,slots:[],act:null,locked:false,unlock:false,fresh:false,img:null};
const freshCrate=()=>Object.assign(beer,{goal:0,L:0,hand:1,H:1,slots:Array(CRATE.cols*CRATE.rows).fill('full'),act:null,locked:false,unlock:false,fresh:false,img:null});

/* ========== Partikel (nur Grafik) ========== */

function trail(x,y){
 for(let i=0;i<2;i++)particles.push({x:x+R(-5,5),y:y+10,vx:R(-.5,.5),vy:R(.3,1),l:.8,s:R(6,12),w:Math.random()<.5});
}
function burst(x,y,n){
 for(let i=0;i<n&&particles.length<MAX_PARTICLES;i++)particles.push({x,y,vx:R(-2.2,2.2),vy:R(-2.2,2.2),l:1,s:R(8,16),w:Math.random()<.5});
}
function moveParticles(){
 particles.forEach(p=>{p.x+=p.vx;p.y+=p.vy;p.l-=.025});
 for(let i=particles.length-1;i>=0;i--)if(particles[i].l<=0)particles.splice(i,1);
}

/* ========== Einblendungen ========== */

function hideOverlays(){
 overlay.querySelectorAll('svg').forEach(s=>{s.classList.add('out');setTimeout(()=>s.remove(),300)});
}
/* Comic-Stern (Strike, Spare, Abschluss) mit kurzem Wackeln der Bahn */
function comicTitle(kind,word,txt){
 const r=HGComics.title(overlay,kind,word,txt);
 laneWrap.classList.remove('shake');void laneWrap.offsetWidth;laneWrap.classList.add('shake');
 return r;
}
/* Hinweisband, das nach HINT_MS von selbst verschwindet */
let hintTimer=0;
function hint(a,b){
 toast.firstChild.textContent=a;toast.lastChild.textContent=b;toast.classList.add('on');
 clearTimeout(hintTimer);hintTimer=setTimeout(clearToast,HINT_MS);
}
function clearToast(){clearTimeout(hintTimer);hintTimer=0;toast.classList.remove('on')}
/* alles weg: Hinweisband und Comic-Einblendungen */
function clearMessages(){clearToast();hideOverlays()}

/* ========== Pinsetter ==========
   Der Tisch fährt herunter, hebt stehende Pins an, der Rechen räumt gefallene Pins ab,
   der Tisch setzt die Pins wieder ab (oder stellt zehn neue auf).
   Die Schritte stehen als Aufträge in einer Warteschlange und laufen nacheinander ab. */

const table={y:TABLE_UP};
let rake=null;                           // Rechen, solange er läuft: {y, t}
const jobs=[];
const queue=(...a)=>jobs.push(...a);

/* keep = gleiche Pins weiter (2. Wurf), sonst zehn neue Pins */
function planReset(keep){
 lane.pins.forEach(p=>{p.vx=p.vy=p.vr=0;p.wob=0});
 const standing=lane.pins.filter(p=>!p.d);
 if(keep){
  queue({table:TABLE_DOWN},{wait:10},{run:()=>standing.forEach(p=>p.att=1)},{table:TABLE_UP},
   {rake:1,then:()=>{lane.pins=lane.pins.filter(p=>!p.d)}},{wait:6},
   {run:returnBall},{table:TABLE_DOWN},{wait:10},{run:()=>lane.pins.forEach(p=>{p.att=0;p.oy=0})},{table:TABLE_UP});
 }else{
  standing.forEach(p=>{p.d=true;p.r=R(-.5,.5)});
  queue({rake:1,then:()=>{lane.pins=[]}},{wait:6},
   {run:()=>{lane.rack();lane.pins.forEach(p=>{p.att=1;p.oy=TABLE_UP-TABLE_DOWN})}},{wait:14},
   {run:returnBall},{table:TABLE_DOWN},{wait:16},{run:()=>lane.pins.forEach(p=>{p.att=0;p.oy=0})},{table:TABLE_UP});
 }
}

/* Weiche Bewegung (ease-in-out), beim Absetzen ein kleines Nachfedern */
function moveTable(j){
 if(j.n===undefined){j.from=table.y;j.n=0;j.N=Math.max(1,Math.round(Math.abs(j.table-table.y)/TABLE_SPEED))}
 j.n++;
 const t=Math.min(1,j.n/j.N);
 let e=t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2;
 if(j.table===TABLE_DOWN&&j.from<TABLE_DOWN&&t>.7)e+=.035*Math.sin(Math.PI*(t-.7)/.3);
 table.y=j.from+(j.table-j.from)*e;
 if(t>=1){table.y=j.table;jobs.shift()}
 lane.pins.forEach(p=>{if(p.att)p.oy=table.y-TABLE_DOWN});
}
function moveRake(j){
 if(!rake)rake={y:178,t:0};
 rake.t++;rake.y-=RAKE_SPEED;
 lane.pins.forEach(p=>{if(p.d&&p.y>rake.y-4)p.y=rake.y-4});
 if(rake.y<-24){rake=null;j.then&&j.then();jobs.shift()}
}
function runPinsetter(){
 if(!jobs.length)return;
 const j=jobs[0];
 if(j.table!==undefined)moveTable(j);
 else if(j.wait!==undefined){if(--j.wait<=0)jobs.shift()}
 else if(j.run){j.run();jobs.shift()}
 else if(j.rake)moveRake(j);
}

/* ========== Ablauf ========== */

function newGame(){
 frames=Array.from({length:10},()=>[]);
 frameNo=1;ballInFrame=1;gameOver=false;rekordAlt=null;shareImg=null;
 freshCrate();
 shareBtn.hidden=true;
 renderSheet();
}

/* Wurf starten: tx = Ziel-x, v = Tempo (TUNING.speedMin bis speedMax), von der Startposition spotX aus */
function throwBall(tx,v){
 if(state!==READY)return;
 if(gameOver)newGame();
 state=ROLLING;settle=0;throws++;
 clearMessages();
 lane.launch(tx,lastV=v,spotX);
 ret.phase='out';ret.due=false;
 if(!beer.fresh){const s=P.soberUp({L:beer.goal,hand:beer.hand});beer.goal=s.L;beer.hand=s.hand}
 beer.fresh=false;beer.unlock=beer.locked;
}

/* Welche volle Flasche gemeint ist (p in Bahn-Einheiten): getroffen = Punkt höchstens eine Flaschenbreite neben ihrer Achse
   (Boden bis Kronkorken), bei mehreren die vorderste, sie verdeckt die anderen. Sonst die nächstgelegene, ein Klick daneben
   nimmt also trotzdem eine. -1: keine mehr da */
function pickBottle(p){
 const x=p.x-CRATE.x,y=p.y-CRATE.y,top=BOTTLE_H*CG.sc;let best=-1,bd=1e9;
 beer.slots.forEach((st,i)=>{
  if(st!=='full')return;
  const s=slotAt(i),a=bproj(s.x,.5,s.z),b=bproj(s.x,.5+top,s.z),dx=b.X-a.X,dy=b.Y-a.Y;
  const t=clamp(((x-a.X)*dx+(y-a.Y)*dy)/(dx*dx+dy*dy),0,1),d=Math.hypot(x-a.X-t*dx,y-a.Y-t*dy);
  const sc=d<=bottleR(10)*CG.sc*a.k?-s.r:d;  /* Treffer zählen vor allen anderen, vordere Reihe zuerst */
  if(sc<bd){bd=sc;best=i}
 });
 return best;
}
/* Zielwasser: Klick auf die Harasse nimmt die angeklickte volle Flasche heraus (pickBottle).
   Jedes Bier ist eine Wette (HGPhysics.drinkBeer): ruhigere oder zittrigere Hand. Die Wirkung kommt langsam (moveBeer),
   der Spruch verrät, wie es ausgegangen ist. Schon getrunken oder Harasse leer: nur ein Spruch */
function drink(p){
 if(beer.act)return;
 /* eine offene Sprechblase schliessen (wie ein Tipp auf die Bahn), sonst verdeckt sie den Bier-Spruch, und wenn ihre Zeit
    abläuft, nimmt dismiss den Spruch gleich mit */
 dismiss();
 if(beer.locked){hint('Langsam!',say('bierleer')||'Das nächste Bier gibt es nach dem nächsten Wurf.');return}
 const i=pickBottle(p);
 if(i<0){hint('Harasse leer',say('harasseleer')||'Mehr Bier gibt es im nächsten Spiel.');return}
 beer.slots[i]='out';beer.img=null;beer.act={i,t:0};beer.locked=true;
 const r=P.drinkBeer({L:beer.goal,hand:beer.hand});
 beer.fresh=true;beer.goal=r.L;beer.hand=r.hand;
 if(r.good)hint('Zielwasser',say('bier')||'Prost! Die Hand wird ruhiger.');
 else hint('Hicks!',say(P.beerSway(r.L)?'bierviel':'bierzittrig')||'Prost! Die Hand zittert.');
}
function moveBeer(){
 beer.L+=(beer.goal-beer.L)*BEER_EASE;beer.H+=(beer.hand-beer.H)*BEER_EASE;
 const a=beer.act,{rise,drink,back}=BEER_STEPS;
 if(a&&++a.t>=rise+drink+back){beer.slots[a.i]='empty';beer.img=null;beer.act=null}
}
/* Schwanken des Ziels jetzt (Bahn-Einheiten auf Höhe der Pins); zu sehen am Zielpfeil */
const swayX=()=>P.beerSway(beer.L)*P.sway(tick/60);

/* Wurf auswerten, sobald alles ruhig ist: Punkte eintragen, Spruch zeigen, Pinsetter einplanen */
function scoreThrow(){
 state=SCORING;
 const pins=lane.pins;
 const n=pins.filter(p=>p.d).length,left=pins.length-n,fresh=pins.length===10,all=10-left;
 const f=frameNo-1,r=frames[f];
 const strike=fresh&&n===10,spare=!fresh&&left===0;
 /* Übungswurf der Einführung: kein Spruch, nichts eintragen, danach ein frisches Rack (next = 'uebung') */
 const ueb=practice;practice=false;
 if(!ueb)r.push(n);
 /* nächster Schritt: neuer Frame, gleiche Pins weiter, frisches Rack (10. Frame) oder Spielende */
 const next=ueb?'uebung':nextStep(r,f,strike,left);
 if(!ueb){
  const key=spruchKey({fresh,n,left,gut:lane.gutter,mitte:pins.filter(p=>!p.d).every(p=>p.k<1),last:next==='end'});
  const t=say(key,left,lastV);
  if(spare||strike)comicTitle(spare?'spare':'strike',spare?'SPARE!':'STRIKE!',t);
  else HGComics.bubble(overlay,(lane.gutter&&n===0)?'RINNE!':all+' von 10',t);
  const [ms,perChar]=strike||spare?MSG_MS.big:MSG_MS.bubble;
  clearTimeout(msgTimer);msgTimer=setTimeout(dismiss,ms+t.length*perChar);
 }
 if(next==='end'){gameOver=true;finalScore=renderSheet();rekordAlt=saveBest(finalScore)}
 else renderSheet();

 const startReset=()=>{
  reset=RESET_RUNNING;
  if(next==='uebung')planReset(false);
  else if(next==='frame'){planReset(false);ballInFrame=1;frameNo++}
  else if(next==='end'){planReset(false);ballInFrame=1}
  else{planReset(next==='keep');ballInFrame++}
  renderSheet();
 };
 state=SHOWING;msgOpen=!ueb;reset=RESET_PENDING;
 setTimeout(startReset,RESET_DELAY_MS);
}

/* Meldung schliessen (Tipp auf die Bahn oder nach Ablauf der Zeit) */
const dismiss=()=>{
 if(state!==SHOWING||!msgOpen)return;
 clearMessages();clearTimeout(msgTimer);msgOpen=false;
};

/* Ein Schritt (1/60 s): Pinsetter, Ablauf, Physik, Partikel */
function step(){
 runPinsetter();
 if(reset===RESET_RUNNING&&!jobs.length)reset=RESET_NONE;
 /* bereit für den nächsten Wurf, wenn Pinsetter fertig, Meldung zu und die Kugel zurück
    (in der Mulde oder schon vom Spieler geholt) */
 if(state===SHOWING&&!reset&&!msgOpen&&(ret.phase==='rack'||ballPlaced())&&!tourHolds()){
  state=READY;
  if(beer.unlock){beer.unlock=false;beer.locked=false}
  if(gameOver)showEnd();
 }
 tick++;
 moveReturn();
 moveBeer();
 moveTour();
 lane.step(!!rake);
 if(reset!==RESET_RUNNING)tipPins(); // abgeräumte stehende Pins nicht umkippen
 moveParticles();
 if(state===ROLLING&&!lane.ball){
  settle=lane.moving()?0:settle+1;
  if(settle>SETTLE_STEPS)scoreThrow();
 }
}

/* ========== Spielende: Bestmarke, Abschluss-Stern, Teilen ========== */

/* Bestmarke im Browser nachführen; gibt die alte zurück, wenn sie übertroffen wurde, sonst null.
   Ohne localStorage (privates Fenster, gesperrt) gibt es einfach keine Rekorde. */
function saveBest(score){
 let alt=null;
 try{const v=localStorage.getItem(BEST_KEY);if(v!==null)alt=parseInt(v,10)}catch(_){}
 const r=bestmarke(alt,score);
 try{localStorage.setItem(BEST_KEY,String(r.best))}catch(_){}
 return r.neu?alt:null;
}

/* Abschluss-Stern, bei neuem Rekord golden mit Funkenregen; dazu der Teilen-Knopf.
   Das Bild zum Teilen wird gleich jetzt erzeugt: Safari erlaubt das Teilen nur direkt nach dem Klick. */
let shareImg=null;     // Promise mit dem PNG (Blob) des aktuellen Spielendes
function showEnd(){
 const s=String(finalScore);let c;
 if(rekordAlt!==null){
  const t=rekordTexte.length?rekordTexte[Math.floor(Math.random()*rekordTexte.length)]:'Neuer persönlicher Rekord!';
  c=comicTitle('rekord',s,'Punkte! '+t.replace('{bisher}',rekordAlt));
  if(!REDUCED)for(let i=0;i<RECORD_SPARKS;i++)setTimeout(()=>burst(R(90,270),R(110,450),RECORD_SPARK_N),i*RECORD_SPARK_MS);
 }
 else c=comicTitle('end',s,('Punkte! '+rating(wertung,finalScore)).trim());
 shareImg=window.HGShare?HGShare.card({lane:canvas,w:W,h:H,star:c&&c.svg,frames,marks,scores,
  site:siteUrl().replace(/^https?:\/\/|\/$/g,'')}).catch(()=>null):Promise.resolve(null);
 shareBtn.textContent='Teilen';shareBtn.hidden=false;
}

const siteUrl=()=>(document.querySelector('meta[property="og:url"]')||{}).content||location.href;

/* Ergebnis teilen: Bild und Text (kurzer Satz aus content.json und Link; Punkte und Rekord stehen im Bild)
   über das Teilen-Menü des Geräts. Ohne Teilen-Menü für Bilder:
   Bild in die Zwischenablage, sonst herunterladen. Ganz ohne Bild: nur Text und Link. */
let shareTimer=0;
function shareDone(t){
 shareBtn.textContent=t;clearTimeout(shareTimer);
 shareTimer=setTimeout(()=>{shareBtn.textContent='Teilen'},SHARE_DONE_MS);
}
async function share(){
 const url=siteUrl(),score=finalScore;
 const text=((teilen||'Schaffst du mehr?').replace('{punkte}',score)+' '+url).trim();
 const blob=await shareImg,file=blob&&new File([blob],'hoppi-galoppi-'+score+'.png',{type:'image/png'});
 if(file&&navigator.canShare&&navigator.canShare({files:[file]})){
  try{await navigator.share({files:[file],text})}catch(_){} /* abgebrochen: nichts tun */
  return;
 }
 if(blob&&navigator.clipboard&&navigator.clipboard.write&&window.ClipboardItem){
  try{await navigator.clipboard.write([new ClipboardItem({'image/png':blob})]);shareDone('Bild kopiert!');return}catch(_){}
 }
 if(blob){
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=file.name;
  document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
  shareDone('Bild gespeichert');return;
 }
 if(navigator.share){try{await navigator.share({text})}catch(_){}return}
 try{await navigator.clipboard.writeText(text);shareDone('Kopiert!')}catch(_){hint('Teilen',text)}
}
shareBtn.addEventListener('click',share);

/* ========== Anzeige: Spielstand und Wurf-Punkte ========== */

function renderSheet(){
 const sc=scores(frames),cur=gameOver?-1:frameNo-1;
 $('sheet').innerHTML=frames.map((r,f)=>
  '<div class="fr'+(f===cur?' cur':'')+(f===9?' f10':'')+'">'+
  '<span class="n">'+(f+1)+'</span>'+
  '<span class="bx">'+marks(r,f).map(x=>'<i>'+x+'</i>').join('')+'</span>'+
  '<b>'+(sc[f]===null?'':sc[f])+'</b></div>').join('');
 const tot=total(frames);
 $('sheet').setAttribute('aria-label','Spielstand: Frame '+Math.min(frameNo,10)+', '+tot+' Punkte');
 return tot;
}

/* ========== Zeichnen ========== */

const PZ=TUNING.pinScale,BR=TUNING.ballRadius;
/* Die Pinsetter-Grafik wurde für Pin-Abstand 26 gezeichnet und wächst mit dem Abstand mit */
const XS=x=>MID+(x-MID)*TUNING.pinSpacing/26;

/* Bahnlogo (Einstellungen in LANE_LOGO): wird einmal aus assets/logo.svg erzeugt */
let laneLogo=null; // {img, x, y, w, h} in Bahn-Koordinaten
(function loadLaneLogo(){
 const BIG=1600;
 /* SVG mit zusätzlichem CSS in eine grosse Canvas zeichnen. Seitenverhältnis aus dem viewBox und feste Masse ins SVG:
    Das SVG hat width/height 100 %, dafür nimmt jeder Browser eine andere Ersatzgrösse (Safari verzerrt dann das Logo) */
 const render=(svg,css)=>new Promise((ok,fail)=>{
  const vb=(svg.match(/viewBox="([^"]+)"/)||[])[1],[,,vw,vh]=(vb||'0 0 1 1').split(/[\s,]+/).map(Number);
  const c=document.createElement('canvas');c.width=BIG;c.height=Math.round(BIG*vh/vw);
  const sized=svg.replace(/<svg\b[^>]*>/,t=>t.replace(/\swidth="[^"]*"/,'').replace(/\sheight="[^"]*"/,'').replace('<svg','<svg width="'+c.width+'" height="'+c.height+'"'));
  const img=new Image();
  img.onload=()=>{c.getContext('2d').drawImage(img,0,0,c.width,c.height);URL.revokeObjectURL(img.src);ok(c)};
  img.onerror=fail;
  img.src=URL.createObjectURL(new Blob([sized.replace('<style>','<style>'+css)],{type:'image/svg+xml'}));
 });
 /* Rechteck um alle sichtbaren Pixel */
 const bounds=c=>{
  const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
  let x0=c.width,y0=c.height,x1=0,y1=0;
  for(let y=0;y<c.height;y++)for(let x=0;x<c.width;x++)if(d[(y*c.width+x)*4+3]>8){
   if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;
  }
  return {x0,y0,x1,y1};
 };
 const HIDE='#Claim{display:none}'+(LANE_LOGO.diamond?'':'#Frame{display:none}')+(LANE_LOGO.pins?'':'#Pins,#Shadow,#Ball{display:none}');
 const DUST='#Fairy-dust path{animation:none!important;opacity:1!important}';
 /* ?v= wie in index.html: bei Änderungen am Logo beide hochzählen, damit Browser die neue Datei laden.
    Eigene Adresse (&bahn): Holt fetch dieselbe Adresse wie das Logo oben auf der Seite, hört dieses
    in Safari auf dem iPhone auf zu funkeln. Animationen braucht die Bahn nicht, darum werden sie entfernt. */
 const still=svg=>svg.replace(/<style>[\s\S]*?<\/style>/,'<style></style>').replace(/animation:[^;"]*;?/g,'');
 fetch('assets/logo.svg?v=2&bahn').then(r=>r.text()).then(still).then(svg=>Promise.all([
  render(svg,HIDE+'#Fairy-dust{display:none}'), // ohne Feenstaub, für Grösse und Lage
  render(svg,HIDE+DUST),                         // mit Feenstaub, für den Ausschnitt
  render(svg,HIDE+DUST+'#Pins,#Frame,#Shadow,#Ball,#Text1{display:none}') // nur Feenstaub
 ])).then(([plain,full,dust])=>{
  const L=bounds(plain),F=bounds(full),k=LANE_LOGO.w/(L.x1-L.x0); // Bahn-Einheiten pro Pixel
  const w=(F.x1-F.x0)*k,h=(F.y1-F.y0)*k;
  const c=document.createElement('canvas');c.width=Math.round(w*dpr);c.height=Math.round(h*dpr);
  const g=c.getContext('2d');
  g.globalAlpha=LANE_LOGO.alpha;g.drawImage(plain,F.x0,F.y0,F.x1-F.x0,F.y1-F.y0,0,0,c.width,c.height);
  g.globalAlpha=LANE_LOGO.dustAlpha;g.drawImage(dust,F.x0,F.y0,F.x1-F.x0,F.y1-F.y0,0,0,c.width,c.height);
  if(LANE_LOGO.brown){
   const id=g.getImageData(0,0,c.width,c.height),d=id.data;
   for(let i=0;i<d.length;i+=4){
    const l=(d[i]*.3+d[i+1]*.59+d[i+2]*.11)/255;
    for(let j=0;j<3;j++)d[i+j]=LANE_LOGO.dark[j]+(LANE_LOGO.light[j]-LANE_LOGO.dark[j])*l;
   }
   g.putImageData(id,0,0);
  }
  laneLogo={img:c,w,h,x:LANE_LOGO.x-LANE_LOGO.w/2-(L.x0-F.x0)*k,y:LANE_LOGO.bottom-(L.y1-F.y0)*k};
  laneBg=null; // Bahn mit Logo neu vorzeichnen
 }).catch(()=>{});
})();

/* Die Bahn selbst (Holz, Logo, Zielpfeile, Linien) bewegt sich nie: einmal in eine eigene Canvas vorzeichnen,
   danach kostet sie pro Bild nur ein drawImage */
let laneBg=null;
function renderLaneBg(){
 const c=document.createElement('canvas');c.width=W*dpr;c.height=H*dpr;
 const g=c.getContext('2d');g.scale(dpr,dpr);
 g.fillStyle='#0b0e1c';g.fillRect(0,0,W,H);
 /* Rinnen */
 g.fillStyle='#04050b';g.fillRect(42,0,22,H);g.fillRect(296,0,22,H);
 /* Holz mit Dielen */
 const wood=g.createLinearGradient(0,0,0,H);
 wood.addColorStop(0,'#a97639');wood.addColorStop(.35,'#e2ad63');wood.addColorStop(1,'#d19a52');
 g.fillStyle=wood;g.fillRect(64,0,232,H);
 g.strokeStyle='rgba(60,30,0,.18)';g.lineWidth=1;
 for(let i=1;i<8;i++){g.beginPath();g.moveTo(64+i*29,0);g.lineTo(64+i*29,H);g.stroke()}
 if(laneLogo)g.drawImage(laneLogo.img,laneLogo.x,laneLogo.y,laneLogo.w,laneLogo.h);
 /* Zielpfeile */
 g.fillStyle='rgba(90,45,10,.5)';
 for(let i=0;i<7;i++){
  const x=64+(i+.5)*232/7,y=360-(3-Math.abs(i-3))*14;
  g.beginPath();g.moveTo(x,y-10);g.lineTo(x-6,y+4);g.lineTo(x+6,y+4);g.fill();
 }
 /* Foul-Linie, Bahnrand, Grube hinter den Pins */
 g.fillStyle='rgba(255,255,255,.55)';g.fillRect(64,H-78,232,2);
 g.fillStyle='#ff7a1a';g.fillRect(40,0,2,H);g.fillRect(318,0,2,H);
 g.fillStyle='#000';g.fillRect(64,0,232,12);
 return c;
}
function drawLane(){ctx.drawImage(laneBg||(laneBg=renderLaneBg()),0,0,W,H)}

/* Gefallene Pins sichtbar hinlegen: Die gezeichnete Lage (p.r + p.tilt) bleibt mindestens FALL_MIN von der
   Senkrechten weg. Frisch gefallen kippt der Pin in Stossrichtung, später in Drehrichtung weiter. */
function tipPins(){
 lane.pins.forEach(p=>{
  if(!p.d)return;
  const t=p.tilt||0,a=Math.atan2(Math.sin(p.r+t),Math.cos(p.r+t));
  if(Math.abs(a)>=FALL_MIN){p.td=0;return}
  if(!p.td)p.td=p.tilt===undefined?(p.vx<0?-1:1):Math.abs(p.vr)>.02?Math.sign(p.vr):(a<0?-1:1);
  const rest=p.td*a>=0?FALL_MIN-Math.abs(a):FALL_MIN+Math.abs(a);
  p.tilt=t+p.td*Math.min(FALL_MIN/FALL_STEPS,rest);
 });
}

function drawPin(p,i){
 const oy=p.oy||0;
 /* Schatten, solange der Pin angehoben ist */
 if(oy<-4){
  ctx.save();ctx.fillStyle='rgba(0,0,0,'+Math.max(0,.28+oy/600)+')';
  ctx.beginPath();ctx.ellipse(p.x,p.y+9*PZ,8*PZ,3*PZ,0,0,7);ctx.fill();ctx.restore();
 }
 ctx.save();
 if(p.att){
  /* hängt am Tisch: wird mit ihm grösser (näher), beim Aufsetzen leicht gestaucht */
  const ts=1+Math.max(0,TABLE_DOWN-table.y)/380,sq=Math.min(1,Math.max(0,table.y-TABLE_DOWN)/4);
  ctx.translate(MID+(p.x-MID)*ts,(p.y+oy)*ts);ctx.scale(ts*(1+.06*sq),ts*(1-.08*sq));
 }else{
  ctx.translate(p.x,p.y+oy);const sc=1+Math.max(0,-oy)/380;ctx.scale(sc,sc);
 }
 ctx.rotate(p.r+(p.tilt||0)+(p.wob?Math.sin(tick*.8)*p.wob*.5:0)+quakeTilt(i));
 ctx.scale(PZ,PZ);
 ctx.globalAlpha*=(rake&&p.y<14)?Math.max(0,(p.y+10)/24):1; /* *=: Doppelbild zeichnet blasser */
 ctx.fillStyle='#f7f2e6';
 ctx.beginPath();ctx.ellipse(0,2,7,11,0,0,7);ctx.fill();
 ctx.beginPath();ctx.ellipse(0,-10,4.5,5,0,0,7);ctx.fill();
 ctx.fillStyle='#e0383e';ctx.fillRect(-4.5,-5,9,2.5);
 ctx.restore();
}

function drawTable(){
 if(table.y<=TABLE_DOWN-HEAD_Y-20)return; // ganz oben: nicht sichtbar
 const y=table.y,dy=y-TABLE_DOWN,ts=1+Math.max(0,TABLE_DOWN-y)/380;
 ctx.save();
 ctx.translate(MID,0);ctx.scale(ts,ts);ctx.translate(-MID,0);
 /* durchsichtiger Rahmen über dem Pin-Dreieck */
 ctx.beginPath();ctx.moveTo(XS(126),y+8);ctx.lineTo(XS(234),y+8);ctx.lineTo(194,HEAD_Y-8+dy);ctx.lineTo(166,HEAD_Y-8+dy);ctx.closePath();
 ctx.fillStyle='rgba(138,166,174,.3)';ctx.fill();ctx.lineWidth=2;ctx.strokeStyle='#6f8a92';ctx.stroke();
 /* Querbalken mit Schrauben */
 const tg=ctx.createLinearGradient(0,y-8,0,y+8);tg.addColorStop(0,'#a9bec4');tg.addColorStop(1,'#5b737b');
 ctx.fillStyle=tg;ctx.beginPath();ctx.moveTo(XS(124),y-8);ctx.lineTo(XS(236),y-8);ctx.lineTo(XS(246),y+8);ctx.lineTo(XS(114),y+8);ctx.closePath();ctx.fill();
 ctx.fillStyle='#2f3f45';[132,150,168,192,210,228].forEach(x=>ctx.fillRect(XS(x)-2,y-1,4,4));
 /* Pin-Plätze */
 ctx.lineWidth=3;
 SPOTS.forEach(([sx,sy])=>{ctx.beginPath();ctx.ellipse(sx,sy+dy-7*PZ,6.5*PZ,3*PZ,0,0,7);ctx.strokeStyle='#8aa3ab';ctx.stroke()});
 ctx.restore();
}

function drawRake(){
 if(!rake)return;
 ctx.save();ctx.globalAlpha=Math.min(1,rake.t/8);
 ctx.fillStyle='rgba(0,0,0,.3)';ctx.fillRect(64,rake.y+5,232,5);
 const rg=ctx.createLinearGradient(0,rake.y-6,0,rake.y+6);
 rg.addColorStop(0,'#ffb066');rg.addColorStop(.5,'#ff7a1a');rg.addColorStop(1,'#b84a00');
 ctx.fillStyle=rg;ctx.fillRect(58,rake.y-6,244,12);
 ctx.restore();
}

function drawBall(){
 const b=lane.ball||handBall();if(b)drawBallAt(b);
}
/* b: {x, y, a (Drehung vorwärts), g (in der Rinne)}, optional s (Drehung seitwärts),
   h (Höhe über der Bahn 0–1: grösser, mit Schatten) und hits (bisherige Aufschläge [{a: Alter in Schritten, w: Stärke}]) */
function drawBallAt(b){
 const h=b.h||0,r=BR*(1+DROP_SCALE*h);
 /* Aufschlagringe: pro Aufschlag mehrere, kurz nacheinander; anfangs dick, dann dünner und blasser */
 (b.hits||[]).forEach(({a,w})=>{
  for(let j=0;j<DROP_RINGS;j++){
   const k=(a-j*DROP_RING_GAP)/DROP_RING;if(k<0||k>=1)continue;
   const rr=BR*(1+DROP_RING_GROW*w*k);
   ctx.strokeStyle=`rgba(70,35,10,${.6*w*(1-k)})`;ctx.lineWidth=1+4*(1-k);
   ctx.beginPath();ctx.ellipse(b.x,b.y,rr,rr*.9,0,0,7);ctx.stroke();
  }
 });
 if(h>0){
  ctx.fillStyle=`rgba(0,0,0,${.35-.15*h})`;
  ctx.beginPath();ctx.ellipse(b.x+DROP_SHADOW*h,b.y+DROP_SHADOW*h,BR*(1-.15*h),BR*(1-.15*h)*.9,0,0,7);ctx.fill();
 }
 const q=ctx.createRadialGradient(b.x-r/3,b.y-r/3,r/6,b.x,b.y,r);
 q.addColorStop(0,b.g?'#9a6a3a':'#ff9448');q.addColorStop(.65,b.g?'#7a4a1a':'#ff7a1a');q.addColorStop(1,b.g?'#6a3d14':'#e8690f');
 ctx.fillStyle=q;ctx.beginPath();ctx.arc(b.x,b.y,r,0,7);ctx.fill();
 /* drei Fingerlöcher, die sich mit der Kugel drehen (vorwärts um a, seitwärts um s) */
 ctx.fillStyle='#0008';
 const ca=Math.cos(b.a||0),sa=Math.sin(b.a||0),cs=Math.cos(b.s||0),ss=Math.sin(b.s||0);
 [[-.28,-.42,.86],[.34,-.28,.9],[0,.12,.99]].forEach(([hx,hy,hz])=>{
  const y2=hy*ca-hz*sa,z1=hy*sa+hz*ca,x2=hx*cs+z1*ss,z=z1*cs-hx*ss;
  /* Loch auf der Kugel: zum Rand hin gestaucht */
  if(z>.15){ctx.beginPath();ctx.ellipse(b.x+x2*r,b.y+y2*r,1.6*r/9*z,1.6*r/9,Math.atan2(y2,x2),0,7);ctx.fill()}
 });
}

function drawStar(x,y,s){
 ctx.beginPath();ctx.moveTo(x,y-s);ctx.lineTo(x+s*.25,y-s*.25);ctx.lineTo(x+s,y);ctx.lineTo(x+s*.25,y+s*.25);
 ctx.lineTo(x,y+s);ctx.lineTo(x-s*.25,y+s*.25);ctx.lineTo(x-s,y);ctx.lineTo(x-s*.25,y-s*.25);ctx.closePath();ctx.fill();
}
function drawParticles(){
 particles.forEach(p=>{ctx.fillStyle=p.w?'rgba(255,255,255,'+p.l+')':'rgba(255,170,60,'+p.l+')';drawStar(p.x,p.y,p.s*p.l/2)});
}

/* ---------- Einführung: Ring um das, was man anklicken soll, bzw. die Wisch-Geste zum Werfen ---------- */
function drawTour(){
 const s=tour.shown&&tour.steps[tour.i];if(!s)return;
 const m=TOUR_MARK[s.id],t=tour.t;
 ctx.save();
 if(m){
  const k=REDUCED?0:(1-Math.cos(t*2*Math.PI/TOUR_RING.steps))/2,g=TOUR_RING.grow*k;
  ctx.strokeStyle='rgba('+TOUR_RING.color+','+(1-.5*k)+')';ctx.lineWidth=3;
  ctx.beginPath();ctx.ellipse(m.x,m.y,m.rx+g,m.ry+g,0,0,7);ctx.stroke();
 }
 const ar=TOUR_ARROW[s.id];
 if(ar){
  const k=REDUCED?0:(1-Math.cos(t*2*Math.PI/ar.steps))/2,y=ar.y-ar.bob*k,h=ar.w*.75;
  ctx.beginPath();ctx.moveTo(ar.x,y);ctx.lineTo(ar.x-ar.w/2,y-h);ctx.lineTo(ar.x-ar.w/5,y-h);ctx.lineTo(ar.x-ar.w/5,y-ar.len);
  ctx.lineTo(ar.x+ar.w/5,y-ar.len);ctx.lineTo(ar.x+ar.w/5,y-h);ctx.lineTo(ar.x+ar.w/2,y-h);ctx.closePath();
  ctx.fillStyle='rgb('+TOUR_RING.color+')';ctx.strokeStyle='#14100a';ctx.lineWidth=2;ctx.lineJoin='round';ctx.stroke();ctx.fill();
 }
 if(TOUR_STEPS[s.id].swipe)drawSwipe(t);
 ctx.restore();
}
/* Finger drückt vor der Kugel auf die Bahn, zieht nach vorne (leicht seitlich) und lässt los; bei reduzierter Bewegung als stiller Pfeil */
function drawSwipe(t){
 const S=TOUR_SWIPE,[p0,p1,p2,p3]=S.phase,x0=spotX,y0=S.y,x1=x0+S.side,y1=y0-S.len;
 const ring=(x,y,r,al)=>{ctx.strokeStyle='rgba(255,255,255,'+al+')';ctx.lineWidth=3;ctx.beginPath();ctx.arc(x,y,r,0,7);ctx.stroke()};
 const trail=(x,y,al)=>{ctx.lineCap='round';ctx.strokeStyle='rgba(255,255,255,'+S.trail*al+')';ctx.lineWidth=6;ctx.beginPath();ctx.moveTo(x0,y0);ctx.lineTo(x,y);ctx.stroke()};
 if(REDUCED){ /* still: Spur mit Pfeilspitze, Finger am Start */
  trail(x1,y1,1);const r=Math.atan2(y1-y0,x1-x0);
  ctx.beginPath();ctx.moveTo(x1+10*Math.cos(r-2.5),y1+10*Math.sin(r-2.5));ctx.lineTo(x1,y1);ctx.lineTo(x1+10*Math.cos(r+2.5),y1+10*Math.sin(r+2.5));ctx.stroke();
  ring(x0,y0,S.ring,.7);drawFinger(x0,y0,1,0);return;
 }
 /* eine Runde: erscheinen, drücken (Ring), ziehen (Spur), loslassen (Ring geht auf, Finger blendet aus), Pause */
 const f=t%S.steps/S.steps;if(f>=p3)return;
 let a=0,k=1,press=0;
 if(f<p0)k=f/p0;
 else if(f<p1)press=(f-p0)/(p1-p0);
 else if(f<p2){press=1;const u=(f-p1)/(p2-p1);a=u*u*(3-2*u)}
 else{a=1;k=1-(f-p2)/(p3-p2)}
 const x=x0+(x1-x0)*a,y=y0+(y1-y0)*a;
 if(f>=p0&&f<p2)ring(x0,y0,S.ring+4*press,.7*press);
 if(f>=p1)trail(x,y,f<p2?1:k);
 if(f>=p2){const u=(f-p2)/(p3-p2);ring(x1,y1,S.ring+S.burst*u,.8*(1-u))}
 drawFinger(x,y,k,f>=p0&&f<p2?press:0);
}
/* gezeichneter Zeigefinger, Spitze bei (x,y), al: Deckkraft, press 0..1: leicht eingedrückt (kein Emoji, sieht überall gleich aus) */
function drawFinger(x,y,al,press){
 if(al<=0)return;
 ctx.save();ctx.globalAlpha=al;ctx.translate(x,y);const s=TOUR_SWIPE.hand*(1-.08*press);ctx.scale(s,s);
 ctx.fillStyle='#f7f2e6';ctx.strokeStyle='#14100a';ctx.lineWidth=2.2;ctx.lineJoin='round';
 ctx.beginPath();
 ctx.moveTo(-6,4);ctx.lineTo(-6,-1);ctx.arc(0,-1,6,Math.PI,0);ctx.lineTo(6,16);
 ctx.quadraticCurveTo(10,12,14,15);ctx.lineTo(14,20);ctx.quadraticCurveTo(18,17,21,21);ctx.lineTo(21,34);
 ctx.quadraticCurveTo(20,46,8,48);ctx.lineTo(-4,48);ctx.quadraticCurveTo(-14,46,-16,36);
 ctx.lineTo(-18,24);ctx.quadraticCurveTo(-18,18,-12,20);ctx.lineTo(-6,26);ctx.closePath();
 ctx.fill();ctx.stroke();ctx.restore();
}

/* ---------- Zielwasser: Harasse und Flaschen ----------
   Leicht von oben (BEER_CAM) und mit Perspektive gesehen. Koordinaten in Bahn-Einheiten um die Harasse:
   x nach rechts, u nach oben, z zum Spieler; (0,0,0) = Mitte des Harassen-Bodens. */
function bproj(x,u,z){
 const s=Math.sin(BEER_CAM),c=Math.cos(BEER_CAM),k=BEER_PERSP/(BEER_PERSP-u*s-z*c);
 return {X:x*k,Y:(z*s-u*c)*k,k};
}
/* Masse: Flaschengrösse passend zum Fach, Höhe der Harasse etwa die halbe Flasche */
const CG=(()=>{const {cols,rows,pitch,wall}=CRATE,sc=(pitch/2-.7)/6;return {sc,w:cols*pitch/2+wall,d:rows*pitch/2+wall,h:41.4*sc*.5+1.5}})();
const slotAt=i=>({x:(i%CRATE.cols-(CRATE.cols-1)/2)*CRATE.pitch,z:(Math.floor(i/CRATE.cols)-(CRATE.rows-1)/2)*CRATE.pitch,r:Math.floor(i/CRATE.cols)});
/* Flasche als Drehkörper (Höhe h ab Boden → Radius; Kronkorken ab 39) und ihre Farbringe (Etiketten, Kronkorken) */
const BOTTLE_H=41.4;
const bottleR=h=>h<21?6:h<31?6-3.6*((h-21)/10)**2*(3-2*(h-21)/10):h<39?2.4:h<BOTTLE_H?3:0;
const bottleBand=h=>h>=39?'#d9a521':h>=24&&h<26.5?'#b8322f':h>=7&&h<17?(h>=11&&h<14?'#ff7a1a':'#f1e4c8'):null;
const BOTTLE_HS=Array.from({length:Math.ceil(BOTTLE_H/.35)},(_,i)=>i*.35);
/* b: {x, u, z (Boden), sc (Grösse), th (Neigung zum Spieler), cap (zu), level (Füllstand 0–1)}.
   Gezeichnet als Ringe von hinten nach vorne, darüber einmal die Rundung, offen mit Blick in die Öffnung */
function drawBottle(c,b){
 const s=Math.sin(b.th+BEER_CAM),ay=Math.cos(b.th),az=Math.sin(b.th),piv=20*b.sc,lvl=33*b.level;
 const ring=h=>{const d=h*b.sc-piv;return bproj(b.x,b.u+piv+d*ay,b.z+d*az)};
 const hs=BOTTLE_HS.filter(h=>b.cap||h<39);if(s<0)hs.reverse();
 const rs=hs.map(h=>{const p=ring(h),rx=bottleR(h)*b.sc*p.k;return {h,X:p.X,Y:p.Y,rx,ry:Math.max(.02,rx*Math.abs(s))}});
 rs.forEach(r=>{c.fillStyle=bottleBand(r.h)||(r.h<lvl?'#9a5a18':'#4a260d');c.beginPath();c.ellipse(r.X,r.Y,r.rx,r.ry,0,0,7);c.fill()});
 const m=ring(20),w=6*b.sc*m.k,g=c.createLinearGradient(m.X-w,0,m.X+w,0);
 g.addColorStop(0,'rgba(0,0,0,.45)');g.addColorStop(.3,'rgba(255,220,170,.25)');g.addColorStop(.55,'rgba(0,0,0,0)');g.addColorStop(1,'rgba(0,0,0,.5)');
 c.beginPath();rs.forEach(r=>{c.moveTo(r.X+r.rx,r.Y);c.ellipse(r.X,r.Y,r.rx,r.ry,0,0,7)});c.fillStyle=g;c.fill();
 if(!b.cap&&s>.05){const p=ring(39),r=1.5*b.sc*p.k;c.fillStyle='#120700';c.beginPath();c.ellipse(p.X,p.Y,r,r*s,0,0,7);c.fill()}
}
function crateQuad(c,pts,fill){
 c.beginPath();pts.forEach(([x,u,z],i)=>{const p=bproj(x,u,z);i?c.lineTo(p.X,p.Y):c.moveTo(p.X,p.Y)});c.closePath();c.fillStyle=fill;c.fill();
}
/* Harasse mit allen Flaschen in den Fächern. mov: Flasche, die gerade in ihrem Fach steckt (hinter Front und vorderen Reihen) */
function drawCrate(c,mov){
 const [base,light,dark]=CRATE_COLORS,{w,d,h}=CG,t=CRATE.wall,P=CRATE.pitch;
 crateQuad(c,[[-w-1,0,-d],[w+1,0,-d],[w+2,0,d+2],[-w-2,0,d+2]],'rgba(0,0,0,.35)');
 /* innen: Boden, Rückwand, Seitenwände; Rand hinten und seitlich */
 crateQuad(c,[[-w+t,0,-d+t],[w-t,0,-d+t],[w-t,0,d-t],[-w+t,0,d-t]],'#120806');
 crateQuad(c,[[-w+t,0,-d+t],[w-t,0,-d+t],[w-t,h,-d+t],[-w+t,h,-d+t]],dark);
 crateQuad(c,[[-w+t,0,-d+t],[-w+t,0,d-t],[-w+t,h,d-t],[-w+t,h,-d+t]],dark);
 crateQuad(c,[[w-t,0,-d+t],[w-t,0,d-t],[w-t,h,d-t],[w-t,h,-d+t]],dark);
 crateQuad(c,[[-w,h,-d],[w,h,-d],[w,h,-d+t],[-w,h,-d+t]],light);
 crateQuad(c,[[-w,h,-d],[-w+t,h,-d],[-w+t,h,d],[-w,h,d]],light);
 crateQuad(c,[[w-t,h,-d],[w,h,-d],[w,h,d],[w-t,h,d]],light);
 /* Reihe für Reihe von hinten nach vorne: Trennwand, Flaschen */
 for(let r=0;r<CRATE.rows;r++){
  const z0=(r-(CRATE.rows-1)/2)*P-P/2;
  if(r)crateQuad(c,[[-w+t,0,z0],[w-t,0,z0],[w-t,h*.7,z0],[-w+t,h*.7,z0]],base);
  for(let k=0;k<CRATE.cols;k++){
   const i=r*CRATE.cols+k,st=beer.slots[i];if(st==='out')continue;
   const p=slotAt(i);drawBottle(c,{x:p.x,u:.5,z:p.z,sc:CG.sc,th:0,cap:st==='full',level:st==='full'?1:0});
  }
  if(mov&&mov.r===r)drawBottle(c,mov.b);
 }
 /* Front mit Griffloch, Rand vorne */
 crateQuad(c,[[-w,0,d],[w,0,d],[w,h,d],[-w,h,d]],base);
 const hw=w*.45,hy=h*.62,hh=h*.14;
 crateQuad(c,[[-hw,hy-hh,d],[hw,hy-hh,d],[hw,hy+hh,d],[-hw,hy+hh,d]],'#120806');
 crateQuad(c,[[-w,h,d-t],[w,h,d-t],[w,h,d],[-w,h,d]],light);
}
/* Flasche in Bewegung: aus dem Fach hoch, nach vorne zum Spieler, trinken (zum Spieler geneigt, wird leer), zurück */
function movingBottle(a){
 const p=slotAt(a.i),{rise,drink}=BEER_STEPS,T=a.t,e=k=>k*k*(3-2*k);
 const slot={x:p.x,u:.5,z:p.z,sc:CG.sc},high={...slot,u:CG.h+4},hand={x:0,u:CG.h+BEER_HAND.up,z:CG.d+BEER_HAND.z,sc:CG.sc*BEER_HAND.size};
 const at=(k,f,o)=>({x:f.x+(o.x-f.x)*k,u:f.u+(o.u-f.u)*k,z:f.z+(o.z-f.z)*k,sc:f.sc+(o.sc-f.sc)*k});
 if(T<rise){const k=T/rise;return {...(k<.4?at(e(k/.4),slot,high):at(e((k-.4)/.6),high,hand)),th:0,cap:true,level:1}}
 if(T<rise+drink){const k=(T-rise)/drink,l=Math.sin(Math.PI*k);return {...hand,u:hand.u+4*l,th:BEER_TIP*l,cap:false,level:1-k}}
 const k=(T-rise-drink)/BEER_STEPS.back;
 return {...(k<.6?at(e(k/.6),hand,high):at(e((k-.6)/.4),high,slot)),th:0,cap:false,level:0};
}
/* Harasse vorgezeichnet (ändert sich nur beim Herausnehmen und Zurückstellen): Ausschnitt um den Boden in Bahn-Einheiten */
const CRATE_IMG={l:-24,t:-84,w:48,h:108};
function crateImage(){
 const c=document.createElement('canvas');c.width=Math.ceil(CRATE_IMG.w*dpr);c.height=Math.ceil(CRATE_IMG.h*dpr);
 const g=c.getContext('2d');g.scale(dpr,dpr);g.translate(-CRATE_IMG.l,-CRATE_IMG.t);drawCrate(g);
 return c;
}
function drawBeer(){
 const a=beer.act,b=a&&movingBottle(a),p=a&&slotAt(a.i),inside=b&&b.u<CG.h+3&&Math.abs(b.z-p.z)<.01;
 ctx.save();ctx.translate(CRATE.x,CRATE.y);
 if(inside)drawCrate(ctx,{b,r:p.r}); /* steckt im Fach: kurz alles frisch zeichnen */
 else{
  ctx.drawImage(beer.img||(beer.img=crateImage()),CRATE_IMG.l,CRATE_IMG.t,CRATE_IMG.w,CRATE_IMG.h);
  if(b)drawBottle(ctx,b);
 }
 /* Kronkorken springt ab */
 const ct=a?a.t-BEER_STEPS.rise:-1;
 if(b&&!REDUCED&&ct>=0&&ct<BEER_CAP_STEPS){
  const k=ct/BEER_CAP_STEPS,q=bproj(b.x+k*10,b.u+BOTTLE_H*b.sc+18*k-26*k*k,b.z);
  ctx.globalAlpha=1-k;ctx.translate(q.X,q.Y);ctx.rotate(k*9);ctx.fillStyle='#d9a521';
  ctx.beginPath();ctx.ellipse(0,0,3*b.sc*q.k,1.2*b.sc*q.k,0,0,7);ctx.fill();
 }
 ctx.restore();
}

/* Zu viel Zielwasser: die Pins ein zweites Mal, blass und versetzt */
function drawGhostPins(){
 const G=BEER_GHOST,k=clamp(beer.L-G.from,0,1);if(k<.02)return;
 const t=tick/60*G.speed,m=REDUCED?1:.7+.3*Math.sin(t);
 ctx.save();ctx.globalAlpha=G.alpha*k;ctx.translate(k*G.dx*m,k*G.dy*(REDUCED?1:Math.sin(t*.7)));
 lane.pins.forEach(drawPin);
 ctx.restore();
}

/* Pfeil ab der Kugel Richtung Ziel, solange gezogen wird; Länge zeigt die Wucht */
function drawAim(){
 const s=push&&pushShot();if(!s)return;
 const ty=HEAD_Y+24,dx=s.tx-spotX,dy=ty-BALL_Y,d=Math.hypot(dx,dy),len=50+170*s.p;
 const ex=spotX+dx/d*len,ey=BALL_Y+dy/d*len,ux=dx/d,uy=dy/d;
 ctx.save();
 ctx.strokeStyle='rgba(255,122,26,.85)';ctx.lineWidth=3;ctx.setLineDash([6,7]);
 ctx.beginPath();ctx.moveTo(spotX,BALL_Y);ctx.lineTo(ex,ey);ctx.stroke();
 ctx.setLineDash([]);ctx.fillStyle='rgba(255,122,26,.85)';
 ctx.beginPath();ctx.moveTo(ex+ux*10,ey+uy*10);ctx.lineTo(ex-uy*6,ey+ux*6);ctx.lineTo(ex+uy*6,ey-ux*6);ctx.fill();
 ctx.restore();
}

/* Aufschläge der fallenden Kugel, solange sie nachwirken (für Beben und Pins) */
let quake=[];
/* Pins wackeln beim Aufschlag mit, jeder etwas anders (Phase nach Index) */
function quakeTilt(i){
 let r=0;quake.forEach(({a,w})=>{r+=DROP_PIN_WOBBLE*w*Math.exp(-a/DROP_PIN_FADE)*Math.sin(a*.9+(i||0)*1.3)});
 return r;
}
function draw(){
 /* Boden bebt und federt, wenn die Kugel aus dem Rücklauf auf die Bahn fällt (die Kugel selbst nicht) */
 const d=ret.phase==='drop'&&dropBall(ret.t);quake=d&&d.hits||[];
 let q=0,z=0;quake.forEach(({a,w})=>{q+=DROP_SHAKE*w*Math.exp(-a/DROP_SHAKE_FADE);z+=DROP_SQUASH*w*Math.exp(-a/DROP_SQUASH_FADE)});
 ctx.fillStyle='#0b0e1c';ctx.fillRect(0,0,W,H);
 ctx.save();
 if(q>.05)ctx.translate(q*.5*Math.sin(tick*1.7),q*Math.sin(tick*2.3));
 /* zusammenfedern: flacher und etwas breiter, um die Kugel herum */
 if(z>.001){ctx.translate(d.x,d.y);ctx.scale(1+.6*z,1-z);ctx.translate(-d.x,-d.y)}
 drawLane();
 drawReturn();
 drawBeer();
 drawAim();
 lane.pins.forEach(drawPin);
 drawGhostPins();
 drawTable();
 drawRake();
 ctx.restore();
 drawBall();
 drawParticles();
 drawTour();
}

/* ========== Kugelrücklauf ==========
   Rechts neben der Bahn: Nach dem Wurf läuft die Kugel unterirdisch zurück. Sobald der Pinsetter die Pins
   absetzt, taucht sie unter der Haube auf und rollt sanft in die Mulde. Erst dann kann wieder geworfen werden.
   Dort holt der Spieler sie selbst ab und legt sie auf die Bahn (siehe Eingabe).
   Phasen: rack (in der Mulde) → out (rollt auf der Bahn) → under (unterirdisch) → roll (aus der Haube) → rack
           beim Hinlegen zusätzlich: rack → pick (gezogen) bzw. drop (angeklickt: fällt und rollt) → held (liegt auf der Bahn) → out */

const ret={phase:'rack',t:0,y:RET_RACK_Y,a:0,due:false}; // due: Pinsetter setzt ab, Kugel darf kommen
/* vom Pinsetter aufgerufen, wenn er die Pins absetzt */
function returnBall(){ret.due=true}

function moveReturn(){
 if(ret.phase==='out'&&!lane.ball){ret.phase='under';ret.t=0}
 else if(ret.phase==='under'&&++ret.t>=UNDER_STEPS&&ret.due){ret.phase='roll';ret.t=0;ret.y=RET_HOOD_Y}
 else if(ret.phase==='roll'){
  const k=Math.min(1,++ret.t/ROLL_STEPS),y=RET_HOOD_Y+(RET_RACK_Y-RET_HOOD_Y)*(1-Math.pow(1-k,3));
  ret.a-=(y-ret.y)*.08;ret.y=y; // rollt nach unten, dreht sich mit
  if(k>=1)ret.phase='rack';
 }
 else if(ret.phase==='pick'&&++ret.t>=PICK_STEPS)ret.phase='held';
 else if(ret.phase==='drop'&&dropBall(++ret.t).done)ret.phase='held';
}
/* Lage der fallenden Kugel nach t Schritten: {x, y, h, s, hits, done} */
function dropBall(t){
 const {lift:L,fall:F,hop1:B1,hop2:B2}=DROP,T=F+B1+B2+DROP.roll,d=DROP_X-spotX,v=2*d/T; // v: Tempo beim Loslassen
 /* bisherige Aufschläge (Fall, dann die zwei Hüpfer) mit Alter a und Stärke w */
 const hits=t=>[F,F+B1,F+B1+B2].map((at,i)=>({a:t-at,w:DROP_HIT[i]})).filter(h=>h.a>=0);
 if(t<L){
  /* anheben und hinübertragen: aus der Ruhe heraus, beim Loslassen schon mit dem Tempo v (dreht sich in der Hand nicht) */
  const k=t/L,e=k*k*(3-2*k),x=RET_X+(DROP_X-RET_X)*e-v*L*(k*k*k-k*k);
  return {x,y:RET_RACK_Y+(BALL_Y-RET_RACK_Y)*e,h:Math.sin(Math.PI/2*Math.min(1,k*1.6)),s:d/BR};
 }
 t-=L;
 /* seitwärts: gleichmässig langsamer bis zum Platz; die Drehung endet genau in der Grundstellung */
 const k=Math.min(1,t/T),x=DROP_X-d*(1-(1-k)**2),hop=(u,a)=>a*4*u*(1-u);
 /* Höhe: fallen, aufschlagen, zweimal nachhüpfen, dann rollen */
 const h=t<F?1-(t/F)**2:t<F+B1?hop((t-F)/B1,DROP_HOPS[0]):t<F+B1+B2?hop((t-F-B1)/B2,DROP_HOPS[1]):0;
 return {x,y:BALL_Y,h,s:(x-spotX)/BR,hits:hits(t),done:k>=1};
}
/* Kugel aus der Mulde (oder von dort, wo sie gezogen wurde) an ihren Platz auf der Bahn legen */
function placeBall(x,from){
 setSpot(x);
 ret.phase=from||REDUCED?'pick':'drop';ret.t=0;ret.fx=from?from.x:RET_X;ret.fy=from?from.y:RET_RACK_Y;
}
const inRack=p=>ret.phase==='rack'&&Math.hypot(p.x-RET_X,p.y-RET_RACK_Y)<GRAB;
/* Kugel liegt auf der Bahn oder ist auf dem Weg dorthin */
const ballPlaced=()=>ret.phase==='held'||ret.phase==='pick'||ret.phase==='drop';

function drawReturn(){
 ctx.save();
 /* Schiene mit zwei Laufleisten */
 ctx.fillStyle='#141a33';ctx.fillRect(RET_X-17,RET_HOOD_Y-4,34,H-RET_HOOD_Y+4);
 ctx.fillStyle='rgba(255,255,255,.08)';ctx.fillRect(RET_X-12,RET_HOOD_Y,2,H-RET_HOOD_Y);ctx.fillRect(RET_X+10,RET_HOOD_Y,2,H-RET_HOOD_Y);
 /* Mulde */
 ctx.fillStyle='rgba(0,0,0,.35)';ctx.beginPath();ctx.ellipse(RET_X,RET_RACK_Y+4,15,9,0,0,7);ctx.fill();
 /* Kugel im Rücklauf */
 if(ret.phase==='roll'||(ret.phase==='rack'&&!grabbed))drawBallAt({x:RET_X,y:ret.y,a:ret.a,g:false});
 /* Haube: die Kugel taucht darunter auf */
 const top=RET_HOOD_Y-30,hg=ctx.createLinearGradient(0,top,0,RET_HOOD_Y+14);
 hg.addColorStop(0,'#2b3360');hg.addColorStop(1,'#1b2142');
 ctx.fillStyle=hg;
 ctx.beginPath();ctx.moveTo(RET_X-19,RET_HOOD_Y+14);ctx.lineTo(RET_X-19,top+12);
 ctx.quadraticCurveTo(RET_X-19,top,RET_X,top);ctx.quadraticCurveTo(RET_X+19,top,RET_X+19,top+12);
 ctx.lineTo(RET_X+19,RET_HOOD_Y+14);ctx.closePath();ctx.fill();
 ctx.fillStyle='#ff7a1a';ctx.fillRect(RET_X-19,RET_HOOD_Y+12,38,2);
 ctx.restore();
}

/* ========== Hauptschleife ==========
   Fester Physik-Takt (60/s), unabhängig von der Bildrate: fehlen Bilder, werden Schritte nachgeholt */

const STEP=1000/60;
let acc=0,last=0;
/* Bahn nicht zu sehen (weggescrollt, auf dem Handy nicht im Vollbild, Tab im Hintergrund): Spiel pausiert */
let visible=true;
if('IntersectionObserver' in window)new IntersectionObserver(es=>{visible=es[es.length-1].isIntersecting}).observe(canvas);
function loop(ts){
 if(visible&&!document.hidden&&last){
  acc+=Math.min(ts-last,250);
  let k=0;
  while(acc>=STEP&&k<15){step();acc-=STEP;k++}
  if(k===15)acc=0;
  draw();updateMeter();
 }
 last=ts;
 requestAnimationFrame(loop);
}

/* ========== Eingabe ==========
   Kugel holen: Nach jedem Wurf liegt sie im Rücklauf. Ein Klick darauf lässt sie in die Mitte der Bahn fallen,
   anfassen und auf die Bahn ziehen legt sie an die gewünschte Stelle. Auf der Bahn lässt sie sich seitlich verschieben,
   Doppeltipp stellt sie zurück in die Mitte.
   Werfen (Schieben): Irgendwo auf der Bahn drücken und nach vorne ziehen. Die Kugel zielt in die Zugrichtung
   (nach links gezogen = nach links), die Länge des Zugs bestimmt die Wucht. Ein Pfeil zeigt Richtung und Wucht,
   bei viel Wucht zittert er. Loslassen wirft, zu kurz gezogen = abgebrochen.
   Zielwasser: Klick auf die Harasse links trinkt (geht auch, während der Pinsetter arbeitet; ein Bier pro Wurf).
   Gespielt wird mit Maus oder Touch, eine Tastatursteuerung gibt es bewusst nicht. */

const powerFill=$('pf'),powerValue=$('pv');
/* Im Balken: beim Ziehen das Tempo, erst wenn wirklich aufgezogen wird (wie beim Loslassen: genug weit nach vorne).
   Ob geworfen werden kann, zeigt die Kugel (zurück aus dem Rücklauf). Nur bei Änderungen ins DOM schreiben. */
let meterP=-1;
const updateMeter=()=>{
 const p=pushLevel();if(p===meterP)return;meterP=p;
 powerFill.style.width=p*100+'%';
 powerValue.textContent=p?Math.round(speed(p)*KMH)+' km/h':'';
};
/* Wucht 0–1 → Tempo der Kugel */
const speed=p=>TUNING.speedMin+(TUNING.speedMax-TUNING.speedMin)*p;
/* nach Spielende: erster Klick/Tipp schliesst die Meldung und startet ein neues Spiel, wirft aber nicht */
const restart=()=>{newGame();clearMessages()};

let push=null;    // {sx,sy,x,y,t,phase} solange gezogen wird (Bahn-Koordinaten)
let spotX=MID;    // Startposition der Kugel
let moving=null;  // {dx} solange die Kugel auf der Bahn verschoben wird
let grabbed=null; // {x,y,moved} solange die Kugel aus dem Rücklauf geholt wird
let lastBallTap=0;
const setSpot=x=>{spotX=clamp(x,SPOT_MIN,SPOT_MAX)};
const onBall=p=>ret.phase==='held'&&Math.hypot(p.x-spotX,p.y-BALL_Y)<GRAB;
const onBeer=p=>p.x>CRATE.x+CRATE_HIT.l&&p.x<CRATE.x+CRATE_HIT.r&&p.y>CRATE.y+CRATE_HIT.t&&p.y<CRATE.y+CRATE_HIT.b;
const toLane=e=>{const r=canvas.getBoundingClientRect();return {x:(e.clientX-r.left)/r.width*W,y:(e.clientY-r.top)/r.height*H}};
/* Kugel liegt bereit, solange geworfen werden kann */
function handBall(){
 if(grabbed)return {x:grabbed.x,y:grabbed.y,a:0,g:false};
 if(ret.phase==='held')return {x:spotX,y:BALL_Y,a:0,g:false};
 if(ret.phase==='drop')return {...dropBall(ret.t),a:0,g:false};
 if(ret.phase==='pick'){
  /* an den Platz gleiten, aus der Mulde mit kleinem Bogen */
  const k=ret.t/PICK_STEPS,e=k*k*(3-2*k),arc=ret.fx===RET_X&&ret.fy===RET_RACK_Y?14:0;
  return {x:ret.fx+(spotX-ret.fx)*e,y:ret.fy+(BALL_Y-ret.fy)*e-arc*Math.sin(Math.PI*k),a:0,g:false};
 }
 return null;
}
/* Zug: Wucht p (0–1) und Ziel-x; null, solange nicht nach vorne gezogen.
   fx: seitlich (rechts positiv), fy: nach vorne (positiv) */
function pushShot(){
 const fx=push.x-push.sx,fy=push.sy-push.y,len=Math.hypot(fx,fy);
 if(fy<=0||len<TUNING.pushMin)return null;
 const p=Math.min(1,len/TUNING.pushLen);
 /* Zittern (wächst mit der Wucht, Zielwasser macht es schwächer oder stärker) und Schwanken (zu viel Bier) */
 const t=(performance.now()-push.t)/1000+push.phase;
 const tx=spotX+fx/fy*(BALL_Y-HEAD_Y)*TUNING.pushAim+P.wobble(p,t,beer.H)+swayX();
 return {p,tx:clamp(tx,TARGET_MIN,TARGET_MAX)};
}
const pushLevel=()=>{const s=push&&pushShot();return s?s.p:0};
function pushRelease(){
 const s=pushShot();push=null;
 if(s)throwBall(s.tx,speed(s.p));
}
/* ---------- Spielanleitung (Info-Knopf) ----------
   Klick oder Tipp öffnet und schliesst, mit der Maus öffnet auch Darüberfahren.
   Escape oder ein Klick auf die Anleitung oder daneben schliesst. Beim ersten Besuch zeigt stattdessen die Einführung den ersten Wurf. */
const infoBtn=document.querySelector('.hint .info'),howto=$('howto');
let howtoPinned=false; // per Klick geöffnet (bleibt offen, bis man schliesst)
function setHowto(open,pinned){
 howto.classList.toggle('open',open);infoBtn.setAttribute('aria-expanded',String(open));howtoPinned=open&&pinned;
}
if(infoBtn&&howto){
 infoBtn.addEventListener('click',()=>setHowto(!howtoPinned,true));
 infoBtn.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse'&&!howtoPinned)setHowto(true,false)});
 infoBtn.addEventListener('pointerleave',e=>{if(e.pointerType==='mouse'&&!howtoPinned)setHowto(false,false)});
 /* Klick oder Tipp auf die Anleitung oder daneben schliesst sie. Auf der Bahn löst dieser Klick nichts weiter aus
    (kein Wurf, Kugel wird nicht geholt), darum schon in der Capture-Phase abfangen. Der Info-Knopf schaltet selbst um. */
 document.addEventListener('pointerdown',e=>{
  if(!howto.classList.contains('open')||infoBtn.contains(e.target))return;
  setHowto(false,false);
  if(laneWrap.contains(e.target)){e.stopPropagation();e.preventDefault()}
 },true);
 /* Escape schliesst nur die Anleitung (nicht gleich das ganze Spiel auf dem Handy) */
 addEventListener('keydown',e=>{
  if(e.key==='Escape'&&howto.classList.contains('open')){e.stopPropagation();setHowto(false,false)}
 },true);
}

/* ---------- Einführung beim ersten Wurf ----------
   Wer zum ersten Mal kommt, wird zuerst gefragt (hallo): Einführung starten oder nicht. Ohne fallen die Grundschritte weg
   (HGTour.skip), der Zielwasser-Hinweis kommt trotzdem. Wirft jemand, ohne zu antworten, gilt das als Nein.
   Statt einer Anleitung zum Lesen zeigt die Bahn Schritt für Schritt, was zu tun ist: Kugel holen, Übungswurf (zählt nicht,
   danach ein frisches Rack), zum Schluss gross „Los geht's!“ (los).
   Danach, im ersten Spiel nach dem ersten Frame, einmal der Zielwasser-Hinweis (bier; ein Tipp auf die Bahn schliesst ihn).
   Ein Schritt ist dran, bis man es gemacht hat (done, auch wenn man es schon vorher getan hat), und zu sehen, sobald er passt
   (ready). Dazu ein Zettel (#tour) mit Pfeil auf die Stelle und auf der Bahn ein pulsierender Ring bzw. die Wisch-Geste (drawTour).
   Danach gibt es bewusst kein Überspringen mehr. Welche Schritte jemand noch sehen soll und was gespeichert wird, entscheidet HGTour (tour.js).
   Texte: content.json, einfuehrung */
const tourBox=$('tour');
const tour={steps:[],i:0,seen:[],on:false,shown:false,t:0,at:0,dur:0,throws:0,shownThrows:0,ans:null}; // t: Schritte, seit der Schritt dran ist,
                       // at: t beim Zeigen, dur: Dauer des Sterns (Schritte), ans: geklickter Knopf ('ja' oder 'nein')
const tourBtns=tourBox?[...tourBox.querySelectorAll('button')]:[];
/* btn: Knöpfe auf dem Zettel [Antwort, Kennung des Texts in content.json], end: beim Erledigen */
const TOUR_STEPS={
 hallo:{ready:()=>true,done:()=>tour.ans||throws>tour.throws,btn:[['ja','ja'],['nein','nein']],end:()=>{
  if(tour.ans==='ja'){practice=!throws;return} /* Übungswurf nur, wenn noch nicht geworfen wurde */
  const p=HGTour.skip(tour.seen);tour.steps=[tour.steps[tour.i],...p.steps];tour.seen=p.seen}},
 kugel:{ready:()=>ret.phase==='rack'&&!grabbed,done:()=>ballPlaced()},
 wurf:{ready:()=>state===READY&&ballPlaced()&&!push,done:()=>throws>tour.throws,swipe:true},
 /* Zielwasser: kein Teil der Einführung, sondern ein Hinweis im ersten Spiel, sobald der erste Frame gespielt ist
    (BEER_TIP_FRAME), schon während der Pinsetter arbeitet. Erledigt mit einem Bier (auch schon vorher), einem Tipp auf die Bahn
    oder dem nächsten Wurf, beides erst, wenn er TOUR_TAP_MIN_MS zu sehen war (sonst schliesst ihn gleich der Griff zur Kugel;
    nach einem zu schnellen Wurf kommt er noch einmal) */
 bier:{ready:()=>state!==ROLLING&&!msgOpen&&!hintTimer&&!beer.act&&frameNo>=BEER_TIP_FRAME&&!gameOver&&!overlay.querySelector('svg'),
  done:()=>beer.locked||tour.ans==='weg'||tour.shown&&throws>tour.shownThrows&&tourLong()},
 /* Abschluss als Comic-Stern statt Zettel: sobald nach dem Übungswurf das neue Rack steht; nicht über einem Hinweis (z.B. vom
    Bier). Bis er TOUR_TAP_MIN_MS zu sehen war, wartet READY (tourHolds), sonst wischt ihn der erste Wurf gleich weg.
    Weg nach der Zeit, beim Tipp auf die Bahn oder beim Werfen */
 los:{ready:()=>state!==ROLLING&&reset===RESET_NONE&&!hintTimer&&!beer.act,done:()=>tour.shown&&(tour.t-tour.at>tour.dur||throws>tour.throws),star:true}
};
const TOUR_TEXT={hallo:['Na? Zum ersten Mal hier?','Soll ich dir kurz zeigen, wie hier gebowlt wird?'],
 ja:'Kurze Einführung starten',nein:'Nein danke, ich weiss, was zu tun ist',kugel:['Kugel holen','Tipp auf die Kugel.'],wurf:['Das ist eine Übung','Vor der weissen Linie drücken, nach vorne ziehen, loslassen.'],
 los:['Los geht\'s!','Ab jetzt zählt jeder Wurf.'],bier:['Zielwasser','Ein Bier zwischendurch? Jedes Bier kann deine Zielgenauigkeit verbessern, aber auch verschlechtern.']};
const tourAt=id=>tour.on&&tour.steps[tour.i]&&tour.steps[tour.i].id===id;
/* hält READY zurück, bis der Stern „Los geht's!“ lange genug zu sehen war */
const tourLong=()=>tour.shown&&tour.t-tour.at>=TOUR_TAP_MIN_MS/STEP; /* der Zettel bzw. Stern ist lange genug zu sehen */
const tourHolds=()=>tourAt('los')&&!tourLong();
const saveTour=v=>{try{localStorage.setItem(HGTour.KEY,v)}catch(_){}};
function startTour(){
 if(TEST||!window.HGTour||!tourBox)return;
 let stored=null,old=false;
 try{stored=localStorage.getItem(HGTour.KEY);old=HGTour.OLD_KEYS.some(k=>localStorage.getItem(k)!==null)}catch(_){}
 const p=HGTour.plan(stored,old);
 Object.assign(tour,{steps:p.steps,seen:p.seen,i:0,t:0,throws,shown:false,on:p.steps.length>0});
 /* Übungswurf: wer die Grundschritte ohne vorherige Frage bekommt (angebrochene Einführung), sonst erst nach „ja“ (hallo) */
 practice=!throws&&p.steps.some(x=>x.id==='wurf')&&!p.steps.some(x=>x.id==='hallo');
 saveTour(p.seen.join(','));
}
function showTour(s){
 const [a,b]=Array.isArray(einf[s.id])?einf[s.id]:TOUR_TEXT[s.id];
 tour.shown=true;tour.at=tour.t;tour.shownThrows=throws;
 if(TOUR_STEPS[s.id].star){comicTitle('los',a,b);tour.dur=(MSG_MS.big[0]+b.length*MSG_MS.big[1])/STEP;return}
 tourBox.querySelector('b').textContent=s.neu?(einf.neu||'Neu')+': '+a:a;
 tourBox.querySelector('span').textContent=b;
 const bt=TOUR_STEPS[s.id].btn||[];
 tourBtns.forEach((x,i)=>{const k=bt[i];x.hidden=!k;if(!k)return;x.dataset.ans=k[0];x.textContent=typeof einf[k[1]]==='string'?einf[k[1]]:TOUR_TEXT[k[1]]});
 placeTour(s);
 tourBox.classList.add('on');
}
/* Zettel an seine Stelle (in % der Bahn, damit es bei jeder Grösse passt). Ragt er hinaus (kleiner Bildschirm), schieben
   --dx/--dy ihn zurück, der Pfeil bleibt an der Stelle (CSS). Gemessen wird nur, wenn sich die Stelle ändert */
let tourPos='';
function placeTour(s){
 const a=TOUR_TIP[s.id](),k=a.side+a.x+','+a.y+','+canvas.clientWidth;if(k===tourPos&&tourBox.classList.contains('on'))return;tourPos=k;
 const st=tourBox.style;tourBox.dataset.side=a.side;st.left=a.x/W*100+'%';st.top=a.y/H*100+'%';st.setProperty('--dx','0px');st.setProperty('--dy','0px');
 if(a.side==='c')return;
 const b=tourBox.getBoundingClientRect(),l=canvas.getBoundingClientRect(),e=TOUR_EDGE,
  fit=(lo,hi,min,max)=>lo<min?min-lo:hi>max?max-hi:0;
 if(a.side==='t')st.setProperty('--dx',fit(b.left,b.right,l.left+e,l.right-e)+'px');
 else st.setProperty('--dy',fit(b.top,b.bottom,l.top+e,l.bottom-e)+'px');
}
function hideTour(){tourBox.classList.remove('on');tour.shown=false}
function endTour(){tour.on=false;hideTour()}
/* jeden Schritt (im Spiel-Takt, also nur, solange die Bahn zu sehen ist) */
function moveTour(){
 const s=tour.on&&tour.steps[tour.i];if(!s)return;
 const d=TOUR_STEPS[s.id];tour.t++;
 if(d.done()){
  if(d.end)d.end();
  saveTour(HGTour.mark(tour.seen,s.id));
  if(d.star)hideOverlays();
  Object.assign(tour,{i:tour.i+1,t:0,throws,ans:null});hideTour();
  if(tour.i>=tour.steps.length)endTour();
  return;
 }
 if(d.star&&tour.shown)return; /* der Stern bleibt, bis er fertig ist */
 const r=d.ready();
 if(r&&!tour.shown)showTour(s);else if(!r&&tour.shown)hideTour();
 else if(r&&s.id==='wurf')placeTour(s); /* folgt der verschobenen Kugel */
}
/* Knöpfe auf dem Zettel: Antwort auf die Frage (hallo). Den Zielwasser-Hinweis schliesst ein Tipp auf die Bahn (pointerdown) */
tourBtns.forEach(x=>x.addEventListener('click',()=>{tour.ans=x.dataset.ans}));
/* Start, sobald die Bahn zu sehen ist und ihr Licht angesprungen ist (site.js nimmt dann lane-off weg) */
if(tourBox&&'IntersectionObserver' in window){
 const root=document.documentElement,lit=()=>!root.classList.contains('lane-off');
 const io=new IntersectionObserver(es=>{
  if(!es.some(x=>x.isIntersecting))return;
  io.disconnect();
  if(lit()){setTimeout(startTour,TOUR_DELAY_MS);return}
  const mo=new MutationObserver(()=>{if(lit()){mo.disconnect();setTimeout(startTour,TOUR_DELAY_MS)}});
  mo.observe(root,{attributes:true,attributeFilter:['class']});
 },{threshold:.6});
 io.observe(canvas);
}

canvas.addEventListener('pointerdown',e=>{
 /* Kugel holen und auf der Bahn verschieben geht schon, während der Pinsetter noch arbeitet;
    werfen erst, wenn alles bereit ist. Nach dem letzten Wurf nicht: erst kommt die Endwertung */
 const p=toLane(e),busy=state!==READY,hintOpen=hintTimer>0;
 /* Zielwasser-Hinweis: Tipp auf den Zettel oder daneben schliesst ihn (Tipp auf die Harasse: trinken). Solange er steht,
    meint ein Tipp ihn, nicht die Bahn: dann kein Hinweis zur fehlenden Kugel */
 const beerTip=tourAt('bier')&&tour.shown;
 if(beerTip&&!onBeer(p)&&tourLong())tour.ans='weg';
 if(busy&&(gameOver||!inRack(p)&&!onBall(p)&&!onBeer(p)))return;
 e.preventDefault();
 if(!busy&&gameOver){restart();return}
 /* Harasse: Bier nehmen (oder Spruch, wenn schon getrunken bzw. leer) */
 if(onBeer(p)){drink(p);return}
 try{canvas.setPointerCapture(e.pointerId)}catch(_){}
 if(!busy)clearMessages();
 /* Kugel aus dem Rücklauf holen */
 if(inRack(p)){grabbed={x:p.x,y:p.y,sx:p.x,sy:p.y,moved:false};return}
 /* noch keine Kugel auf der Bahn: Spruch als Hinweis. Stand er noch, hat der Klick ihn nur geschlossen */
 if(!ballPlaced()){
  if(!hintOpen&&!tourAt('kugel')&&!beerTip)hint('Kugel',say('keinekugel')||'Zuerst die Kugel aus dem Rücklauf rechts holen.');
  return;
 }
 if(onBall(p)){
  /* Doppeltipp: zurück in die Mitte */
  if(performance.now()-lastBallTap<DOUBLE_TAP_MS){setSpot(MID);lastBallTap=0;return}
  lastBallTap=performance.now();
  moving={dx:p.x-spotX};return;
 }
 /* sonst: Zug zum Werfen beginnen */
 push={sx:p.x,sy:p.y,x:p.x,y:p.y,t:performance.now(),phase:Math.random()*100};
});
canvas.addEventListener('pointermove',e=>{
 if(push)Object.assign(push,toLane(e));
 else if(grabbed){
  const p=toLane(e);grabbed.x=p.x;grabbed.y=p.y;
  if(Math.hypot(p.x-grabbed.sx,p.y-grabbed.sy)>GRAB_MOVE)grabbed.moved=true;
 }
 else if(moving)setSpot(toLane(e).x-moving.dx);
 else if(e.pointerType==='mouse'){const p=toLane(e);canvas.style.cursor=gameOver&&state!==READY?'':onBall(p)||inRack(p)?'grab':onBeer(p)?'pointer':''}
});
canvas.addEventListener('pointerup',e=>{
 if(grabbed){
  /* Klick = Mitte, gezogen = dort, wo losgelassen (seitlich auf die Bahn begrenzt) */
  const g=grabbed;grabbed=null;
  placeBall(g.moved?g.x:MID,g.moved?g:null);return;
 }
 if(moving){moving=null;return}
 if(push){Object.assign(push,toLane(e));pushRelease()}
});
canvas.addEventListener('pointercancel',()=>{push=null;moving=null;grabbed=null});
laneWrap.addEventListener('pointerdown',dismiss);

/* ========== Start ========== */

lane.rack();
newGame();
requestAnimationFrame(loop);

/* ========== Nur lokal: direkt ans Spielende ==========
   Zum Ausprobieren von Abschluss-Stern und Teilen-Bild, ohne zehn Frames zu spielen (nur lokal: localhost,
   0.0.0.0 bzw. [::] wie von python3 -m http.server angezeigt, *.local und Adressen im eigenen Netz, z.B. fürs Handy):
   index.html?ende = zufälliges Spiel, ?ende=rekord = mit neuem Rekord, ?ende=300 = perfektes Spiel.
   Die gespeicherte Bestmarke bleibt unberührt. */
const LOCAL=/^(localhost|0\.0\.0\.0|\[::1?\]|127\.\d+\.\d+\.\d+|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+|.+\.local)$/;
const TEST=LOCAL.test(location.hostname)&&new URLSearchParams(location.search).get('ende');
const TEST_WAIT_MS=800;             // erst Inhalte, Schriften und Bahnlogo laden lassen
if(typeof TEST==="string"){
 /* Zufallsspiel, Würfe eher hoch (mehr Strikes und Spares als beim reinen Zufall) */
 const r=n=>TEST==='300'?n:Math.round(n*Math.sqrt(Math.random()));
 const testGame=()=>{
  const fr=[];
  for(let f=0;f<9;f++){const a=r(10);fr.push(a===10?[10]:[a,r(10-a)])}
  const a=r(10),b=r(a===10?10:10-a),t=[a,b];
  if(a===10||a+b===10)t.push(r(a===10&&b<10?10-b:10));
  fr.push(t);return fr;
 };
 (window.HG_CONTENT||Promise.resolve()).catch(()=>{}).then(()=>setTimeout(()=>{
  frames=testGame();frameNo=10;gameOver=true;finalScore=renderSheet();
  rekordAlt=TEST==='rekord'?Math.max(0,finalScore-1-Math.floor(Math.random()*30)):null;
  canvas.scrollIntoView({block:'center'});
  draw();showEnd();
 },TEST_WAIT_MS));
}
})();
