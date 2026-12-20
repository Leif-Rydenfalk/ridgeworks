import {sinkage,cargoRoll} from './harbor.mjs'
// Assisted trim, dynamic pressure lift and coordinated turns. Metres and seconds.
export function fly(p,dt,terrain,heightAt,t=0,current){
 const key=k=>+p.keys.includes(k),limit=(x,a,b)=>Math.min(b,Math.max(a,x))
 const floor=Math.max(0,terrain),wet=terrain<0&&p.y<.4
 const ground=wet?p.vy<.6:p.y<=floor+.12&&p.vy<=.1
 const brake=ground&&key('b')
 p.throttle=brake?0:limit(p.throttle+(key('w')-key('s'))*.55*dt,0,1)
 // Preserve sideways and backward impulses. Only forward airspeed lifts.
 const sin=Math.sin(p.bearing),cos=Math.cos(p.bearing)
 const sea=wet&&ground&&current&&!brake?current(p.x,p.z):null
 const free=sea?1/(1+(Math.hypot(p.vx,p.vz)/6)**2):0
 const ahead=sin*p.vx-cos*p.vz
 const slip=(cos*p.vx+sin*p.vz)*Math.exp(-(ground?7*(1-free):1.6)*dt)
 let speed=Math.max(0,ahead)
 const elevator=key('u')-key('c'),bank=key('d')-key('a'),rudder=key('e')-key('q')
 // Sample bow and stern of each float. The nose rides higher on
 // the step and the current matters less as the wheels leave the water.
 let trimSea=0,list=0,waterline=0
 if(wet){
 const wave=(bow,side)=>ocean(p.x+sin*bow+cos*side,p.z-cos*bow+sin*side,t)
 const a=wave(1.6,1.09),b=wave(1.6,-1.09),c=wave(-1.6,1.09),d=wave(-1.6,-1.09)
 const plane=Math.min(1,speed/21)
 waterline=Math.max(0,.065+(a+b+c+d)*.25+.06*plane)
 trimSea=Math.atan2(a+b-c-d,6.4)+.045*plane
 list=Math.atan2(b+d-a-c,4.36)
 }
 const authority=Math.min(1,speed/18)
 p.spin+=((ground?list:bank*.98*authority)-p.roll)*18*dt-p.spin*6*dt
 p.roll+=p.spin*dt
 const trim=p.kit.glide&&speed>23?limit((9.81/(speed**2*Math.cos(p.roll))-.011)/.043,-.22,.16):limit((30-speed)*.009,-.21,.09)
 p.omega+=((elevator*.32*authority+(ground?trimSea:trim)-p.pitch)*16-6*p.omega)*dt
 p.pitch+=p.omega*dt
 const turn=ground?(rudder||bank)*.82*authority:9.81*Math.tan(p.roll)/Math.max(speed,14)+rudder*.24*authority
 const yaw=p.yawRate||0
 p.yawRate=yaw*Math.exp(-(ground?6:3)*dt)
 p.bearing=(p.bearing+(turn+yaw)*dt)%(Math.PI*2)
 const alpha=p.pitch-Math.atan2(p.vy,Math.max(6,speed))
 const lift=speed**2*limit(.011+.043*alpha,-.013,.022)*limit(2.4-3*Math.abs(alpha),.24,1)
 speed=Math.max(0,speed+dt*(15*p.throttle-speed**2*(.005+.012*alpha**2)-(ground?0:9.81*Math.sin(p.pitch))-(ground?brake?16:wet?Math.min(2.8,speed*.14):1:0)))
 speed+=Math.min(0,ahead)*Math.exp(-(ground?5*(1-free):1.4)*dt)
 p.vx=Math.sin(p.bearing)*speed+Math.cos(p.bearing)*slip
 p.vz=-Math.cos(p.bearing)*speed+Math.sin(p.bearing)*slip
 if(sea){
 const gain=1-Math.exp(-dt*.95*free)
 p.vx+=(sea.cx-p.vx)*gain;p.vz+=(sea.cz-p.vz)*gain
 }
 p.x=limit(p.x+p.vx*dt,-810,810);p.z=limit(p.z+p.vz*dt,-810,810)
 p.vy+=(lift*Math.cos(p.roll)-9.81-.42*p.vy)*dt
 p.y+=p.vy*dt
 const end=heightAt?heightAt(p):terrain
 touchdown(p,end<0?waterline:end)
 p.afloat=end<0&&p.y<=waterline+.12
}
function touchdown(p,terrain){
 const floor=Math.max(0,terrain)
 if(p.y>floor+1){p.airborne=true;p.landingSpeed=undefined}
 if(p.y<=floor){
 if(p.airborne){
 p.landingSpeed=Math.max(0,-p.vy)
 p.airborne=false
 }
 p.y=floor
 if(p.vy< -4){
 p.impact={part:'Landing gear',dv:-p.vy}
 p.vx*=.72;p.vz*=.72;p.throttle=0
 }
 p.vy=Math.max(p.vy,0)
 }
 if(p.y>=64){p.y=64;p.vy=Math.min(p.vy,0)}
}
export function ocean(x,z,t){
 return .13*Math.sin(x*.36+t*1.4)+.09*Math.cos(z*.64+t)+.038*Math.sin(.94*x+.45*z+t*2)
}
export function integrate(p,dt,t,ground,heading){
 const boat=p.mode===1||p.mode===2
 // The summed wave amplitudes are bounded by 0.258 m.
 const surface=!boat&&ground>.26?ground:ocean(p.x,p.z,t)
 const level=Math.max(ground,surface)
 if(boat){
 const dx=Math.sin(heading),dz=-Math.cos(heading),side=p.vz*dx-p.vx*dz
 // Four buoyancy samples, coupled with damped pitch and roll around the hull center.
 const wave=(length,beam)=>ocean(p.x+dx*length-dz*beam,p.z+dz*length+dx*beam,t)
 let a=wave(1.65,1),b=wave(1.65,-1),c=wave(-1.65,1),d=wave(-1.65,-1)
 let draft=.34-sinkage(p.hull,p.kit.ballast)
 let waterline=(a+b+c+d)/4+draft
 let afloat=ground<waterline,stiffness=p.kit.ballast?23:39
 let buoyancy=stiffness*(Math.max(ground,waterline)-p.y)-p.vy*8.3
 p.vy+=Math.min(25,Math.max(-12,buoyancy))*dt
 let theta=afloat?Math.atan2(a+b-c-d,6.6):0,phi=afloat?Math.atan2(a+c-b-d,4):0
 if(afloat&&p.hull?.bays)phi+=cargoRoll(p.hull,p.kit.ballast)
 if(afloat&&p.mode===1&&p.kit.sail)phi+=p.heel||0
 p.omega+=((theta-p.pitch)*23-p.omega*6)*dt
 p.spin+=((phi-p.roll)*32-p.spin*7)*dt
 p.pitch+=p.omega*dt;p.roll+=p.spin*dt
 let drag=Math.min(.9,dt*(afloat?(p.hull?.rig&2?8.5:2.7):10))
 p.vx+=dz*side*drag;p.vz-=dx*side*drag
 if(!afloat){const drag=Math.pow(.48,dt*20);p.vx*=drag;p.vz*=drag}
 }else{
 p.vy-=9.81*dt;p.roll=p.pitch=p.spin=p.omega=0
 if(p.chute)p.vy=Math.max(-2,p.vy)
 }
 p.y+=p.vy*dt
 let bottom=boat?Math.max(ground,surface-.18):level
 if(p.y<=bottom){p.y=bottom;p.vy=Math.max(0,p.vy);p.chute=false}
 if(p.y>64){p.y=64;p.vy=Math.min(p.vy,0)}
}


