import assert from 'node:assert/strict'
import {harborContacts,deckHeight,landing,cutsPier} from '../rules/harbor.mjs'
import {helm} from '../rules/maritime.mjs'
import {board,trackHull,launchHull} from '../rules/vehicles.mjs'
const sea={x:0,z:80,radius:20},deep=()=>-5
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' != '+b)
function pilot(id,type,x,z,r=0){
 const hull={driver:0,type,x,z,r,y:.4}
 const p={id,x,z,y:.5,kit:{}}
 assert.ok(board(p,hull))
 return p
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
