// Coordinates match the workshop grid. The island solver uses one contact
// per wheel and a sprung chassis instead of simulating every welded block.
export function trailPlan(){
 const cells=[[0,2,0,1]]
 for(let z=-1;z<=1;z++)cells.push([0,1,z,0])
 for(const x of [-1,1])for(const z of [-1,1])
 cells.push([x,1,z,15,5,2],[x,0,z,0],[x*2,0,z,4,x>0?1:3,4,x<0])
 return cells
}
export function roverSpec(plan){
 if(!Array.isArray(plan)||plan.length<16||plan.length>40)return
 const cells=new Map()
 let mass=0
 for(const row of plan){
 if(!Array.isArray(row))return
 const [x,y,z,k,d=0,ch=0,rev=false,inputs=[]]=row
 if(![x,y,z,k,d,ch].every(Number.isInteger)||Math.abs(x)>2||Math.abs(z)>2||y<0||y>4||
 ![0,1,4,12,13,15].includes(k)||!Array.isArray(inputs)||inputs.length||typeof rev!=='boolean')return
 cells.set([x,y,z].join(),[x,y,z,k,d,ch,rev])
 mass+=({0:5,1:8,4:3,12:2,13:26,15:2})[k]
 }
 if(cells.size!==plan.length)return
 const frame=new Set(),shocks=[]
 for(const [x,y,z,k,d,ch,rev=false] of trailPlan()){
 const key=[x,y,z].join(),row=cells.get(key)
 if(!row||row[3]!==k)return
 if(k===4&&(row[4]!==d||row[5]!==ch||row[6]!==rev))return
 if(k===15){
 if(row[4]!==5||row[5]<1||row[5]>3)return
 shocks.push([x,z,row[5]])}
 if(y>0)frame.add(key)
 }
 const extras=[...cells].filter(([key,row])=>row[1]>0&&!frame.has(key))
 if(extras.length!==plan.length-16||extras.some(([, [x,y,z,k]])=>y<2||Math.abs(x)>1||!([0,12,13].includes(k))))return
 for(const key of frame){
 const [a,b,c]=key.split(',').map(Number)
 for(const [id,[x,y,z]] of extras)if(Math.abs(a-x)+Math.abs(b-y)+Math.abs(c-z)===1)frame.add(id)
 }
 if(frame.size!==plan.length-8)return
 return {cells:[...cells.values()],shocks,mass,wood:8+extras.length,iron:6+extras.filter(([,r])=>r[3]===13).length*2}
}
export const depot=a=>({x:a.x,z:a.z-a.radius+5})
export const loadSize=b=>b.bins.reduce((a,v)=>a+v,0)
export function roverObstacles(p,crews){
 const near=[]
 for(const c of crews){
 for(const b of c.built)if(!b.lifted)add(b,2)
 for(const b of c.hulls)if(b!==p.hull&&!b.atSea)add(b,3)
 }
 function add(b,reach){
 if(Math.abs(p.y-b.y)>2.6)return
 const d=(p.x-b.x)**2+(p.z-b.z)**2
 if(d<(reach+1)**2)near.push({b,limit:Math.min(d,reach*reach)})
 }
 // An overlap from construction or parking must allow a driver to back out.
 return (x,z)=>near.some(({b,limit})=>(x-b.x)**2+(z-b.z)**2<limit)
}
export function driveRover(p,dt,gas,turn,ground,blocked){
 const b=p.hull,m=b.design.mass+loadSize(b)*2
 const c=Math.cos(p.bearing),s=Math.sin(p.bearing)
 let speed=p.vx*s-p.vz*c,lift=0,torque=0,bank=0,grade=0,grip=0
 const state=p.ride??={pitch:0,roll:0}
 for(const [x,z,mode] of b.design.shocks){
 const dx=x*1.4,dz=z*.7
 const height=ground(p.x+c*dx-s*dz,p.z+s*dx+c*dz)
 const travel=p.y+dx*p.roll-dz*p.pitch-height
 if(travel>0)continue
 const rate=p.vy+dx*state.roll-dz*state.pitch
 const force=Math.max(0,-travel*[0,360,700,1320][mode]-rate*[0,72,104,145][mode]+Math.max(0,-.29-travel)*5400)
 lift+=force;torque-=dz*force;bank+=dx*force;grade-=height*z/2.8
 grip+=Math.min(1,force/(m*2.45))*.25
 }
 p.vy+=(lift/m-9.81)*dt;p.y+=p.vy*dt
 state.pitch+=(torque/(m*.95)-state.pitch*2)*dt
 state.roll+=(bank/(m*2.1)-state.roll*2)*dt
 p.pitch=Math.max(-.8,Math.min(.8,p.pitch+state.pitch*dt))
 p.roll=Math.max(-.8,Math.min(.8,p.roll+state.roll*dt))
 const drive=gas?gas*450:-Math.max(-600,Math.min(600,speed*m*6))
 speed+=dt*((drive/m-9.81*grade)*grip-speed*(.06+.05*Math.abs(speed)))
 p.spin+=(turn*1.85-p.spin)*Math.min(1,dt*7*grip)
 p.bearing=(p.bearing+p.spin*dt)%(Math.PI*2)
 p.vx=Math.sin(p.bearing)*speed;p.vz=-Math.cos(p.bearing)*speed
 const x=p.x+p.vx*dt,z=p.z+p.vz*dt
 if(ground(x,z)<.28||blocked(x,z)){p.vx=p.vz=0;return}
 p.x=x;p.z=z
}

