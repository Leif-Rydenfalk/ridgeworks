// Horizontal contact at the waterline. The buoyancy integrator owns heave, pitch and roll.
// Local axes are starboard and forward. A pier has eight planks starting at its root.
function footprint(x,z,r,width,length,offset=0){
 const c=Math.cos(r),s=Math.sin(r)
 return {x:x+s*offset,z:z-c*offset,c,s,width,length}
}
function deck(b){return footprint(b.x,b.z,b.r,1.25,4,3.5)}
function hull(b){
 const raft=b.type===1
 if(raft&&b.rig&120){
 // Each occupied side has a full-length rail. Move the contact box
 // toward the extended side but leave the hull's mass origin alone.
 const port=b.rig&40?.68:0,starboard=b.rig&80?.68:0
 const center=(starboard-port)/2
 return footprint(b.x+center*Math.cos(b.r),b.z+center*Math.sin(b.r),b.r,1.36+(port+starboard)/2,2.05)
 }
 return footprint(b.x,b.z,b.r,raft?1.36:1.22,raft?2.05:2.24,raft?0:.15)
}
function span(b,x,z){
 return b.width*Math.abs(b.c*x+b.s*z)+b.length*Math.abs(b.s*x-b.c*z)
}
function overlap(a,b){
 const x=a.x-b.x,z=a.z-b.z
 if(x*x+z*z>49)return
 let depth=Infinity,nx,nz
 for(const [i,j] of [[a.c,a.s],[a.s,-a.c],[b.c,b.s],[b.s,-b.c]]){
 const d=x*i+z*j,h=span(a,i,j)+span(b,i,j)-Math.abs(d)
 if(h<=0)return
 if(h<depth){depth=h;nx=d<0?-i:i;nz=d<0?-j:j}
 }
 return {depth,nx,nz,a,b}
}
// Contact probes follow the same YXZ transform as the island aircraft.
// Positions are in metres relative to the model origin at the wheels.
const probes=[]
for(let i=-4;i<=4;i++)probes.push([0,1,i*.65,.61,'Fuselage'])
for(let i=-7;i<=7;i++)if(Math.abs(i)>1)probes.push([i*.6,1,0,.37,'Wing'])
for(let i=-2;i<=2;i++)if(i)probes.push([i*.72,1,2.61,.36,'Tail'])
probes.push([0,1.47,-.77,.51,'Canopy'],[0,2,2.75,.37,'Tail'])
const marineProbes=probes.slice()
for(const side of [-1,1])for(let i=-5;i<=4;i++)
 marineProbes.push([side*1.09,i===-5 ? .34 : .23,i*.4,.25,'Float'])
export function airframe(p,marine=false){
 const c=Math.cos(p.bearing),s=Math.sin(p.bearing)
 const cr=Math.cos(p.roll),sr=Math.sin(p.roll),cp=Math.cos(p.pitch),sp=Math.sin(p.pitch)
 return (marine?marineProbes:probes).map(([x,y,z,r,label])=>{
 const right=x*cr+y*sr,up=y*cr-x*sr,back=z*cp+up*sp
 return {x:p.x+c*right-s*back,y:p.y+up*cp-z*sp,z:p.z+s*right+c*back,r,label}
 })
}
export function cutsPier(b,boat){
 if(boat.atSea)return false
 if(boat.type===4){
 if(Math.hypot(b.x-boat.x,b.z-boat.z)>13)return false
 const frame=airframe({x:boat.x,y:boat.y??0,z:boat.z,bearing:boat.r??0,pitch:boat.pitch||0,roll:boat.roll||0},true)
 return !!marineHit(frame,deck(b),Math.max(.06,b.y||0)+.66)
 }
 return !!overlap(hull(boat),deck(b))
}
export function deckHeight(x,z,crews,ground){
 for(const crew of crews)for(const b of crew.built){
 if(b.k!==2)continue
 const dx=x-b.x,dz=z-b.z,c=Math.cos(b.r),s=Math.sin(b.r)
 if(Math.abs(dx*c+dz*s)<=1.25&&Math.abs(dx*s-dz*c-3.5)<=4)ground=Math.max(ground,b.y+.66)
 }
 return ground
}
export function landing(p,crews,ground){
 // Prefer the deck on either side over jumping into water. Also check bow and stern.
 const c=Math.cos(p.bearing),s=Math.sin(p.bearing)
 let best
 for(const [side,along] of p.mode===3?[[-2,2],[2,2],[-2,-2],[2,-2]]:[[-2.35,0],[2.35,0],[0,-3],[0,3.1]]){
 const x=p.x+c*side+s*along,z=p.z+s*side-c*along
 if(Math.abs(x)>810||Math.abs(z)>810)continue
 const y=ground(x,z),floor=deckHeight(x,z,crews,y)
 if(floor>p.y+2.15)continue
 if(crews.some(w=>[...w.hulls,...(w.routes||[])].some(b=>!b.atSea&&b!==p.hull&&b.type!==4&&overlap(footprint(x,z,0,.24,.24),hull(b)))))continue
 const score=floor>y?100:Math.min(.5,y)
 if(!best||score>best.score)best={x,y:Math.max(0,floor),z,score}
 }
 return best
}

