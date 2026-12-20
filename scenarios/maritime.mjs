import assert from 'node:assert/strict'
import {cranePlan,craneSpec} from '../rules/rover.mjs'
import {voyagePorts,coastalCourse,installCrane,flow,sailing,output,order,labor,charter,freight} from '../rules/maritime.mjs'
import {list,prepare,runPlant,use} from '../rules/index.mjs'
import {outpostPlan,dispatchOutpost,mineReports,programLine,readMeter} from '../rules/production.mjs'
import {deckStatus,handleDeck} from '../rules/maritime.mjs'
{
 const home={id:0,tier:0,owner:0,radius:27,x:0,z:-130,ore:18,empty:{}}
 const a={id:1,tier:2,owner:0,radius:25,x:0,z:-272,ore:40,empty:{}}
 const islands=[home,a],p={id:7},c={id:0,leader:7,known:[1,3],built:[],hulls:[],stock:[60,40,20,0,0],food:10,robots:0,jobs:[1,0,0,0],treaties:[],tools:[]}
 prepare(c)
 const height=(a,x,z)=>a.radius-Math.hypot(x-a.x,z-a.z)
 const plan=(revision,options={})=>dispatchOutpost(c,p,a,{revision,mask:7,turn:0,...options},list,[c],height)
 const layout=outpostPlan(a,7,0,list)
 assert.deepEqual(layout.cost,[13,10,7])
 c.built.push(layout.sites[2])
 assert.match(plan(0),/occupied/)
 assert.equal(c.sites.length,0)
 c.built.pop()
 assert.match(plan(0,{mask:64}),/Invalid/)
 assert.deepEqual(c.stock,[60,40,20,0,0])
 assert.equal(plan(0),undefined)
 assert.match(plan(0),/changed/)
 let t=0,sailed=false
 function advance(){
 labor(c,.05,t+=.05,islands,()=>home,height)
 sailed||=c.hands.some(w=>w.boat)
 }
 c.gov.strike=1
 advance();assert.equal(c.hands[0].task,'On strike')
 while(!c.completed&&t<180)advance()
 assert.ok(sailed&&c.completed===1)
 assert.equal(plan(1,{cancel:true}),undefined)
 assert.match(plan(1,{cancel:true}),/changed/)
 assert.deepEqual(c.stock,[55,38,18,0,0])
 assert.equal(plan(2,{mask:6}),undefined)
 while(c.sites.length&&t<240)advance()
 assert.equal(c.completed,3)
 const monster={x:a.x,z:a.z,hp:30,island:1}
 for(let i=0;i<10;i++)runPlant(c,{t:t+=6,islands,group:[],monsters:[monster],dist:(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)})
 assert.ok(monster.hp<=0&&c.wharves[1]>=8)
 assert.equal(charter(c,a,islands),undefined)
 for(let i=0;i<40000&&!c.routes[0].deliveries;i++)freight(c,1/120,islands)
 assert.ok(c.stock[2]>13&&c.routes[0].deliveries===1)
 console.log('PASS outpost layout, strike, sail, partial refund, defense and ore delivery')
}

