// Circular two-body orbits around Juniper, whose centre is 145 m below
// the pad. Each ring shares a plane and period, so neighbours never cross.
// Absolute time lets a reconnect recover position without integrating drift.
export function beltRock(i,t=0){
 const lane=Math.floor(i/8),radius=420+lane*96,tilt=(lane-2)*.08
 return placeRock({path:{radius,phase:(i%8)*Math.PI/4+lane*2.39996,
 rate:Math.sqrt(9.81*145**2/radius**3),sin:Math.sin(tilt),cos:Math.cos(tilt)},
 r:8+i%14,left:30,t:0},t)
}
export function placeRock(r,t){
 if(!r.path)return r
 const {radius,phase,rate,sin,cos}=r.path,a=phase+rate*t
 const x=radius*Math.sin(a),z=-radius*Math.cos(a)
 r.x=x;r.y=-145+z*sin;r.z=z*cos
 r.vx=-rate*z;r.vy=rate*x*sin;r.vz=rate*x*cos
 return r
}
// One catalogue for the orbital renderer, fleet navigation and extraction checks.
// The generator is independent of mesh detail and graphics settings.
export const minerals=['','iron','copper','titanium','crystal']
// A unit stays tied to its source until delivered. Checkpoints restore
// unbanked samples to the deposit because pilot sessions do not persist.
const carried=new WeakMap()
export function checkpointSource(source){
 return {...source,left:source.left+(carried.get(source)||0)}
}
export function manifest(p){
 const counts=[0,0,0,0,0]
 for(const source of p.hold||[])counts[source.kind||4]++
 return counts
}
export function stow(p,source,amount){
 p.hold??=[]
 const room=(p.plan?.capacity??p.holdCapacity??4)-p.hold.length
 const take=Math.max(0,Math.min(room,source.left,amount))
 if(!take)return 0
 source.left-=take
 carried.set(source,(carried.get(source)||0)+take)
 for(let i=0;i<take;i++)p.hold.push(source)
 return take
}
// Orders measure arrivals, even when a factory immediately consumes the ore.
export function deliverOre(crew,kind,amount){
 crew.stock[kind]+=amount
 const order=crew.freight
 if(order?.kind===kind)order.done=Math.min(order.goal,order.done+amount)
}
export function settleCargo(p,crew){
 if(crew)p.work+=p.hold?.length||0
 for(const source of p.hold||[]){
 carried.set(source,carried.get(source)-1)
 if(crew)deliverOre(crew,source.kind||4,1)
 else source.left++
 }
 p.hold=[]
}
export function systemLayout(seed=731){
 let state=seed
 const random=()=>((state=state*16807%2147483647)/2147483647)
 return ['Saffron','Lumen','Violet','Sorrel','Nimbus','Copper','Mirage','Lagoon','Flint','Dusk','Opal'].map((name,i)=>{
 const radius=1750+i*356+random()*25,angle=random()*Math.PI*2
 return {name,x:650+radius*Math.sin(angle),y:random()*340-260,z:radius*Math.cos(angle),
 r:i===0?188:85+random()*65,rate:.0016*((650/radius)**1.5-1),phase:random()*6.28}
 })
}
export function surfaceSites(worlds){
 return worlds.flatMap((world,i)=>[8,18,32].map((d,j)=>{
 const a=world.phase+j*2.4
 return {world:i,kind:1+(i+j)%4,dx:d*Math.sin(a),dz:d*Math.cos(a),dy:Math.sqrt(world.r**2-d*d),
 r:1,left:48,owner:-1,bin:0,ready:0,renew:0}
 }))
}
export function advanceSites(sites,worlds,t){
 for(const site of sites){
 const w=worlds[site.world],angle=w.rate*t,c=Math.cos(angle),s=Math.sin(angle)
 site.x=650+(w.x-650)*c+w.z*s+site.dx
 site.z=w.z*c-(w.x-650)*s+site.dz
 site.y=w.y+site.dy
 if(!site.left&&site.renew<=t&&!carried.get(site))site.left=48
 if(site.owner>=0&&site.ready<=t&&site.left&&site.bin<16){
 site.left--;site.bin++;site.ready=t+5
 if(!site.left)site.renew=t+300
 }
 }
}
export function extract(p,c,site,t,drill){
 if(!site||!p.positioned||p.docked||p.piloting||t-p.last>1||Math.hypot(p.x-site.x,p.y-site.y,p.z-site.z)>7)
 return 'Leave your ship and approach within 7 m'
 if(site.owner>=0)return site.owner===c.id?'Drill active · send a hauler from K':'Another crew operates this drill'
 if(drill){
 if(c.mill.steel<2||c.parts.CPU<1)return 'Drill needs 2 steel and 1 CPU'
 c.mill.steel-=2;c.parts.CPU--;site.owner=c.id;site.ready=t+5
 return 'Drill installed · pilot your ship and open K for a hauler'
 }
 if(!site.left)return 'Vein depleted · wait for regrowth'
 const amount=stow(p,site,3)
 if(!amount)return 'Hold full · F to board, then T → Juniper'
 if(!site.left)site.renew=t+300
 return 'Packed '+amount+' '+minerals[site.kind]+' · F to board, then T → Juniper'
}
