'use strict';
const http=require('node:http'), fs=require('node:fs'), path=require('node:path'), crypto=require('node:crypto');
    const TOTAL=6**8, fact=[1,1,2,6,24,120,720,5040,40320];
    const dice=n=>Array.from({length:n},()=>1+Math.floor(Math.random()*6));
    const counts=d=>Array.from({length:6},(_,i)=>d.filter(n=>n===i+1).length);
    const pattern=c=>c.filter(Boolean).sort((a,b)=>b-a).join(',');
    const hands=[
        {name:'Sisters',test:c=>pattern(c)==='2,2,1,1,1,1'},
        {name:'Twins',test:c=>pattern(c)==='3,2,1,1,1'},
        {name:'Triples',test:c=>pattern(c)==='3,1,1,1,1,1'},
        {name:'Triplets',test:c=>pattern(c)==='2,2,2,1,1'},
        {name:'Brothers',test:c=>pattern(c).startsWith('3,3,')},
        {name:'Four of a Kind',test:c=>Math.max(...c)===4},
        {name:'Five of a Kind',test:c=>Math.max(...c)===5},
        {name:'Six of a Kind',test:c=>Math.max(...c)===6},
        {name:'Small Straight',test:c=>[0,1,2].some(i=>c.slice(i,i+4).every(n=>n>0))},
        {name:'Regular Straight',test:c=>[0,1].some(i=>c.slice(i,i+5).every(n=>n>0))},
        {name:'Large Straight',test:c=>c.every(n=>n>0)}
    ];
    const definitions=[
        ['Exactly two pairs and four different single numbers.','1 1 2 2 3 4 5 6'],
        ['Exactly one triple, one pair and three different singles.','1 1 1 2 2 3 4 5'],
        ['Exactly one triple and five different singles.','1 1 1 2 3 4 5 6'],
        ['Exactly three pairs and two different singles.','1 1 2 2 3 3 4 5'],
        ['Two separate triples; the remaining two dice can be a pair or two different singles.','1 1 1 2 2 2 3 4'],
        ['The most repeated number occurs exactly four times.','1 1 1 1 2 3 4 5'],
        ['The most repeated number occurs exactly five times.','1 1 1 1 1 2 3 4'],
        ['The most repeated number occurs exactly six times.','1 1 1 1 1 1 2 3'],
        ['Contains any four consecutive numbers: 1–4, 2–5 or 3–6. Other dice can repeat.','1 2 3 4 4 4 6 6'],
        ['Contains 1–5 or 2–6. Other dice can repeat.','1 2 3 4 5 5 5 5'],
        ['Contains all six different numbers, 1–6. Other dice can repeat.','1 2 3 4 5 6 6 6']
    ];
    hands.forEach((h,i)=>{h.ways=0;[h.meaning,h.example]=definitions[i];});
    function enumerate(c,left) {
        if(c.length===5){
            const full=[...c,left], ways=fact[8]/full.reduce((a,n)=>a*fact[n],1);
            hands.forEach(h=>{if(h.test(full))h.ways+=ways;}); return;
        }
        for(let n=0;n<=left;n++)enumerate([...c,n],left-n);
    }
    enumerate([],8);
    hands.forEach(h=>{h.p=h.ways/TOTAL; h.min=100*Math.max(1,Math.ceil(0.005/h.p));});
    const split=(h,w)=>{const a=Math.round(w*h.p);return [a,w-a];};
    const money=c=>'$'+(c/100).toFixed(2);
    const signed=c=>(c>=0?'+':'−')+money(Math.abs(c));