{
 const home={id:0,tier:0,owner:0,radius:27,x:0,z:-130,ore:18}
 const mine={id:1,tier:2,owner:0,radius:25,x:0,z:-272,ore:40}
 const ports=[home,mine]
 const crew={id:0,leader:7,known:[1,3],built:[],hulls:[],stock:[60,40,20,0,0],food:10,robots:3,treaties:[]}
 prepare(crew)
 const p={id:7,crew:0,x:0,z:mine.z,face:0,mode:0,kit:{anchor:true}}
 const guardian={x:2,z:mine.z,hp:30,island:1}
 const ctx={c:crew,p,islands:ports,a:mine,height:2,dist:(a,b)=>Math.hypot(a.x-b.x,a.z-b.z),monsters:[guardian],group:[p],t:0}
 const tick=()=>{ctx.t+=6;runPlant(crew,ctx)}
 const build=(kind,x)=>{p.x=x;assert.equal(use(kind,ctx),'')}
 build('quarry',0);build('charger',3)
 const [drill,charger]=crew.built
 const original=crew.stock[2]
 tick()
 assert.equal(drill.wait,'monster nearby')
 assert.equal(readMeter(crew,'mine alarms'),1)
 assert.equal(mine.ore,40)
 assert.equal(use('sanctuary',{...ctx,p:{...p,id:8}}),'Elected leader only')
 assert.equal(use('sanctuary',ctx),'')
 assert.match(use('sanctuary',ctx),/already active/)
 assert.equal(crew.food,5)
 tick()
 assert.equal(drill.wait,'needs 2 power')
 build('windmill',-5);build('tower',6)
 tick()
 assert.equal(guardian.hp,30)
 assert.equal(crew.wharves[1],4)
 assert.equal(crew.stock[2],original-5)
 assert.equal(crew.mill.used,4)
 assert.equal(mineReports(crew,ports)[0].mined,4)
 const before=crew.stock[2]
 ctx.t=crew.gov.peace
 assert.equal(programLine(crew,p,20,{gate:18,inputs:[['mine alarms','>=',1],['ashore','<',32]]},0),'')
 tick()
 assert.equal(guardian.hp,8);assert.equal(crew.mill.used,1)
 assert.equal(crew.wharves[1],4)
 tick()
 assert.ok(guardian.hp<=0&&guardian.at>ctx.t)
 assert.equal(drill.mined,1)
 assert.equal(readMeter(crew,'mine alarms'),1)
 tick();assert.equal(readMeter(crew,'mine alarms'),0)
 for(let i=0;i<7;i++)tick()
 assert.equal(crew.wharves[1],32);assert.equal(mine.ore,8)
 assert.equal(crew.mill.used,0);assert.equal(charger.wait,'wharf full')
 assert.equal(crew.stock[2],before)
 console.log('PASS safe mine, sanctuary costs, two-machine alarm, tower circuit, energy and full wharf')
 assert.equal(charter(crew,mine,ports),undefined)
 const boat=crew.routes[0];boat.reserve=32
 const manual={id:1,driver:7,type:1}
 crew.hulls.push(manual);p.hull=manual;p.x=0;p.z=mine.z+28
 const load={task:'load',side:0,id:1,revision:0,island:1}
 assert.equal(deckStatus(crew,p,mine).loose,0)
 assert.equal(handleDeck(crew,p,mine,load),'No ore available here')
 assert.deepEqual(voyagePorts(crew,ports)[1],[1,0,false])
 boat.reserve=29
 assert.equal(handleDeck(crew,p,mine,load),undefined)
 assert.equal(crew.wharves[1],31)
 p.x=home.x;p.z=home.z+home.radius+2
 assert.equal(handleDeck(crew,p,home,{task:'unload',island:home.id,id:1,revision:1}),undefined)
 assert.equal(crew.stock[2],before+1)
 p.hull=null;crew.hulls.length=0
 Object.assign(boat,boat.end);delete boat.out
 for(let i=0;i<20000&&!boat.deliveries;i++){
 freight(crew,1/120,ports)
 assert.equal(mine.ore+crew.wharves[1]+boat.load+crew.stock[2]-before,40)
 }
 assert.equal(boat.deliveries,1);assert.equal(crew.stock[2],before+3)
 assert.equal(crew.wharves[1],29)
 tick();assert.equal(crew.wharves[1],32);assert.equal(charger.mined,2)
 const ally={id:1,wharves:{1:2}}
 p.x=mine.x;p.z=mine.z;p.partner=1;crew.treaties.push(1);ctx.crews=[crew,ally]
 boat.crane={hook:3,phase:.3,rate:.9};crew.wharves[1]-=3
 crew.hulls.push({type:6,island:mine.id})
 assert.match(use('cession',ctx),/rover home/)
 assert.equal(ally.wharves[1],2)
 crew.hulls.pop()
 assert.equal(use('cession',ctx),'')
 assert.match(use('cession',ctx),/controlled outpost/)
 assert.equal(ally.wharves[1],34);assert.equal(readMeter(crew,'ashore'),0)
 assert.equal(boat.crane.hook,0)
 assert.equal(mineReports(crew,ports)[0].owned,false)
 console.log('PASS outpost treaty transfers stored and suspended crates once and keeps rover access')
 tick()
 assert.equal(drill.wait,'claim lost');assert.equal(mine.ore,5)
 console.log('PASS manual pickup and wind shipment share a mine reserve, unload once and restart partial batches')
}
const f=flow(0,-164)
assert.ok(sailing(f,0,-1)>sailing(f,0,1))
assert.ok(sailing(flow(84,-164),0,-1)<sailing(flow(84,-164),0,1))
for(let x=-800;x<800;x+=8)for(let k of [13,23,24])assert.ok(output({x,z:x*2,k})>=1)
console.log('PASS trade wind direction and reliable tidal, wave and wind generation')
const islands=[0,-145,-287].map((z,id)=>({x:0,z,id,tier:id,radius:24,owner:0,ore:30,empty:{}}))
const c={id:0,jobs:[1,0,0,0],robots:0,food:10,built:[],tools:[],stock:[10,0,0,0,0],known:[1],treaties:[]}
prepare(c)
assert.equal(charter(c,islands[2],islands),undefined)
assert.equal(c.stock[0],4)
let r=c.routes[0]
for(let i=0;i<5000&&!r.deliveries;i++){
 freight(c,.05,islands)
 assert.ok(Math.hypot(r.x,r.z+145)>25,'cargo boat crossed land')
 if(!r.deliveries)assert.equal(c.stock[2],0)}