// Contact probes follow the same YXZ transform as the island aircraft.
// Positions are in metres relative to the model origin at the wheels.
const probes=[]
for(let i=-4;i<=4;i++)probes.push([0,1,i*.65,.61,'Fuselage'])
for(let i=-7;i<=7;i++)if(Math.abs(i)>1)probes.push([i*.6,1,0,.37,'Wing'])
for(let i=-2;i<=2;i++)if(i)probes.push([i*.72,1,2.61,.36,'Tail'])
probes.push([0,1.47,-.77,.51,'Canopy'],[0,2,2.75,.37,'Tail'])
function airframe(p){
 const c=Math.cos(p.bearing),s=Math.sin(p.bearing)
 const cr=Math.cos(p.roll),sr=Math.sin(p.roll),cp=Math.cos(p.pitch),sp=Math.sin(p.pitch)
 return probes.map(([x,y,z,r,label])=>{
 const right=x*cr+y*sr,up=y*cr-x*sr,back=z*cp+up*sp
 return {x:p.x+c*right-s*back,y:p.y+up*cp-z*sp,z:p.z+s*right+c*back,r,label}
 })
}
// The yaw lever is positive for clockwise rotation seen from overhead.
// Use the contact point on each sphere so a wing strike can turn the plane.
function lever(p,point,n){
 const x=point.x-p.x,z=point.z-p.z
 return x*n.z-z*n.x
}
function strike(p,q,a,b,n,depth,otherVelocity){
 const l=lever(p,a,n),r=q?lever(q,b,n):0
 const rate=body=>body.yawRate||0
 const velocity=q??otherVelocity
 const closing=(p.vx-(velocity?.vx||0))*n.x+(p.vy-(velocity?.vy||0))*n.y+(p.vz-(velocity?.vz||0))*n.z+l*rate(p)-(q?r*rate(q):0)
 // Equal mass aircraft, I/m = 6 m². Parked craft and foundations are fixed.
 const share=q ? .5 : 1
 const dv=Math.max(0,-1.12*closing)/(1/share+(l*l+r*r)/6)
 function apply(body,sign,arm,point){
 body.x+=sign*n.x*depth*share
 body.y+=sign*n.y*depth*share
 body.z+=sign*n.z*depth*share
 body.vx+=sign*n.x*dv;body.vy+=sign*n.y*dv;body.vz+=sign*n.z*dv
 body.yawRate=rate(body)+sign*arm*dv/6
 if(dv>1.5){
 if(!body.impact||body.impact.dv<dv)body.impact={dv,part:point.label}
 if(dv>5)body.throttle=0
 }
 }
 apply(p,1,l,a)
 if(q)apply(q,-1,r,b)
}
function touch(p,q,points,other,otherVelocity){
 let nearest
 for(const a of points)for(const b of other){
 const dx=a.x-b.x,dz=a.z-b.z,sum=a.r+b.r
 if(Math.abs(dx)>=sum||Math.abs(dz)>=sum)continue
 const dy=a.y-Math.max(b.y,Math.min(b.top??b.y,a.y))
 const d2=dx*dx+dy*dy+dz*dz
 if(d2>=sum*sum)continue
 const d=Math.sqrt(d2),depth=sum-d
 if(!nearest||nearest.depth<depth){
 const normal=d>1e-8?{x:dx/d,y:dy/d,z:dz/d}:{x:-Math.sin(p.bearing),y:0,z:Math.cos(p.bearing)}
 nearest={a,b,normal,depth}
 }
 }
 if(!nearest)return false
 strike(p,q,nearest.a,nearest.b,nearest.normal,nearest.depth,otherVelocity)
 return true
}
function obstacle(b){
 if(b.type===4)return airframe({...b,bearing:b.r,pitch:0,roll:0})
 // Vertical capsules for launch towers, workshops and island machinery.
 const h=b.type===5?10.65:b.k===9?4.1:[8,10,11].includes(b.k)?3:b.k===0||b.k===3||b.k===4?1:2.1
 const r=Math.min(h/2,b.type===5?1.55:b.k===24 ? .76 : 1)
 return [{x:b.x,z:b.z,y:b.y+r,top:b.y+h-r,r}]
}
export function aircraftContacts(planes,crews,ground){
 if(!planes.length)return
 const fixed=[]
 for(const c of crews){
 for(const b of c.hulls)if(!b.atSea&&(b.type===5||b.type===4&&!b.driver))fixed.push(b)
 for(const b of c.built)if(!b.lifted&&b.k!==2&&b.k!==23&&b.k!==26)fixed.push(b)
 }
 const close=(a,b)=>Math.abs(a.x-b.x)<10&&Math.abs(a.z-b.z)<10&&Math.abs(a.y-b.y)<14
 const shapes=new Map()
 const shape=p=>{
 if(!shapes.has(p))shapes.set(p,p.mode===3?airframe(p):obstacle(p))
 return shapes.get(p)
 }
 for(let pass=0;pass<5;pass++){
 let changed=false
 for(let i=0;i<planes.length;i++){
 const p=planes[i]
 for(let j=i+1;j<planes.length;j++){
 const q=planes[j]
 if(close(p,q)&&touch(p,q,shape(p),shape(q))){
 shapes.delete(p);shapes.delete(q);changed=true
 }
 }
 for(const b of fixed)if(close(p,b)&&touch(p,null,shape(p),shape(b),b.liftFlight?.loadVelocity)){
 shapes.delete(p);changed=true
 }
 }
 if(!changed)break
 }
 for(const p of planes){
 p.x=Math.max(-810,Math.min(810,p.x));p.z=Math.max(-810,Math.min(810,p.z))
 touchdown(p,ground(p))
 }
}
