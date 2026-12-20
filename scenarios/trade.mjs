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
 const order={action:'offer',n,give:1,want:0,send:2,take:3,trips:mode==='repeat'?3:1}
 const accept={action:'accept',n:0,id:1}
 const command=(c,m)=>tradeOrder(c,m,crews,islands,t,String(c.id))
 let t=0
 assert.ok(command(a,{...order,take:9}))
 assert.ok(command(a,{...order,send:-1}))
 assert.ok(command(a,{...order,want:1}))
 assert.equal(command(a,order),undefined)
 assert.equal(tradeView(b,crews,islands).deals[0].from,0)
 assert.equal(a.stock[1],10)
 assert.ok(command(a,accept));assert.ok(command(b,{...accept,id:2}))
 assert.match(tradeOrder(b,accept,crews,islands,t,'0'),/different leader/)
 assert.equal(command(b,accept),undefined);assert.ok(command(b,accept))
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
 if(phase==='outbound')assert.equal(b.stock[1],2*a.exchange.done)
 if(phase==='returning')assert.equal(a.stock[0],3*a.exchange.done)
 }
 assert.ok(a.exchange.closed,JSON.stringify([n,mode,a.hulls[0]]))
 assert.ok(!a.hulls[0].merchant)
 const trips=mode==='recall'?0:order.trips
 assert.equal(a.stock[0],3*trips);assert.equal(b.stock[1],2*trips)
 assert.equal(a.exchange.done,trips)
 assert.ok(command(b,accept))
 return t
}
for(let n=1;n<8;n++)console.log('PASS two-port exchange with crew',n,'in',voyage(n,60,'once').toFixed(1),'s')
for(const mode of ['repeat','recall','break'])for(const hz of [60,120,240]){
 voyage(1,hz,mode)
 console.log('PASS',hz,'Hz barter',mode,'with save and conserved exports and payment')
}
