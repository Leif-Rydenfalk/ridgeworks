// Horizontal contact at the waterline. The buoyancy integrator owns heave, pitch and roll.
// Local axes are starboard and forward. A pier has eight planks starting at its root.
function footprint(x,z,r,width,length,offset=0){
 const c=Math.cos(r),s=Math.sin(r)
 return {x:x+s*offset,z:z-c*offset,c,s,width,length}
}
function deck(b){return footprint(b.x,b.z,b.r,1.25,4,3.5)}
function hull(b){
 const raft=b.type===1
 return footprint(b.x,b.z,b.r,raft?1.36:1.22,raft?2.05:2.24,raft?0:.15)
}
function span(b,x,z){
 return b.width*Math.abs(b.c*x+b.s*z)+b.length*Math.abs(b.s*x-b.c*z)
}
function overlap(a,b){
 const x=a.x-b.x,z=a.z-b.z
 if(x*x+z*z>49)return
 let depth=Infinity,nx,nz
 for(const [i,j] of [[a.c,a.s],[a.s,-a.c],[b.c,b.s],[b.s,-b.c]]){
 const d=x*i+z*j,h=span(a,i,j)+span(b,i,j)-Math.abs(d)
 if(h<=0)return
 if(h<depth){depth=h;nx=d<0?-i:i;nz=d<0?-j:j}
 }
 return {depth,nx,nz}
}
export function cutsPier(b,boat){
 return !boat.atSea&&boat.type!==4&&!!overlap(hull(boat),deck(b))
}
export function deckHeight(x,z,crews,ground){
 for(const crew of crews)for(const b of crew.built){
 if(b.k!==2)continue
 const dx=x-b.x,dz=z-b.z,c=Math.cos(b.r),s=Math.sin(b.r)
 if(Math.abs(dx*c+dz*s)<=1.25&&Math.abs(dx*s-dz*c-3.5)<=4)ground=Math.max(ground,b.y+.66)
 }
 return ground
}
export function landing(p,crews,ground){
 // Prefer the deck on either side over jumping into water. Also check bow and stern.
 const c=Math.cos(p.bearing),s=Math.sin(p.bearing)
 let best
 for(const [side,along] of [[-2.35,0],[2.35,0],[0,-3],[0,3.1]]){
 const x=p.x+c*side+s*along,z=p.z+s*side-c*along
 if(Math.abs(x)>810||Math.abs(z)>810)continue
 const y=ground(x,z),floor=deckHeight(x,z,crews,y)
 if(floor>p.y+2.15)continue
 if(crews.some(w=>w.hulls.some(b=>!b.atSea&&b!==p.hull&&b.type!==4&&overlap(footprint(x,z,0,.24,.24),hull(b)))))continue
 const score=floor>y?100:Math.min(.5,y)
 if(!best||score>best.score)best={x,y:Math.max(0,floor),z,score}
 }
 return best
}

// Cargo and a lashed-down rover displace water even under automatic control.
export function payloadKg(b){
 return (b?.load||0)*24+(b?.ferry?.aboard?b.ferry.mass||0:0)
}
export function sinkage(b,ballast=false){
 return Math.min(.26,((ballast?180:0)+payloadKg(b))*.14/180)
}
function shoreline(a,island,height,extraDraft){
 if((a.x-island.x)**2+(a.z-island.z)**2>(island.radius+6)**2)return
 const limit=.04-extraDraft
 let high=limit,x,z
 for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
 const px=a.x+i*a.width*a.c+j*a.length*a.s,pz=a.z+i*a.width*a.s-j*a.length*a.c
 const h=height(island,px,pz)
 if(h>high){high=h;x=px;z=pz}
 }
 if(x===undefined)return
 let nx=height(island,x-.4,z)-height(island,x+.4,z),nz=height(island,x,z-.4)-height(island,x,z+.4)
 let slope=Math.hypot(nx,nz)
 if(slope<.025){nx=a.x-island.x;nz=a.z-island.z;slope=Math.hypot(nx,nz)||1}
 return {nx:nx/slope,nz:nz/slope,depth:Math.min(.75,(high-limit)*.8/Math.max(.15,slope))}
}
function mass(p){return (p.mode===1?260:760)+(p.kit.ballast?180:0)+payloadKg(p.hull)}
function resolve(a,b,{nx,nz,depth},bounce){
 const ia=1/mass(a),ib=b?1/mass(b):0,f=ia/(ia+ib)
 const closing=(a.vx-(b?.vx||0))*nx+(a.vz-(b?.vz||0))*nz
 const impulse=closing<0?-closing*(closing< -2?1+bounce:1):0
 a.x+=nx*depth*f;a.z+=nz*depth*f
 a.vx+=nx*impulse*f;a.vz+=nz*impulse*f
 if(b){
 b.x-=nx*depth*(1-f);b.z-=nz*depth*(1-f)
 b.vx-=nx*impulse*(1-f);b.vz-=nz*impulse*(1-f)}
}
export function harborContacts(crews,players,nearby,height){
 const moving=[],fixed=[]
 for(const crew of crews)for(const b of [...crew.hulls,...(crew.routes||[])]){
 if(b.type>=4)continue
 const p=players.get(b.driver)
 if(p&&p.hull===b&&!p.kit.anchor)moving.push(p)
 else if(!p&&b.id<0&&!b.off)moving.push({x:b.x,z:b.z,vx:b.vx||0,vz:b.vz||0,mode:1,bearing:b.r,hull:b,kit:{}})
 else fixed.push(hull(b))
 }
 if(!moving.length)return
 for(const crew of crews)for(const b of crew.built)if(b.k===2)fixed.push(deck(b))
 // Re-evaluate after each correction so a boat alongside a pier can transmit a push.
 for(let pass=0;pass<4;pass++){
 let changed=false
 for(let i=0;i<moving.length;i++){
 const p=moving[i]
 const shape=()=>hull({type:p.mode,r:p.bearing,x:p.x,z:p.z})
 let a=shape()
 for(let j=i+1;j<moving.length;j++){
 const q=moving[j]
 if(Math.abs(p.x-q.x)>6||Math.abs(p.z-q.z)>6)continue
 const hit=overlap(a,hull({type:q.mode,r:q.bearing,x:q.x,z:q.z}))
 if(hit){resolve(p,q,hit,.22);a=shape();changed=true}
 }
 for(const b of fixed){
 const hit=overlap(a,b)
 if(hit){resolve(p,null,hit,.12);a=shape();changed=true}
 }
 const beach=shoreline(a,nearby(p),height,sinkage(p.hull,p.kit.ballast))
 if(beach){resolve(p,null,beach,0);changed=true}
 }
 if(!changed)break
 }
 for(const p of moving){p.hull.x=p.x;p.hull.z=p.z;if(p.hull.id<0){p.hull.vx=p.vx;p.hull.vz=p.vz}}
}