const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const drivers=new WeakMap()
export function setHauling(b,c,enabled){
 if(b.transfer!=null)return 'Rover reserved for a crossing'
 if(b.driver)return 'Park the rover before assigning a route'
 if(enabled&&!b.controller){
 if(c.parts.CPU<1||c.mill.boards<1)return 'Controller needs 1 CPU and 1 circuit board'
 c.parts.CPU--;c.mill.boards--;b.controller=true
 }
 if(!!b.hauling!==enabled){
 drivers.delete(b)
 b.hauling=enabled;b.job=enabled?'Finding route':'Parked'
 }
}
export function loadRover(b,c,a,node,t){
 const amount=Math.min(24-loadSize(b),a.ore,12)
 if(amount<=0||a.empty[node]>t)return 0
 a.ore-=amount;a.empty[node]=t+42
 const duty=c.gov.levy?Math.floor(amount/4):0
 c.gov.vault[a.tier]+=duty;b.bins[a.tier]+=amount-duty
 return amount
}
export function unloadRover(p,c,a){
 const b=p.hull,n=loadSize(b)
 if(!n||dist(p,depot(a))>5||Math.hypot(p.vx,p.vz)>=2)return 0
 if(a.tier&&a.id!==c.id){
 c.wharves??={}
 c.wharves[a.id]=(c.wharves[a.id]||0)+n
 }else b.bins.forEach((v,i)=>c.stock[i]+=v)
 b.bins.fill(0)
 b.delivered=(b.delivered||0)+n
 return n
}

