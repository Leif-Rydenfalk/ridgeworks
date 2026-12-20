import assert from 'node:assert/strict'
import {payloadKg,sinkage,driftYaw,harborContacts,deckHeight,landing,cutsPier} from '../rules/harbor.mjs'
import {helm} from '../rules/maritime.mjs'
import {embark,passHelm,park,board,trackHull,launchHull} from '../rules/vehicles.mjs'
import {freight} from '../rules/maritime.mjs'
const sea={x:0,z:80,radius:20},deep=()=>-5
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
 for(const payload of [{load:8},{ferry:{aboard:true,mass:192}}]){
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
