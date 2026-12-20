import {stopDrums} from './rover.mjs'
import {cutsPier} from './harbor.mjs'
// One hull per construction order. Technology alone never occupies a seat.
export const hullTypes=[1,2,4,5]
export const reach=3.8
export function launchHull(c,type,home,height,crews=[c]){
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
 if(!plane&&crews.some(w=>w.built.some(b=>b.k===2&&cutsPier(b,hull))))continue
 c.hulls.push(hull)
 return hull
 }
}
// Only the exact original private starter position is eligible. Never
// relocate a flown plane or put it into a player-built structure.
export function clearStarterLane(crews,home,height){
 const c=crews[0],x=home.x+20,z=home.z-10
 const b=c.hulls.find(q=>q.type===4&&q.x===home.x+17&&q.z===z&&q.r===0)
 if(!b||!c.built.some(q=>q.k===24&&q.x===home.x+13&&q.z===home.z-38))return
 const y=height(home,x,z)
 if(y<.45||crews.some(w=>w.hulls.some(q=>q!==b&&!q.atSea&&Math.hypot(x-q.x,z-q.z)<10)||
 w.built.some(q=>Math.hypot(x-q.x,z-q.z)<6)))return
 Object.assign(b,{x,y})
}
export function board(p,b){
 if(b.merchant||b.transfer!=null||b.ferry||p.mode||b.driver||Math.hypot(b.x-p.x,b.z-p.z)>(b.type===4?5.5:reach)||Math.abs(b.y-p.y)>2.2)return false
 if(b.hauling){b.hauling=false;b.job='Parked'}
 if(b.id<0){b.partialRun=true;delete b.loading;delete b.dockTime}
 b.driver=p.id
 Object.assign(p,{ride:null,pilotId:null,hull:b,airborne:false,landingSpeed:undefined,throttle:0,steer:0,mode:b.type>=4?b.type-1:b.type,x:b.x,y:b.y,z:b.z,bearing:b.r,heading:null,vx:0,vy:0,vz:0,spin:0,omega:0,pitch:0,roll:0})
 if(b.id<0)Object.assign(p,{vx:b.vx||0,vz:b.vz||0,yawRate:b.yawRate||0})
 else p.yawRate=0
 Object.assign(p.kit,{anchor:false,autopilot:false,cruise:false,rudder:false,drift:false,sail:b.type===1})
 return true
}
// The pilot owns the only simulated hull. The second player's position is
// reconstructed after resolving contacts so both clients see the same deck.
export function followPilot(p,driver){
 const motor=driver.mode===2
 const x=motor?.46:-.58,z=motor?1.36:1.19,y=motor?.99:.47
 const c=Math.cos(driver.bearing),s=Math.sin(driver.bearing)
 const roll=driver.roll,pitch=driver.pitch
 const right=x*Math.cos(roll)-y*Math.sin(roll),up=x*Math.sin(roll)+y*Math.cos(roll)
 const back=z*Math.cos(pitch)+up*Math.sin(pitch)
 p.x=driver.x+c*right-s*back;p.z=driver.z+s*right+c*back
 p.y=driver.y+up*Math.cos(pitch)-z*Math.sin(pitch)
 p.bearing=driver.bearing;p.pitch=pitch;p.roll=roll
 p.vx=driver.vx;p.vy=driver.vy;p.vz=driver.vz
}
export function embark(p,driver){
 const b=driver?.hull
 if(p.mode||p.carry||!b||driver.crew!==p.crew||b.id<1||b.driver!==driver.id||![1,2].includes(driver.mode))return 'Find a crew member piloting a raft or motorboat'
 if(b.passenger)return 'Passenger seat taken'
 if(Math.hypot(b.x-p.x,b.z-p.z)>reach||Math.abs(b.y-p.y)>2.2)return 'Move closer to the boat'
 if(Math.hypot(driver.vx,driver.vy,driver.vz)>3)return 'Wait for the pilot to slow down'
 p.approach=null;p.pilotId=driver.id;p.mode=6;p.keys=''
 b.passenger=p.id
 followPilot(p,driver)
}
export function detach(p,driver){
 if(driver?.hull?.passenger===p.id){
 delete driver.hull.passenger;delete driver.suggestion
 }
 p.pilotId=null;p.mode=0;p.vx=p.vy=p.vz=p.pitch=p.roll=0
}
export function passHelm(driver,mate){
 const b=driver.hull
 if(!b||!mate||mate.pilotId!==driver.id||mate.id!==b.passenger)return false
 detach(mate,driver)
 for(const key of ['mode','x','y','z','bearing','vx','vy','vz','pitch','roll','spin','omega','yawRate','steer','turbo'])mate[key]=driver[key]
 for(const k of ['anchor','ballast','sail','drift'])mate.kit[k]=!!driver.kit[k]
 mate.kit.cruise=mate.kit.autopilot=mate.kit.rudder=false
 mate.course=mate.heading=null;mate.keys='';mate.hull=b;b.driver=mate.id
 driver.hull=null;driver.course=null;driver.kit.autopilot=driver.kit.anchor=driver.kit.cruise=false
 driver.mode=0;driver.vx=driver.vy=driver.vz=driver.pitch=driver.roll=driver.spin=driver.omega=driver.yawRate=driver.helmRate=0
 delete driver.lastImpact;delete driver.impact;delete driver.turbo
 return true
}
export function trackHull(p){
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
 b.y=Math.max(b.type>=4?0:.34,ground)
 p.hull=null;p.course=null;p.kit.autopilot=false;p.kit.anchor=false;p.mode=0;p.vx=p.vy=p.vz=p.pitch=p.roll=p.spin=p.omega=0
}
