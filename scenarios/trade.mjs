import assert from 'node:assert/strict'
import {tradeOrder,tradeView} from '../rules/trade.mjs'
import {freight} from '../rules/maritime.mjs'
import {harborContacts} from '../rules/harbor.mjs'
import {board} from '../rules/vehicles.mjs'

const islands=Array.from({length:8},(_,id)=>({id,owner:id,tier:0,x:130*Math.sin(id*Math.PI/4),z:-130*Math.cos(id*Math.PI/4),radius:27}))
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const nearest=p=>islands.reduce((a,b)=>distance(a,p)<distance(b,p)?a:b)
const height=(a,x,z)=>(27-Math.hypot(a.x-x,a.z-z))*.19
const helpers=new Map()
function voyage(n,hz,mode){
 const crews=islands.map(({id})=>({id,hulls:[],stock:[0,0,0,0,0],built:[],gov:{embargo:{}},routes:[],treaties:[0,n]}))
 const a=crews[0],b=crews[n]
 a.stock[1]=10;b.stock[0]=15
 a.hulls.push({x:-5.5,z:-160.5,r:0,id:1,type:1,y:.34})
 a.built.push({x:0,z:-155,k:2,r:0})
 a.raftPlans=[0];b.raftPlans=[121]
 const order={action:'offer',plan:0,n,give:1,want:0,send:2,take:3,trips:mode==='repeat'?3:1}
 const accept={action:'accept',n:0,id:1,plan:121}
 const command=(c,m)=>tradeOrder(c,m,crews,islands,t,String(c.id))
 let t=0
 for(const plan of [121,-1,128,'0',null])assert.match(command(a,{...order,plan}),/saved raft/)
 assert.ok(command(a,{...order,take:9}))
 assert.ok(command(a,{...order,send:-1}))
 assert.ok(command(a,{...order,want:1}))
 assert.equal(command(a,order),undefined)
 assert.equal(tradeView(b,crews,islands).deals[0].from,0)
 assert.equal(a.stock[1],10)
 assert.ok(command(a,accept));assert.ok(command(b,{...accept,id:2}))
 assert.match(tradeOrder(b,accept,crews,islands,t,'0'),/different leader/)
 assert.match(command(b,{...accept,plan:0}),/saved return/)
 assert.equal(command(b,accept),undefined);assert.ok(command(b,accept))
 assert.equal(a.exchange.outPlan,0);assert.equal(a.exchange.backPlan,121)
 assert.deepEqual(a.raftPlans,[0]);assert.deepEqual(b.raftPlans,[121])
 assert.equal(a.stock[1],8);assert.equal(b.stock[0],12)
 assert.equal(board({x:-5.5,z:-160.5,y:.34},a.hulls[0]),false)
 let saved=new Set()
 for(let i=0;i<600*hz&&!a.exchange.closed;i++){
 t=i/hz
 const d=a.exchange
 if(mode==='recall'&&t>=2)b.gov.embargo[0]=true
 if(mode==='break'&&d.phase==='returning')a.treaties=[]
 if(!saved.has(d.phase)){
 saved.add(d.phase)
 Object.assign(a,JSON.parse(JSON.stringify(a)))
 }
 freight(a,1/hz,islands,height,crews,t)
 harborContacts(crews,helpers,nearest,height)
 const w=a.hulls[0],phase=a.exchange.phase
 const holding=phase==='outbound'?3:0
 assert.equal(b.stock[0]+a.stock[0]+holding+(phase==='returning'?w.load:0),15)
 assert.equal(a.stock[1]+b.stock[1]+(phase==='recalled'||phase==='outbound'?w.load:0),10)
 if(!a.exchange.done&&phase==='outbound')assert.ok(!b.raftPlans.includes(0))
 if(!a.exchange.done&&phase==='returning')assert.ok(b.raftPlans.includes(0)&&!a.raftPlans.includes(121))
 if(phase==='outbound')assert.equal(b.stock[1],2*a.exchange.done)
 if(phase==='returning')assert.equal(a.stock[0],3*a.exchange.done)
 }
 assert.ok(a.exchange.closed,JSON.stringify([n,mode,a.hulls[0]]))
 assert.ok(!a.hulls[0].merchant)
 const trips=mode==='recall'?0:order.trips
 assert.equal(a.stock[0],3*trips);assert.equal(b.stock[1],2*trips)
 assert.equal(a.exchange.done,trips)
 assert.deepEqual(a.raftPlans,trips?[0,121]:[0])
 assert.deepEqual(b.raftPlans,trips?[121,0]:[121])
 assert.equal(a.hulls.length,1);assert.equal(b.hulls.length,0)
 assert.ok(command(b,accept))
 return t
}
{
 const crews=islands.map(({id})=>({id,hulls:[],stock:[0,0,0,0,0],built:[],gov:{embargo:{}},routes:[],treaties:[0,1]}))
 const [a,b]=crews
 a.stock[1]=36;b.stock[0]=36
 const small={x:-8,z:-161,r:0,id:1,type:1,y:.34}
 const wide={...small,x:6,id:2,rig:120}
 a.hulls.push(small,wide)
 const order={action:'offer',n:1,give:1,want:0,send:10,take:12,trips:3}
 const accept={action:'accept',n:0,id:1}
 const command=(c,m)=>tradeOrder(c,m,crews,islands,0,String(c.id))
 assert.equal(tradeView(a,crews,islands).slots,12)
 assert.ok(command(a,{...order,send:13}))
 assert.equal(command(a,order),undefined)
 wide.rig=56
 assert.ok(command(b,accept))
 assert.equal(a.stock[1],36);assert.equal(b.stock[0],36)
 wide.rig=120
 assert.equal(command(b,accept),undefined)
 assert.equal(a.exchange.raft,2)
 let held=false
 for(let i=0;i<600*120&&!a.exchange.closed;i++){
 const t=i/120
 if(a.exchange.phase==='waiting'&&!held){
 wide.rig=0
 const stock=[a.stock[1],b.stock[0]]
 for(let n=0;n<800;n++)freight(a,1/120,islands,height,crews,t+n/120)
 i+=800
 assert.match(a.exchange.wait,/12 slots/)
 assert.deepEqual([a.stock[1],b.stock[0]],stock)
 wide.rig=120;held=true
 }
 freight(a,1/120,islands,height,crews,t)
 harborContacts(crews,helpers,nearest,height)
 assert.ok(!small.merchant)
 if(a.exchange.phase==='returning')assert.equal(wide.load,12)
 }
 assert.ok(held&&a.exchange.closed)
 assert.equal(a.exchange.done,3)
 assert.deepEqual([a.stock[1],b.stock[1],a.stock[0],b.stock[0]],[6,30,36,0])
 console.log('PASS three expanded trade voyages, larger return load, capacity recheck and automatic restart')
}
{
 const crews=islands.map(({id})=>({id,hulls:[],stock:[0,0,0,0,0],built:[],gov:{embargo:{}},routes:[],treaties:[0,1]}))
 const [a,b]=crews
 a.hulls.push({x:-5.5,z:-160.5,r:0,id:1,type:1,y:.34})
 a.stock[1]=2;b.stock[0]=3
 Object.assign(b,{woodCamp:true,raftPlans:[120]})
 assert.equal(tradeView(a,crews,islands).campReady,false)
 b.campRaftBuilt=true
 assert.equal(tradeOrder(a,{action:'offer',n:1,give:1,want:0,send:2,take:3,trips:1},crews,islands,0,'captain'),undefined)
 assert.equal(a.exchange.backPlan,120)
 for(let i=0;i<36000&&!a.exchange.closed;i++){
 assert.ok(!a.raftPlans)
 freight(a,1/60,islands,height,crews,i/60)
 }
 assert.deepEqual(a.raftPlans,[120]);assert.equal(a.stock[0],3)
 assert.equal(a.hulls.length,1);assert.equal(a.hulls[0].rig,undefined)
 console.log('PASS Tide drawing arrives with payment without changing the trading raft')
}
for(let n=1;n<8;n++)console.log('PASS two-port exchange with crew',n,'in',voyage(n,60,'once').toFixed(1),'s')
for(const mode of ['repeat','recall','break'])for(const hz of [60,120,240]){
 voyage(1,hz,mode)
 console.log('PASS',hz,'Hz barter',mode,'with save and conserved exports and payment')
}
