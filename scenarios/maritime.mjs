import assert from 'node:assert/strict'
import {flow,sailing,output,order,labor,charter,freight} from '../rules/maritime.mjs'
import {prepare} from '../rules/index.mjs'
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
