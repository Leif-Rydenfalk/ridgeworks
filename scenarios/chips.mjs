import assert from 'node:assert/strict'
import {prepare,runPlant,use} from '../rules/index.mjs'
import {programLine,sampleRule,readMeter} from '../rules/production.mjs'
import {labor,supplyProject} from '../rules/maritime.mjs'
import {stages,projectPlan,chipPlan,setChipTarget} from '../rules/chips.mjs'
{
 const world={tech:['Camp','Raft','Boat','Shop','Plane','Rocket'],prereq:[[],[1],[1],[3],[3,4]],recipes:[[8],[4,6],[6,4,6],[4,6,4,5],[4,10,6,6,5]]}
 const tribe={known:[],sites:[],stock:[0,0,0,0,0],mill:{steel:0,coal:0,fuel:0},project:5}
 const plan=projectPlan(world,tribe)
 assert.deepEqual(plan.steps,[1,3,4,5])
 assert.deepEqual(plan.missing,[22,26,16,11,5,6])
 assert.equal(plan.short,8)
 tribe.known=[1,3];tribe.sites=[{tech:4}]
 tribe.mill={steel:1,coal:1,fuel:2}
 tribe.stock=[4,10,6,6,5]
 const queued=projectPlan(world,tribe)
 assert.ok(queued.waiting)
 assert.deepEqual(queued.missing,[0,3,0,0,0,0])
 tribe.sites=[];tribe.known.push(4)
 assert.equal(projectPlan(world,tribe).resource,1)
 tribe.stock[1]+=3;tribe.mill.fuel--
 assert.equal(projectPlan(world,tribe).resource,5)
 tribe.known.push(5)
 assert.deepEqual(projectPlan(world,tribe).steps,[])
 console.log('PASS rocket dependency graph, paid jobs, steel feedstock and charcoal substitution')
}
for(const hz of [60,120,240]){
 const islands=[{id:0,x:0,z:0,radius:24,tier:0,owner:0,ore:0,empty:{}},{id:1,x:0,z:-145,radius:24,tier:2,owner:0,ore:8,empty:{}}]
 const crew={id:0,leader:4,known:[1,3],robots:3,food:0,jobs:[0,0,0,0],stock:[0,3,0,0,0],built:[],treaties:[],tools:[]}
 prepare(crew)
 const leader={id:4},request={revision:0,target:6}
 assert.ok(setChipTarget(crew,{id:2},request))
 assert.ok(setChipTarget(crew,leader,{revision:0,target:-6}))
 assert.equal(setChipTarget(crew,leader,request),'')
 assert.ok(setChipTarget(crew,leader,{revision:0,target:0}))
 const plan=chipPlan(crew)
 assert.deepEqual(plan.batches,[1,1,1,1,2,3])
 assert.deepEqual(plan.missing,[0,0,2,0,0,1,2])
 assert.equal(plan.power,21)
 const location=(a,node)=>({x:a.x+node/10,z:a.z})
 const world={islands,t:0,group:[],monsters:[]}
 // Two copies of every station compete with a steel and board line.
 crew.mill.steel=6
 crew.built=[16,12,...Array(14).fill(24),32,31,30,29,28,27,27,28,29,30,31,32].map(k=>({k,x:0,z:0,source:0}))
 let crossed=false,quartz=false,coal=false
 for(let i=0;i<240*hz&&crew.parts.CPU<6;i++){
 world.t=i/hz
 labor(crew,1/hz,world.t,islands,location,()=>1)
 if(i%hz===0)supplyProject(crew,chipPlan(crew),islands,world.t)
 if(i%(6*hz)===0)runPlant(crew,world)
 crossed||=crew.hands.some(w=>w.boat&&w.kind===2&&w.load===2)
 quartz||=crew.hands.some(w=>w.kind===6&&w.load===2)
 coal||=crew.hands.some(w=>w.kind===5&&w.load===1)
 }
 assert.ok(crossed&&quartz&&coal,'workers physically carried the three inputs')
 assert.equal(crew.parts.CPU,6)
 assert.deepEqual([crew.parts.wafer,crew.parts.die,crew.mill.boards,crew.mill.steel,islands[1].ore],[1,2,0,6,6])
 crew.parts.quartz=4;crew.mill.coal=5;crew.stock[2]=4
 runPlant(crew,world)
 assert.equal(crew.parts.quartz,4)
 assert.equal(crew.parts.CPU,6)
 const restored=JSON.parse(JSON.stringify(crew))
 restored.parts.CPU--
 runPlant(restored,world)
 assert.equal(restored.parts.CPU,7,'one complete pair replaces a single CPU')
 assert.equal(restored.parts.die,0)
 assert.equal(restored.parts.wafer,1)
 assert.equal(setChipTarget(restored,leader,{revision:1,target:0}),'')
 runPlant(restored,world)
 assert.ok(restored.parts.quartz<4)
 console.log('PASS',hz,'Hz crew quartz, coal and copper voyage, batch limits, competition, restore and replenishment')
}
const c={id:0,built:[],stock:[40,40,40,0,0],known:[1,2,3],robots:0}
prepare(c)
const p={x:0,z:0,mode:0,face:0}
const q={p,c,a:{id:0,owner:0},group:[p],dist:(a,b)=>Math.hypot(a.x-b.x,a.z-b.z),height:1,islands:[{}],monsters:[],t:0}
for(let [i] of stages.entries()){
 p.x=i*3
 assert.equal(use('chip'+i,q),'')
}
c.parts.quartz=2
runPlant(c,q)
assert.equal(c.built[0].wait,'coal')
c.mill.coal=1
runPlant(c,q)
assert.equal(c.built[0].wait,'power')
assert.equal(c.parts.quartz,2)
for(let i=0;i<4;i++)c.built.push({k:24,x:0,z:i*4})
c.stock[2]=0
runPlant(c,q)
assert.equal(c.built[4].wait,'copper')
assert.equal(c.parts.wafer,3)
assert.equal(c.parts.CPU,0)
c.stock[2]=1
runPlant(c,q)
assert.equal(c.parts.wafer,2)
assert.equal(c.parts.CPU,2)
assert.equal(c.parts.die,2)
assert.equal(c.stock[2],0)
c.mill.boards=c.mill.steel=1
assert.equal(use('processor',q),'')
assert.equal(c.robots,1);assert.equal(c.parts.CPU,1)
console.log('PASS quartz to CPU to labor robot, coal, power and copper shortages and restart')
{
 let crew={id:0,leader:7,known:[3],built:[{k:12},{k:12}],stock:[24,7,0,0,0]}
 prepare(crew)
 const leader={id:7},line={gate:18,inputs:[['iron','>=',7],['steel','<',8]]}
 crew.mill.coal=20
 assert.ok(programLine(crew,{id:8},12,line,0))
 assert.ok(programLine(crew,leader,12,{...line,gate:23},0))
 assert.ok(programLine(crew,leader,12,{gate:19,inputs:[['iron','>=',-1],['foo','<',3]]},0))
 assert.equal(programLine(crew,leader,12,line,0),'')
 assert.ok(programLine(crew,leader,12,null,0))
 runPlant(crew,q)
 assert.deepEqual([crew.stock[1],crew.mill.coal,crew.mill.steel],[6,19,1])
 assert.ok(crew.built[0].busy&&!crew.built[1].busy&&crew.built[1].wait==='controller')
 const memory={gate:22,inputs:[['steel','<',2],['steel','>=',4]]}
 assert.equal(programLine(crew,leader,12,memory,1),'')
 runPlant(crew,q);assert.equal(crew.mill.steel,3)
 crew=JSON.parse(JSON.stringify(crew))
 runPlant(crew,q);assert.equal(crew.mill.steel,4)
 crew.mill.steel=2;runPlant(crew,q);assert.equal(crew.mill.steel,2)
 crew.built[0].off=true;crew.mill.steel=1;runPlant(crew,q)
 assert.equal(crew.mill.steel,2);assert.equal(crew.built[0].busy,false)
 assert.equal(programLine(crew,leader,12,null,2),'')
 runPlant(crew,q);assert.equal(crew.mill.steel,3)
 crew.routes=[{load:3,crane:{hook:4}},{load:1}];crew.wharves={8:5,24:3}
 assert.deepEqual(['ashore','aboard','on hook'].map(key=>readMeter(crew,key)),[8,4,4])
 for(const gate of [18,19,21,22])assert.equal(sampleRule(crew,{gate,inputs:[['ashore','>=',8],['aboard','>=',4]]}).out,[18,19].includes(gate))
 crew.built=[{k:9,charge:0}];crew.food=1
 const fruit={gate:18,inputs:[['food','<',4],['wood','>=',0]]}
 assert.equal(programLine(crew,leader,9,fruit,0),'')
 for(let n=1;n<=4;n++){
 runPlant(crew,q)
 assert.equal(crew.built[0].charge,n%4)
 assert.equal(crew.built[0].busy,n===4)
 }
 runPlant(crew,q)
 assert.equal(crew.food,4);assert.equal(crew.built[0].wait,'controller')
 console.log('PASS controlled orchard growth, harvest and automatic hold')
 console.log('PASS shared floor, competing furnaces, reset-dominant latch, restart, pause, shipping meters and leader permissions')
}
