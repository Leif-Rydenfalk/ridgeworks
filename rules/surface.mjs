// One catalogue for the orbital renderer, fleet navigation and extraction checks.
// The generator is independent of mesh detail and graphics settings.
export const minerals=['','iron','copper','titanium','crystal']
export function systemLayout(seed=731){
 let state=seed
 const random=()=>((state=state*16807%2147483647)/2147483647)
 return ['Saffron','Lumen','Violet','Sorrel','Nimbus','Copper','Mirage','Lagoon','Flint','Dusk','Opal'].map((name,i)=>{
 const radius=1750+i*356+random()*25,angle=random()*Math.PI*2
 return {name,x:650+radius*Math.sin(angle),y:random()*340-260,z:radius*Math.cos(angle),
 r:i===0?188:85+random()*65,rate:.0016*((650/radius)**1.5-1),phase:random()*6.28}
 })
}
export function surfaceSites(worlds){
 return worlds.flatMap((world,i)=>[8,18,32].map((d,j)=>{
 const a=world.phase+j*2.4
 return {world:i,kind:1+(i+j)%4,dx:d*Math.sin(a),dz:d*Math.cos(a),dy:Math.sqrt(world.r**2-d*d),
 r:1,left:48,owner:-1,bin:0,ready:0,renew:0}
 }))
}
export function advanceSites(sites,worlds,t){
 for(const site of sites){
 const w=worlds[site.world],angle=w.rate*t,c=Math.cos(angle),s=Math.sin(angle)
 site.x=650+(w.x-650)*c+w.z*s+site.dx
 site.z=w.z*c-(w.x-650)*s+site.dz
 site.y=w.y+site.dy
 if(!site.left&&site.renew<=t)site.left=48
 if(site.owner>=0&&site.ready<=t&&site.left&&site.bin<16){
 site.left--;site.bin++;site.ready=t+5
 if(!site.left)site.renew=t+300
 }
 }
}
export function extract(p,c,site,t,drill){
 if(!site||!p.positioned||p.docked||p.piloting||t-p.last>1||Math.hypot(p.x-site.x,p.y-site.y,p.z-site.z)>7)
 return 'Leave your ship and approach within 7 m'
 if(site.owner>=0)return site.owner===c.id?'Drill active · send a hauler from K':'Another crew operates this drill'
 if(drill){
 if(c.mill.steel<2||c.parts.CPU<1)return 'Drill needs 2 steel and 1 CPU'
 c.mill.steel-=2;c.parts.CPU--;site.owner=c.id;site.ready=t+5
 return 'Drill installed · pilot your ship and open K for a hauler'
 }
 if(!site.left)return 'Vein depleted · wait for regrowth'
 const amount=Math.min(3,site.left)
 site.left-=amount
 if(!site.left)site.renew=t+300
 c.stock[site.kind]+=amount;p.work+=amount
 return 'Sent '+amount+' '+minerals[site.kind]+' to '+c.name
}
