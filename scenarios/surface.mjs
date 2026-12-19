import {runPlant} from '../rules/production.mjs'
import assert from 'node:assert/strict'
import {systemLayout,surfaceSites,advanceSites,extract,stow,manifest,checkpointSource,settleCargo} from '../rules/surface.mjs'
import {reroute,freshYard,commission,describe,advanceYards} from '../rules/orbital.mjs'
const camp={stock:[34,9,6],mill:{steel:0,power:0,coal:0,fuel:0,priority:0,boards:0},built:[{k:16},{k:12},{k:13,x:0,z:0}],known:[5]}
for(let i=0;i<10;i++)runPlant(camp,{islands:[]})
assert.deepEqual(camp.stock,[22,5,6])
assert.equal(camp.mill.steel,4)
assert.equal(camp.mill.boards,0)
camp.mill.coal=1
for(let i=0;i<2;i++)runPlant(camp,{islands:[]})
assert.equal(camp.mill.steel,4)
assert.equal(camp.mill.boards,1)
console.log('PASS empty furnace recovery, timber conservation and construction reserve')
const worlds=systemLayout()
let sites=surfaceSites(worlds),t=417,yards=[freshYard()]
const crews=[{name:'Test',id:0,stock:[0,30,0,0,0],mill:{steel:5},parts:{CPU:4},treaties:[]}]
const c=crews[0],plan=describe([[0,0,0,1,0],[0,0,1,2,2],[0,0,2,7,0]])
advanceSites(sites,worlds,t)
const r=sites[0],p={positioned:true,last:t,x:r.x,y:r.y+3,z:r.z,work:0}
assert.equal(sites.length,33)
assert.match(extract({...p,piloting:true},c,r,t,false),/Leave/)
assert.match(extract({...p,x:p.x+10},c,r,t,false),/Leave/)
assert.equal(c.stock[1],30)
assert.match(extract(p,c,r,t,false),/3 iron/)
assert.equal(c.stock[1],30)
assert.deepEqual(manifest(p),[0,3,0,0,0])
assert.equal(checkpointSource(r).left,48)
const rock={left:30}
assert.equal(stow(p,rock,3),1)
assert.deepEqual(manifest(p),[0,3,0,0,1])
assert.match(extract(p,c,r,t,false),/full/)
settleCargo(p)
assert.equal(rock.left,30);assert.equal(r.left,48);assert.equal(p.work,0)
extract(p,c,r,t,false)
stow(p,rock,2)
settleCargo(p,c);settleCargo(p,c)
assert.equal(c.stock[1],33);assert.equal(p.work,4)
assert.equal(c.stock[4],1)
assert.equal(checkpointSource(r).left,45)
console.log('PASS mixed sample capacity, checkpoint recovery, rescue and exactly one delivery')
assert.equal(r.left,45)
assert.ok(commission(c,yards[0],plan,'cargo',0,sites))
assert.match(extract(p,c,r,t,true),/installed/)
assert.match(extract(p,c,r,t,true),/active/)
assert.equal(c.parts.CPU,3)
assert.equal(c.mill.steel,3)
assert.equal(commission(c,yards[0],plan,'cargo',0,sites),'')
const baseline=c.stock[1]
let restarted=false
for(let i=0;i<10000&&!yards[0].delivered;i++){
 t+=.05;advanceSites(sites,worlds,t);advanceYards(yards,crews,sites,t,.05)
 const s=yards[0].ships[0]
 if(s.load&&!restarted){
 yards=JSON.parse(JSON.stringify(yards));sites=JSON.parse(JSON.stringify(sites))
 restarted=true
 const v=yards[0].ships[0]
 assert.match(reroute(yards[0],v.id,1,sites,0),/available/)
 sites[1].owner=0
 assert.match(reroute(yards[0],v.id,1,sites,0),/current cargo/)
 assert.equal(v.node,0)
 assert.equal(yards[0].plans[0].node,1)
 }
 assert.equal(sites[0].bin+sites[0].left+s.load+yards[0].delivered,45)
 assert.equal(c.stock[1],baseline+yards[0].delivered)
}
assert.ok(restarted&&yards[0].delivered>0)
advanceYards(yards,crews,sites,t+.05,.05)
assert.equal(yards[0].ships[0].node,1)
assert.equal(c.stock[4],1)
assert.ok(sites[0].x!==r.x)
console.log('PASS surface extraction, drill ownership, moving rendezvous, saved cargo and island delivery')
