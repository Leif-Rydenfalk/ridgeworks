import assert from 'node:assert/strict'
import {prepare,runPlant,use} from '../rules/index.mjs'
import {stages} from '../rules/chips.mjs'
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
