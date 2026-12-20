import {sinkage,cargoRoll} from './harbor.mjs'
// Assisted trim, dynamic pressure lift and coordinated turns. Metres and seconds.
export function fly(p,dt,terrain){
 const key=k=>+p.keys.includes(k),limit=(x,a,b)=>Math.min(b,Math.max(a,x))
 const floor=Math.max(0,terrain),ground=p.y<=floor+.12&&p.vy<=.1
 const brake=ground&&key('b')
 p.throttle=brake?0:limit(p.throttle+(key('w')-key('s'))*.55*dt,0,1)
 let speed=Math.hypot(p.vx,p.vz)
 const elevator=key('u')-key('c'),bank=key('d')-key('a'),rudder=key('e')-key('q')
 const authority=Math.min(1,speed/18)
 p.spin+=((ground?0:bank*.98*authority)-p.roll)*18*dt-p.spin*6*dt
 p.roll+=p.spin*dt
 const trim=p.kit.glide&&speed>23?limit((9.81/(speed**2*Math.cos(p.roll))-.011)/.043,-.22,.16):limit((30-speed)*.009,-.21,.09)
 p.omega+=((elevator*.32*authority+trim*(ground?0:1)-p.pitch)*16-6*p.omega)*dt
 p.pitch+=p.omega*dt
 const turn=ground?(rudder||bank)*.82*authority:9.81*Math.tan(p.roll)/Math.max(speed,14)+rudder*.24*authority
 p.bearing=(p.bearing+turn*dt)%(Math.PI*2)
 const alpha=p.pitch-Math.atan2(p.vy,Math.max(6,speed))
 const lift=speed**2*limit(.011+.043*alpha,-.013,.022)*limit(2.4-3*Math.abs(alpha),.24,1)
 speed=Math.max(0,speed+dt*(15*p.throttle-speed**2*(.005+.012*alpha**2)-9.81*Math.sin(p.pitch)-(ground?brake?16:1:0)))
 p.vx=Math.sin(p.bearing)*speed;p.vz=-Math.cos(p.bearing)*speed
 p.x=limit(p.x+p.vx*dt,-810,810);p.z=limit(p.z+p.vz*dt,-810,810)
 p.vy+=(lift*Math.cos(p.roll)-9.81-.42*p.vy)*dt
 p.y=limit(p.y+p.vy*dt,floor,64)
 if(p.y<=floor)p.vy=Math.max(p.vy,0)
 if(p.y>=64)p.vy=Math.min(p.vy,0)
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

