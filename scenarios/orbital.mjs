import {contacts,impact,freshYard,describe,commission,advanceYards,aimTarget} from '../rules/orbital.mjs'
import assert from 'node:assert/strict'
const crews=[0,1].map(id=>({id,stock:[0,80,0,0,0],mill:{steel:10},parts:{CPU:10},treaties:[]}))
let yards=crews.map(freshYard)
const rocks=[{x:0,y:65,z:-315,r:8,left:7}]
const cells=[[0,0,0,1,0],[0,0,1,2,2],[1,0,0,7,0],[-1,0,0,9,0]]
const plan=describe(cells)
assert.equal(plan.capacity,6)
assert.ok(describe([...cells,[0,1,0,13,0]]).speed<plan.speed)
assert.equal(describe([cells[0],cells[0],cells[1]]),undefined)
assert.equal(describe([cells[0],[3,0,0,2,1]]),undefined)
assert.ok(commission(crews[0],yards[0],describe(cells.slice(0,2)),'guard',0,rocks))
assert.equal(crews[0].parts.CPU,10)
assert.equal(commission(crews[0],yards[0],plan,'cargo',0,rocks),'')
assert.equal(crews[0].stock[1],79)
assert.equal(crews[0].parts.CPU,9)
let t=0
function advance(n){for(let i=0;i<n;i++){t+=.05;advanceYards(yards,crews,rocks,t,.05)}}
advance(15)
assert.ok(yards[0].ships[0].build>0)
for(let i=0;i<1000&&!yards[0].ships[0].load;i++)advance(1)
assert.equal(rocks[0].left,1)
assert.equal(crews[0].stock[4],0)
yards=JSON.parse(JSON.stringify(yards))
advance(1200)
assert.equal(yards[0].delivered,7)
assert.equal(crews[0].stock[4],7)
assert.ok(rocks[0].t>t)
console.log('PASS connected hull validation, engine mass, CPU costs, save in transit, asteroid conservation')
const a={x:0,y:0,z:0,crew:0},dir={dx:0,dy:0,dz:-1}
const near={...a,z:-8,crew:1},far={...near,z:-15}
assert.equal(aimTarget(a,dir,[far,near],crews[0]),near)
crews[0].treaties=[1];crews[1].treaties=[0]
assert.equal(aimTarget(a,dir,[near],crews[0]),undefined)
assert.equal(commission(crews[0],yards[0],plan,'guard',0,rocks),'')
assert.equal(commission(crews[1],yards[1],plan,'cargo',0,rocks),'')
yards[1].replace=true
advance(400)
assert.equal(yards[1].ships[0].hp,100)
crews[0].treaties=[];crews[1].treaties=[]
const old=yards[1].ships[0].id
for(let i=0;i<1200&&yards[1].lost===0;i++)advance(1)
assert.equal(yards[1].lost,1)
assert.notEqual(yards[1].ships[0].id,old)
assert.equal(crews[1].parts.CPU,8)
assert.ok(yards[1].ships[0].build>0)
console.log('PASS nearest target, treaty, convoy escort battle and paid fleet replacement')
const patrol=freshYard(),routes=[{x:300,y:60,z:-300,r:10,left:0},{x:-320,y:60,z:-300,r:10,left:0}]
for(let [role,node] of [['cargo',0],['cargo',1],['guard',1]])assert.equal(commission(crews[0],patrol,plan,role,node,routes),'')
for(let i=0;i<600;i++)advanceYards([patrol],crews,routes,i*.05,.05)
assert.ok(patrol.ships[0].x>200&&patrol.ships[2].x< -200)
console.log('PASS escort follows selected route')
const lead={id:1,x:0,y:50,z:0,velocity:[50,0,0],rotation:[0,0,0,1],plan,space:true,piloting:true,last:5}
const other={...lead,id:2,x:6,velocity:[-50,0,0],plan:describe(cells.slice(0,2))}
const kicks=impact(lead,other,.11)
assert.ok(kicks[0][0]<0&&kicks[1][0]>0)
assert.equal(kicks[0][0]+kicks[1][0],0)
const relative=100+kicks[0][0]/lead.plan.weight-kicks[1][0]/other.plan.weight
assert.ok(Math.abs(relative+35)<.001)
assert.equal(impact(lead,{...other,y:55},.11),undefined)
assert.equal(impact(lead,{...other,velocity:[90,0,0]},.11),undefined)
const feedback=[]
for(let t of [5,5.1])contacts([lead,other],t,(p,j)=>feedback.push(j))
assert.deepEqual(feedback,kicks)
console.log('PASS swept fast hull contact, momentum conservation, restitution and duplicate suppression')