// Cargo and a lashed-down rover displace water even under automatic control.
// Bit positions are saved with the hull. Parts can be salvaged for their timber.
export const rigParts=[
 {bit:1,label:'Wing sail',wood:3,kg:20,help:'Catch more wind. Expect more heel in a crosswind.'},
 {bit:2,label:'Centerboard',wood:2,kg:32,help:'Grip the water to cut sideways slip. Needs deeper water.'},
 {bit:4,label:'Long rudder',wood:2,kg:12,help:'Turn tighter at speed. Adds drag on straight runs.'}
]
export const floats=Array.from({length:4},(_,i)=>({
 bit:8<<i,side:i%2,x:i%2?1.7:-1.7,forward:i<2?1.04:-1.04,
 label:(i%2?'Starboard':'Port')+(i<2?' bow':' stern'),wood:2,kg:12
}))
const layouts=Array.from({length:16},(_,mask)=>{
 const parts=floats.filter(f=>f.bit&(mask<<3))
 const racks=[0,1].map(side=>parts.filter(f=>f.side===side))
 return {parts,racks,capacity:racks.map(r=>4+r.length)}
})
export const floatLayout=bits=>layouts[(bits>>3)&15]
export const raftWood=bits=>8+[...rigParts,...floats].reduce((n,r)=>n+((bits&r.bit)?r.wood:0),0)
export const rigWeight=bits=>rigParts.reduce((kg,r)=>kg+((bits&r.bit)?r.kg:0),12*floatLayout(bits).parts.length)
export const rudderGain=b=>b?.rig&4?1.45:1
export function blocksRail(next,other){
 if(other.atSea)return false
 if(other.type!==4)return other.type<=2&&overlap(hull(next),hull(other))
 if(Math.hypot(next.x-other.x,next.z-other.z)>10)return false
 const frame=airframe({...other,bearing:other.r,pitch:other.pitch||0,roll:other.roll||0},true)
 return marineHit(frame,hull(next),(next.y??.34)+.44,true)
}
export function refit(p,c,id,before,bit,crews=[c]){
 const b=p.hull,part=rigParts.find(r=>r.bit===bit)||floats.find(r=>r.bit===bit)
 if(!part||p.mode!==1||!b||b.id!==id||id<1||b.type!==1||b.driver!==p.id||!c.hulls.includes(b))return 'Take the helm of your sailing raft'
 if(!p.kit.anchor)return 'Drop anchor before working on the raft'
 if((b.rig||0)!==before)return 'Rig changed · check the fitted parts'
 const remove=!!(before&bit)
 if(!remove&&c.stock[0]<part.wood)return 'Need '+part.wood+' wood'
 if(part.side!=null){
 const next={...b,rig:before^bit}
 if(remove&&b.bays?.[part.side]?.length>4)return 'Clear the outer crates on this side first'
 if(!remove&&crews.some(w=>w.built?.some(d=>d.k===2&&cutsPier(d,next))||
 [...w.hulls,...(w.routes||[])].some(other=>other!==b&&blocksRail(next,other))))return 'Move clear of piers, boats and aircraft'
 b.deckRevision=(b.deckRevision||0)+1
 }
 c.stock[0]+=remove?part.wood:-part.wood
 b.rig=before^bit
 return part.label+(remove?' salvaged':' fitted')
}
export function carried(b){
 return b?.bays?b.bays[0].length+b.bays[1].length:0
}
// Positive roll drops the port side. The righting moment grows with hull mass.
export function cargoRoll(b,ballast=false){
 if(b?.rig&120)return raftTrim(b,ballast).roll
 if(!b?.bays)return 0
 const torque=(b.bays[0].length-b.bays[1].length)*24*.68
 return Math.atan2(torque,((b.type===1?260:760)+payloadKg(b)+(ballast?180:0))*.83)
}
export function payloadKg(b){
 return (b?.rig?rigWeight(b.rig):0)+(b?.passenger?65:0)+((b?.load||0)+carried(b))*24+(b?.ferry?.aboard?b.ferry.mass||0:0)
}
// Linear hydrostatics in kg and metres. Solve heave, roll and pitch
// together. A corner's local rise is h + x*roll + forward*pitch.
// Each float displaces 30 kg at the bare hull waterline, with a
// waterplane of 0.14 m². The same mounts support outboard crates.
export function raftTrim(b,ballast=false,wave,heel=0){
 const layout=floatLayout(b.rig),kg=payloadKg(b)+(ballast?180:0)
 const height=180/.14,beam=(260+kg)*.83,length=980+kg
 let hh=height,rr=beam,pp=length,hr=0,hp=0,rp=0
 const stacks=b.bays||[[],[]]
 let lift=-kg,roll=heel*beam+(Math.min(4,stacks[0].length)-Math.min(4,stacks[1].length))*24*.68,pitch=0
 if(wave){
 const a=wave(1.65,1),d=wave(-1.65,-1),c=wave(-1.65,1),e=wave(1.65,-1)
 lift+=height*(a+e+c+d)/4
 pitch+=length*(a+e-c-d)/6.6
 roll+=beam*(a+c-e-d)/4
 }
 for(const f of layout.parts){
 const {x,forward:z,side}=f
 const occupied=b.merchant?b.load>8+layout.parts.indexOf(f):stacks[side].length>4+layout.racks[side].indexOf(f)
 const crate=occupied?24:0
 const support=30+(wave?140*wave(z,x):0)
 lift+=support
 roll+=x*(support-f.kg-crate)
 pitch+=z*(support-f.kg-crate)
 hh+=140;hr+=140*x;hp+=140*z;rr+=140*x*x;pp+=140*z*z;rp+=140*x*z
 }
 // Eliminate heave, then solve the two remaining moment equations.
 rr-=hr*hr/hh;pp-=hp*hp/hh;rp-=hr*hp/hh
 roll-=hr*lift/hh;pitch-=hp*lift/hh
 const det=rr*pp-rp*rp,r=(roll*pp-pitch*rp)/det,p=(pitch*rr-roll*rp)/det
 return {rise:(lift-hr*r-hp*p)/hh-(b.rig&2?.09:0),roll:Math.atan(r),pitch:Math.atan(p)}
}
export function sinkage(b,ballast=false){
 if(b?.rig&120)return -raftTrim(b,ballast).rise
 return (b?.rig&2?.09:0)+Math.min(.26,((ballast?180:0)+payloadKg(b))*.14/180)
}
function shoreline(a,island,height,extraDraft){
 if((a.x-island.x)**2+(a.z-island.z)**2>(island.radius+6)**2)return
 const limit=.04-extraDraft
 let high=limit,x,z
 for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
 const px=a.x+i*a.width*a.c+j*a.length*a.s,pz=a.z+i*a.width*a.s-j*a.length*a.c
 const h=height(island,px,pz)
 if(h>high){high=h;x=px;z=pz}
 }
 if(x===undefined)return
 let nx=height(island,x-.4,z)-height(island,x+.4,z),nz=height(island,x,z-.4)-height(island,x,z+.4)
 let slope=Math.hypot(nx,nz)
 if(slope<.025){nx=a.x-island.x;nz=a.z-island.z;slope=Math.hypot(nx,nz)||1}
 return {nx:nx/slope,nz:nz/slope,depth:Math.min(.75,(high-limit)*.8/Math.max(.15,slope))}
}
export function mass(p){return (p.mode===1?260:760)+(p.kit.ballast?180:0)+payloadKg(p.hull)}
// Project the touching edge (or a single corner) onto the tangent (nz,-nx).
function edge(box,nx,nz,sign){
 let center=box.x*nz-box.z*nx,extent=0
 for(const [x,z,length] of [[box.c,box.s,box.width],[box.s,-box.c,box.length]]){
 const normal=x*nx+z*nz,tangent=(x*nz-z*nx)*length
 if(Math.abs(normal)<1e-7)extent+=Math.abs(tangent)
 else center+=sign*Math.sign(normal)*tangent
 }
 return [center-extent,center+extent]
}
// Integrate linear plus quadratic water drag exactly. A hard glancing blow
// sheds spin faster than a gentle tap. Positive yaw turns right.
export function driftYaw(body,dt){
 const rate=body.yawRate||0
 if(!rate)return 0
 const decay=Math.exp(-3.4*dt),drag=Math.abs(rate)*(1-decay)/3.4
 const next=rate*decay/(1+drag)
 body.yawRate=Math.abs(next)<1e-7?0:next
 return Math.sign(rate)*Math.log1p(drag)
}
function inverseInertia(box,invMass){
 return 3*invMass/(box.width**2+box.length**2)
}
function resolve(a,b,{nx,nz,depth,a:box,b:other},bounce){
 const ia=1/mass(a),ib=b?1/mass(b):0,f=ia/(ia+ib)
 let ra=0,rb=0,ja=0,jb=0
 if(box){
 const [lo,hi]=edge(box,nx,nz,-1),[left,right]=edge(other,nx,nz,1)
 const ca=a.x*nz-a.z*nx,cb=b?b.x*nz-b.z*nx:ca
 // For parallel faces put the pressure center inside their common span.
 const u=Math.max(lo,left),v=Math.min(hi,right)
 const point=u<=v?Math.max(u,Math.min(v,(ca+cb)/2)):(u+v)/2
 ra=point-ca;rb=point-cb
 ja=inverseInertia(box,ia);jb=inverseInertia(other,ib)
 }
 const closing=(a.vx-(b?.vx||0))*nx+(a.vz-(b?.vz||0))*nz+ra*((a.yawRate||0)+(a.helmRate||0))-rb*((b?.yawRate||0)+(b?.helmRate||0))
 const j=closing<0?-closing*(closing< -2?1+bounce:1)/(ia+ib+ra*ra*ja+rb*rb*jb):0
 const impulse=j*(ia+ib)
 if(j>0){
 for(const [body,dv,spin] of [[a,j*ia,j*ra*ja],[b,j*ib,-j*rb*jb]]){
 if(!body?.id||dv<.6||body.impact&&body.impact.dv>dv)continue
 body.impact={dv,spin}
 }
 }
 if(j&&ra)a.yawRate=(a.yawRate||0)+j*ra*ja
 if(j&&b&&rb)b.yawRate=(b.yawRate||0)-j*rb*jb
 a.x+=nx*depth*f;a.z+=nz*depth*f
 a.vx+=nx*impulse*f;a.vz+=nz*impulse*f
 if(b){
 b.x-=nx*depth*(1-f);b.z-=nz*depth*(1-f)
 b.vx-=nx*impulse*(1-f);b.vz-=nz*impulse*(1-f)}
}
export function harborContacts(crews,players,nearby,height){
 const moving=[],fixed=[],planes=[],moored=[],piers=[]
 for(const crew of crews)for(const b of [...crew.hulls,...(crew.routes||[])]){
 if(b.atSea)continue
 const p=players.get(b.driver)
 if(b.type===4){
 if((b.y??0)<6)planes.push(p?.hull===b?p:{x:b.x,y:b.y??0,z:b.z,bearing:b.r,pitch:0,roll:0,lift:b.liftFlight?.loadVelocity})
 continue
 }
 if(b.type>=4)continue
 if(p&&p.hull===b&&!p.kit.anchor&&!p.tied)moving.push(p)
 else if(!p&&(b.id<0||b.merchant)&&!b.off)moving.push({x:b.x,z:b.z,vx:b.vx||0,vz:b.vz||0,mode:1,bearing:b.r,hull:b,yawRate:b.yawRate||0,helmRate:b.helmRate||0,kit:{}})
 else{fixed.push(hull(b));moored.push(b)}
 }
 if(!moving.length&&!planes.some(p=>p.mode===3))return
 for(const crew of crews)for(const b of crew.built)if(b.k===2){
 const box=deck(b)
 fixed.push(box);piers.push({box,top:(b.y??.06)+.66})
 }
 // Re-evaluate after each correction so a boat alongside a pier can transmit a push.
 for(let pass=0;pass<4;pass++){
 let changed=false
 for(const p of planes)if(resolveSeaplane(p,moving,moored,piers))changed=true
 for(let i=0;i<moving.length;i++){
 const p=moving[i]
 const shape=()=>hull({type:p.mode,rig:p.hull.rig,r:p.bearing,x:p.x,z:p.z})
 let a=shape()
 for(let j=i+1;j<moving.length;j++){
 const q=moving[j]
 if(Math.abs(p.x-q.x)>6||Math.abs(p.z-q.z)>6)continue
 const hit=overlap(a,hull({type:q.mode,rig:q.hull.rig,r:q.bearing,x:q.x,z:q.z}))
 if(hit){resolve(p,q,hit,.22);a=shape();changed=true}
 }
 for(const b of fixed){
 const hit=overlap(a,b)
 if(hit){resolve(p,null,hit,.12);a=shape();changed=true}
 }
 const beach=shoreline(a,nearby(p),height,sinkage(p.hull,p.kit.ballast))
 if(beach){resolve(p,null,beach,0);changed=true}
 }
 if(!changed)break
 }
 for(const p of planes)if(p.mode===3){
 p.x=Math.max(-810,Math.min(810,p.x));p.z=Math.max(-810,Math.min(810,p.z))
 p.hull.x=p.x;p.hull.y=p.y;p.hull.z=p.z
 }
 for(const p of moving){p.hull.x=p.x;p.hull.z=p.z;if(p.hull.id<0||p.hull.merchant){p.hull.vx=p.vx;p.hull.vz=p.vz;p.hull.yawRate=p.yawRate||0}}
}

