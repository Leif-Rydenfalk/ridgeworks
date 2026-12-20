import {stopDrums} from './rover.mjs'
import {cutsPier,blocksRail} from './harbor.mjs'
// One hull per construction order. Technology alone never occupies a seat.
export const hullTypes=[1,2,4,5]
export const reach=3.8
export function launchHull(c,type,home,height,crews=[c],rig){
 const plane=type>=4
 const x0=type===5?-17:plane?20:type===1?-5.5:3
 const z0=plane?-10:-home.radius-3.5
 for(let i=0;i<24;i++){
 const angle=i*.32,x=home.x+x0*Math.cos(angle)-z0*Math.sin(angle),z=home.z+z0*Math.cos(angle)+x0*Math.sin(angle)
 const y=height(home,x,z)
 if(plane?y<.45:y>-.12)continue
 if(crews.some(w=>[...w.hulls,...(w.routes||[])].some(b=>!b.atSea&&Math.hypot(b.x-x,b.z-z)<(plane||b.type===4?10:5))))continue
 if(c.built.some(b=>!b.atSea&&Math.hypot(b.x-x,b.z-z)<(plane?5:2.5)))continue
 const hull={id:c.hulls.length+1,type,x,z,y:plane?y:.34,r:angle,driver:0}
 if(type===1&&rig!==undefined)hull.rig=rig
 if((!plane||type===4)&&crews.some(w=>w.built.some(b=>b.k===2&&cutsPier(b,hull))))continue
 if(hull.rig!==undefined){
 if(crews.some(w=>[...w.hulls,...(w.routes||[])].some(o=>blocksRail(hull,o))))continue
 }
 c.hulls.push(hull)
 return hull
 }
}
// Only the exact original private starter position is eligible. Never
// relocate a flown plane or put it into a player-built structure.
export function clearStarterLane(crews,home,height){
 const c=crews[0],x=home.x+20,z=home.z-10
 const b=c.hulls.find(q=>q.type===4&&!q.liftFlight&&q.x===home.x+17&&q.z===z&&q.r===0)
 if(!b||!c.built.some(q=>q.k===24&&q.x===home.x+13&&q.z===home.z-38))return
 const y=height(home,x,z)
 if(y<.45||crews.some(w=>w.hulls.some(q=>q!==b&&!q.atSea&&Math.hypot(x-q.x,z-q.z)<10)||
 w.built.some(q=>Math.hypot(x-q.x,z-q.z)<6)))return
 Object.assign(b,{x,y})
}
export function board(p,b,shore){
 if(b.liftFlight||b.merchant||b.transfer!=null||b.ferry||p.mode||b.driver||Math.hypot(b.x-p.x,b.z-p.z)>(b.type===4?5.5:reach)||Math.abs(b.y-p.y)>2.2)return false
 if(b.hauling){b.hauling=false;b.job='Parked'}
 if(b.id<0){b.partialRun=true;delete b.loading;delete b.dockTime}
 b.driver=p.id
 // A parked boat stays secured during boarding. Route crews are
 // intercepted underway and must keep their momentum.
 p.tied=!!(shore&&b.id>0&&(b.type===1||b.type===2)&&Math.hypot(b.x-shore.x,b.z-shore.z)<=shore.radius+10)
 if(p.tied)p.keys=''
 Object.assign(p,{ride:null,pilotId:null,hull:b,airborne:false,landingSpeed:undefined,throttle:0,steer:0,mode:b.type>=4?b.type-1:b.type,x:b.x,y:b.y,z:b.z,bearing:b.r,heading:null,vx:0,vy:0,vz:0,spin:0,omega:0,pitch:0,roll:0})
 if(b.id<0)Object.assign(p,{vx:b.vx||0,vz:b.vz||0,yawRate:b.yawRate||0})
 else p.yawRate=0
 Object.assign(p.kit,{anchor:false,autopilot:false,cruise:false,rudder:false,drift:false,sail:b.type===1})
 return true
}
// The pilot owns the only simulated hull. The second player's position is
// reconstructed after resolving contacts so both clients see the same deck.
export function followPilot(p,driver){
 const motor=driver.mode===2,air=driver.mode===3
 const x=air?0:motor?.46:-.58,z=air?.84:motor?1.36:1.19,y=air?1.87:motor?.99:.915
 const c=Math.cos(driver.bearing),s=Math.sin(driver.bearing)
 const roll=air?-driver.roll:driver.roll,pitch=driver.pitch
 const right=x*Math.cos(roll)-y*Math.sin(roll),up=x*Math.sin(roll)+y*Math.cos(roll)
 const back=z*Math.cos(pitch)+up*Math.sin(pitch)
 p.x=driver.x+c*right-s*back;p.z=driver.z+s*right+c*back
 p.y=driver.y+up*Math.cos(pitch)-z*Math.sin(pitch)
 p.bearing=driver.bearing;p.pitch=pitch;p.roll=roll
 p.vx=driver.vx;p.vy=driver.vy;p.vz=driver.vz
}
export function embark(p,driver){
 const b=driver?.hull
 if(p.mode||p.carry||!b||driver===p||driver.crew!==p.crew||b.id<1||b.driver!==driver.id||![1,2,3].includes(driver.mode))return 'Find a crew boat or plane with a pilot'
 if(b.passenger)return 'Passenger seat taken'
 if(Math.hypot(b.x-p.x,b.z-p.z)>(driver.mode===3?5.5:reach)||Math.abs(b.y-p.y)>2.2)return 'Move closer to the vehicle'
 if(Math.hypot(driver.vx,driver.vy,driver.vz)>3)return 'Wait for the pilot to slow down'
 seatPassenger(p,driver)
}
function seatPassenger(p,driver){
 const b=driver.hull
 p.approach=null;p.pilotId=driver.id;p.mode=6;p.keys=''
 b.passenger=p.id
 followPilot(p,driver)
}
export function detach(p,driver){
 if(driver?.hull?.passenger===p.id){
 delete driver.hull.passenger;delete driver.suggestion;delete driver.controlRequest
 }
 p.pilotId=null;p.mode=0;p.vx=p.vy=p.vz=p.pitch=p.roll=0
}
export function passHelm(driver,mate,swap=false){
 const b=driver.hull
 if(!b||!mate||mate.pilotId!==driver.id||mate.id!==b.passenger)return false
 detach(mate,driver)
 if(driver.mode===3){
 for(const k of ['throttle','airborne','afloat','landingSpeed','impact','lastImpact'])mate[k]=driver[k]
 mate.kit.glide=driver.kit.glide
 }
 for(const key of ['mode','x','y','z','bearing','vx','vy','vz','pitch','roll','spin','omega','yawRate','steer','turbo','tied'])mate[key]=driver[key]
 for(const k of ['anchor','ballast','sail','drift'])mate.kit[k]=!!driver.kit[k]
 mate.kit.cruise=mate.kit.autopilot=mate.kit.rudder=false
 mate.course=mate.heading=null;mate.keys='';mate.hull=b;b.driver=mate.id
 driver.tied=false;driver.hull=null;driver.course=null;driver.kit.autopilot=driver.kit.anchor=driver.kit.cruise=false
 driver.mode=0;driver.vx=driver.vy=driver.vz=driver.pitch=driver.roll=driver.spin=driver.omega=driver.yawRate=driver.helmRate=0
 delete driver.lastImpact;delete driver.impact;delete driver.turbo
 if(swap)seatPassenger(driver,mate)
 return true
}
export function trackHull(p){
 if(p.mode===3&&p.hull)Object.assign(p.hull,{pitch:p.pitch,roll:p.roll})
 if(p.hull)Object.assign(p.hull,{x:p.x,y:p.y,z:p.z,r:p.bearing})
}
export function park(p,ground){
 const b=p.hull
 if(!b)return
 trackHull(p)
 if(b.id<0){delete b.out;delete b.back;b.leg=0
 b.vx=p.vx;b.vz=p.vz;b.yawRate=p.yawRate||0}
 p.yawRate=p.helmRate=0;delete p.impact;delete p.lastImpact
 if(b.design?.drum)stopDrums(b)
 if(b.design?.bed){b.tiltRate=0;b.lifting=false;b.atDepot=false}
 b.driver=0
 if(b.type===4)b.pitch=b.roll=0
 b.y=Math.max(b.type>=4?0:.34,ground)
 p.tied=false;p.hull=null;p.course=null;p.kit.autopilot=false;p.kit.anchor=false;p.mode=0;p.vx=p.vy=p.vz=p.pitch=p.roll=p.spin=p.omega=0
}

