// Coordinates match the workshop grid. The island solver uses one contact
// per wheel and a sprung chassis instead of simulating every welded block.
// Dock installations use the same editable, two-switch rig as the workshop.
export function cranePlan(){
 return [[0,0,0,5],[-1,0,0,16],[1,0,0,16,0,8],
 [0,1,0,14,4,11,false,['-1,0,0']],[0,2,0,0],[0,3,0,14,1,10,false,['1,0,0']],
 [1,3,0,0],[1,3,-1,0],[1,3,-2,12],[1,3,-3,0],[1,2,-3,13]]
}
export function craneSpec(plan){
 const base=cranePlan()
 if(!Array.isArray(plan)||plan.length!==base.length||plan.some(row=>!Array.isArray(row)||row.length<4||!row.slice(0,4).every(Number.isSafeInteger)))return
 const cells=new Map(plan.map(row=>[row.slice(0,3).join(),row]))
 let swing,lift
 for(const [x,y,z,k,d=0,ch=0,rev=false,inputs=[]] of base){
 const row=cells.get([x,y,z].join())
 if(!row||row.length>8||row[0]!==x||row[1]!==y||row[2]!==z||row[3]!==k)return
 const [,,,,axis=0,signal=0,reverse=false,wires=[]]=row
 if(!Array.isArray(wires)||wires.length!==inputs.length||wires.some((v,i)=>v!==inputs[i]))return
 if(k===16&&signal!==ch)return
 if(k!==14)continue
 if(axis!==d||reverse!==rev||![9,10,11,12].includes(signal))return
 if(d===4)swing=(signal-8)*30
 else lift=(signal-8)*30
 }
 if(swing<60||lift>90)return
 return {swing,lift,capacity:lift/15,wood:6,steel:2}
}
export function trailPlan(axles=2){
 const span=axles-1,cells=[[0,2,0,1]]
 for(let z=-span;z<=span;z++)cells.push([0,1,z,0])
 for(const x of [-1,1])for(let z=-span;z<=span;z+=2)
 cells.push([x,1,z,15,5,2],[x,0,z,0],[x*2,0,z,4,x>0?1:3,4,x<0])
 return cells
}
export function reaperPlan(){
 const plan=trailPlan()
 plan.push([0,2,1,13],[-1,1,-2,0],[-1,1,-3,3,1,1],[0,1,-3,0],[1,1,-3,0])
 return plan
}
export function twinPlan(){
 const plan=trailPlan()
 plan.push([0,2,1,13],[0,1,-2,0],[0,1,-3,0],[0,2,-1,16])
 for(const x of [-1,1]){
 plan.push([x,1,-3,3,x>0?1:3,0,false,['0,2,-1']],[2*x,1,-3,0],[3*x,1,-3,0])
 }
 return plan
}
export function tipperPlan(){
 const plan=trailPlan()
 plan[0][2]=-2
 plan.push([0,1,-2,0])
 for(const x of [-1,1])plan.push([x,2,1,0],[x,1,0,0],[x,1,-2,0],[x,2,-2,12])
 plan.push([-1,3,1,3,1,1,true],[1,3,1,14,3])
 for(let z=1;z>=-1;z--)plan.push([0,3,z,0])
 return plan
}
// Two independent switches, an inverter and an AND gate. The same wires
// are editable in the workshop and sampled in the island simulation.
export function combinePlan(){
 const plan=tipperPlan()
 for(const row of plan){
 if(row[1]===2&&row[2]===1)row[3]=13
 if(row[3]===15)row[5]=4
 }
 plan.push([0,1,-3,0],[-1,2,0,16],[1,2,0,16,0,8],
 [-1,2,-1,20,0,0,false,['1,2,0']],[1,2,-1,18,0,0,false,['-1,2,0','-1,2,-1']])
 plan.find(row=>row[3]===3)[7]=['1,2,0']
 for(const x of [-1,1]){
 plan.push([x,1,-3,3,x>0?1:3,0,false,['1,2,-1']],[2*x,1,-3,0],[3*x,1,-3,0])
 }
 return plan
}
export function switchPlan(){
 const plan=trailPlan(3)
 plan.push([0,2,1,16],[0,2,-1,19,0,0,false,['0,2,1']])
 for(const row of plan)if(row[3]===4)row.push(['0,2,-1'])
 return plan
}
// A gate samples the preceding tick. Feedback loops never depend on insertion order.
export function evaluateGate(p,vals,sw,time,fallback){
 const a=!!vals[0]
 switch(p.k){
 case 8:return !!p.detect
 case 16:return p.ch===8?!!p.aux:!!sw
 case 17:return time%1<.5
 case 18:return vals.length>0&&vals.every(Boolean)
 case 19:return vals.some(Boolean)
 case 20:return !a
 case 21:return vals.filter(Boolean).length%2===1
 case 22:return vals[1]?false:a||!!p.out
 case 23:p.buffer.push(a);return p.buffer.length>10?p.buffer.shift():false
 default:return vals.length?vals.some(Boolean):fallback
 }
}
const partMass={0:5,1:8,3:4,4:3,12:2,13:26,14:3,15:2,8:2,16:1,17:1,18:1,19:1,20:1,21:1,22:1,23:1}
export function roverSpec(plan,feedback={},legacy=false){
 const fail=message=>{feedback.reason=message}
 if(!Array.isArray(plan)||!plan.length||plan.length>96)return fail('Use 1–96 parts.')
 const blocks=new Map(),wheels=[],springs=new Set()
 const drives=[],drums=[]
 let mass=0,core,weights=0,bed,bearing
 for(const row of plan){
 if(!Array.isArray(row))return fail('Invalid part.')
 const [x,y,z,k,d=0,ch=0,rev=false,inputs=[]]=row
 if(![x,y,z,k,d,ch].every(Number.isSafeInteger)||Math.abs(x)>32||Math.abs(z)>32||y<0||y>48||
 typeof rev!=='boolean'||!Array.isArray(inputs))return fail('Invalid cell or part settings.')
 if(!Object.hasOwn(partMass,k))return fail('Use frame parts, a drum motor, wheels, springs, sensors and logic blocks.')
 if(k===8&&(d<0||d>5))return fail('Invalid sensor direction.')
 if(inputs.length&&(k!==3&&k!==4&&k<18||inputs.length>8||new Set(inputs).size!==inputs.length))return fail('Wire up to eight different signals into a wheel or gate.')
 const part=[x,y,z,k,d,ch,rev]
 if(inputs.length)part.push(inputs.slice())
 const id=[x,y,z].join()
 if(blocks.has(id))return fail('Parts overlap.')
 blocks.set(id,part)
 if(k===1){if(core)return fail('Use just one Core.');core=part}
 if(k===3){
 if(![1,3].includes(d)||(!inputs.length&&ch!==0&&ch!==1))return fail('Use an East or West motor on Always, Switch or a wire.')
 drives.push(part)}
 if(k===4)wheels.push(part)
 if(k===14){
 if(ch>=9)return fail('Use a free bearing opposite the tipper motor. Powered hinges run in the workshop.')
 if(bearing)return fail('Use one support Hinge opposite the tipper motor.')
 bearing=part}
 if(k===13)weights++
 if(k===15)springs.add(part)
 mass+=partMass[k]
 }
 for(const part of blocks.values())for(const id of part[7]||[]){
 const source=blocks.get(id)?.[3]
 if(source!==8&&!(source>=16))return fail('Connect wires from a Sensor, Switch, Clock or logic gate.')
 }
 if(!core)return fail('Add a Core.')
 if(wheels.length<4||wheels.length>8||wheels.length%2)return fail('Build two to four pairs of wheels.')
 const at=(x,y,z)=>blocks.get([x,y,z].join())
 const base=wheels[0][1],rows=new Set(),contacts=[],hubs=new Set()
 const left=wheels.filter(w=>w[4]===3),right=wheels.filter(w=>w[4]===1)
 if(left.length!==right.length||left.length*2!==wheels.length)return fail('Point paired wheels West and East.')
 const cx=(Math.min(...left.map(w=>w[0]))+Math.max(...right.map(w=>w[0])))/2
 const min=Math.min(...wheels.map(w=>w[2])),max=Math.max(...wheels.map(w=>w[2])),cz=(min+max)/2
 for(const [x,y,z,,d,ch,rev] of wheels){
 const side=d===1?1:-1
 if(y!==base||side*(x-cx)<1||at(2*cx-x,y,z)?.[3]!==4)return fail('Mirror each wheel pair at the same height.')
 if(ch!==4||rev!==(side<0))return fail('Use Forward ↑ for all wheels and reverse only West wheels with X.')
 rows.add(z)
 const hub=at(x-side,y,z),spring=at(x-side,y+1,z)
 if(!hub||![0,1,12,13].includes(hub[3]))return fail('Place a solid block behind each wheel.')
 let mode=0
 if(spring?.[3]===15){
 mode=spring[5]
 if(spring[4]!==5||mode<1||mode>4||hub===core)return fail('Point guided springs Down at ordinary axle blocks.')
 springs.delete(spring);hubs.add(hub)
 }
 // Keep the full tyre sweep clear, including the top of the shock stroke.
 if(at(x,y+1,z)||[-1,1].some(j=>at(x,y,z+j)||mode&&at(x,y+1,z+j)))return fail('Leave clearance above and beside the tyres.')
 contacts.push([x-cx,z-cz,mode])
 }
 if(springs.size)return fail('Each Spring must sit above a wheel mount.')
 const sorted=[...rows].sort((a,b)=>a-b)
 if(rows.size*2!==wheels.length||sorted.some((z,i)=>i&&z-sorted[i-1]<2))return fail('Leave a gap of at least one block between axles.')
 const rotating=new Set()
 for(const motor of drives){
 const [x,y,z,,d,ch,rev,inputs]=motor,sign=d===1?1:-1
 if(y>=base+2&&z>=max){
 const u=x+sign
 if(bed||!bearing||at(u+sign,y,z)!==bearing||bearing[4]!==4-d)
 return fail('Face a Motor and Hinge inward across the rear bed block.')
 if(!inputs&&ch!==1)return fail('Set the tipper to Switch or wire the motor.')
 if(rev!==(sign===1))return fail('Press X on the bed motor to lift the front edge.')
 let length=0,moment=0,inertia=0
 while(at(u,y,z-length)){
 const v=z-length,cell=at(u,y,v)
 if(![0,12,13].includes(cell[3]))return fail('Use Hull, Glass or Weight for the bed.')
 if(at(u,y-1,v)||!length&&at(u,y,v+1)||length&&(at(u-1,y,v)||at(u+1,y,v)))
 return fail('Keep the tipper bed free of side and bottom welds.')
 const kg=partMass[cell[3]],arm=length*.7
 moment+=kg*arm;inertia+=kg*(arm*arm+.49/6)
 rotating.add(cell);length++
 }
 if(length<2||length>5)return fail('Extend the bed forward for two to five blocks.')
 for(const [i,j,k] of blocks.values())if(i===u&&j>y&&k<=z+1&&k>=z-length)
 return fail('Clear the space above the tipping bed.')
 const rated=Math.floor((75-moment)/(2*Math.hypot((length-1)*.35,.51)))
 if(rated<1)return fail('Bed too heavy for the hoist. Use lighter blocks or a shorter bed.')
 bed={rated,x:u-cx,y:y-base,z:z-cz,length,moment,inertia,key:[x,y,z].join(),wired:!!inputs}
 continue
 }
 if(y!==base+1||z>min-2)return fail('Mount a cutter ahead of the front axle or a tipper above the rear axle.')
 let inertia=0,length=0
 for(let i=1;at(x+sign*i,y,z);i++){
 const u=x+sign*i,part=at(u,y,z)
 if(![0,12,13].includes(part[3]))return fail('Make the drum out of Hull, Glass or Weight blocks.')
 for(const j of [-1,1])if(at(u,y+j,z)||at(u,y,z+j))return fail('Clear the space around the rotating drum.')
 length++;rotating.add(part);inertia+=partMass[part[3]]*.7*.7/6
 }
 if(!length)return fail('Attach a drum block to the motor output.')
 drums.push({x:x-cx,z:z-cz,sign,length,inertia,reverse:rev,channel:ch,wired:!!inputs})
 }
 if(bearing&&!bed)return fail('Fit a Motor opposite the rear Hinge.')
 const frame=new Set([core])
 const neighbors=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]]
 for(const part of frame){
 const [x,y,z]=part
 for(const [i,j,k] of neighbors){
 const n=at(x+i,y+j,z+k)
 if(!n||n[3]===4||rotating.has(n)||frame.has(n))continue
 if(hubs.has(n)){
 if(part[3]!==15||j!==-1)return fail('Leave suspended axle blocks free of side welds.')
 continue}
 frame.add(n)
 }}
 if(frame.size+rotating.size+hubs.size+wheels.length!==blocks.size)return fail('Weld all body parts to the Core.')
 const cells=[...blocks.values()]
 let mx=0,my=0,mz=0,ix=0,iz=0,radius=0
 for(const [x,y,z,k] of cells){
 if(Math.abs(x-cx)>3||Math.abs(z-cz)>4||y<base||y>base+5)return fail('Keep the chassis within 7 × 9 blocks and six blocks high.')
 const dx=(x-cx)*.7,dz=(z-cz)*.7,kg=partMass[k]
 mx+=kg*dx;my+=kg*((y-base)*.7+.35);mz+=kg*dz;ix+=kg*dx*dx;iz+=kg*dz*dz
 radius=Math.max(radius,Math.hypot(dx,dz)+.36)
 }
 mx/=mass;mz/=mass
 // Wheel pairs are symmetric. Intersect their convex hull with the
 // longitudinal station of the centre of mass to find the usable width.
 let support=0
 for(const [x,z] of contacts)for(const [u,v] of contacts){
 if(x<=0||u<=0||v<=z||mz<z*.7||mz>v*.7)continue
 support=Math.max(support,x*.7+(u-x)*(mz-z*.7)/(v-z))
 }
 if(!legacy&&(Math.abs(mz)>=(max-min)*.35||Math.abs(mx)>=support))return fail('Move the weight inside the wheelbase.')
 const count=wheels.length,drum=drums[0]
 return {auxiliary:cells.some(q=>q[3]===16&&q[5]===8),...(bed?{bed}:{}),...(drum?{drum,drums}:{}),circuit:!!bed||!!drum||cells.some(q=>q[3]===8||q[3]>=16),switchable:!!(bed&&!bed.wired)||drums.some(d=>!d.wired&&d.channel===1)||cells.some(q=>q[3]===16),cells,contacts,origin:[cx,base,cz],mass,mx,my:my/mass,mz,rack:Math.max(...cells.map(row=>row[1]-base))*.7+.94,
 rollInertia:Math.max(.4,ix/mass-mx*mx+.65),pitchInertia:Math.max(.4,iz/mass-mz*mz+.65),
 axleMean:contacts.reduce((sum,q)=>sum+q[1]*.7,0)/count,radius,capacity:bed?Math.min(count*9,bed.length*12,bed.rated):count*6,wood:Math.max(4,plan.length-count*2),iron:count+2+weights*2+3*drums.length+(bed?5:0)}
}
export const depot=a=>({x:a.x,z:a.z-a.radius+5})
export const loadSize=b=>b.bins.reduce((a,v)=>a+v,0)
export function roverObstacles(p,crews){
 const near=[],sensed=[],extra=Math.max(0,(p.hull?.design?.radius||2)-2)
 for(const c of crews){
 for(const b of c.built)if(!b.lifted)add(b,2)
 for(const b of c.hulls)if(b!==p.hull&&!b.atSea)add(b,3)
 }
 function add(b,reach){
 reach+=extra+Math.max(0,(b.design?.radius||2)-2)
 if(Math.abs(p.y-b.y)>2.6)return
 const d=(p.x-b.x)**2+(p.z-b.z)**2
 if(p.hull?.design?.circuit&&d<225)sensed.push([b,reach])
 if(d<(reach+1)**2)near.push({b,limit:Math.min(d,reach*reach)})
 }
 // An overlap from construction or parking must allow a driver to back out.
 const blocked=(x,z)=>near.some(({b,limit})=>(x-b.x)**2+(z-b.z)**2<limit)
 blocked.detect=(x,z)=>sensed.some(([b,r])=>(x-b.x)**2+(z-b.z)**2<r*r)
 return blocked
}
// Keep single-shaft saves and network fields compatible. Additional motors
// carry their own angular velocity, phase and contact history.
function shaft(b,i){
 if(!i)return b
 b.tools??=[]
 return b.tools[i-1]??={}
}
export function stopDrums(b){
 for(let i=0;i<b.design.drums.length;i++)
 Object.assign(shaft(b,i),{drumSpeed:0,drumOn:false,cut:0,cutting:null})
}
const circuits=new WeakMap()
function motors(p,dt,ground,blocked,c,s){
 const b=p.hull,design=b.design
 let net=circuits.get(b)
 if(!net){
 const nodes=new Map(),wheels=[]
 for(const [x,y,z,k,d,ch,,inputs=[]] of design.cells){
 if(k===3||k===4||k===8||k>=16){
 const node={x:(x-design.origin[0])*.7,z:(z-design.origin[2])*.7,k,d,ch,inputs,buffer:[],out:false}
 nodes.set([x,y,z].join(),node)
 if(k===4)wheels.push(node)
 }}
 net={nodes,wheels,time:0,next:0};circuits.set(b,net)
 }
 net.time+=dt
 if(net.time+1e-9>=net.next){
 net.next+=.05
 for(const q of net.nodes.values()){
 if(q.k===8){
 const u=q.x+[0,1,0,-1,0,0][q.d]*3,v=q.z+[-1,0,1,0,0,0][q.d]*3
 const x=p.x+c*u-s*v,z=p.z+s*u+c*v
 q.detect=q.d===5?ground(x,z)>.28:q.d!==4&&(ground(x,z)<.28||!!blocked.detect?.(x,z))
 }
 if(q.k===16)q.aux=b.hauling?b.atDepot:b.auxOn
 q.state=evaluateGate(q,q.inputs.map(id=>net.nodes.get(id).out),b.switchOn,net.time,q.k===4)
 }
 for(const q of net.nodes.values())q.out=q.state
 let i=0
 for(const q of net.nodes.values())if(q.k===3){
 if(design.bed&&net.nodes.get(design.bed.key)===q){
 b.lifting=design.bed.wired?q.out:b.hauling?!!b.atDepot:!!b.switchOn
 continue}
 const d=design.drums[i]
 shaft(b,i++).drumOn=d.wired?q.out:d.channel===0||!!b.switchOn
 }
 b.powered=net.wheels.filter(q=>q.out).length
 }
 return net.wheels
}
// A geared hoist acts about the transverse axle. Include the cargo's
// parallel-axis term and apply the opposite angular impulse to the chassis.
function tipBed(p,dt,bed,kg){
 const b=p.hull,angle=b.tilt||0,old=b.tiltRate||0
 const arm=(bed.length-1)*.35,h=.51
 const inertia=bed.inertia+kg*(arm*arm+h*h+.49/6)
 const world=angle+p.pitch
 const gravity=9.81*((bed.moment+kg*arm)*Math.cos(world)-kg*h*Math.sin(world))
 const target=b.lifting?Math.PI/3:0
 const demand=Math.max(-1.15,Math.min(1.15,5*(target-angle)))
 const motor=Math.max(-800,Math.min(800,gravity+inertia*(demand-old)*12))
 b.tiltRate=Math.max(-1.5,Math.min(1.5,old+dt*(motor-gravity)/inertia))
 b.tilt=Math.max(0,Math.min(Math.PI/3,angle+dt*b.tiltRate))
 if(!b.tilt||b.tilt>=Math.PI/3)b.tiltRate=0
 b.stalled=!!b.lifting&&gravity>=800&&b.tiltRate<=0
 return -(b.tiltRate-old)*inertia/dt
}
export function driveRover(p,dt,gas,turn,ground,blocked){
 const b=p.hull,design=b.design,cargo=loadSize(b),m=design.mass+cargo*2
 const count=design.contacts.length,share=design.mass/m
 const bed=design.bed,tilt=b.tilt||0
 const mx=design.mx*share+(bed?bed.x*.7*(1-share):0)
 let mz=design.mz*share,bedRise=0
 if(bed){
 const arm=(bed.length-1)*.35
 const moment=bed.moment+cargo*2*arm
 mz+=((bed.z*.7-arm)*cargo*2+moment*(1-Math.cos(tilt))+.51*cargo*2*Math.sin(tilt))/m
 bedRise=(moment*Math.sin(tilt)+.51*cargo*2*(Math.cos(tilt)-1))/m
 }
 let compression=0,baseline=0
 const c=Math.cos(p.bearing),s=Math.sin(p.bearing)
 const wheels=design.circuit?motors(p,dt,ground,blocked,c,s):null
 let wheelIndex=0,traction=0,differential=0
 const speed=p.vx*s-p.vz*c,slip=p.vx*c+p.vz*s
 let lift=0,torque=0,bank=0,grade=0,grip=0
 const state=p.ride??={pitch:0,roll:0}
 for(const [x,z,mode] of design.contacts){
 wheelIndex++
 const dx=x*.7,dz=z*.7
 const height=ground(p.x+c*dx-s*dz,p.z+s*dx+c*dz)
 // Fit the longitudinal slope through the axle centres. Unevenly
 // spaced axles must not introduce a slope on level ground.
 const offset=dz-design.axleMean
 baseline+=offset*offset;grade-=height*offset
 const travel=p.y+(dx-mx)*p.roll-(dz-mz)*p.pitch-height
 if(travel>0)continue
 const rate=p.vy+(dx-mx)*state.roll-(dz-mz)*state.pitch
 const force=Math.max(0,-travel*[2400,360,700,1320,2880][mode]-rate*[190,72,104,145,265][mode]+Math.max(0,-.29-travel)*5400)
 compression+=force*(height-p.y)
 lift+=force;torque-=(dz-mz)*force;bank+=(dx-mx)*force
 const contact=Math.min(1,force/(m*9.81/count))/count
 grip+=contact
 if(!wheels||wheels[wheelIndex-1].out){
 traction+=contact
 differential+=contact*Math.sign(dx)
 }
 }
 // Resolve tyre impulses in the current chassis axes. A turn changes
 // orientation, but only road forces can redirect the centre of mass.
 const drive=gas&&traction?gas*112.5*count*traction:-grip*Math.max(-150*count,Math.min(150*count,speed*m*6))
 const corner=-slip*m*grip*15
 const demand=Math.hypot(drive,corner)
 const scale=demand?Math.min(1,1.1*lift/demand):0
 const forward=drive*scale,side=corner*scale
 // Four six-unit crates fit per layer on the roof rack.
 const centre=(design.my??.7)*share+bedRise+((design.rack??.7)*cargo+(bed?0:.34*Math.max(0,cargo-24)))*2/m
 if(bed)torque+=tipBed(p,dt,bed,cargo*2)
 const arm=Math.max(.1,centre-(lift?compression/lift:0))
 torque+=arm*forward;bank+=arm*side
 const accel=forward/m-9.81*grade/baseline*grip
 const drag=1/(1+dt*(.06+.05*Math.hypot(p.vx,p.vz)))
 p.vx=(p.vx+dt*(s*accel+c*side/m))*drag
 p.vz=(p.vz+dt*(-c*accel+s*side/m))*drag
 for(let i=0;i<(design.drums?.length||0);i++){
 const rotor=shaft(b,i),d=design.drums[i],old=rotor.drumSpeed||0,target=rotor.drumOn?2.6*d.sign*(d.reverse?1:-1):0
 const limit=6*dt/d.inertia
 rotor.drumSpeed=old+Math.max(-limit,Math.min(limit,target-old))
 rotor.phase=((rotor.phase||0)+rotor.drumSpeed*dt)%(2*Math.PI)
 torque-=(rotor.drumSpeed-old)*d.inertia/dt
 }
 p.vy+=(lift/m-9.81)*dt;p.y+=p.vy*dt
 state.pitch+=(torque/(m*design.pitchInertia)-state.pitch*2)*dt
 state.roll+=(bank/(m*design.rollInertia)-state.roll*2)*dt
 p.pitch=Math.max(-.8,Math.min(.8,p.pitch+state.pitch*dt))
 p.roll=Math.max(-.8,Math.min(.8,p.roll+state.roll*dt))
 const yawRate=Math.min(2.3,1.85*Math.sqrt(3/(design.rollInertia+design.pitchInertia)))
 const pull=wheels&&b.powered<count?-gas*differential:0
 p.spin+=(yawRate*(turn*traction+pull)-p.spin*grip)*Math.min(1,dt*7)
 p.bearing=(p.bearing+p.spin*dt)%(Math.PI*2)
 const x=p.x+p.vx*dt,z=p.z+p.vz*dt
 if(ground(x,z)<.28||blocked(x,z)){p.vx=p.vz=0;return}
 p.x=x;p.z=z
}