const roll=n=>Array.from({length:n},()=>crypto.randomInt(1,7));
const rooms=new Map(), types=[['Bronze',3,500],['Silver',4,1500],['Gold',5,2500]];
const TURN=15000, KICK=60000, TICK=200, FEE=20;
const alive=p=>p&&!p.out&&p.cash>0;
function growth(r){if(r.mode!=='avalanche'||r.round<=5)return 0; if(r.round<=10)return 50*(r.round-5);return Math.min(1e12,Math.round(250*1.25**(r.round-10)));}
function min(r,h){return h.min+growth(r);}
function log(r,message,values){r.history.unshift({id:++r.serial,round:r.round,message,values});r.history.length=Math.min(100,r.history.length);}
function createPlayer(name){return {id:crypto.randomUUID(),token:crypto.randomBytes(24).toString('hex'),name:String(name||'Player').trim().slice(0,24)||'Player',cash:10000,skips:0,out:false,kicked:false};}
function createRoom(mode,name){if(rooms.size>=200)throw Error('Server full. Try again later.');let code;do{code=crypto.randomBytes(3).toString('hex').toUpperCase();}while(rooms.has(code));const p=createPlayer(name),r={code,mode:mode==='avalanche'?'avalanche':'og',players:[p],host:p.id,phase:'lobby',round:1,turn:0,turnId:0,started:0,charged:0,latePaid:0,history:[],serial:0,last:null,chests:types.map(([name,size,reward],i)=>({name,size,reward,active:i<2,removed:false,lock:roll(size)})),updated:Date.now(),result:''};rooms.set(code,r);return [r,p];}
function finish(r){const a=r.players.filter(alive);if(a.length>1&&!(r.mode==='og'&&r.round>10))return false;r.phase='finished';const best=Math.max(0,...a.map(p=>p.cash));const winners=a.filter(p=>p.cash===best);r.result=winners.length?winners.map(p=>p.name).join(' & ')+(winners.length>1?' tie with ':' wins with ')+money(best):'Draw: everyone is out.';log(r,r.result);return true;}
function events(r){if(r.mode!=='avalanche')return;const n=r.round,a=()=>r.players.filter(alive);if(n>=20&&(n-20)%5===0){const rate=Math.min(100,5*(1+Math.floor((n-20)/5)));log(r,'TAX '+rate+'%: '+a().map(p=>{const fee=Math.min(p.cash,Math.round(p.cash*rate/100));p.cash-=fee;return p.name+' −'+money(fee);}).join(' · '));}const removed={25:'Gold',35:'Silver',45:'Bronze'}[n];if(removed){const c=r.chests.find(c=>c.name===removed);c.active=false;c.removed=true;r.chests.filter(c=>!c.active&&!c.removed).forEach(c=>{c.active=true;c.lock=roll(c.size);});log(r,removed+' chest permanently removed.');}if(n>=30&&(n-30)%10===0)log(r,'BANK FEE: '+a().map(p=>{const fee=Math.min(p.cash,5000);p.cash-=fee;return p.name+' −'+money(fee);}).join(' · '));if(n>=50&&(n-50)%15===0&&a().length>1){const low=Math.min(...a().map(p=>p.cash)), tied=a().filter(p=>p.cash===low),p=tied[crypto.randomInt(tied.length)];p.cash=0;p.out=true;log(r,p.name+' eliminated as poorest player. '+money(low)+' to bank.');}}
function startTurn(r,now){r.started=now;r.charged=0;r.latePaid=0;r.turnId++;r.updated=now;}
function advance(r,now){if(finish(r))return;for(let i=0;i<r.players.length;i++){r.turn++;if(r.turn===r.players.length){r.turn=0;r.round++;if(finish(r))return;events(r);if(finish(r))return;}if(alive(r.players[r.turn])){startTurn(r,now);return;}}finish(r);}
function validBet(r,p,targets,h,w){if(!alive(p)||!h||!Number.isSafeInteger(w)||w<min(r,h)||(r.mode==='og'&&w%100!==0)||!Array.isArray(targets)||!targets.length||targets.length>2||new Set(targets).size!==targets.length)return false;const [a,b]=split(h,w);return a>0&&p.cash>=a*targets.length&&targets.every(id=>{const q=r.players.find(x=>x.id===id);return q!==p&&alive(q)&&q.cash>=b;});}
function hasBet(r,p){return hands.some(h=>r.players.some(q=>validBet(r,p,[q.id],h,min(r,h))));}
function settle(r,p,ids,h,w){const targets=ids.map(id=>r.players.find(q=>q.id===id)),v=roll(8),c=counts(v),[a,b]=split(h,w),won=h.test(c),before=p.cash;for(const q of targets){if(won){p.cash+=b;q.cash-=b;}else{p.cash-=a;q.cash+=a;}}const bonus=[];const opened=r.chests.filter(ch=>ch.active&&!ch.removed&&counts(ch.lock).every((n,i)=>c[i]>=n));for(const ch of opened){p.cash+=ch.reward;bonus.push(ch.name+' +'+money(ch.reward));const waiting=r.chests.find(x=>!x.active&&!x.removed);if(waiting){ch.active=false;waiting.active=true;waiting.lock=roll(waiting.size);}else ch.lock=roll(ch.size);}const max=Math.max(...c);if(max>=7){let reward=0;for(const q of (max===8?r.players.filter(q=>q!==p&&alive(q)):targets)){const half=Math.floor(q.cash/2);q.cash-=half;p.cash+=half;reward+=half;}bonus.push((max===8?'RISKROLL!':'SEVEN!')+' +'+money(reward));}p.skips=0;r.last={name:p.name,values:v};log(r,p.name+' vs '+targets.map(q=>q.name).join(' & ')+' | '+h.name+' | '+money(w)+' per pot | '+(won?'WON':'LOST')+' | '+signed(p.cash-before)+' net'+(bonus.length?' | '+bonus.join(' · '):''),v);}
function tick(r,now=Date.now()){if(r.phase!=='playing')return;const p=r.players[r.turn],elapsed=now-r.started;const ticks=Math.max(0,Math.floor((Math.min(elapsed,KICK)-TURN)/TICK));const delta=ticks-r.charged;if(delta>0){const paid=Math.min(p.cash,delta*FEE);p.cash-=paid;r.latePaid+=paid;r.charged=ticks;}if(elapsed>=KICK){p.out=true;p.kicked=true;log(r,p.name+' kicked to lobby after 60 seconds. Late-turn fees: '+money(r.latePaid)+'; remaining balance forfeited.');p.cash=0;advance(r,now);}}
function state(r,p,now=Date.now()){return {code:r.code,mode:r.mode,phase:r.phase,host:r.host,you:p.id,round:r.round,turn:r.players[r.turn]?.id,turnId:r.turnId,started:r.started,now,charged:r.charged,latePaid:r.latePaid,result:r.result,players:r.players.map(({id,name,cash,out,kicked,skips})=>({id,name,cash,out,kicked,skips})),chests:r.chests.map(c=>({...c,lock:c.active?c.lock:[]})),last:r.last,history:r.history,hands:hands.map(h=>({name:h.name,meaning:h.meaning,example:h.example,p:h.p,min:min(r,h)})),canSkip:p.skips<2||!hasBet(r,p)};}
function action(body,now=Date.now()){
 const op=body.op;
 if(op==='create'){const [r,p]=createRoom(body.mode,body.name);return {token:p.token,state:state(r,p,now)};}
 const r=rooms.get(String(body.code||'').toUpperCase());if(!r)throw Error('Room not found. Check the room code.');
 if(op==='join'){if(r.phase!=='lobby'||r.players.length>=8)throw Error('Room is full or already started.');const p=createPlayer(body.name);r.players.push(p);r.updated=now;return {token:p.token,state:state(r,p,now)};}
 const p=r.players.find(p=>p.token===body.token);if(!p)throw Error('Session not found. Rejoin the lobby.');r.updated=now;tick(r,now);
 if(op==='state')return {state:state(r,p,now)};
 if(op==='leave'){p.kicked=true;p.out=true;p.cash=0;if(r.phase==='lobby'){r.players=r.players.filter(x=>x!==p);if(r.host===p.id)r.host=r.players[0]?.id;if(!r.players.length)rooms.delete(r.code);}else if(r.phase==='playing'){log(r,p.name+' left.');if(r.players[r.turn]===p)advance(r,now);else finish(r);}return {left:true};}
 if(op==='start'){if(r.phase!=='lobby'||p.id!==r.host||r.players.length<2)throw Error('Host needs at least two players.');r.phase='playing';startTurn(r,now);return {state:state(r,p,now)};}
 if(r.phase!=='playing'||r.players[r.turn]!==p||!alive(p)||body.turnId!==r.turnId)throw Error('Not your active turn.');
 if(op==='roll'){const h=hands[body.hand];if(!Number.isInteger(body.hand)||!validBet(r,p,body.targets,h,body.wager))throw Error('Choose an affordable, legal bet.');settle(r,p,body.targets,h,body.wager);advance(r,now);}
 else if(op==='skip'){if(p.skips>=2&&hasBet(r,p))throw Error('You must bet this turn.');if(hasBet(r,p))p.skips++;log(r,p.name+' skipped.');advance(r,now);}
 else throw Error('Unknown action.');return {state:state(r,p,now)};
}
const files={'/':'index.html','/index.html':'index.html','/solo.html':'solo.html','/online.html':'online.html'};
const server=http.createServer(async(req,res)=>{res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');try{const url=new URL(req.url,'http://localhost');if(req.method==='GET'&&files[url.pathname]){res.setHeader('Content-Type','text/html; charset=utf-8');return res.end(fs.readFileSync(path.join(__dirname,files[url.pathname])));}if(req.method==='GET'&&url.pathname==='/health'){return res.end('ok');}if(req.method!=='POST'||url.pathname!=='/api'){res.statusCode=404;return res.end('Not found');}let raw='';for await(const chunk of req){raw+=chunk;if(raw.length>8192){res.statusCode=413;return res.end('Too large');}}const data=action(JSON.parse(raw));res.setHeader('Content-Type','application/json');res.end(JSON.stringify(data));}catch(e){res.statusCode=400;res.setHeader('Content-Type','application/json');res.end(JSON.stringify({error:e.message}));}});
if(require.main===module){setInterval(()=>{const now=Date.now();for(const [code,r] of rooms){if(now-r.updated>7200000){rooms.delete(code);continue;}tick(r,now);}},50).unref();server.listen(Number(process.env.PORT)||10000,'0.0.0.0',()=>console.log('RiskRoll online'));}
module.exports={action,rooms,tick,server,TURN,KICK,TICK,FEE};
