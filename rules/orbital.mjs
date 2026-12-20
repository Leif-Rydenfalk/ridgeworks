// Connected flight. The island host owns inventory, fabrication, cargo, combat and salvage.
import {deliverOre} from './surface.mjs'
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)
const mass=[5,8,6,4,3,20,5,7,2,6,4,3,2,26,3,2,1,1,1,1,1,1,1,1]
export const freshYard=()=>({next:1,ships:[],delivered:0,lost:0,plans:[],replace:false})
export function describe(cells){
 if(!Array.isArray(cells)||!cells.length||cells.length>384)return
 const grid=new Map()
 let weight=0,engines=0,guns=0,bays=0
 for(const row of cells){
 if(!Array.isArray(row)||row.length!==5||!row.every(Number.isInteger))return
 let [x,y,z,k,d]=row,key=[x,y,z].join()
 if(Math.max(Math.abs(x),Math.abs(y),Math.abs(z))>64||!mass[k]||k===5||d<0||d>=6||grid.has(key))return
 grid.set(key,k);weight+=mass[k]
 engines+=+(k===2);guns+=+(k===9);bays+=+(k===7)
 }
 if(grid.get('0,0,0')!==1||!engines)return
 const queue=[[0,0,0]];grid.delete('0,0,0')
 for(let a of queue)for(let j=0;j<3;j++)for(let sign of [-1,1]){
 const b=a.slice();b[j]+=sign
 if(grid.delete(b.join()))queue.push(b)}
 if(grid.size)return
 return {cells,weight,engines,guns,radius:.5+Math.max(...cells.map(([x,y,z])=>Math.hypot(x,y,z))),speed:Math.min(110,24+engines*1050/weight),capacity:4+2*bays,
 cost:Math.ceil(weight/36),steel:Math.ceil(cells.length/32),duration:Math.max(2,cells.length*.18)}
}
function routeError(c,plan,role,node,rocks){
 if(!plan||!['cargo','guard'].includes(role))return 'Pilot a connected build with a core and engines'
 if(role==='guard'&&!plan.guns)return 'Add a cannon to build an escort'
 if(!Number.isInteger(node)||node<0||node>=rocks.length||!rocks[node])return 'Select a route'
 if(rocks[node].kind&&rocks[node].owner!==c.id)return 'Install your crew’s drill first'
}
export function commission(c,yard,plan,role,node,rocks,repeat=false,queued=false){
 const error=routeError(c,plan,role,node,rocks)
 if(error)return error
 const reserved=queued?0:yard.batch?.left||0
 if(yard.ships.length>=8||!repeat&&yard.plans.length+reserved>=8)return 'Eight crew berths occupied or reserved'
 if(c.stock[1]<plan.cost||c.mill.steel<plan.steel||!c.parts.CPU)return 'Need '+plan.cost+' iron, '+plan.steel+' steel and one CPU'
 c.stock[1]-=plan.cost;c.mill.steel-=plan.steel;c.parts.CPU--
 const id=-(yard.next++*16+c.id+1)
 const slot=Array.from({length:8},(_,i)=>i).find(i=>!yard.ships.some(s=>s.slot===i))
 let port={x:-14-c.id*6,y:12+slot*6,z:-9}
 yard.ships.push({id,slot,crew:c.id,plan,role,node,port,...port,vx:0,vy:0,vz:0,load:0,hp:100,build:plan.duration,cool:0})
 if(!repeat)yard.plans.push({plan,role,node,id})
 return ''
}
// The yard stores the validated design, independent of later pilot edits.
// Slots are promised up front. Materials change hands only at keel laying.
export function scheduleShips(c,y,p,m,rocks){
 if(c.tech<5||p.id!==c.leader)return 'Only the crew leader can schedule construction'
 if(m.revision!==(y.revision||0))return 'Orders changed · check the shipyard'
 if(m.cancel===true){
 if(!y.batch)return 'No unpaid ships left'
 delete y.batch
 }else{
 if(y.batch)return 'Finish or cancel the current order'
 if(!p.space||!p.piloting||!p.plan||m.version!==p.version)return 'Pilot the current blueprint before ordering'
 const error=routeError(c,p.plan,m.role,m.node,rocks)
 if(error)return error
 if(!Number.isInteger(m.count)||m.count<1||m.count+y.plans.length>8)return 'Choose a quantity within the eight crew berths'
 y.batch={plan:p.plan,role:m.role,node:m.node,count:m.count,left:m.count}
 }
 y.revision=m.revision+1
 return ''
}
export function startQueued(c,y,rocks){
 const order=y.batch
 if(!order||c.autoBuild||y.ships.some(s=>s.build>0))return
 const error=commission(c,y,order.plan,order.role,order.node,rocks,false,true)
 if(error)return error
 if(!--order.left)delete y.batch
 y.revision++
}
export function yardNeeds(y){
 const batch=y.batch
 const lost=y.replace?y.plans.filter(o=>!y.ships.some(s=>s.id===o.id)):[]
 if(!batch&&!lost.length)return null
 let iron=0,steel=0
 for(const order of lost){iron+=order.plan.cost;steel+=order.plan.steel}
 if(batch){iron+=batch.plan.cost*batch.left;steel+=batch.plan.steel*batch.left}
 return {iron,steel,cpu:(batch?.left||0)+lost.length,rebuild:lost.length}
}
export function reroute(yard,id,node,targets,crew){
 const s=yard.ships.find(v=>v.id===id&&v.role==='cargo')
 const target=Number.isInteger(node)&&node>=0&&node<targets.length&&targets[node]
 if(!s||!target||target.kind&&target.owner!==crew)return 'Choose a crew hauler and an available destination'
 const order=yard.plans.find(v=>v.id===id)
 if(order)order.node=node
 s.pending=node
 return s.load?'Delivering current cargo before switching routes':'Hauler reassigned'
}
function steer(s,to,dt,stop){
 const thrust=Math.min(90,s.plan.engines*1250/(s.plan.weight+6*s.load))
 const d=distance(s,to),speed=Math.min(s.plan.speed,Math.sqrt(2*Math.min(32,.8*thrust)*Math.max(0,d-stop)))
 const vx=to.vx||0,vy=to.vy||0,vz=to.vz||0
 const scale=speed/Math.max(.001,d)
 const x=(to.x-s.x)*scale+vx,y=(to.y-s.y)*scale+vy,z=(to.z-s.z)*scale+vz
 const cap=to.path?Math.min(1,s.plan.speed/Math.max(.001,Math.hypot(x,y,z))):1
 const ax=x*cap-s.vx,ay=y*cap-s.vy,az=z*cap-s.vz
 const k=Math.min(1,dt*thrust/Math.max(.001,Math.hypot(ax,ay,az)))
 s.vx+=ax*k;s.vy+=ay*k;s.vz+=az*k
 s.x+=s.vx*dt;s.y+=s.vy*dt;s.z+=s.vz*dt
 return d<=stop+2&&Math.hypot(s.vx-vx,s.vy-vy,s.vz-vz)<12
}
// Surface haulers cross above the belt, then descend with their moving drill.
function haulSurface(s,r,c,y,dt){
 const destination=s.load?s.port:{x:r.x,y:r.y+8,z:r.z}
 const leg=s.leg||0
 const target=leg===0?{x:s.x,y:680,z:s.z}:leg===1?{...destination,y:680}:destination
 if(!steer(s,target,dt,0))return
 if(leg<2){s.leg=leg+1;return}
 if(s.load){
 deliverOre(c,r.kind,s.load);y.delivered+=s.load;r.delivered=(r.delivered||0)+s.load;s.load=0;s.leg=0
 }else if(r.bin&&r.owner===c.id){
 s.load=Math.min(r.bin,s.plan.capacity)
 r.bin-=s.load;s.leg=0
 }
}
// Reassign a depleted route only when its cargo has reached port. Let
// other ships finish deliveries and keep manually assigned drills intact.
function prospect(y,s,rocks,t){
 if(s.scanAt>t)return
 s.scanAt=t+1
 const reserved=new Set(y.plans.filter(o=>o.role==='cargo').map(o=>o.node))
 let best=-1,score=Infinity
 for(const [i,r] of rocks.entries()){
 if(r.kind||!r.left||reserved.has(i))continue
 const cost=(distance(s,r)+distance(r,s.port))/Math.min(s.plan.capacity,r.left)
 if(cost<score){best=i;score=cost}
 }
 if(best<0)return
 const previous=s.node
 const last=!y.ships.some(q=>q!==s&&q.hp>0&&q.role==='cargo'&&(q.pending??q.node)===previous)
 for(const order of y.plans){
 if(order.id!==s.id&&!(last&&order.role==='guard'&&order.node===previous))continue
 order.node=best
 const vessel=y.ships.find(q=>q.id===order.id)
 if(vessel)vessel.node=best
 }
}
function haulCrystal(y,s,c,rocks,t,dt){
 let r=rocks[s.node]
 if(s.load&&(s.pending!=null||!r.left||s.load>=s.plan.capacity||!s.mining)){
 delete s.mining
 // Rise clear of Juniper's limb before crossing back to the pad.
 if(r.path&&s.y<10){steer(s,{x:s.x,y:25,z:s.z},dt,0);return}
 if(steer(s,s.port,dt,0)){
 deliverOre(c,4,s.load);y.delivered+=s.load
 y.crystals=(y.crystals||0)+s.load;s.load=0
 }
 return
 }
 if(!r.left&&y.prospect&&s.pending==null){
 prospect(y,s,rocks,t)
 r=rocks[s.node]
 }
 if(r.path&&Math.hypot(s.x,s.z)<230){
 steer(s,{...r,y:25,vy:0},dt,0);return
 }
 if(!steer(s,r,dt,r.r+7)||!r.left||s.nextCut>t)return
 const take=Math.min(3,r.left,s.plan.capacity-s.load)
 const before=s.plan.weight+6*s.load
 s.load+=take;r.left-=take
 const ratio=before/(before+6*take)
 s.vx=s.vx*ratio+(r.vx||0)*(1-ratio)
 s.vy=s.vy*ratio+(r.vy||0)*(1-ratio)
 s.vz=s.vz*ratio+(r.vz||0)*(1-ratio)
 s.nextCut=t+.65;s.mining=s.load<s.plan.capacity&&r.left>0
 if(!r.left)r.t=t+140
}
// The first off-world landing is sheltered. Outer mining sites have
// interceptors in the moving planet's frame. Save damage and downtime,
// never a lock on a pilot whose connection ID could be reused.
export function makePatrols(worlds,saved=[]){
 const patrols=[]
 for(let world=1;world<worlds.length;world++)for(let i=0;i<(world>=7?2:1);i++){
 const id='patrol-'+world+'-'+i,prior=saved.find(q=>q.id===id)
 patrols.push({id,world,crew:-1,hp:prior?.hp??36,ready:prior?.ready||0,
 phase:worlds[world].phase+i*Math.PI,u:0,v:0,w:0})
 }
 return patrols
}
export function patrolHit(q,power,t){
 if(q.hp<=0)return false
 q.hp=Math.max(0,q.hp-power)
 if(q.hp)return false
 q.ready=t+90;q.lock=null;q.beam=null
 return true
}
function visibleFrom(q,p){
 // Test the segment against the planet beneath this patrol.
 const a=q.center,dx=p.x-q.x,dy=p.y-q.y,dz=p.z-q.z
 const f=Math.min(1,Math.max(0,((a.x-q.x)*dx+(a.y-q.y)*dy+(a.z-q.z)*dz)/(dx*dx+dy*dy+dz*dz||1)))
 return (q.x+f*dx-a.x)**2+(q.y+f*dy-a.y)**2+(q.z+f*dz-a.z)**2>=(a.r-.5)**2
}
export function advancePatrols(patrols,worlds,sites,targets,t,dt,hit){
 for(const q of patrols){
 if(q.hp<=0){
 if(q.ready>t)continue
 q.hp=36;q.center=null;q.u=q.v=q.w=0
 }
 const site=sites[q.world*3],r=worlds[q.world].r
 const a={x:site.x-site.dx,y:site.y-site.dy,z:site.z-site.dz,r}
 const angle=q.phase+t*.18
 let x=a.x+Math.cos(angle)*54,y=a.y+r+34,z=a.z+Math.sin(angle)*54
 if(q.center){
 q.x+=a.x-q.center.x;q.y+=a.y-q.center.y;q.z+=a.z-q.center.z
 }else{q.x=x;q.y=y;q.z=z}
 q.center=a
 let prey,range=175
 for(const p of targets){
 if(p.docked||p.build||p.hp<=0||Math.abs(p.x-q.x)>=range||Math.abs(p.z-q.z)>=range)continue
 const d=distance(p,q)
 if(d<range&&visibleFrom(q,p)){prey=p;range=d}
 }
 if(prey&&distance(prey,site)<150){
 x=prey.x+Math.cos(angle)*29;y=prey.y+18;z=prey.z+Math.sin(angle)*29
 }
 // Acceleration-limited chase with a tether above the mine.
 const dx=x-q.x,dy=y-q.y,dz=z-q.z
 const k=Math.min(1.2,19/(Math.hypot(dx,dy,dz)||1))
 const du=dx*k-q.u,dv=dy*k-q.v,dw=dz*k-q.w
 const f=Math.min(1,dt*28/(Math.hypot(du,dv,dw)||1))
 q.u+=du*f;q.v+=dv*f;q.w+=dw*f
 q.x+=q.u*dt;q.y+=q.v*dt;q.z+=q.w*dt
 const n=distance(q,a)
 if(n<r+6){
 const scale=(r+6)/n
 q.x=a.x+(q.x-a.x)*scale;q.y=a.y+(q.y-a.y)*scale;q.z=a.z+(q.z-a.z)*scale
 }
 if(q.beam?.until<=t)q.beam=null
 if(q.lock){
 const aim=q.beam={x:a.x+q.lock.x,y:a.y+q.lock.y,z:a.z+q.lock.z,until:q.lock.at+.2}
 if(t>=q.lock.at){
 const target=targets.find(v=>v.id===q.lock.id)
 if(target&&!target.docked&&target.hp>0&&distance(aim,target)<5&&distance(target,q)<115&&visibleFrom(q,target))hit(target)
 q.lock=null;q.ready=t+2.4
 }
 }else if(prey&&range<95&&t>=q.ready){
 q.lock={id:prey.id,x:prey.x-a.x,y:prey.y-a.y,z:prey.z-a.z,at:t+1.2}
 }
 }
}
export function advanceYards(yards,crews,rocks,t,dt,patrols=[]){
 const all=yards.flatMap(y=>y.ships).concat(patrols)
 for(let [i,y] of yards.entries()){
 const c=crews[i]
 for(let s of y.ships){
 if(s.hp<=0)continue
 if(s.build>0){s.build=Math.max(0,s.build-dt);continue}
 if(s.pending!=null&&!s.load){
 if(rocks[s.node].kind&&!rocks[s.pending].kind&&s.y<660){
 steer(s,{x:s.x,y:680,z:s.z},dt,0);continue}
 s.node=s.pending;delete s.pending;s.leg=0
 }
 if(s.role==='guard'){
 let escort=y.ships.find(q=>q.role==='cargo'&&q.node===s.node&&q.hp>0&&!q.build)
 let target=all.filter(q=>q.crew!==i&&!c.treaties.includes(q.crew)&&!q.build&&q.hp>0&&distance(s,q)<130&&(!q.center||visibleFrom(q,s)))
 .sort((a,b)=>distance(s,a)-distance(s,b))[0]
 if(target&&s.cool<=t){
 const power=Math.min(30,7*s.plan.guns)
 if(target.center)patrolHit(target,power,t)
 else target.hp-=power
 s.cool=t+.8;s.fire=target.id}
 if(s.cool<t+.6)s.fire=0
 let q=escort||rocks[s.node]
 steer(s,target||{x:q.x+8,y:q.y+8+(q.r||0),z:q.z-6,vx:q.vx,vy:q.vy,vz:q.vz,path:q.path},dt,target?25:1)
 }else if(rocks[s.node].kind){
 haulSurface(s,rocks[s.node],c,y,dt)
 }else haulCrystal(y,s,c,rocks,t,dt)
 }
 for(let s of y.ships)if(s.hp<=0)y.lost++
 y.ships=y.ships.filter(s=>s.hp>0)
 if(y.replace)for(let order of y.plans){
 // Keep the lost ship's plan while builders have first call on supplies.
 if(c.autoBuild)continue
 if(y.ships.some(s=>s.id===order.id))continue
 if(!commission(c,y,order.plan,order.role,order.node,rocks,true))order.id=y.ships.at(-1).id}
 else y.plans=y.plans.filter(o=>y.ships.some(s=>s.id===o.id))
 }
}
export function aimTarget(p,m,ships,crew){
 let best=295,hit
 for(let q of ships){
 if(q.crew===p.crew||crew.treaties.includes(q.crew)||q.docked||q.build||q.hp<=0)continue
 let u=(q.x-p.x)*m.dx+(q.y-p.y)*m.dy+(q.z-p.z)*m.dz
 if(u>0&&u<best&&distance(q,p)**2-u*u<12&&(!q.center||visibleFrom(q,p))){best=u;hit=q}
 }
 return hit
}