assert.equal(c.stock[2],8)
assert.equal(islands[2].ore,22)
console.log('PASS wind cargo avoids island, pays on delivery, conserves ore')
for(const hz of [60,120,240])for(const crane of [false,true]){
 const ports=structuredClone(islands)
 ports[1].tier=2
 const crew={id:0,known:[1,3],stock:[50,0,9],mill:{steel:6},routes:[],hulls:[{type:6,island:2}],wharves:{2:12}}
 assert.equal(charter(crew,ports[2],ports),undefined)
 const w=crew.routes[0]
 if(crane)assert.equal(installCrane(crew,w,ports[2]),undefined)
 Object.assign(w,w.end,{targetStock:15,reserve:5})
 delete w.out;delete w.back
 // Three more units committed by another ship serving the same resource.
 crew.routes.push({target:1,load:2,off:true,loading:true,x:0,z:0,end:{x:0,z:0},crane:{hook:1}})
 let consumed=0
 const step=()=>{
 freight(crew,1/hz,ports)
 assert.equal(crew.stock[2]+crew.wharves[2]+w.load+(w.crane?.hook||0)+consumed,21)
 assert.ok(crew.wharves[2]>=w.reserve)
 }
 step()
 if(crane){
 assert.equal(w.crane.hook,3)
 w.targetStock=11;step()
 assert.equal(w.crane.hook,0);assert.equal(crew.wharves[2],12)
 w.targetStock=15
 }
 for(let i=0;i<20*hz&&w.loading;i++)step()
 assert.equal(w.load,3)
 for(let i=0;i<180*hz&&w.load;i++)step()
 assert.equal(crew.stock[2],12);step()
 assert.equal(w.hold,'Target met')
 const pos=[w.x,w.z]
 for(let i=0;i<hz;i++)step()
 assert.deepEqual([w.x,w.z],pos)
 // Active pilots count toward the same stock target as the crane.
 crew.stock[2]-=2;consumed=2
 const boat={driver:4,type:2,bays:[[1,2],[2]]}
 crew.hulls.push(boat)
 step();assert.equal(w.hold,'Target met')
 boat.driver=0
 step();assert.notEqual(w.hold,'Target met')
 crew.hulls.pop()
 crew.stock[2]+=2;consumed=0
 // A factory consumes five units. Only four can ship before hitting the floor.
 consumed=5;crew.stock[2]-=consumed
 for(let i=0;i<300*hz&&w.hold!=='Keeping reserve';i++)step()
 assert.equal(crew.stock[2],11);assert.equal(w.hold,'Keeping reserve')
 w.reserve--
 for(let i=0;i<hz*10&&!w.load;i++)step()
 assert.equal(w.load,1)
 console.log('PASS',hz,'Hz',crane?'crane':'hand','shared target, resume and reserve')
}
for(const hz of [60,120,240]){
 const crew={id:0,stock:[0,0,0],routes:[],hulls:[{type:6,island:2}],wharves:{2:7}}
 const boat={...r,...r.end,load:0,leg:0,batch:4}
 crew.routes.push(boat)
 delete boat.out;delete boat.back
 const run=n=>{for(let i=0;i<n;i++)freight(crew,1/hz,islands)}
 run(hz/2-1);assert.equal(boat.load,0)
 run(1);assert.equal(boat.load,1)
 boat.off=true;run(hz);assert.equal(boat.load,1)
 boat.off=false;run(hz/2)
 const restored=JSON.parse(JSON.stringify(boat))
 crew.routes[0]=restored
 run(hz);assert.equal(restored.load,4);assert.ok(!restored.loading)
 assert.equal(crew.wharves[2],3)
 assert.equal(crew.stock[2],0)
 for(let i=0;i<600*hz&&crew.stock[2]<7;i++)run(1)
 assert.deepEqual([crew.stock[2],crew.wharves[2],islands[2].ore],[7,0,22])
 assert.equal(restored.lastRun.units,3)
 assert.ok(restored.lastRun.seconds>30,'includes the outbound and inbound journey')
 console.log('PASS',hz,'Hz cargo batching, partial loads and save during loading')
}
for(const hz of [60,120,240]){
 const plan=cranePlan()
 assert.equal(craneSpec(plan).capacity,4)
 plan[5][5]=11
 assert.equal(craneSpec(plan).capacity,6)
 assert.ok(!craneSpec(plan.slice(1)))
 const crew={id:0,known:[1],stock:[12,0,0],mill:{steel:4},hulls:[{type:6,island:2}],wharves:{2:25}}
 let boat={...r,...r.end,load:0,leg:0}
 delete boat.out;delete boat.back
 crew.routes=[boat]
 assert.match(installCrane(crew,boat,islands[2],plan),/Workshop/)
 crew.known.push(3)
 assert.match(installCrane(crew,boat,{...islands[2],owner:1},plan),/Reclaim/)
 assert.match(installCrane(crew,boat,islands[2],plan.slice(1)),/design/)
 assert.equal(installCrane(crew,boat,islands[2],plan),undefined)
 assert.ok(installCrane(crew,boat,islands[2]))
 assert.deepEqual([crew.stock[0],crew.mill.steel,boat.batch],[6,2,16])
 const step=()=>{
 freight(crew,1/hz,islands)
 assert.equal(crew.wharves[2]+boat.crane.hook+boat.load+crew.stock[2],25)
 }
 step();assert.equal(boat.crane.hook,6)
 boat.off=true;const frozen=boat.crane.phase
 for(let i=0;i<hz;i++)step()
 assert.equal(boat.crane.phase,frozen)
 boat.off=false;boat.driver=9;step()
 assert.equal(crew.wharves[2],25)
 boat.driver=0;step()
 boat.x+=8;step()
 assert.equal(crew.wharves[2],25);assert.ok(!boat.loading)
 Object.assign(boat,boat.end);step()
 boat=crew.routes[0]=JSON.parse(JSON.stringify(boat))
 assert.equal(boat.crane.hook,6)
 boat.batch=4;step();assert.equal(boat.crane.hook,4)
 boat.batch=16
 for(let i=0;i<hz*30&&boat.load<16;i++)step()
 assert.equal(boat.load,16);assert.equal(boat.crane.cycles,3)
 for(let i=0;i<hz*600&&crew.stock[2]<25;i++)step()
 assert.equal(crew.stock[2],25);assert.equal(boat.lastRun.units,9)
 assert.equal(islands[2].ore,22)
 console.log('PASS',hz,'Hz wind crane, pause, helm handoff, save, smaller batch, full and partial deliveries')
}
// Same corridor, boat, wind and ore supply. Only the loading equipment varies.
const results=[]
for(const setting of [0,9,10,11]){
 const coast=[{id:0,x:0,z:-130,radius:27},{id:1,x:0,z:-272,radius:25,owner:0,ore:120,tier:1}]
 const crew={known:[1,3],stock:[12,0],id:0,mill:{steel:2},routes:[],hulls:[]}
 charter(crew,coast[1],coast)
 const w=crew.routes[0],plan=cranePlan()
 if(setting){plan[5][5]=setting;assert.equal(installCrane(crew,w,coast[1],plan),undefined)}
 let i=0,first=0
 while(w.deliveries<5&&i<120*1000){
 freight(crew,1/120,coast);i++
 if(w.deliveries&&!first)first=i/120
 assert.equal(coast[1].ore+w.load+crew.stock[1]+(w.crane?.hook||0),120)
 }
 assert.equal(w.deliveries,5)
 const rate=crew.stock[1]*60*120/i
 results.push({first,rate})
 console.log(w.crane?w.crane.capacity+' per lift':'Standard boat','· first shipment',first.toFixed(1),'s · five trips',crew.stock[1],'ore ·',rate.toFixed(1),'ore/min')
}
assert.ok(results[0].first<results[2].first&&results[0].rate<results[2].rate)
console.log('PASS first shipment versus sustained throughput')
const tick=t=>labor(c,.05,t,islands,a=>({x:a.x,z:a.z}),()=>1)
c.harvests.push({island:2,node:1})
let sailed=false
for(let i=0;i<6500&&c.stock[2]===8;i++){tick(i*.05);sailed||=c.hands[0].boat}
assert.ok(sailed);assert.equal(c.stock[2],13);assert.equal(islands[2].ore,17)
assert.equal(order(c,{x:1,z:-16,k:3,source:0,paid:[5]},true),undefined)
islands[0].owner=1
tick(400)
assert.equal(c.sites.length,0)
assert.equal(c.built.length,0)
assert.equal(c.stock[0],9)
console.log('PASS worker sails to assigned mine and returns ore, ownership change refunds project')
for(const reassign of [false,true]){
 const crew={id:0,jobs:[1,0,0,0],robots:0,food:5,built:[],tools:[],stock:[0,0,0,0,0],known:[1],treaties:[]}
 prepare(crew)
 const field=structuredClone(islands)
 field[0].owner=0
 crew.harvests.push({island:1,node:0})
 let clock=0
 const advance=()=>labor(crew,.05,clock+=.05,field,a=>({x:a.x,z:a.z}),()=>1)
 while(clock<200&&!(crew.hands[0]?.boat&&crew.hands[0].load))advance()
 const w=crew.hands[0]
 assert.ok(w.boat&&w.load===5)
 if(reassign)crew.jobs=[0,1,0,0]
 crew.food=0;w.fed=0
 advance()
 assert.equal(crew.stock[1],0)
 assert.equal(w.load,5)
 while(clock<400&&!crew.stock[1])advance()
 assert.equal(crew.stock[1],5)
 assert.ok(Math.hypot(w.x,w.z+16)<.61)
 advance()
 if(reassign)assert.equal(crew.hands.length,0)
 else assert.equal(w.task,'Hungry')
}
console.log('PASS hungry and reassigned sailors land their cargo before stopping')

