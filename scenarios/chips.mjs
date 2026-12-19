import assert from 'node:assert/strict'
import {prepare,runPlant,use} from '../rules/index.mjs'
import {stages,projectPlan} from '../rules/chips.mjs'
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