const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const drivers=new WeakMap()
export function setHauling(b,c,enabled){
 if(b.transfer!=null)return 'Rover reserved for a crossing'
 if(b.driver)return 'Park the rover before assigning a route'
 // Check static interlocks without advancing the live latch or delay buffers.
 if(enabled&&b.design?.circuit&&!b.design.cells.some(q=>[8,17,22,23].includes(q[3]))){
 const probe={design:b.design,switchOn:b.switchOn}
 for(let i=0;i<=b.design.cells.length;i++)motors({hull:probe},.05)
 if(!probe.powered)return 'No wheel power · check switches and wiring'
 }
 if(enabled&&!b.controller){
 if(c.parts.CPU<1||c.mill.boards<1)return 'Controller needs 1 CPU and 1 circuit board'
 c.parts.CPU--;c.mill.boards--;b.controller=true
 }
 if(!!b.hauling!==enabled){
 if(!enabled&&b.design.drum)stopDrums(b)
 b.atDepot=false
 drivers.delete(b)
 b.hauling=enabled;b.job=enabled?'Finding route':'Parked'
 }
}
export function loadRover(b,c,a,node,t){
 if(b.design.bed&&b.tilt>.08)return 0
 const amount=Math.min(b.design.capacity-loadSize(b),a.ore,12)
 if(amount<=0||a.empty[node]>t)return 0
 a.ore-=amount;a.empty[node]=t+42
 const duty=c.gov.levy?Math.floor(amount/4):0
 c.gov.vault[a.tier]+=duty;b.bins[a.tier]+=amount-duty
 return amount
}
// Accumulate shaft travel only while a powered cutter touches a live deposit.
export function cutDeposit(p,c,a,t,dt,height,gatherAt){
 const hull=p.hull
 let total=0
 for(let i=0;i<(hull.design.drums?.length||0);i++)
 total+=cutShaft(p,shaft(hull,i),hull.design.drums[i],c,a,t,dt,height,gatherAt)
 return total
}
function cutShaft(p,b,d,c,a,t,dt,height,gatherAt){
 const reset=()=>{b.cut=0;b.cutting=null;return 0}
 if(p.hull.design.bed&&(p.hull.lifting||p.hull.tilt>.08))return reset()
 if(!b.drumOn||!b.drumSpeed||loadSize(p.hull)>=p.hull.design.capacity||!a.ore||
 (a.owner>=0&&a.owner!==c.id&&!c.treaties.includes(a.owner)))return reset()
 const s=Math.sin(p.bearing),cos=Math.cos(p.bearing),z=d.z*.7
 for(let i=0;i<18;i++){
 if(a.empty[i]>t)continue
 const q=gatherAt(a,i),dx=q.x-p.x,dz=q.z-p.z
 if(Math.abs(-s*dx+cos*dz-z)>1.12)continue
 const u=(cos*dx+s*dz)*d.sign-d.x*.7*d.sign
 if(u<-.12||u>d.length*.7+.82)continue
 const y=p.y+1.13+(d.x*.7+d.sign*u)*p.roll-z*p.pitch
 if(Math.abs(y-height(a,q.x,q.z)-.3)>1.05)continue
 b.cut=(b.cutting===i?b.cut:0)+Math.abs(b.drumSpeed)*dt;b.cutting=i
 if(b.cut<1.3)return 0
 reset()
 return loadRover(p.hull,c,a,i,t)
 }
 return reset()
}
export function unloadRover(p,c,a){
 const b=p.hull,n=loadSize(b)
 if(!n||dist(p,depot(a))>5||Math.hypot(p.vx,p.vz)>=2)return 0
 if(b.design.bed&&(!b.tilt||b.tilt+p.pitch<Math.PI/4))return 0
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
 const obstacles=[],extra=Math.max(0,p.hull.design.radius-2)
 for(const crew of crews){
 for(const h of crew.hulls)if(h!==p.hull&&!h.atSea&&dist(h,a)<a.radius+6)obstacles.push([h,3.25+extra+Math.max(0,(h.design?.radius||2)-2)])
 for(const h of crew.built)if(!h.lifted&&dist(h,a)<a.radius+6)obstacles.push([h,2.25+extra])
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
 b.atDepot=false
 if(p.route&&p.route.goal.node!==undefined&&(a.empty[p.route.goal.node]>t||!a.ore))p.route=null
 if(!p.route&&t>=p.retry){
 const targets=[],load=loadSize(b)
 // Long chassis collect a batch across several deposits before the return leg.
 if(!load||b.design.capacity>24&&load<b.design.capacity&&t-p.firstLoad<25){
 if(a.ore)for(let node=0;node<18;node++)if(!(a.empty[node]>t)&&!(node===p.skip&&t<p.until))targets.push({...gatherAt(a,node),node})
 }
 p.route=targets.length?route(p,targets,ground,crews,a):null
 if(!p.route&&load)p.route=route(p,[depot(a)],ground,crews,a)
 if(!p.route){
 b.job=targets.length||load?'Road blocked':'Waiting for resources'
 p.retry=t+2
 }else{
 b.job=p.route.goal.node===undefined?'Returning to camp':'Collecting'
 p.best=Infinity;p.progress=t
 }
 }
 if(p.route){
 const {goal,path}=p.route
 const loaded=goal.node===undefined
 if(!loaded&&b.design.drum&&arrived(p,goal,ground)){
 // Point the centre of the cutter at the chosen deposit and creep into range.
 const index=b.design.drums.findIndex((_,i)=>shaft(b,i).drumOn)
 const active=shaft(b,Math.max(0,index))
 const d=b.design.drums[Math.max(0,index)],u=(d.x+d.sign*(d.length+1)/2)*.7,z=-d.z*.7
 const angle=Math.atan2(goal.x-p.x,p.z-goal.z)-Math.atan2(u,z)-p.bearing
 const error=Math.atan2(Math.sin(angle),Math.cos(angle))
 const gap=dist(p,goal)-Math.hypot(u,z),speed=Math.hypot(p.vx,p.vz)
 turn=Math.max(-1,Math.min(1,error*2))
 if(Math.abs(error)<.25&&Math.abs(gap)>.4&&speed<1.3)gas=Math.sign(gap)
 b.job=!active.drumOn?'Waiting for drum':active.cut?'Cutting':'Aligning drum'
 if(active.drumOn&&!active.cut&&t-p.progress>9){
 p.skip=goal.node;p.until=t+15;p.route=null;p.retry=t+.2
 }
 }else if(arrived(p,goal,ground)){
 if(Math.hypot(p.vx,p.vz)<1.8){
 if(loaded&&loadSize(b)&&!unloadRover(p,c,a)){
 b.atDepot=true
 b.job=b.stalled?'Hoist overloaded':b.design.bed.wired&&!b.lifting?'Waiting for hoist signal':'Tipping'
 }else if(!loaded&&b.design.bed&&b.tilt>.08){
 b.job='Lowering bed'
 }else{
 if(!loaded){if(!loadSize(b))p.firstLoad=t;loadRover(b,c,a,goal.node,t)}
 p.route=null;p.retry=t+.55;b.job=loaded?'Unloading':'Loading'
 }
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
 if(b.design.drum){
 const empty=!loadSize(b)
 if(cutDeposit(p,c,a,t,dt,height,gatherAt)){
 if(empty)p.firstLoad=t
 p.route=null;p.retry=t+.55;b.job='Loading'
 }
 }
 Object.assign(b,{x:p.x,y:p.y,z:p.z,r:p.bearing,pitch:p.pitch,roll:p.roll})
}