// A lifting robot travels empty to the aircraft and carries it back under
// a four-metre sling. One reservation owns both legs, including after reload.
const range=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
export function recoveryPower(b,home){return 2+Math.ceil(range(b,home)/100)}
function clearPad(p,b,crews){
 for(const c of crews){
 for(const h of c.hulls)if(h!==b&&!h.atSea&&range(h,p)<10)return false
 for(const base of [c.built,c.sites])for(const q of base||[])if(!q.lifted&&range(p,q)<(q.k===2?13:6))return false
 }
 return true
}
function findPad(b,home,height,crews){
 for(const radius of [Math.min(22.36,home.radius*.83),home.radius*.64]){
 for(let i=0;i<24;i++){
 const r=i*Math.PI/12,angle=r+Math.atan2(2,1)
 const x=home.x+Math.sin(angle)*radius,z=home.z-Math.cos(angle)*radius
 const pad={x,z,y:height(home,x,z),r}
 if(pad.y>=.45&&clearPad(pad,b,crews))return pad
 }
 }
}
export function requestLift(c,b,home,height,crews){
 if(!b||b.type!==4||b.driver||b.liftFlight)return 'Choose a parked plane'
 if(range(b,home)<=home.radius+6)return 'Plane already at home'
 if(c.hulls.some(q=>q.liftFlight))return 'Recovery drone already on a mission'
 if(!c.robots)return 'Build a robot to recover a plane'
 const cost=recoveryPower(b,home)
 if(c.mill.power<cost)return 'Charge the battery to '+cost+' power'
 const pad=findPad(b,home,height,crews)
 if(!pad)return 'Clear a landing area at home'
 c.mill.power-=cost;c.robots--
 b.liftFlight={pad,x:pad.x,y:pad.y+4,z:pad.z,vx:0,vz:0,sx:0,sz:0,ux:0,uz:0,phase:'Launch'}
}
function rise(f,y,dt){
 const d=y-f.y
 f.y+=Math.sign(d)*Math.min(Math.abs(d),dt*8)
 return Math.abs(d)<.001
}
function transit(f,to,dt,loaded){
 const d=range(f,to),speed=loaded?23:36,acc=loaded?7:12
 const target=Math.min(speed,Math.sqrt(2*acc*d),d/dt)/Math.max(.0001,d)
 const dx=(to.x-f.x)*target-f.vx,dz=(to.z-f.z)*target-f.vz
 const gain=Math.min(1,acc*dt/Math.max(.0001,Math.hypot(dx,dz)))
 const ax=dx*gain/dt,az=dz*gain/dt
 f.vx+=ax*dt;f.vz+=az*dt;f.x+=f.vx*dt;f.z+=f.vz*dt
 if(loaded)swing(f,ax,az,dt)
 if(d>.035||Math.hypot(f.vx,f.vz)>.25)return false
 f.x=to.x;f.z=to.z;f.vx=f.vz=0
 return true
}
function swing(f,ax,az,dt){
 // Small-angle damped pendulum driven by the carrier's acceleration.
 f.ux-=dt*(ax+9.81/4*f.sx+2.5*f.ux)
 f.uz-=dt*(az+9.81/4*f.sz+2.5*f.uz)
 f.sx+=dt*f.ux;f.sz+=dt*f.uz
}
export function advanceLift(c,b,home,height,crews,dt){
 const f=b.liftFlight
 if(!f)return
 if(f.phase==='Launch'){
 if(rise(f,30,dt))f.phase='Outbound'
 }else if(f.phase==='Outbound'){
 if(transit(f,b,dt,false))f.phase='Hooking'
 }else if(f.phase==='Hooking'){
 if(rise(f,b.y+4,dt)){f.loaded=true;f.phase='Lifting'}
 }else if(f.phase==='Lifting'){
 if(rise(f,30,dt))f.phase='Inbound'
 }else if(f.phase==='Inbound'){
 if(transit(f,f.pad,dt,true))f.phase='Settling'
 }else{
 swing(f,0,0,dt)
 if(!clearPad(f.pad,b,crews)){
 f.phase='Holding'
 if(rise(f,30,dt)){
 f.retry=(f.retry||0)-dt
 if(f.retry<=0){
 f.retry=1
 const alt=findPad(b,home,height,crews)
 if(alt){f.pad=alt;f.phase='Inbound'}
 }
 }
 }else if(Math.hypot(f.sx,f.sz,f.ux,f.uz)<.12){
 f.phase='Lowering'
 if(rise(f,f.pad.y+4,dt)){
 Object.assign(b,f.pad);delete b.liftFlight;c.robots++
 return
 }
 }
 }
 if(f.loaded){
 const x=f.x+f.sx,z=f.z+f.sz,y=f.y-Math.sqrt(Math.max(0,16-f.sx*f.sx-f.sz*f.sz))
 f.loadVelocity={vx:(x-b.x)/dt,vy:(y-b.y)/dt,vz:(z-b.z)/dt}
 b.x=x;b.y=y;b.z=z
 const angle=f.pad.r-b.r
 b.r+=Math.max(-dt*1.4,Math.min(dt*1.4,Math.atan2(Math.sin(angle),Math.cos(angle))))
 }
}
