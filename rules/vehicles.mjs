import {stopDrums} from './rover.mjs'
import {cutsPier} from './harbor.mjs'
// One hull per construction order. Technology alone never occupies a seat.
export const hullTypes=[1,2,4,5]
export const reach=3.8
export function launchHull(c,type,home,height,crews=[c]){
 const plane=type>=4
 const x0=type===5?-17:plane?17:type===1?-5.5:3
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
export function board(p,b){
 if(b.merchant||b.transfer!=null||b.ferry||p.mode||b.driver||Math.hypot(b.x-p.x,b.z-p.z)>(b.type===4?5.5:reach)||Math.abs(b.y-p.y)>2.2)return false
 if(b.hauling){b.hauling=false;b.job='Parked'}
 if(b.id<0){b.partialRun=true;delete b.loading;delete b.dockTime}
 b.driver=p.id
 Object.assign(p,{ride:null,hull:b,throttle:0,steer:0,mode:b.type>=4?b.type-1:b.type,x:b.x,y:b.y,z:b.z,bearing:b.r,heading:null,vx:0,vy:0,vz:0,spin:0,omega:0,pitch:0,roll:0})
 if(b.id<0)Object.assign(p,{vx:b.vx||0,vz:b.vz||0,yawRate:b.yawRate||0})
 else p.yawRate=0
 Object.assign(p.kit,{anchor:false,autopilot:false,cruise:false,rudder:false,drift:false,sail:b.type===1})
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
