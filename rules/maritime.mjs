import {advanceTrade,arriveTrade} from './trade.mjs'
import {cranePlan,craneSpec} from './rover.mjs'
import {homebound,transferAtPort,recall} from './ferry.mjs'
import {floatLayout,carried,cargoRoll,cutsPier,payloadKg,rudderGain,driftYaw} from './harbor.mjs'
import {hullTypes,launchHull} from './vehicles.mjs'
// Installing a mine hands loading over to the wharf. A paused line must
// never let a ship bypass its controller by digging loose ore instead.
function portCrew(c,a){
 const mine=c.built?.some(b=>(b.k===17||b.k===22)&&b.source===a.id&&!b.lifted)
 const rover=c.hulls?.some(b=>b.type===6&&!b.atSea&&b.island===a.id)
 return mine?(rover?'Mine and rover':'Mine'):rover?'Rover':''
}
function portStock(c,a,port){
 const route=port&&c.routes?.find(w=>w.target===a.id)
 const reserve=route?.reserve||0
 const stored=port?Math.max(0,(c.wharves?.[a.id]||0)-reserve):0
 const supplier=port?portCrew(c,a):'',staffed=!!supplier
 const loose=port&&!staffed?a.ore:0
 return {reserve,stored,staffed,loose,supplier}
}
// Chart one supply port per mineral from the tribe's home. The
// server knows about treaties and claims beyond a player's view radius.
export function voyagePorts(c,islands){
 const home=islands[c.id],best=[null,null,null,null],scores=[Infinity,Infinity,Infinity,Infinity]
 for(const a of islands){
 if(!a.tier)continue
 const access=a.owner===c.id?0:c.treaties.includes(a.owner)?1:a.owner<0?2:3
 if(access===3)continue
 const stock=access===0?portStock(c,a,true):null
 const ready=stock?!!(stock.stored+stock.loose):!!a.ore
 const score=access*1e4+(!ready?1e5:0)+Math.hypot(home.x-a.x,home.z-a.z)
 if(score>=scores[a.tier-1])continue
 scores[a.tier-1]=score
 best[a.tier-1]=[a.id,access,ready]
 }
 return best
}
// Fixed trade-wind corridors. Wind varies across longitude, deep current across latitude.
export function flow(x,z){
 const lane=Math.cos(x*Math.PI/84),tide=Math.sin(z*Math.PI/96)
 return {wx:3,wz:-12*lane,cx:2.6*tide,cz:.65,wave:2+Math.round(2*Math.abs(lane))}
}
export function sailing(f,dx,dz,rig=0){
 const along=f.wx*dx+f.wz*dz,cross=Math.abs(f.wx*dz-f.wz*dx)
 const push=along+.48*cross
 return Math.max(2,(4+push+(rig&1?.42*Math.max(0,push):0))*(rig&4?.96:1))+f.cx*dx+f.cz*dz
}
export function output(b){
 const f=flow(b.x,b.z)
 if(b.k===23)return 2+Math.round(2*Math.abs(f.cx))
 if(b.k===24)return f.wave
 if(b.k===13)return 1+Math.round(Math.hypot(f.wx,f.wz)/3)
 return 0
}
export function order(c,b,delegate){
 if(c.built.length+c.sites.length>=100)return 'Settlement full'
 if(c.sites.some(s=>Math.hypot(s.x-b.x,s.z-b.z)<2))return 'Another project occupies this site'
 if(!delegate){c.built.push(b);return}
 if(!c.robots&&!c.jobs[0]&&!c.jobs[2])return 'Recruit a helper or assign a builder first'
 c.sites.push({...b,progress:0})
}
function travel(w,q,dt,speed){
 const x=q.x-w.x,z=q.z-w.z,d=Math.hypot(x,z)
 if(d<.6)return true
 w.r=Math.atan2(x,-z)
 let scale=Math.min(1,dt*speed/d)
 w.x+=x*scale;w.z+=z*scale
 return false
}
function commute(w,target,dt,speed,islands){
 if(!w.trip){
 if(w.source===target)return true
 const a=islands[w.source],b=islands[target],d=Math.hypot(a.x-b.x,a.z-b.z)
 const dock=(p,q)=>({x:p.x+(q.x-p.x)*(p.radius+4)/d,z:p.z+(q.z-p.z)*(p.radius+4)/d})
 const start=dock(a,b),end=dock(b,a)
 w.trip={target,path:[start,...passage(start,end,islands)],leg:0}
 }
 const trip=w.trip,q=trip.path[trip.leg],d=Math.max(.1,Math.hypot(q.x-w.x,q.z-w.z))
 w.boat=trip.leg>0;w.task=w.boat?'Sail':'Board'
 if(w.boat){speed=Math.max(2,sailing(flow(w.x,w.z),(q.x-w.x)/d,(q.z-w.z)/d));w.y=.75}
 if(travel(w,q,dt,speed)&&++trip.leg===trip.path.length){
 w.source=trip.target;delete w.trip;w.boat=false}
 return false
}
export function stopProject(c){
 delete c.autoBuild
 delete c.dispatch
 for(const w of c.hands)delete w.supply
}
// Assign actual deposits. Reservations prevent duplicate journeys, never credit stock.
export function supplyProject(c,plan,islands,t){
 const need=plan.immediate.map((n,i)=>Math.max(0,n-plan.have[i]))
 const reserved=new Set(c.harvests.map(q=>q.island+':'+q.node))
 const claim=q=>q.island+':'+q.node
 const allowed=a=>a.owner===c.id||c.treaties.includes(a.owner)
 const active=w=>w.bot||c.food>0||w.fed>t
 const available=c.hands.filter((w,i)=>i<c.robots+c.jobs[2]+c.jobs[0]&&active(w))
 for(const w of c.routes)if(!w.off&&!w.driver&&w.load)need[islands[w.target].tier]-=w.load
 for(const w of c.hands){
 if(w.load&&w.kind<need.length)need[w.kind]-=w.load
 if(!w.supply)continue
 const q=w.supply,a=islands[q.island]
 if(!active(w)||q.kind>=need.length||need[q.kind]<=0||!allowed(a)||a.empty[q.node]>t||reserved.has(claim(q))||(q.node<18&&!a.ore)){
 delete w.supply;continue}
 reserved.add(claim(q));need[q.kind]-=q.qty
 }
 if(!available.length)return c.hands.some(w=>w.load)?'Finishing cargo delivery':c.hands.length?'Bring food to the crew':'Recruit a helper or build a robot'
 if(c.gov.strike>t)return 'Workers on strike'
 if(plan.waiting)return 'Building at home'
 if(c.sites.length)return 'Finishing construction'
 if(c.harvests.length)return 'Finishing marked deposits'
 const home=islands[c.id]
 const fields=islands.filter(a=>allowed(a)&&(a.id===c.id||a.tier&&c.known.includes(1)))
 fields.sort((a,b)=>Math.hypot(a.x-home.x,a.z-home.z)-Math.hypot(b.x-home.x,b.z-home.z))
 const names=['timber','iron','copper','titanium','crystal','coal','quartz']
 let blocked
 for(const w of available){
 if(w.load||w.supply||w.trip)continue
 search:for(let kind=0;kind<need.length;kind++){
 if(need[kind]<=0)continue
 for(const a of fields){
 const rock=kind===5||kind===6
 if(rock?a!==home:kind!==a.tier||!a.ore)continue
 for(let node=kind===6?22:rock?18:0;node<(rock?53:18);node+=rock?8:1){
 if(a.empty[node]>t||reserved.has(a.id+':'+node))continue
 const qty=Math.min(need[kind],rock?4:Math.min(5,a.ore))
 w.supply={kind,island:a.id,node,qty}
 delete w.node
 reserved.add(claim(w.supply));need[kind]-=qty
 break search
 }}
 blocked??=fields.some(a=>a.tier===kind)||kind>=5?'Waiting for '+names[kind]+' to replenish':'Claim '+(kind===1?'an ':'a ')+names[kind]+' island or negotiate a treaty'
 }}
 const trips=c.hands.filter(w=>w.supply||w.load)
 if(!trips.length)return blocked||'Waiting for delivery'
 const cargo=[...new Set(trips.map(w=>names[w.supply?.kind??w.kind]||'quartz'))].join(', ')
 return trips.length+' hauling '+cargo+(blocked?' · '+blocked:'')
}
export function labor(c,dt,t,islands,gatherAt,height,crews=[c]){
 const home=islands[c.id],camp={x:home.x,z:home.z-home.radius+8}
 const count=c.robots+c.jobs[2]+c.jobs[0]
 const reserved=new Set(c.hands.map(w=>w.node))
 while(c.hands.length<count)c.hands.push({...camp,r:0})
 // A change of profession takes effect after the last shipment reaches camp.
 for(let i=c.hands.length-1;i>=count;i--)if(!c.hands[i].load)c.hands.splice(i,1)
 for(let [i,w] of c.hands.entries()){
 w.source??=c.id;w.bot=i<c.robots
 let speed=(w.bot?7:4.4)*(c.gov.long?1.45:1)
 w.y=Math.max(.15,height(islands[w.source??c.id],w.x,w.z))
 if(c.food)w.fed=t+22
 if(!w.load&&!w.bot&&!c.food&&!(w.fed>t)){w.task='Hungry';continue}
 if(w.load){
 if(!commute(w,c.id,dt,speed,islands))continue
 w.task='Haul'
 if(travel(w,camp,dt,speed)){if(w.kind===6)c.parts.quartz+=w.load;else if(w.kind===5)c.mill.coal+=w.load;else c.stock[w.kind??0]+=w.load*(c.policy===2?2:1);w.load=0;w.kind=0}
 continue}
 if(c.sites.length){
 let b=c.sites[i%c.sites.length]
 if((b.rig!==undefined||b.outpost)&&c.gov.strike>t){w.task='On strike';continue}
 delete w.node
 if(!commute(w,b.source,dt,speed,islands))continue
 let owner=islands[b.source].owner
 if(!b.tech&&((b.k===2&&crews.some(k=>k.hulls?.some(h=>cutsPier(b,h))))||(owner>=0&&owner!==c.id&&!c.treaties.includes(owner))||crews.some(k=>k.built.some(o=>Math.hypot(o.x-b.x,o.z-b.z)<2)))){
 c.sites.splice(c.sites.indexOf(b),1)
 b.paid?.forEach((n,j)=>{if(j===5)c.food+=n;else c.stock[j]+=n});continue}
 if(b.k===23||b.k===24){w.boat=true;w.y=.75}else w.boat=false
 w.task='Build'
 if(!travel(w,b,dt,speed))continue
 w.source=b.source
 b.progress+=dt*(w.bot?1.6:1)/6
 if(b.progress>=1){
 if(hullTypes.includes(b.tech)&&!launchHull(c,b.tech,islands[c.id],height,crews,b.rig)){
 c.sites.splice(c.sites.indexOf(b),1)
 b.paid.forEach((n,j)=>c.stock[j]+=n)
 c.mill.steel+=b.steel||0
 w.task='Launch blocked · materials returned'
 if(b.rig!==undefined){delete c.raftOrder;c.raftStatus=w.task;c.raftRevision++}
 continue}
 if(c.woodCamp&&b.tech===1&&b.rig===120){
 c.campRaftBuilt=true
 c.raftPlans??=[]
 if(!c.raftPlans.includes(b.rig))c.raftPlans.push(b.rig)
 }
 if(b.rig!==undefined&&c.raftOrder){
 const q=c.raftOrder
 q.left--
 c.raftStatus=(q.total-q.left)+' of '+q.total+' launched'
 if(!q.left){delete c.raftOrder;c.raftRevision++}
 }
 c.sites.splice(c.sites.indexOf(b),1);delete b.progress;delete b.paid;delete b.outpost
 if(b.tech){if(!c.known.includes(b.tech))c.known.push(b.tech);c.tech=Math.max(c.tech,b.tech)}else c.built.push(b)
 if(islands[b.source].owner<0)islands[b.source].owner=c.id
 c.completed++}
 continue}
 if(c.gov.strike>t){w.task='On strike';continue}
 const manual=c.harvests?.[i]
 let assignment=manual||w.supply
 if(assignment){
 let a=islands[assignment.island],node=assignment.node
 const clear=()=>{if(manual)c.harvests.splice(i,1);else delete w.supply}
 if(a.empty[node]>t||((!manual||a.owner>=0)&&a.owner!==c.id&&!c.treaties.includes(a.owner))||(!a.ore&&node<18)){clear();continue}
 if(!commute(w,a.id,dt,speed,islands))continue
 w.task='Mine';w.boat=false
 if(!travel(w,gatherAt(a,node),dt,speed))continue
 w.kind=node<18?a.tier:(node-18)%8===4?6:(node-18)%4===0?5:0
 w.load=Math.min(assignment.qty??5,node<18?Math.min(a.ore,5):4)
 if(node<18)a.ore-=w.load
 a.empty[node]=t+(node<18?42:70);clear();continue}
 if(!commute(w,c.id,dt,speed,islands))continue
 w.boat=false
 if(c.autoBuild){w.task='Stand by';delete w.node;travel(w,camp,dt,speed);continue}
 if(w.node==null||home.empty[w.node]>t){
 w.node=Array.from({length:16},(_,j)=>j+2).find(j=>!(home.empty[j]>t)&&!reserved.has(j))
 reserved.add(w.node)}
 if(w.node==null||!home.ore){w.task='Waiting';continue}
 w.task='Gather'
 if(!travel(w,gatherAt(home,w.node),dt,speed))continue
 w.load=Math.min(home.ore,(c.tools.includes(0)?5:3)+(w.bot?1:0))
 home.ore-=w.load;home.empty[w.node]=t+42;delete w.node
 }
}
// Bend a leg around intervening islands. Prefer the faster of the two wind exposures.
export function passage(start,end,islands,depth=0){
 const dx=end.x-start.x,dz=end.z-start.z,d=Math.hypot(dx,dz)
 if(d<1||depth>10)return [end]
 let hit,first=d
 for(let a of islands){
 let u=((a.x-start.x)*dx+(a.z-start.z)*dz)/d
 let side=((a.x-start.x)*dz-(a.z-start.z)*dx)/d
 if(u>0&&u<first&&Math.abs(side)<a.radius+2){hit=a;first=u}}
 if(!hit)return [end]
 const options=[1,-1].map(sign=>{
 let offset=sign*(hit.radius+8)
 let q={x:hit.x+offset*dz/d,z:hit.z-offset*dx/d}
 let cost=[start,q,end].reduce((sum,b,i,arr)=>{
 if(!i)return sum
 const a=arr[i-1],len=Math.hypot(b.x-a.x,b.z-a.z)
 return sum+len/Math.max(2,sailing(flow((a.x+b.x)/2,(a.z+b.z)/2),(b.x-a.x)/len,(b.z-a.z)/len))
 },0)
 return {q,cost}})
 let mid=options.sort((a,b)=>a.cost-b.cost)[0].q
 return [...passage(start,mid,islands,depth+1),...passage(mid,end,islands,depth+1)]
}
// Aim at navigable water off the approach shore. Keep the original pin for walking.
export function coastalCourse(p,islands,t,crews=[]){
 const pin=p.pin
 const a=islands.find(a=>Math.hypot(a.x-pin.x,a.z-pin.z)<a.radius+1)
 let legs
 if(a){
 const dx=p.x-a.x,dz=p.z-a.z
 // Find a free berth before turning in. A previously parked raft
 // can be right on the direct approach to its home beach.
 const obstacles=[],planes=[]
 for(const c of crews){
 for(const b of c.hulls)if(b.type===4&&!b.driver&&!b.liftFlight&&Math.hypot(b.x-a.x,b.z-a.z)<a.radius+50)planes.push(b)
 for(const b of c.hulls)if(b!==p.hull&&!b.atSea&&b.type<4&&Math.hypot(b.x-a.x,b.z-a.z)<a.radius+32)obstacles.push(b)
 for(const b of c.built)if(b.k===2&&Math.hypot(b.x-a.x,b.z-a.z)<a.radius+32)obstacles.push({x:b.x+3.5*Math.sin(b.r),z:b.z-3.5*Math.cos(b.r),pier:true})
 }
 obstacles.push(...planes)
 for(const offset of [0,.32,-.32,.64,-.64,.96,-.96,1.28,-1.28]){
 const angle=Math.atan2(dx,dz)+offset
 const q={x:a.x+Math.sin(angle)*(a.radius+3.5),z:a.z+Math.cos(angle)*(a.radius+3.5)}
 // Keep the wingspan plus hull clearance free ahead of parked aircraft.
 if(planes.some(b=>{
 const x=q.x-b.x,z=q.z-b.z,s=Math.sin(b.r),c=Math.cos(b.r)
 const forward=x*s-z*c
 return forward> -5&&forward<55&&Math.abs(x*c+z*s)<9
 }))continue
 const path=passage(p,q,islands)
 const start=path.at(-2)||p
 const x=q.x-start.x,z=q.z-start.z
 // Project each obstacle onto the inbound leg, including its ends.
 const clear=obstacles.every(b=>{
 const along=((b.x-start.x)*x+(b.z-start.z)*z)/(x*x+z*z||1)
 const u=Math.max(0,Math.min(1,along))
 const gap=Math.hypot(start.x+x*u-b.x,start.z+z*u-b.z)
 // Allow a vessel already alongside to move away from an obstacle.
 const radius=b.pier||b.type===4?10:8
 return gap>radius||along<=0&&Math.hypot(q.x-b.x,q.z-b.z)>radius
 })
 if(clear){legs=path;break}
 }
 }else legs=passage(p,pin,islands)
 return {pin,legs:legs||[],leg:0,best:Infinity,progress:t}
}
export function helm(p,islands,t,crews=[]){
 if(p.course?.pin!==p.pin)p.course=coastalCourse(p,islands,t,crews)
 const path=p.course
 if(!path.legs.length){
 p.kit.autopilot=false;p.kit.anchor=true;p.kit.cruise=false
 p.course=null;p.vx=p.vz=0
 return {message:'No clear berth · anchored',heading:p.bearing,throttle:0}
 }
 let target=path.legs[path.leg],range=Math.hypot(target.x-p.x,target.z-p.z)
 if(path.leg<path.legs.length-1&&range<6){
 target=path.legs[++path.leg];path.best=Infinity
 range=Math.hypot(target.x-p.x,target.z-p.z)}
 if(range<path.best-.3){path.best=range;path.progress=t}
 const arrived=path.leg===path.legs.length-1&&range<2.2
 if(arrived||t-path.progress>5){
 p.kit.autopilot=false;p.kit.anchor=true;p.kit.cruise=false
 p.course=null;p.vx=p.vz=0
 return {message:arrived?'Anchored · F to step out':'Route blocked · anchored',heading:p.bearing,throttle:0}
 }
 const heading=Math.atan2(target.x-p.x,p.z-target.z)
 if(p.mode===1){
 // Turn and approach under oars. Spill the sail through a headwind
 // instead of trying to coast upwind at the minimum sailing speed.
 const sea=flow(p.x,p.z),x=Math.sin(heading),z=-Math.cos(heading)
 const drive=sailing(sea,x,z,p.hull?.rig)
 const aligned=Math.cos(heading-p.bearing)
 if(!p.kit.sail||range<15||aligned<.72||drive<4.5||t-path.progress>2)path.oarsUntil=t+1
 if(path.oarsUntil>t){
 const pace=Math.min(4,range*.6)
 const vx=pace*x-sea.cx-.04*sea.wx,vz=pace*z-sea.cz-.04*sea.wz
 const angle=Math.atan2(vx,-vz)
 return {heading:angle,rowing:true,throttle:Math.max(0,Math.cos(angle-p.bearing))*Math.min(1,Math.hypot(vx,vz)/4.5)}
 }
 }
 return {heading,throttle:Math.max(0,Math.cos(heading-p.bearing))*Math.min(1,range/13)}
}
// Stagger cargo berths away from the central pier and leave room to turn.
export function berth(home,a,i){
 const angle=Math.atan2(a.x-home.x,home.z-a.z)+(i%2?1:-1)*(.42+.26*Math.floor(i/2))
 const reach=home.radius+7
 return {x:home.x+Math.sin(angle)*reach,z:home.z-Math.cos(angle)*reach}
}
export function charter(c,a,islands){
 if(!c.known.includes(1))return 'Build a sailing raft first'
 if(!a||a.owner!==c.id||!a.tier)return 'Claim an ore island by building there'
 if(c.routes.some(r=>r.target===a.id))return 'This route already has a ship'
 if(c.stock[0]<6)return 'Need six wood for a cargo sailboat'
 c.stock[0]-=6
 const home=islands[c.id],d=Math.hypot(home.x-a.x,home.z-a.z)
 const port=(p,q)=>({x:p.x+(q.x-p.x)*(p.radius+4)/d,z:p.z+(q.z-p.z)*(p.radius+4)/d})
 const start=berth(home,a,c.routes.length),end=port(a,home)
 c.routes.push({berth:true,id:-1-a.id,type:1,y:.34,driver:0,...start,start,end,out:passage(start,end,islands),back:passage(end,start,islands),leg:0,r:0,target:a.id,load:0,deliveries:0,sailingTime:0})
}
export function installCrane(c,w,a,plan=cranePlan()){
 if(!w||!a||w.target!==a.id||a.owner!==c.id)return 'Reclaim this route first'
 if(w.crane)return 'Crane already installed'
 if(!c.known.includes(3))return 'Research Workshop first'
 const spec=craneSpec(plan)
 if(!spec)return 'Use the Crane design with its two switches and bearings'
 if(c.stock[0]<spec.wood||c.mill.steel<spec.steel)return 'Need six wood and two steel'
 c.stock[0]-=spec.wood;c.mill.steel-=spec.steel
 w.crane={...spec,hook:0,phase:0,rate:0,cycles:0}
 w.batch=16;w.dockTime=0
}
// A suspended lot is neither aboard nor in the wharf inventory. If the
// ship is commandeered or leaves, set the sling back on the dock.
function setDown(c,w){
 const k=w.crane
 if(k.hook){
 const wharf=c.wharves??={}
 wharf[w.target]=(wharf[w.target]||0)+k.hook
 k.hook=0
 }
 k.phase=k.rate=0
}
export function restock(c,w,a,p,m){
 if(!w||!a||a.owner!==c.id)return 'Reclaim this island first'
 if(p.id!==c.leader)return 'Only the elected leader sets stock targets'
 if(!c.known.includes(3))return 'Research Workshop first'
 if(m.revision!==(w.revision||0))return 'Route changed · reopen Cargo routes'
 if(![m.target,m.reserve].every(x=>Number.isInteger(x)&&x>=0&&x<=9999))return 'Enter whole quantities from 0 to 9999'
 w.targetStock=m.target;w.reserve=m.reserve;w.revision=m.revision+1
}
// Two physical racks, with the last crate on each side accessible first.
// The caller resolves the pilot from the current crew, never from client coordinates.
export function deckStatus(c,p,a){
 const b=p?.hull
 if(!b||b.id<1||b.driver!==p.id||![1,2].includes(b.type)||b.merchant||p.crew!==c.id)return
 const gap=Math.hypot(a.x-p.x,a.z-p.z)-a.radius
 const home=a.id===c.id&&gap<=10,port=a.owner===c.id&&a.tier>0&&gap<=10
 const {reserve,stored,staffed,loose,supplier}=portStock(c,a,port)
 return {id:b.id,revision:b.deckRevision||0,capacity:floatLayout(b.rig).capacity,bays:b.bays||[[],[]],anchored:!!p.kit.anchor,
 home,port,island:a.id,tier:a.tier,stored,reserve,loose,staffed,supplier,kg:carried(b)*24,
 roll:Math.round(cargoRoll(b,p.kit.ballast)*180/Math.PI)}
}
export function handleDeck(c,p,a,m){
 const d=deckStatus(c,p,a)
 if(!d||m.id!==d.id||!c.hulls.includes(p.hull))return 'Board a crew boat'
 if(!d.anchored)return 'Drop anchor first'
 if(m.revision!==d.revision||m.island!==a.id)return 'Deck or berth changed'
 const b=p.hull,[left,right]=d.bays
 if(m.task==='unload'){
 if(!d.home||!carried(b))return 'Anchor within 10 m of your home shore'
 for(const kind of [...left,...right])c.stock[kind]++
 delete b.bays
 }else{
 if(m.side!==0&&m.side!==1)return 'Choose a rack'
 const dest=d.bays[m.side],source=d.bays[1-m.side]
 if(dest.length>=d.capacity[m.side])return 'Rack full'
 if(m.task==='shift'){
 if(!source.length)return 'Opposite rack empty'
 dest.push(source.pop())
 }else if(m.task==='load'){
 if(!d.port||!(d.stored+d.loose))return 'No ore available here'
 if(d.stored)c.wharves[a.id]--
 else a.ore--
 dest.push(a.tier)
 }else return 'Choose a deck action'
 b.bays=d.bays
 }
 b.deckRevision=d.revision+1
}
// Count cargo in transit, including suspended crates, before starting another lift.
function demand(c,w,a,islands){
 if(!w.targetStock)return Infinity
 let n=w.targetStock-c.stock[a.tier]
 for(const b of c.hulls||[])if(b.driver&&b.bays)for(const side of b.bays)for(const kind of side)if(kind===a.tier)n--
 for(const b of c.routes)if(b!==w&&islands[b.target].tier===a.tier)n-=b.load+(b.crane?.hook||0)
 return Math.max(0,n)
}
function surplus(c,w){
 return Math.max(0,(c.wharves?.[w.target]||0)-(w.reserve||0))
}
function operateCrane(c,w,a,staffed,dt,limit){
 const k=w.crane
 if(!k.hook&&!k.phase){
 const stock=surplus(c,w)
 const n=Math.min(limit-w.load,k.capacity,stock||(staffed?0:a.ore))
 if(!n){if(w.load)depart(w);return}
 if(stock)c.wharves[a.id]-=n
 else a.ore-=n
 k.hook=n
 }
 // One cycle per round trip. The load slows the outbound half and the
 // wind at the wharf sets the speed available to the geared winch.
 const wind=flow(w.end.x,w.end.z)
 const speed=(.7+Math.hypot(wind.wx,wind.wz)*.045)/(1+k.hook*.09)
 const target=speed*90/(k.swing+k.lift)
 k.rate+=(target-k.rate)*(1-Math.exp(-dt*8))
 k.phase+=dt*k.rate
 if(k.hook&&k.phase>=.5){
 w.load+=k.hook;k.hook=0;k.cycles++
 if(w.load>=limit){depart(w);return}
 }
 if(k.phase>=1)k.phase=0
}
export function shipment(w){
 if(w.driver)return 'Manual helm'
 if(w.off)return 'Paused'
 if(w.ferry)return w.ferry.aboard?'Carrying rover':w.load?'Finishing delivery':'Collecting rover'
 if(w.hold)return w.hold
 if(w.crane?.hook)return 'Hoisting '+w.crane.hook
 if(w.crane?.phase&&w.loading)return 'Returning hook'
 if(w.loading)return w.load?'Loading':'Waiting for ore'
 return w.load?'Homebound':'Outbound'
}
function depart(w){
 delete w.loading;delete w.dockTime;delete w.back;delete w.out
 w.leg=0
}
export function freight(c,dt,islands,height,crews=[c],t=0){
 advanceTrade(c,islands,t,crews)
 const merchant=c.exchange?.raft&&c.hulls.find(w=>w.id===c.exchange.raft)
 for(let w of merchant?[...c.routes,merchant]:c.routes){
 const a=islands[w.target]
 delete w.hold
 const limit=Math.min(w.batch||8,demand(c,w,a,islands))
 const k=w.crane
 if(k){
 if(w.loading&&Math.hypot(w.x-w.end.x,w.z-w.end.z)>4.5){
 setDown(c,w);depart(w)
 }
 if(k.hook&&(w.driver||w.ferry||!w.loading||a.owner!==c.id||w.load+k.hook>limit))setDown(c,w)
 if(!k.hook&&k.phase&&!w.loading&&!w.off){
 k.phase+=dt*k.rate
 if(k.phase>=1)k.phase=k.rate=0
 }
 }
 if(w.driver)continue
 w.helmRate=0
 if(w.off){w.vx=w.vz=w.yawRate=0;continue}
 w.r+=driftYaw(w,dt)
 if(!w.ferry&&!w.load&&!limit&&a.owner===c.id&&(w.loading||Math.hypot(w.x-w.start.x,w.z-w.start.z)<=4.5)){
 w.hold='Target met';w.vx=w.vz=w.speed=w.dockTime=0;continue
 }
 if(!w.ferry)w.sailingTime=(w.sailingTime||0)+dt
 if(w.ferry&&a.owner!==c.id){
 if(!w.ferry.aboard)recall(c,w)
 else if(w.ferry.to!==c.id){w.ferry.to=c.id;w.ferry.returning=true;delete w.out}
 }
 if(w.loading&&(w.load&&w.load>=limit||a.owner!==c.id))depart(w)
 const home=w.merchant?c.exchange.phase!=='outbound':homebound(w,c)
 if(!w.out||!w.back){
 const position={x:w.x,z:w.z}
 const waters=w.merchant?islands.map(a=>({...a,radius:a.radius+6})):islands
 let from=position
 if(w.merchant){
 const coast=islands.find(a=>Math.hypot(position.x-a.x,position.z-a.z)<a.radius+10)
 if(coast){
 const r=(coast.radius+16)/Math.hypot(position.x-coast.x,position.z-coast.z)
 from={x:coast.x+(position.x-coast.x)*r,z:coast.z+(position.z-coast.z)*r}
 }
 }
 w.out=passage(home?w.start:from,w.end,waters)
 w.back=passage(home?from:w.end,w.start,waters);w.leg=0
 if(from!==position)(home?w.back:w.out).unshift(from)
 }
 let path=home?w.back:w.out,q=path[w.leg]
 if(!w.merchant&&a.owner!==c.id&&!home){w.off=true;continue}
 let d=Math.max(.1,Math.hypot(w.x-q.x,w.z-q.z))
 const f=flow(w.x,w.z),dx=(q.x-w.x)/d,dz=(q.z-w.z)/d
 w.speed=Math.max(2,sailing(f,dx,dz,w.rig))/(1+payloadKg(w)/520)
 if(d>(w.leg===path.length-1?4.5:2)){
 w.dockTime=0
 if(!w.best||d<w.best-.25){w.best=d;w.stuck=0}
 else if((w.stuck+=dt)>3){
 // Replan from the actual contact point, giving headlands a wider margin.
 w.stuck=w.best=0
 const padded=islands.map(a=>({...a,radius:a.radius+3}))
 const shore=islands.find(a=>Math.hypot(w.x-a.x,w.z-a.z)<a.radius+10)
 let from=w
 if(shore){
 const angle=Math.atan2(w.x-shore.x,shore.z-w.z)+(w.target%3===0?-.4:.4)
 from={x:shore.x+Math.sin(angle)*(shore.radius+16),z:shore.z-Math.cos(angle)*(shore.radius+16)}
 }
 const course=passage(from,home?w.start:w.end,padded)
 if(from!==w)course.unshift(from)
 if(home)w.back=course;else w.out=course
 w.leg=0;continue}
 // Rudder corrections are starboard in a head-on pass. Leave room for loaded vessels.
 let avoid=0
 for(const crew of crews)for(const group of [crew.routes,crew.hulls])for(const other of group||[]){
 if(other===w||other.type>=4)continue
 const x=other.x-w.x,z=other.z-w.z,ahead=dx*x+dz*z,side=-dz*x+dx*z
 if(ahead>0&&ahead<12&&Math.abs(side)<4.8)avoid+=(side>1?-1:1)*(12-ahead)*.22
 }
 const speed=Math.min(w.speed,Math.max(1.6,d*1.7))/Math.hypot(1,avoid)
 const vx=(dx-avoid*dz)*speed,vz=(dz+avoid*dx)*speed
 // Turn toward the new course before filling the sail. The hull can still
 // coast sideways after impact. A laden boat needs more room to turn.
 const delta=Math.atan2(vx,-vz)-w.r
 const turn=dt*2.2*rudderGain(w)/(1+payloadKg(w)/520)
 const steering=Math.max(-turn,Math.min(turn,Math.atan2(Math.sin(delta),Math.cos(delta))))
 w.helmRate=dt?steering/dt:0
 w.r=(w.r+steering)%(2*Math.PI)
 const drive=Math.max(0,vx*Math.sin(w.r)-vz*Math.cos(w.r))
 const gain=1-Math.exp(-5*dt/(1+payloadKg(w)/520))
 w.vx=(w.vx||0)+(drive*Math.sin(w.r)-(w.vx||0))*gain
 w.vz=(w.vz||0)+(-drive*Math.cos(w.r)-(w.vz||0))*gain
 w.x+=w.vx*dt;w.z+=w.vz*dt;continue}
 w.stuck=w.best=w.vx=w.vz=0
 if(++w.leg<path.length)continue
 w.leg=0
 if(w.merchant){arriveTrade(c,w,crews,t);continue}
 if(home&&w.load){
 if(w.sailingTime>0&&!w.partialRun)w.lastRun={units:w.load,seconds:Math.max(1,Math.round(w.sailingTime))}
 w.sailingTime=0;delete w.partialRun
 c.stock[a.tier]+=w.load;w.load=0;w.deliveries++;depart(w)}
 if(w.ferry){transferAtPort(c,w,islands,height,crews,home);continue}
 if(!home){
 // Transfer one crate at a time. A staffed wharf supplies the boat
 // exclusively. A small remaining lot may sail without waiting for more.
 w.leg=path.length-1;w.loading=true
 w.dockTime=(w.dockTime||0)+dt
 const staffed=!!portCrew(c,a)
 if(!w.load&&(!limit||w.reserve&&!surplus(c,w)&&(staffed||!a.ore)&&!w.crane?.hook)){
 w.hold=limit?'Keeping reserve':'Target met';w.dockTime=0;continue
 }
 if(w.crane){operateCrane(c,w,a,staffed,dt,limit);continue}
 while(w.dockTime+1e-9>=.5){
 w.dockTime=Math.max(0,w.dockTime-.5)
 if(surplus(c,w))c.wharves[a.id]--
 else if(!staffed&&a.ore>0)a.ore--
 else{if(w.load)depart(w);break}
 if(++w.load>=limit){depart(w);break}
 }
 }
 }
}
