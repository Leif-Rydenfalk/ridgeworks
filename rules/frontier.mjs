export function frontier(add){
 function setting(id,title,tip){add(id,'Navigation',title,tip,[],({p})=>{p.kit[id]=!p.kit[id]})}
 setting('compass','Compass','Show heading in degrees.')
 setting('meter','Ship instruments','Display speed, altitude and coordinates.')
 setting('weather','Wind vane','Read local wind, current and wave power.')
 setting('sonar','Depth sounder','Measure depth below the hull.')
 setting('scope','Spyglass','Zoom into distant islands.')
 setting('chart','Island chart','Plot known islands, yourself, and the selected waypoint.')
 setting('threats','Threat alerts','Show range and bearing of the closest monster.')
 add('waypoint','Navigation','Mark location','Remember this location as a personal waypoint.',[],({p})=>{p.pin={x:p.x,z:p.z}})
 add('find','Navigation','Ore locator','Cycle through timber, iron, copper, titanium and crystal sources.',[],({p,islands,dist})=>{
 p.goal=((p.goal??-1)+1)%5
 let a=islands.filter(i=>i.tier===p.goal&&i.ore>0).sort((a,b)=>dist(p,a)-dist(p,b))[0]
 if(!a)return 'No stocked islands';p.pin={x:a.x,z:a.z,tier:p.goal}})
 add('autopilot','Navigation','Follow waypoint','Steer a vessel to your pin and brake on arrival.',[],({p})=>{
 if(!p.pin||!p.mode)return 'Mark a destination and board first'
 p.course=null;p.kit.autopilot=!p.kit.autopilot;p.kit.anchor=false;p.kit.drift=false;p.kit.rudder=false})
 add('salvager','Navigation','Recover drift cargo','Scavenge timber and iron offshore once per minute.',[],({p,t,height,c})=>{
 if(!p.mode||height> -3||p.salvage>t)return 'Sail into deep water and wait for drift cargo'
 c.stock[0]+=3;c.stock[1]++;p.salvage=t+60})
 add('turbo','Navigation','Overdrive','Spend charcoal for 20 seconds of boosted motor thrust.',[],({p,c,t})=>{
 if(p.mode!==2||!c.mill.fuel)return 'Needs a motorboat and charcoal';c.mill.fuel--;p.turbo=t+20})
 add('ballast','Navigation','Flood ballast','Toggle ballast to reduce wave motion and top speed.',[],({p})=>{
 if(![1,2].includes(p.mode))return 'Board a watercraft';p.kit.ballast=!p.kit.ballast})
 add('glide','Navigation','Flight trim','Level a plane at cruising altitude without holding climb.',[],({p})=>{
 if(p.mode!==3)return 'Board an aircraft';p.kit.glide=!p.kit.glide})
 add('parachute','Navigation','Bail out','Leave an airborne plane with a slow descent.',[],({p,releaseHull})=>{
 if(p.mode!==3||p.y<7)return 'Climb above seven metres'
 // Transfer the flying hull before slowing the departing pilot.
 if(p.hull)releaseHull(p)
 p.mode=0;p.chute=true;p.vy=0})
 function special(id,title,tip,cost,fn){add(id,'Defense',title,tip,cost,q=>{
 if(q.p.ability>q.t)return 'Ability cooling down'
 let result=fn(q);if(!result)q.p.ability=q.t+4;return result})}
 special('volley','Scattershot','Fire five stones over an arc.',[1],({p,shots})=>{
 for(let i=-2;i<=2;i++){let a=p.face+i*.12;shots.push({x:p.x,y:p.y+1,z:p.z,vx:58*Math.sin(a),vz:-58*Math.cos(a),life:1,power:10,id:p.id})}})
 special('lash','Sweeping strike','Damage all monsters within five metres.',[],({p,t,dist,monsters})=>{
 for(let m of monsters)if(m.hp>0&&dist(m,p)<5){m.hp-=25;m.at=t+(m.hp<=0?95:1)}})
 special('smoke','Smoke screen','Hide from hostile creatures for 12 seconds.',[2],({p,t})=>{p.hiddenUntil=t+12})
 special('lure','Throw bait','Draw nearby creatures to a decoy.',[0,0,0,0,0,1],({p,t,monsters,dist})=>{
 for(let m of monsters)if(m.hp>0&&dist(m,p)<65)m.bait={x:p.x+Math.sin(p.face)*9,z:p.z-Math.cos(p.face)*9,until:t+14}})
 special('wards','Slowing trap','Slow nearby monsters for ten seconds.',[1,1],({p,t,monsters,dist})=>{
 for(let m of monsters)if(m.hp>0&&dist(m,p)<28)m.slow=t+10})
 special('medkit','First aid','Heal injured teammates nearby.',[0,0,0,0,0,2],({locals})=>{
 for(let q of locals)q.hp=Math.min(100,q.hp+32)})
 special('dash','Dodge','Short forward burst on foot.',[],({p})=>{
 if(p.mode)return 'Disembark first';p.vx+=Math.sin(p.face)*46;p.vz-=Math.cos(p.face)*46})
 special('decimate','Piercing shot','Fire one fast high-impact shot at the cost of iron.',[0,1],({p,shots})=>{
 shots.push({x:p.x,y:p.y+1,z:p.z,vx:99*Math.sin(p.face),vz:-99*Math.cos(p.face),life:1.8,power:67,id:p.id})})
 special('reflect','Spiked guard','Reflect bite damage for 15 seconds.',[0,1],({p,t})=>{p.spikes=t+15})
 special('rally','Rally','Restore stamina and ready allies’ weapons.',[],({locals})=>{
 for(let q of locals){q.energy=100;q.next=0}})
}