// Search the island for a reachable loading position. Keep the transient
// path out of saves and rebuild it when a road changes or a driver returns.
function arrived(q,goal,ground){
 if(goal.node===undefined)return dist(q,goal)<=5
 return Math.hypot(dist(q,goal),(q.y??ground(q.x,q.z))-ground(goal.x,goal.z))<=4.5
}
function route(p,targets,ground,crews,a){
 const reached=targets.find(o=>arrived(p,o,ground))
 if(reached)return {goal:reached,path:[]}
 const margin=1.25,queue=[{x:p.x,z:p.z,i:0,j:0}],seen=new Set([0])
 const obstacles=[]
 for(const crew of crews){
 for(const h of crew.hulls)if(h!==p.hull&&!h.atSea&&dist(h,a)<a.radius+6)obstacles.push([h,3.25])
 for(const h of crew.built)if(!h.lifted&&dist(h,a)<a.radius+6)obstacles.push([h,2.25])
 }
 const clear=(x,z)=>{
 const y=ground(x,z)
 return y>.36&&!obstacles.some(([h,r])=>Math.abs(h.y-y)<2.6&&(x-h.x)**2+(z-h.z)**2<r*r)
 }
 for(const q of queue){
 const goal=targets.find(o=>arrived(q,o,ground))
 if(goal){
 const path=[]
 for(let u=q;u.parent;u=u.parent)path.push(u)
 return {goal,path:path.reverse()}
 }
 for(let di=-1;di<=1;di++)for(let dj=-1;dj<=1;dj++){
 const i=q.i+di,j=q.j+dj,key=i*256+j
 if(seen.has(key))continue
 const x=p.x+i*margin,z=p.z+j*margin
 if(!clear(x,z)){seen.add(key);continue}
 if(di&&dj&&!clear((q.x+x)/2,(q.z+z)/2))continue
 if(Math.hypot(x-a.x,z-a.z)>a.radius+2)continue
 seen.add(key);queue.push({x,z,i,j,parent:q})
 }
 }
}
export function haul(b,c,a,t,dt,height,gatherAt,crews){
 if(!b.hauling||b.driver)return
 if(a.owner!==c.id){setHauling(b,c,false);b.job='Lost territory';return}
 let p=drivers.get(b)
 if(!p){
 p={x:b.x,y:b.y,z:b.z,bearing:b.r,hull:b,vx:0,vy:0,vz:0,pitch:0,roll:0,spin:0,retry:0}
 drivers.set(b,p)}
 const ground=(x,z)=>height(a,x,z)
 let gas=0,turn=0
 if(p.route&&!loadSize(b)&&(a.empty[p.route.goal.node]>t||!a.ore))p.route=null
 if(!p.route&&t>=p.retry){
 const targets=loadSize(b)?[depot(a)]:[]
 if(!targets.length&&a.ore)for(let node=0;node<18;node++)if(!(a.empty[node]>t))targets.push({...gatherAt(a,node),node})
 p.route=targets.length?route(p,targets,ground,crews,a):null
 if(!p.route){
 b.job=targets.length?'Road blocked':'Waiting for resources'
 p.retry=t+2
 }else{
 b.job=loadSize(b)?'Returning to camp':'Collecting'
 p.best=Infinity;p.progress=t
 }
 }
 if(p.route){
 const {goal,path}=p.route
 const loaded=loadSize(b)>0
 if(arrived(p,goal,ground)){
 if(Math.hypot(p.vx,p.vz)<1.8){
 if(loaded)unloadRover(p,c,a)
 else loadRover(b,c,a,goal.node,t)
 p.route=null;p.retry=t+.55;b.job=loaded?'Unloading':'Loading'
 }
 }else{
 while(path.length>1&&dist(p,path[0])<.65){path.shift();p.best=Infinity}
 const point=path.length===1&&dist(p,path[0])<.15?goal:path[0]||goal,d=dist(p,point)
 if(d<p.best-.12){p.best=d;p.progress=t}
 const angle=Math.atan2(point.x-p.x,p.z-point.z)-p.bearing
 const error=Math.atan2(Math.sin(angle),Math.cos(angle))
 turn=Math.max(-1,Math.min(1,2.2*error))
 if(Math.abs(error)<.38&&Math.hypot(p.vx,p.vz)<3.4)gas=1
 if(t-p.progress>3){p.route=null;p.retry=t+.5;b.job='Replanning'}
 }
 }
 driveRover(p,dt,gas,turn,ground,roverObstacles(p,crews))
 Object.assign(b,{x:p.x,y:p.y,z:p.z,r:p.bearing,pitch:p.pitch,roll:p.roll})
}
