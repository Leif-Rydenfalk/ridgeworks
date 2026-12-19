export function ocean(x,z,t){
 return .13*Math.sin(x*.36+t*1.4)+.09*Math.cos(z*.64+t)+.038*Math.sin(.94*x+.45*z+t*2)
}
export function integrate(p,dt,t,ground,heading){
 const boat=p.mode===1||p.mode===2,plane=p.mode===3
 const surface=ocean(p.x,p.z,t),dx=Math.sin(heading),dz=-Math.cos(heading)
 const level=Math.max(ground,surface)
 const forward=p.vx*dx+p.vz*dz,side=p.vz*dx-p.vx*dz
 if(boat){
 // Four buoyancy samples, coupled with damped pitch and roll around the hull center.
 const wave=(length,beam)=>ocean(p.x+dx*length-dz*beam,p.z+dz*length+dx*beam,t)
 let a=wave(1.65,1),b=wave(1.65,-1),c=wave(-1.65,1),d=wave(-1.65,-1)
 let draft=p.kit.ballast?.2:.34
 let waterline=(a+b+c+d)/4+draft
 let afloat=ground<waterline,stiffness=p.kit.ballast?23:39
 let buoyancy=stiffness*(Math.max(ground,waterline)-p.y)-p.vy*8.3
 p.vy+=Math.min(25,Math.max(-12,buoyancy))*dt
 let theta=afloat?Math.atan2(a+b-c-d,6.6):0,phi=afloat?Math.atan2(a+c-b-d,4):0
 p.omega+=((theta-p.pitch)*23-p.omega*6)*dt
 p.spin+=((phi-p.roll)*32-p.spin*7)*dt
 p.pitch+=p.omega*dt;p.roll+=p.spin*dt
 let drag=Math.min(.9,dt*(afloat?2.7:10))
 p.vx+=dz*side*drag;p.vz-=dx*side*drag
 if(!afloat){const drag=Math.pow(.48,dt*20);p.vx*=drag;p.vz*=drag}
 }else if(plane){
 let lift=Math.min(19,Math.max(0,forward)**2*.0085)
 let flap=p.keys.includes('u')?1:p.keys.includes('c')?.09:.52
 let accel=lift*flap-9.81-p.vy*.39
 if(p.kit.glide&&flap===.52&&lift>=10)accel=-p.vy*2.5
 p.vy+=accel*dt
 p.pitch+=(Math.atan2(p.vy,Math.max(6,forward))-p.pitch)*3*dt
 p.roll+=(-Math.atan2(side,28)-p.roll)*3*dt
 }else{
 p.vy-=9.81*dt;p.roll=p.pitch=p.spin=p.omega=0
 if(p.chute)p.vy=Math.max(-2,p.vy)
 }
 p.y+=p.vy*dt
 let bottom=boat?Math.max(ground,surface-.18):level
 if(p.y<=bottom){p.y=bottom;p.vy=Math.max(0,p.vy);p.chute=false}
 if(p.y>64){p.y=64;p.vy=Math.min(p.vy,0)}
}

