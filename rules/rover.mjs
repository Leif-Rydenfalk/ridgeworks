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
 for(const b of c.hulls)if(b!==p.hull)add(b,3)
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
