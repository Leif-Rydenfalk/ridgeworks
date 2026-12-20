import {beltRock,placeRock,systemLayout,surfaceSites,advanceSites} from '../rules/surface.mjs'
import {makePatrols,advancePatrols,patrolHit,contacts,impact,freshYard,describe,commission,scheduleShips,startQueued,yardNeeds,advanceYards,aimTarget} from '../rules/orbital.mjs'
import assert from 'node:assert/strict'
for(const hz of [60,120,240]){
 const worlds=systemLayout(),sites=surfaceSites(worlds)
 const patrols=makePatrols(worlds),q=patrols[0]
 assert.ok(patrols.every(v=>v.world>0))
 const p={id:1,hp:100,crew:0},crew={treaties:[]}
 let t=0,hits=0
 function run(seconds,shift=0){
 for(let i=0;i<seconds*hz;i++){
 t+=1/hz;advanceSites(sites,worlds,t)
 Object.assign(p,{x:sites[3].x+shift,y:sites[3].y+4,z:sites[3].z})
 advancePatrols(patrols,worlds,sites,[p],t,1/hz,()=>hits++)
 assert.ok(Math.hypot(q.x-q.center.x,q.y-q.center.y,q.z-q.center.z)>worlds[1].r+5.9)
 }}
 run(.5);assert.equal(q.lock.id,1)
 run(1,12);assert.equal(hits,0)
 run(4);assert.equal(hits,1)
 const below={...p,y:q.center.y-q.center.r-5}
 const d=Math.hypot(q.x-below.x,q.y-below.y,q.z-below.z)
 assert.equal(aimTarget(below,{dx:(q.x-below.x)/d,dy:(q.y-below.y)/d,dz:(q.z-below.z)/d},[q],crew),undefined)
 assert.ok(patrolHit(q,36,t));assert.ok(!patrolHit(q,36,t))
 const restored=makePatrols(worlds,JSON.parse(JSON.stringify(patrols)))
 assert.equal(restored[0].hp,0)
 advancePatrols(restored,worlds,sites,[],t+91,1/hz,()=>{})
 assert.equal(restored[0].hp,36)
 const guard={crew:0,role:'guard',node:3,hp:100,build:0,plan:{engines:2,guns:3,weight:25,speed:80},...p,vx:0,vy:0,vz:0,cool:0,load:0}
 guard.id=-17
 const yard={...freshYard(),ships:[guard]}
 for(let i=0;i<hz*2;i++)advanceYards([yard],[crew],sites,t+92+i/hz,1/hz,restored)
 assert.equal(restored[0].hp,0)
 console.log('PASS',hz,'Hz telegraph, dodge, hit, planetary cover, patrol cooldown and escort defense')
}
const crews=[0,1].map(id=>({id,stock:[0,80,0,0,0],mill:{steel:10},parts:{CPU:10},treaties:[]}))
let yards=crews.map(freshYard)
const rocks=[{x:0,y:65,z:-315,r:8,left:7}]
const cells=[[0,0,0,1,0],[0,0,1,2,2],[1,0,0,7,0],[-1,0,0,9,0]]
const plan=describe(cells)
for(const index of [0,9,18,27,39]){
 const r=beltRock(index),{radius,rate}=r.path
 const period=2*Math.PI/rate
 const start=structuredClone(r)
 placeRock(r,period)
 assert.ok(Math.hypot(r.x-start.x,r.y-start.y,r.z-start.z)<1e-8)
 const team={id:0,stock:[0,100,0,0,0],mill:{steel:10},parts:{CPU:10},treaties:[]}
 const yard=freshYard()
 assert.equal(commission(team,yard,plan,'cargo',0,[r]),'')
 let closest=Infinity,ground=Infinity
 for(let frame=0;frame<120*100&&!yard.delivered;frame++){
 const t=frame/120
 placeRock(r,t)
 const s=yard.ships[0]
 advanceYards([yard],[team],[r],t,1/120)
 closest=Math.min(closest,Math.hypot(s.x-r.x,s.y-r.y,s.z-r.z)-r.r)
 ground=Math.min(ground,Math.hypot(s.x,s.y+145,s.z)-145)
 }
 assert.ok(Math.abs(Math.hypot(r.x,r.y+145,r.z)-radius)<1e-8)
 assert.ok(Math.abs(Math.hypot(r.vx,r.vy,r.vz)**2*radius-9.81*145**2)<1e-6)
 assert.ok(closest>0&&ground>0,'route clearance '+[index,closest,ground])
 assert.equal(team.stock[4],plan.capacity)
 assert.equal(r.left+team.stock[4],30)
 console.log('PASS asteroid',index+1,'orbital period, velocity, approach, planet clearance and freight conservation')
}
assert.equal(plan.capacity,6)
{
 const c={id:0,leader:1,stock:[0,20,0,0,0],mill:{steel:10},parts:{CPU:0},tech:5}
 const p={id:1,version:1,piloting:true,space:true,plan}
 const request={version:1,role:'cargo',node:0,revision:0,count:8}
 let yard=freshYard()
 for(const bad of [{count:9},{count:1.5},{count:0},{role:'other'},{node:-1},{version:0}]){
 assert.ok(scheduleShips(c,yard,p,{...request,...bad},rocks))
 assert.equal(yard.batch,undefined)
 }
 assert.ok(scheduleShips(c,yard,{...p,id:2},request,rocks))
 assert.ok(scheduleShips(c,yard,{...p,plan:describe(cells.slice(0,2))},{...request,role:'guard'},rocks))
 assert.equal(scheduleShips(c,yard,p,request,rocks),'')
 assert.ok(scheduleShips(c,yard,p,request,rocks))
 assert.deepEqual(yardNeeds(yard),{iron:8,steel:8,cpu:8,rebuild:0})
 assert.ok(startQueued(c,yard,rocks))
 assert.deepEqual([c.stock[1],c.mill.steel,c.parts.CPU],[20,10,0])
 c.parts.CPU=8
 assert.ok(commission(c,yard,plan,'guard',0,rocks),'immediate commission respects reserved berths')
 yard=JSON.parse(JSON.stringify(yard))
 p.plan=null
 startQueued(c,yard,rocks)
 startQueued(c,yard,rocks)
 assert.equal(yard.ships.length,1,'serialized construction')
 assert.deepEqual(yard.ships[0].plan.cells,cells)
 assert.deepEqual([c.stock[1],c.mill.steel,c.parts.CPU],[19,9,7])
 assert.ok(scheduleShips(c,yard,p,{cancel:true,revision:1},rocks))
 assert.equal(scheduleShips(c,yard,p,{cancel:true,revision:2},rocks),'')
 assert.equal(yardNeeds(yard),null)
 assert.equal(yard.ships.length,1,'paid ship retained')
 assert.deepEqual([c.stock[1],c.mill.steel,c.parts.CPU],[19,9,7])
 yard.replace=true
 c.autoBuild=true
 yard.ships[0].hp=0
 advanceYards([yard],[c],rocks,1,.01)
 assert.equal(yard.ships.length,0)
 assert.deepEqual(yardNeeds(yard),{iron:1,steel:1,cpu:1,rebuild:1})
 assert.deepEqual([c.stock[1],c.mill.steel,c.parts.CPU],[19,9,7])
 c.autoBuild=false
 advanceYards([yard],[c],rocks,2,.01)
 assert.equal(yard.ships.length,1)
 assert.deepEqual([c.stock[1],c.mill.steel,c.parts.CPU],[18,8,6])
 assert.equal(yardNeeds(yard),null)
 console.log('PASS project priority preserves paid stock and missing fleet plans')
 console.log('PASS ship queue reservations, pause for materials, one debit, restart and partial cancellation')
}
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
assert.equal(rocks[0].left,4)
crews[0].freight={revision:1,kind:4,goal:6,done:0}
assert.equal(yards[0].ships[0].load,3)
yards=JSON.parse(JSON.stringify(yards))
advance(12)
assert.equal(rocks[0].left,4)
advance(3)
assert.equal(rocks[0].left,1)
assert.equal(crews[0].stock[4],0)
yards=JSON.parse(JSON.stringify(yards))
advance(1200)
assert.equal(yards[0].delivered,7)
assert.equal(crews[0].freight.done,6,'surplus lands in stock without inflating the order')
assert.equal(crews[0].stock[4],7)
assert.ok(rocks[0].t>t)
console.log('PASS connected hull validation, engine mass, CPU costs, save in transit, asteroid conservation')
for(const hz of [60,120,240]){
 const team={id:0,stock:[0,50,0,0,0],mill:{steel:10},parts:{CPU:10},treaties:[]}
 const field=[5,7,6].map((left,i)=>({left,x:0,y:65,z:-315-i*80,r:8}))
 const yard=freshYard()
 for(const role of ['cargo','cargo','guard'])assert.equal(commission(team,yard,plan,role,0,field),'')
 const [one,two,escort]=yard.ships
 function run(seconds){
 for(let i=0;i<seconds*hz;i++){
 t+=1/hz;advanceYards([yard],[team],field,t,1/hz)
 assert.equal(field.reduce((sum,q)=>sum+q.left,0)+one.load+two.load+team.stock[4],18)
 }}
 run(25)
 assert.equal(team.stock[4],5)
 assert.equal(one.node,0);assert.equal(two.node,0)
 yard.prospect=true;run(.5)
 assert.deepEqual([one.node,two.node,escort.node],[1,2,2])
 assert.deepEqual(yard.plans.map(q=>q.node),[1,2,2])
 run(60)
 assert.equal(team.stock[4],18);assert.equal(yard.crystals,18)
 assert.equal(yard.delivered,18)
 console.log('PASS',hz,'Hz shared depletion, separate routes, escort migration, delivery conservation')
}
{
 const y=freshYard(),field=[{...rocks[0],left:0},{...rocks[0],x:200,left:20}]
 for(const role of ['cargo','cargo','guard'])assert.equal(commission(crews[0],y,plan,role,0,field),'')
 for(const s of y.ships)s.build=0
 y.ships[1].hp=0;y.prospect=true
 advanceYards([y],crews,field,t,.01)
 assert.deepEqual(y.ships.map(s=>s.node),[1,1])
 assert.equal(y.lost,1)
 console.log('PASS escort leaves depleted rock despite simultaneous hauler loss')
}
{
 const team={id:0,stock:[0,50,0,0,0],mill:{steel:10},parts:{CPU:10},treaties:[]}
 const y=freshYard(),rock={...rocks[0],left:6}
 const heavy=describe([...cells,...Array.from({length:10},(_,i)=>[0,i+1,0,13,0])])
 assert.equal(commission(team,y,heavy,'cargo',0,[rock]),'')
 let closest=Infinity
 for(let i=0;i<120*90&&!y.delivered;i++){
 const s=y.ships[0]
 advanceYards([y],[team],[rock],i/120,1/120)
 closest=Math.min(closest,Math.hypot(s.x-rock.x,s.y-rock.y,s.z-rock.z)-rock.r)
 }
 assert.ok(closest>6,'insufficient braking distance '+closest)
 assert.equal(team.stock[4],6)
 console.log('PASS heavy single-engine hauler brakes outside asteroid and returns full')
}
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
