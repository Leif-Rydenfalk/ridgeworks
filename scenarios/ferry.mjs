import assert from 'node:assert/strict'
import {charter,freight} from '../rules/maritime.mjs'
import {bookFerry,recall} from '../rules/ferry.mjs'
import {depot,haul,loadSize,roverSpec,trailPlan,setHauling} from '../rules/rover.mjs'
import {board} from '../rules/vehicles.mjs'
const islands=[0,-125,-260].map((z,id)=>({x:0,z,id,tier:id,radius:22,owner:0,ore:36,empty:{}}))
const [home,barrier,mine]=islands
let c={id:0,stock:[30,0,0,0,0],known:[1],routes:[],built:[],sites:[],gov:{levy:false,vault:[0,0,0,0,0]},hulls:[
 {...depot(home),y:2,r:0,bins:[0,0,0,0,0],type:6,id:1,island:0,driver:0,design:roverSpec(trailPlan()),controller:true}]}
assert.equal(charter(c,mine,islands),undefined)
let [w]=c.routes,[b]=c.hulls,t=0
const height=(a,x,z)=>Math.hypot(x-a.x,z-a.z)<a.radius-1?2:-1
function run(until,limit=380){
 for(let i=0;i<limit*60;i++){
 if(until())return
 t+=1/60
 freight(c,1/60,islands,height,[c])
 if(b.hauling)haul(b,c,islands[b.island],t,1/60,height,(a,i)=>({x:a.x+9,z:a.z-6+i%3}),[c])
 assert.ok(Math.hypot(w.x,w.z-barrier.z)>barrier.radius,'avoid intermediate island')
 assert.equal(c.stock[2]+mine.ore+w.load+(c.wharves?.[2]||0)+loadSize(b),36)
 }
 throw Error('stalled '+JSON.stringify({x:w.x,z:w.z,leg:w.leg,load:w.load,job:b.job,store:c.wharves,ferry:w.ferry}))
}
assert.equal(bookFerry(c,w,b,islands),undefined)
assert.ok(bookFerry(c,w,b,islands))
assert.equal(board({x:b.x,z:b.z,y:b.y},b),false)
assert.equal(board({x:w.x,z:w.z,y:w.y},w),false)
assert.ok(setHauling(b,c,true))
run(()=>b.atSea&&w.z<-50)
c=JSON.parse(JSON.stringify(c));[w]=c.routes;[b]=c.hulls
run(()=>b.island===2)
assert.ok(!b.atSea&&b.hauling&&c.hulls.length===1)
run(()=>c.wharves?.[2]>0||w.load)
assert.equal(c.stock[2],0)
run(()=>w.load>0&&!w.loading)
assert.equal(w.load,8)
assert.equal(c.stock[2],0)
run(()=>c.stock[2]>0)
assert.equal(c.stock[2],8)
run(()=>c.stock[2]>=16)
assert.equal(w.deliveries,2)
console.log('PASS rover crosses by sail, resumes after save, mines, stores ashore and credits home on delivery')
run(()=>!loadSize(b)&&Math.hypot(b.x,b.z-depot(mine).z)<9)
setHauling(b,c,false)
assert.equal(bookFerry(c,w,b,islands),undefined)
run(()=>b.island===0)
assert.ok(!b.hauling&&b.controller)
assert.equal(bookFerry(c,w,b,islands),undefined)
recall(c,w)
assert.equal(b.transfer,undefined)
bookFerry(c,w,b,islands)
run(()=>b.atSea&&w.z<-50)
mine.owner=1
run(()=>!b.atSea)
assert.ok(b.island===0&&!b.transfer&&!w.ferry)
console.log('PASS return crossing, cancellation and ownership loss recovery')