{
 const crew={id:0,treaties:[2],hulls:[],built:[]}
 const field=[0,1,1,1,2,3].map((tier,id)=>({id,x:id*100,z:0,radius:25,tier,ore:4,owner:[0,-1,2,0,3,-1][id]}))
 assert.deepEqual(voyagePorts(crew,field),[[3,0,true],null,[5,2,true],null])
 field[3].ore=0
 assert.deepEqual(voyagePorts(crew,field)[0],[2,1,true])
 crew.treaties=[]
 assert.deepEqual(voyagePorts(crew,field)[0],[1,2,true])
 const player={x:0,z:100,pin:field[0]}
 const berth=()=>coastalCourse(player,field,0,[crew]).legs.at(-1)
 const direct=berth()
 crew.hulls=[{...direct,type:1}]
 assert.ok(Math.hypot(berth().x-direct.x,berth().z-direct.z)>8)
 crew.hulls=[];crew.built=[{x:0,z:25,r:Math.PI,k:2}]
 assert.ok(Math.hypot(berth().x,berth().z-28.5)>10)
 console.log('PASS distant claims, treaty changes, replenishment and open berths')
}

{
 const crew={id:0,treaties:[],hulls:[{type:6,island:1}],routes:[{target:2,reserve:4}],wharves:{1:0,2:10}}
 const field=[0,1,1].map((tier,id)=>({id,x:id*100,z:0,radius:25,tier,ore:id===1?38:0,owner:0}))
 assert.deepEqual(voyagePorts(crew,field)[0],[2,0,true])
 crew.wharves[2]=4
 assert.deepEqual(voyagePorts(crew,field)[0],[1,0,false])
 crew.wharves[1]=1
 assert.deepEqual(voyagePorts(crew,field)[0],[1,0,true])
 console.log('PASS chart respects staffed docks and route reserves')
}
