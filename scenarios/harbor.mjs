import assert from 'node:assert/strict'
import {homeRaft} from '../rules/trade.mjs'
import {readMeter} from '../rules/production.mjs'
import {integrate} from '../rules/motion.mjs'
import {raftTrim,floatLayout,refit,cargoRoll,payloadKg,sinkage,driftYaw,harborContacts,deckHeight,landing,cutsPier} from '../rules/harbor.mjs'
import {helm,handleDeck,deckStatus} from '../rules/maritime.mjs'
import {embark,passHelm,park,board,trackHull,launchHull} from '../rules/vehicles.mjs'
import {freight} from '../rules/maritime.mjs'
const sea={x:0,z:80,radius:20},deep=()=>-5
{
 const pier={k:2,x:-2.5,z:60,r:0},yard={built:[pier],hulls:[]}
 const first={x:-5.5,z:56.5,r:0,type:1}
 assert.ok(!cutsPier(pier,first)&&cutsPier(pier,{...first,rig:16}))
 const copy=launchHull(yard,1,sea,deep,[yard],16)
 assert.ok(copy&&copy.rig===16&&!cutsPier(pier,copy))
 console.log('PASS blueprint launch checks fitted rails against a pier before choosing a berth')
}
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' != '+b)
function pilot(id,type,x,z,r=0){
 const hull={driver:0,type,x,z,r,y:.4}
 const p={id,x,z,y:.5,kit:{}}
 assert.ok(board(p,hull))
 return p
}
{
 const captain=pilot(1,1,0,0),raft=captain.hull
 captain.crew=1;raft.id=10
 const mate={id:2,x:0,y:.4,z:0,crew:2,kit:{}}
 assert.ok(embark(mate,captain))
 mate.crew=1;mate.y=10
 assert.ok(embark(mate,captain))
 mate.y=.4;captain.vz=4
 assert.ok(embark(mate,captain))
 captain.vz=2
 assert.equal(embark(mate,captain),undefined)
 assert.equal(payloadKg(raft),65)
 assert.ok(sinkage(raft)>0)
 assert.equal(passHelm(captain,mate),true)
 assert.equal(raft.driver,mate.id)
 assert.equal(mate.vz,2)
 assert.equal(payloadKg(raft),0)
}
{
 const p=pilot(8,1,0,0),b=p.hull
 p.crew=0;b.id=7
 const island={id:8,x:0,z:21,radius:17,ore:20,tier:1,owner:0}
 const c={id:0,stock:[0,0,0,0,0],hulls:[b,{type:6,island:8}],routes:[{target:8,reserve:2,load:0}],wharves:{8:4}}
 const order=(task,side,revision=b.deckRevision||0)=>handleDeck(c,p,island,{task,side,revision,id:7,island:island.id})
 assert.ok(order('load',0))
 p.kit.anchor=true
 p.z=-30;assert.ok(order('load',0));p.z=0
 island.owner=1;assert.ok(order('load',0));island.owner=0
 assert.equal(order('load',0),undefined)
 assert.ok(order('load',0,0))
 assert.equal(order('load',0),undefined)
 assert.ok(order('load',0))
 assert.equal(c.wharves[8],2);assert.equal(island.ore,20)
 assert.equal(readMeter(c,'aboard'),2)
 assert.ok(!order('shift',1));assert.equal(cargoRoll(b),0)
 Object.assign(island,{id:24,tier:2,ore:9})
 for(let i=0;i<3;i++)assert.ok(!order('load',1))
 assert.ok(order('load',1));assert.equal(island.ore,6)
 assert.equal(payloadKg(b),120)
 assert.ok(cargoRoll(b)<0)
 for(let i=0;i<300;i++)integrate(p,1/120,0,-20,0)
 const tilted=p.roll
 assert.ok(!order('shift',0))
 for(let i=0;i<300;i++)integrate(p,1/120,0,-20,0)
 assert.ok(p.roll>tilted+.07)
 assert.ok(order('unload'))
 const saved=JSON.parse(JSON.stringify(b))
 assert.deepEqual(saved.bays,[[1,2],[1,2,2]])
 b.driver=0
 assert.equal(homeRaft(c,island),undefined)
 b.driver=p.id
 island.id=0
 assert.equal(deckStatus(c,p,island).home,true)
 assert.ok(!order('unload'))
 assert.ok(order('unload'))
 assert.deepEqual(c.stock,[0,2,3,0,0]);assert.equal(payloadKg(b),0)
 console.log('PASS wharf reserve, mixed crates, stale load, rack limit, heel, trim and single payout')
}
{
 const p=pilot(8,1,0,0),b=p.hull
 p.crew=0;b.id=7;p.kit.anchor=true
 const island={id:8,x:0,z:21,radius:17,ore:20,tier:1,owner:0}
 const c={id:0,stock:[8,0],hulls:[b],built:[],wharves:{},routes:[]}
 const fit=(bit,before=b.rig||0)=>refit(p,c,7,before,bit)
 const load=(side,revision=b.deckRevision)=>handleDeck(c,p,island,{task:'load',side,revision,id:7,island:8})
 c.built.push({k:2,x:-3,z:0,r:0})
 assert.match(fit(8),/pier/);assert.equal(c.stock[0],8)
 c.built=[]
 const other={type:2,x:-3,z:0,r:0}
 c.hulls.push(other);assert.match(fit(8),/boats/);c.hulls.pop()
 const plane={type:4,x:3,y:.1,z:0,r:0}
 c.hulls.push(plane)
 assert.match(fit(16),/aircraft/);assert.equal(c.stock[0],8)
 plane.y=9;assert.match(fit(16),/fitted/);assert.match(fit(16),/salvaged/)
 c.hulls.pop()
 assert.match(fit(8),/fitted/);assert.match(fit(8,0),/changed/)
 assert.equal(b.rig,8);assert.equal(c.stock[0],6)
 assert.deepEqual(deckStatus(c,p,island).capacity,[5,4])
 assert.ok(load(0,0));assert.equal(island.ore,20)
 for(let i=0;i<5;i++)assert.ok(!load(0))
 assert.ok(load(0));assert.match(fit(8),/Clear/)
 for(const bit of [16,32,64])assert.match(fit(bit),/fitted/)
 assert.equal(c.stock[0],0)
 assert.ok(!load(0))
 for(let i=0;i<6;i++)assert.ok(!load(1))
 assert.ok(load(1));assert.equal(island.ore,8)
 assert.equal(payloadKg(b),336)
 assert.equal(readMeter(c,'aboard'),12)
 close(cargoRoll(b),0);close(raftTrim(b).pitch,0)
 assert.ok(sinkage(b)<sinkage({type:1,bays:[[1,1,1,1],[1,1,1,1]]}))
 island.id=0
 assert.ok(!handleDeck(c,p,island,{task:'unload',revision:b.deckRevision,id:7,island:0}))
 assert.equal(c.stock[1],12)
 for(const bit of [8,16,32,64])assert.match(fit(bit),/salvaged/)
 assert.equal(c.stock[0],8)
 console.log('PASS four floats, pier and boat clearance, stale order, twelve crates, unload and timber recovery')
}
for(const hz of [60,120,240]){
 for(let mask=1;mask<16;mask++){
 const p=pilot(1,1,0,0),b=p.hull
 b.rig=mask<<3
 const {capacity}=floatLayout(b.rig)
 b.bays=[Array(capacity[0]).fill(1),[]]
 const a=raftTrim(b)
 const mirror=raftTrim({rig:(b.rig&40)<<1|(b.rig&80)>>1,bays:[[],b.bays[0]]})
 close(a.roll,-mirror.roll);close(a.pitch,mirror.pitch);close(a.rise,mirror.rise)
 const steady=raftTrim(b,false,()=>.1)
 close(steady.rise,a.rise+.1);close(steady.pitch,a.pitch);close(steady.roll,a.roll)
 for(let i=0;i<hz*6;i++)integrate(p,1/hz,i/hz,-5,0)
 assert.ok(Math.abs(p.roll)<.6&&Math.abs(p.pitch)<.35&&Math.abs(p.y)<1)
 }
 const q=pilot(9,1,0,0);q.hull.rig=8
 const pier={k:2,x:-3,z:0,r:0}
 assert.ok(cutsPier(pier,q.hull));assert.ok(!cutsPier({...pier,x:3},q.hull))
 q.vx=-3;tick([q],[],[pier]);assert.ok(q.x>.28)
 console.log('PASS',hz,'Hz all raft layouts, mirrored roll, tide response and asymmetric rail contact')
}
function tick(ps,parked=[],built=[],land=sea,height=deep){
 const crews=[{built:[],hulls:ps.map(p=>p.hull)},{built,hulls:parked}]
 for(const p of ps)trackHull(p)
 harborContacts(crews,new Map(ps.map(p=>[p.id,p])),()=>land,height)
}
{
 const a=pilot(1,1,-1.2,0),b=pilot(2,2,1.2,0)
 a.vx=9;b.vx=-7;a.vz=2;b.vz=1
 const before=260*a.vx+760*b.vx
 tick([a,b]);close(260*a.vx+760*b.vx,before)
 close(b.vx-a.vx,.22*16);close(a.vz,2);close(b.vz,1)
 assert.ok(b.x-a.x>=2.57999);close(a.hull.x,a.x)
 const after=a.vx;tick([a,b]);close(a.vx,after)
 console.log('PASS unequal-mass hull impulse, tangential speed, no repeated bounce')
}
{
 for(const payload of [{load:8},{bays:[[1,1,3,2],[4,2,2,4]]},{ferry:{aboard:true,mass:192}}]){
 const p=pilot(1,2,0,0)
 const carrier={id:-1,type:1,x:2.4,z:0,r:0,vx:0,vz:0,...payload}
 p.vx=8
 tick([p],[carrier])
 close(760*p.vx+452*carrier.vx,760*8)
 close(carrier.vx-p.vx,8*.22)
 const beach={x:0,z:12,radius:12}
 Object.assign(carrier,{x:0,z:-2,vx:0,vz:5})
 tick([],[carrier],[],beach,(_,x,z)=>z*.2)
 close(carrier.vz,0)
 close(carrier.z,-2.05+(.04-.14*192/180)/.2)
 }
 console.log('PASS ore and rover cargo displace water and resist impacts equally at equal mass')
}
{
 // Two offset rafts rotate when the other boat clips the bow or stern.
 const inertia=260*(1.36**2+2.05**2)/3
 for(const sign of [1,-1]){
 const a=pilot(1,1,-1.35,sign),b=pilot(2,1,1.35,-sign)
 a.vx=8;b.vx=-3
 const angular=()=>[a,b].reduce((s,p)=>s+260*(p.x*p.vz-p.z*p.vx)+inertia*(p.yawRate||0),0)
 const energy=()=>[a,b].reduce((s,p)=>s+260*(p.vx*p.vx+p.vz*p.vz)+inertia*(p.yawRate||0)**2,0)
 const before=angular(),kinetic=energy()
 tick([a,b])
 close(angular(),before);close(a.vx+b.vx,5);close(a.yawRate,b.yawRate)
 assert.ok(a.yawRate*sign<0&&energy()<kinetic)
 close(a.impact.dv,8-a.vx);close(a.impact.spin,a.yawRate)
 close(b.vx-a.vx-sign*(a.yawRate+b.yawRate),11*.22)
 const rate=a.yawRate
 tick([a,b]);close(a.yawRate,rate)
 for(const hz of [60,120,240]){
 let angle=0,body={yawRate:rate}
 for(let i=0;i<hz;i++)angle+=driftYaw(body,1/hz)
 close(angle,Math.sign(rate)*Math.log1p(Math.abs(rate)*(1-Math.exp(-3.4))/3.4))
 }
 }
 console.log('PASS offset impacts conserve angular momentum, lose energy and damp equally at 60/120/240 Hz')
}
{
 // A turning bow sweeps into a moored hull even with no forward motion.
 const turning=pilot(1,1,0,0)
 turning.helmRate=2.2
 tick([turning],[{x:2.7,z:-3,type:1,r:0}])
 assert.ok(turning.vx<0&&turning.yawRate<0)
 assert.ok(turning.impact.dv>0)
 console.log('PASS rudder motion contributes to point velocity at contact')
}
{
 const carrier={id:-2,driver:0,type:1,x:2.4,y:.34,z:-1.8,r:0,vx:0,vz:-1,load:6,target:1}
 const a=pilot(1,2,0,0)
 a.vx=7;tick([a],[carrier])
 assert.ok(carrier.yawRate<0&&carrier.vx>0)
 const p={id:2,kit:{},x:carrier.x,y:.34,z:carrier.z}
 assert.ok(board(p,carrier));close(p.vx,carrier.vx);close(p.vz,-1);close(p.yawRate,carrier.yawRate)
 p.yawRate=.4;p.vx=1.5;park(p,-2)
 close(carrier.vx,1.5);close(carrier.yawRate,.4);assert.equal(carrier.load,6)
 const w=JSON.parse(JSON.stringify(carrier))
 Object.assign(w,{start:{x:-50,z:0},end:{x:50,z:0}})
 const islands=[{x:-80,z:0,radius:20},{x:80,z:0,radius:20,tier:1,owner:0}]
 const crew={routes:[w],stock:[0,0],id:0}
 freight(crew,1/120,islands)
 assert.ok(w.r<0&&w.r>-.02&&w.vx>0,'turning does not instantly reverse momentum')
 console.log('PASS loaded cargo takes a glancing hit, hands off velocity, resumes under sail')
}
{
 const a=pilot(1,2,0,0),b=pilot(2,1,2.4,0)
 b.kit.anchor=true;a.vx=7
 tick([a,b]);close(b.x,2.4);close(b.vx,0);assert.ok(a.vx<0)
 const parked={type:2,x:-2.5,z:0,r:0}
 a.vx=-9;tick([a],[parked]);close(parked.x,-2.5);assert.ok(a.vx>0)
 console.log('PASS anchored and unoccupied boats hold their berth')
}
{
 const pier={k:2,x:0,z:0,y:.55,r:Math.PI/2}
 const p=pilot(1,2,4,4,Math.PI/2)
 for(let i=0;i<240;i++){
 p.vx=.05;p.vz=-41.4;p.x+=p.vx/60;p.z+=p.vz/60;tick([p],[],[pier])
 assert.ok(p.z>=2.46999)}
 const crews=[{built:[pier],hulls:[p.hull]}]
 const foot=landing(p,crews,deep)
 close(foot.y,1.21);close(deckHeight(foot.x,foot.z,crews,-8),foot.y)
 assert.ok(cutsPier(pier,{...p.hull,z:1.5}))
 assert.ok(!cutsPier(pier,{...p.hull,z:4}))
 const home={x:0,z:0,radius:27},crew={hulls:[],built:[{k:2,x:3,z:-25,r:0}]}
 const b=launchHull(crew,2,home,deep)
 assert.ok(b&&!cutsPier(crew.built[0],b))
 const other={hulls:[{type:2,x:3,z:-30.5}],built:[]}
 const shipyard={hulls:[],built:[]}
 const second=launchHull(shipyard,2,home,deep,[other,shipyard])
 assert.ok(second&&Math.hypot(second.x-3,second.z+30.5)>=5)
 console.log('PASS rotated pier at boosted throttle, deck landing and cross-crew launch clearance')
}
{
 const beach={x:0,z:12,radius:12},height=(_,x,z)=>z*.2
 for(const ballast of [true,false]){
 const p=pilot(1,2,0,-9,Math.PI);p.kit.ballast=ballast
 for(let i=0;i<180;i++){
 p.vz=41.4;p.z+=p.vz/60;tick([p],[],[],beach,height)
 assert.ok(p.z<-1.9)}
 close(p.vz,0);close(p.z,ballast?-2.89:-2.19)
 p.vz=-9;p.z-=.15;tick([p],[],[],beach,height);close(p.vz,-9)
 }
 console.log('PASS shallow water, loaded draft and reverse off the beach')
}
{
 const p=pilot(1,2,0,0)
 p.pin={x:0,z:-80};p.kit.autopilot=true
 const nav=helm(p,[],0)
 assert.ok(nav.throttle>0)
 const stuck=helm(p,[],5.1)
 assert.match(stuck.message,/blocked/)
 assert.ok(!p.kit.autopilot&&p.kit.anchor)
 p.kit.autopilot=true;p.kit.anchor=false;p.z=-79
 assert.match(helm(p,[],6).message,/Anchored/)
 console.log('PASS blocked route cuts throttle and reports failure separately from arrival')
}
{
 let empty
 for(const cargo of [0,8]){
 const p=pilot(1,4,0,5.18),q=pilot(2,2,0,0)
 Object.assign(p,{y:0,vz:-10,throttle:1})
 if(cargo)q.hull.bays=[[1,1,3,2],[4,2,2,4]]
 tick([p,q])
 close(520*p.vz+(760+cargo*24)*q.vz,-5200)
 close(p.vz-q.vz,1.2)
 assert.equal(p.impact.part,'Fuselage')
 assert.equal(p.throttle,0)
 close(q.impact.dv,-q.vz)
 if(cargo)assert.ok(-q.vz<empty)
 else empty=-q.vz
 const after=p.vz;tick([p,q]);close(after,p.vz)
 }
 const p=pilot(1,4,0,5.18),q=pilot(2,2,0,0)
 Object.assign(p,{y:0,vz:-10});q.kit.anchor=true
 tick([p,q]);close(q.z,0);close(q.vz,0);close(p.vz,1.2)
 park(p,0);q.kit.anchor=false;q.vz=6
 tick([q],[{type:4,x:0,z:5.18,y:0,r:0}]);assert.ok(q.vz<0)
 console.log('PASS pilot and helmsman momentum, cargo, anchors and parked planes')
}
{
 const p=pilot(1,4,0,4.85),q=pilot(2,2,0,0)
 q.kit.anchor=true;q.hull.bays=[[1,1,3,2],[4,2,2,4]]
 Object.assign(p,{y:.65,vy:-5})
 tick([p,q])
 assert.equal(p.impact.part,'Fuselage')
 assert.ok(p.vy>-1);close(q.vz,0)
 console.log('PASS anchored cargo deck uses the wave-adjusted height once')
}
{
 const p=pilot(1,4,4.2,-.45),q=pilot(2,1,0,0)
 Object.assign(p,{y:1,vz:-6})
 tick([p,q]);assert.equal(p.impact.part,'Wing')
 close(p.yawRate,-4.2*p.impact.dv/6)
 close(520*p.vz+260*q.vz,-3120)
 const freight={id:-1,type:1,x:0,z:0,r:0,y:.34,load:8}
 const inbound=pilot(3,4,0,5.05)
 Object.assign(inbound,{y:0,vz:-7})
 tick([inbound],[freight])
 assert.ok(freight.vz<0&&inbound.vy>0)
 close(520*inbound.vz+452*freight.vz,-3640)
 assert.equal(freight.load,8)
 console.log('PASS glancing mast strike and loaded freight deflection')
}
for(const hz of [60,120,240]){
 const pier={x:0,y:.55,z:0,k:2,r:Math.PI/2}
 const p=pilot(1,4,3.5,5)
 Object.assign(p,{y:.1,vz:-12})
 for(let i=0;i<hz/4;i++){p.z+=p.vz/hz;tick([p],[],[pier])}
 assert.ok(p.z>=4.46&&p.vz>0)
 assert.equal(p.impact.part,'Fuselage')
 Object.assign(p,{z:0,y:4,vy:-6});delete p.impact
 trackHull(p);assert.ok(!cutsPier(pier,p.hull))
 for(let i=0;i<hz/2;i++){p.y+=p.vy/hz;tick([p],[],[pier])}
 assert.equal(p.impact.part,'Float')
 assert.ok(p.y>=1.21&&p.vy>=0)
 p.y=0;trackHull(p);assert.ok(cutsPier(pier,p.hull))
 console.log('PASS',hz,'Hz rotated pier, overflight, float landing and construction clearance')
}