// Contact geometry uses the welded parts, with a rounded contact volume per grid cell.
function rotate([x,y,z],[i,j,k,w]){
 const a=2*(j*z-k*y),b=2*(k*x-i*z),c=2*(i*y-j*x)
 return [x+w*a+j*c-k*b,y+w*b+k*a-i*c,z+w*c+i*b-j*a]
}
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]]
const scale=(u,k)=>[u[0]*k,u[1]*k,u[2]*k]
const coords=q=>[q.x,q.y,q.z]
export function impact(a,b,dt){
 const v=sub(a.velocity,b.velocity),v2=dot(v,v)
 if(v2<.01)return
 const offset=sub(coords(b),coords(a))
 let first=dt,normal
 const localB=b.plan.cells.map(cell=>rotate(cell,b.rotation))
 for(let cell of a.plan.cells){
 const start=sub(offset,rotate(cell,a.rotation))
 for(let local of localB){
 const d=[start[0]+local[0],start[1]+local[1],start[2]+local[2]]
 let closing=dot(d,v)
 if(closing<=0)continue
 const discriminant=closing*closing-v2*(dot(d,d)-1)
 if(discriminant<0)continue
 const time=Math.max(0,(closing-Math.sqrt(discriminant))/v2)
 if(time>=first)continue
 let axis=sub(d,scale(v,time))
 normal=scale(axis,1/Math.max(.001,Math.hypot(...axis)));first=time
 }}
 if(!normal)return
 const ma=a.plan.weight+6*(a.hold?.length||0),mb=b.plan.weight+6*(b.hold?.length||0)
 const impulse=1.35*dot(v,normal)/(1/ma+1/mb)
 return [scale(normal,-impulse),scale(normal,impulse)]
}
export function contacts(players,t,notify){
 const mobile=[]
 for(let p of players)if(p.space&&p.piloting&&!p.docked&&p.velocity&&t-p.last<.35&&Math.hypot(p.x,p.y,p.z)>25&&!(p.contactUntil>t)){
 p.span=p.plan.radius+Math.hypot(...p.velocity)*.11
 mobile.push(p)}
 mobile.sort((a,b)=>(a.x-a.span)-(b.x-b.span))
 for(let i=0;i<mobile.length;i++){
 const a=mobile[i]
 if(a.contactUntil>t)continue
 for(let j=i+1;j<mobile.length;j++){
 let b=mobile[j]
 if(b.x-b.span>a.x+a.span)break
 if(b.contactUntil>t||distance(a,b)>a.span+b.span)continue
 let pair=impact(a,b,.11)
 if(!pair)continue
 a.contactUntil=b.contactUntil=t+.25
 notify(a,pair[0]);notify(b,pair[1]);break
 }}
}
