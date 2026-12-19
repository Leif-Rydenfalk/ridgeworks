// Fieldcraft and seamanship. Values are in simulation seconds and metres.
export function fieldcraft(add){
 const know=(id,title,tip,cost)=>add(id,'Fieldcraft',title,tip,cost,({p})=>{if(p.kit[id])return 'Already equipped';p.kit[id]=true})
 know('sandals','Trail sandals','Move 35% faster on land.',[2])
 know('fins','Swim fins','Double your surface swimming speed.',[2,1])
 know('basket','Harvest basket','Carry two additional pieces from each gather.',[3])
 know('pick','Rock pick','Recover double ore from mineral deposits.',[2,3])
 know('hook','Barbed hook','Halve the wait between fishing casts.',[1,2])
 know('coat','Hide coat','Halve hunger gain when walking on land.',[1,0,0,0,0,3])
 know('flask','Water flask','Store eight water portions instead of two.',[1,1])
 know('armour','Lamellar armor','Reduce every monster bite by four.',[2,5])
 know('lens','Survey optics','Extend gathering reach to 20 metres.',[0,1,2])
 know('pouch','Medicine pouch','Restore 25 extra health when eating.',[1,0,0,0,0,2])
 add('water','Provisioning','Gather fresh water','Collect at inland springs on high ground.',[],({p,height})=>{
 if(height<1.6)return 'Climb inland'
 if(p.water>=(p.kit.flask?8:2))return 'Container full'
 p.water=Math.min(p.kit.flask?8:2,p.water+2)})
 add('drink','Provisioning','Drink','Spend water to recover all sprint energy.',[],({p})=>{
 if(!p.water)return 'No water';if(p.energy>=100)return 'Already rested';p.water--;p.energy=100})
 add('brew','Provisioning','Brew tonic','Water and a meal heal 45 health at a fire.',[0,0,0,0,0,1],({p,close})=>{
 if(!close(0)||!p.water||p.hp>=100)return 'Need a fire, water, and an injury';p.water--;p.hp=Math.min(100,p.hp+45)})
 add('jerky','Provisioning','Smoke rations','Preserve two meals as a personal travel ration at a fire.',[0,0,0,0,0,2],({p,close})=>{
 if(!close(0))return 'Find a fire';p.rations++})
 add('snack','Provisioning','Eat travel ration','Uses your own food instead of tribe stores.',[],({p})=>{
 if(p.rations<1||!p.hunger)return 'Need a ration and an appetite';p.rations--;p.hunger=Math.max(0,p.hunger-85)})
 add('rest','Provisioning','Rest at shelter','Recover health and energy after sitting out five seconds.',[],({p,close,t})=>{
 if(!close(1))return 'Find a shelter';p.rest=t+5})
 add('spawn','Provisioning','Bind shelter','Return here if rescued instead of the home beach.',[],({p,c,close})=>{
 let b=close(1);if(!b)return 'Find a shelter';p.bed={x:b.x+1.5,z:b.z,y:b.y+1,crew:c.id}})
 add('return','Provisioning','Pack bedding','Remove your shelter respawn point.',[],({p})=>{if(!p.bed)return 'No shelter bound';p.bed=null})
 add('feast','Provisioning','Share a feast','Feed everyone nearby and improve trust.',[0,0,0,0,0,5],({p,c,locals})=>{
 for(let q of locals)q.hunger=Math.max(0,q.hunger-50);c.trust=Math.min(100,c.trust+8)})
 add('beacon','Provisioning','Rescue flare','Mark your position for every member of your tribe for one minute.',[1],({p,c,t})=>{c.flare={x:p.x,z:p.z,until:t+60}})
 const toggle=(id,title,tip)=>add(id,'Seamanship',title,tip,[],({p})=>{if(!p.mode)return 'Board a vessel';p.kit[id]=!p.kit[id]})
 toggle('anchor','Drop or weigh anchor','Stop drifting and hold position on water.')
 toggle('cruise','Cruise control','Keep forward thrust on without holding W.')
 toggle('rudder','Heading lock','Hold the vessel course while you look around.')
 toggle('drift','Drift mode','Cut propulsion and coast on momentum and current.')
 toggle('sail','Raise or lower sail','Use the prevailing wind to push the raft or boat.')
}
export function moveKit(p,land,t,dt){
 let kit=p.kit,wet=!land&&!p.mode
 if(kit.rudder&&p.mode)p.heading??=p.face;else p.heading=null
 let speed=[land?7*(kit.sandals?1.35:1):4.5*(kit.fins?2:1),12,23,49][p.mode]
 if(p.keys.includes('u')&&!p.mode&&p.energy>1){speed*=1.65;p.energy=Math.max(0,p.energy-16*dt)}
 else p.energy=Math.min(100,p.energy+5*dt)
 if(p.rest){if(t<p.rest)speed=0;else{p.rest=0;p.hp=Math.min(100,p.hp+35);p.energy=100}}
 if(wet&&kit.fins)speed*=1
 let floating=p.mode>0&&p.mode<3&&!land
 if(floating&&kit.anchor){p.vx=p.vz=0;return {speed:0,wind:0,heading:p.face}}
 let wind=floating?(kit.sail?5:1):0
 return {speed:floating&&kit.drift?0:speed,wind,heading:p.heading??p.face}
}
