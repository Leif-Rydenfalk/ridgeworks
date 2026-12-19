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