// Sphere against a solid oriented footprint capped at deck height. If the
// centre is inside, exit through the nearest side or top, never below water.
function marineHit(points,box,top,locked=false){
 let best
 const {c,s,width,length}=box
 for(const point of points){
 const dx=point.x-box.x,dz=point.z-box.z
 const x=dx*c+dz*s,z=dx*s-dz*c,r=point.r
 if(Math.abs(x)>=width+r||Math.abs(z)>=length+r||point.y>=top+r)continue
 let u=x-Math.max(-width,Math.min(width,x)),v=z-Math.max(-length,Math.min(length,z))
 let y=locked?0:Math.max(0,point.y-top)
 const d2=u*u+v*v+y*y
 if(d2>=r*r)continue
 let depth
 if(d2>1e-14){
 const d=Math.sqrt(d2)
 depth=r-d;u/=d;v/=d;y/=d
 }else{
 const side=width-Math.abs(x),end=length-Math.abs(z),up=locked?Infinity:top-point.y
 if(up<=side&&up<=end){depth=r+up;y=1}
 else if(side<end){depth=r+side;u=x<0?-1:1}
 else{depth=r+end;v=z<0?-1:1}
 }
 if(!best||depth>best.depth)best={point,depth,x:c*u+s*v,y,z:s*u-c*v}
 }
 return best
}
export const flightMass=p=>520+(p.hull?.passenger?65:0)
function resolveSeaplane(p,moving,moored,piers){
 const flying=p.mode===3
 let points,changed=false
 function collide(box,top,q,boatBox=box){
 if(p.y>top+5||Math.abs(p.x-box.x)>10||Math.abs(p.z-box.z)>10)return
 points??=airframe(p,true)
 const hit=marineHit(points,box,top,!flying)
 if(!hit||hit.depth<1e-7)return
 const {point,depth,x,y,z}=hit
 // Buoyancy supports the boat vertically. Only the aircraft moves up.
 // The lever arm and inverse yaw inertia give point velocity at impact.
 const ia=flying?1/flightMass(p):0,ib=q?1/mass(q):0
 const ra=(point.x-p.x)*z-(point.z-p.z)*x
 const rb=q?(point.x-q.x)*z-(point.z-q.z)*x:0
 const ja=ia/6,jb=q?inverseInertia(boatBox,ib):0
 const velocity=flying?p:p.lift
 const closing=((velocity?.vx||0)-(q?.vx||0))*x+(velocity?.vy||0)*y+
 ((velocity?.vz||0)-(q?.vz||0))*z+ra*(p.yawRate||0)-rb*((q?.yawRate||0)+(q?.helmRate||0))
 const weight=ia+ib*(x*x+z*z)
 const impulse=Math.max(0,-closing)*(closing< -2?1.12:1)/(weight+ra*ra*ja+rb*rb*jb)
 const push=depth/weight
 if(flying){
 p.x+=push*ia*x;p.y+=push*ia*y;p.z+=push*ia*z
 const dv=impulse*ia
 p.vx+=dv*x;p.vy+=dv*y;p.vz+=dv*z
 p.yawRate=(p.yawRate||0)+impulse*ra*ja
 if(dv>.6&&(!p.impact||p.impact.dv<dv))p.impact={dv,part:point.label}
 if(dv>5)p.throttle=0
 points=null
 }
 if(q){
 q.x-=push*ib*x;q.z-=push*ib*z
 q.vx-=impulse*ib*x;q.vz-=impulse*ib*z
 const spin=-impulse*rb*jb,dv=impulse*ib*Math.hypot(x,z)
 q.yawRate=(q.yawRate||0)+spin
 if(q.id&&dv>.6&&(!q.impact||q.impact.dv<dv))q.impact={dv,spin}
 }
 changed=true
 }
 function vessel(b,q){
 const body=q||b
 if(Math.abs(p.x-body.x)>8||Math.abs(p.z-body.z)>8)return
 const {x,z}=body,r=q?q.bearing:b.r
 const box=hull({x,z,r,type:b.type,rig:b.rig})
 // Occupied hull heights already include ballast and cargo, even at anchor.
 const level=b.driver ? (q||b).y : (b.y??.34)-sinkage(b)
 const raft=b.type===1
 collide(box,level+(raft ? .44 : .68),q)
 // Thin vertical obstructions rise above the deck. Use hull inertia
 // for mast and windscreen strikes as well as direct hull impacts.
 const upper=raft?footprint(body.x,body.z,r,.11,.11,.83):footprint(body.x,body.z,r,.84,.22,.82)
 collide(upper,level+(raft?3.35:1.55),q,box)
 }
 if(flying){
 for(const {box,top} of piers)collide(box,top,null)
 for(const b of moored)vessel(b,null)
 }
 for(const q of moving)vessel(q.hull,q)
 return changed
}
