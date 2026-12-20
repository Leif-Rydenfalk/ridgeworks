import {evaluateGate} from './rover.mjs'
import {fabricate,stages,chipPlan} from './chips.mjs'
import {carried} from './harbor.mjs'
import {order,output} from './maritime.mjs'
export const outpostParts=[['windmill',13],['tower',20],['quarry',17],['charger',22],['current',23],['wave',24]]
export function outpostPlan(a,mask,turn,actions){
 const sites=[],cost=[0,0,0]
 let generation=0,demand=0
 outpostParts.forEach(([key,k],i)=>{
 if(!(mask&(1<<i)))return
 const r=turn*Math.PI/6+(i<4?i*Math.PI/2:(i-4)*Math.PI)
 const d=i<4?5:a.radius+9
 const paid=actions.find(v=>v.id===key).cost
 const b={x:a.x+d*Math.sin(r),z:a.z-d*Math.cos(r),r,k,source:a.id,charge:0,paid,outpost:true}
 sites.push(b)
 generation+=output(b)
 demand+=k===20?1:k===17||k===22?2:0
 paid.forEach((v,j)=>cost[j]+=v)
 })
 return {sites,cost,generation,demand}
}
export function dispatchOutpost(c,p,a,m,actions,crews,height){
 if(c.leader!==p.id&&c.gov.deputy!==p.id)return 'Ask your leader or deputy'
 if(!a?.tier||a.owner!==c.id)return 'Claim an ore island first'
 if(m.revision!==(c.outpostRevision||0))return 'Orders changed · review the plan'
 const pending=c.sites.filter(b=>b.outpost&&b.source===a.id)
 if(m.cancel===true){
 if(!pending.length)return 'No remaining work'
 for(const b of pending)b.paid.forEach((v,j)=>c.stock[j]+=v)
 c.sites=c.sites.filter(b=>!pending.includes(b))
 }else{
 if(pending.length)return 'Finish or cancel construction here first'
 if(!c.known.includes(1))return 'Research sailing first'
 if(!Number.isInteger(m.mask)||m.mask<1||m.mask>=64||!Number.isInteger(m.turn)||m.turn<0||m.turn>=12)return 'Invalid layout'
 const {sites,cost}=outpostPlan(a,m.mask,m.turn,actions)
 if(cost.some((v,j)=>v>c.stock[j]))return 'Insufficient materials'
 const staged={...c,sites:c.sites.slice()}
 for(const b of sites){
 const y=height(a,b.x,b.z),sea=b.k>=23
 if(sea?y>-.15:y<.35)return 'Rotate to suitable terrain'
 b.y=sea?0:y
 if(crews.some(o=>[...o.sites,...o.built,...o.hulls].some(q=>Math.hypot(b.x-q.x,b.z-q.z)<(sea?3:2.1))))return 'Site occupied · rotate the plan'
 const error=order(staged,b,true)
 if(error)return error
 }
 cost.forEach((v,j)=>c.stock[j]-=v)
 c.sites=staged.sites
 }
 c.outpostRevision=m.revision+1
}
// One controller per machine type across a crew's islands. Read the same
// inventory that the next batch can spend, after any earlier station ran.
export const machineNames={9:'Orchard',11:'Charcoal kiln',12:'Blast furnace',15:'Irrigation pump',16:'Electronics bench',17:'Power drill',18:'Sawmill',19:'Clinic',20:'Defense tower',21:'Reclaimer',22:'Charging dock',...Object.fromEntries(stages.map(([name],i)=>[27+i,name]))}
const raw=['wood','iron','copper','titanium','crystal']
export const readings=[...raw,'coal','fuel','steel','boards','planks','scrap','power','food','robots','quartz',...stages.map(row=>row[3]),'ashore','aboard','on hook','mine alarms']
export function readMeter(c,key){
 const i=raw.indexOf(key)
 if(i>=0)return c.stock[i]
 if(key==='food'||key==='robots')return c[key]
 if(key==='ashore')return Object.values(c.wharves||{}).reduce((n,q)=>n+q,0)
 if(key==='aboard'||key==='on hook')return (c.routes||[]).reduce((n,w)=>n+(key==='aboard'?w.load:w.crane?.hook||0),key==='aboard'?(c.manualOre??c.hulls?.reduce((s,b)=>s+carried(b),0)??0):0)
 return c.mill[key]??c.parts[key]??0
}
export function sampleRule(c,rule){
 const vals=rule.inputs.map(([key,op,n])=>{
 const value=readMeter(c,key)
 return op==='<'?value<n:value>=n})
 return {vals,out:evaluateGate({k:rule.gate,out:rule.out},vals)}
}
export function programLine(c,p,k,rule,revision){
 if(p.id!==c.leader)return 'Only the elected leader can change factory rules'
 if(!c.known.includes(3))return 'Research Workshop first'
 if(!Number.isInteger(k)||!Object.hasOwn(machineNames,k))return 'Choose a production line'
 if(revision!==(c.lineRevision?.[k]||0))return 'Rule changed · reload the line'
 if(rule!==null){
 if(![18,19,21,22].includes(rule?.gate)||!Array.isArray(rule.inputs)||rule.inputs.length!==2||
 !rule.inputs.every(a=>Array.isArray(a)&&a.length===3&&readings.includes(a[0])&&['<','>='].includes(a[1])&&Number.isInteger(a[2])&&a[2]>=0&&a[2]<=9999))return 'Check both sensor settings'
 }
 c.lines??={};c.lineRevision??={}
 if(rule===null)delete c.lines[k]
 else c.lines[k]={gate:rule.gate,inputs:rule.inputs.map(a=>a.slice()),out:false}
 c.lineRevision[k]=revision+1
 return ''
}
// Production, farming and settlement. Local units exchange with the tribe on each six-second turn.
export function production(add){
 const station=(id,title,tip,cost,k)=>add(id,'Structures',title,tip,cost,({p,c,a,height,dist,delegate})=>{
 if(a.owner!==c.id||height<.35||p.mode)return 'Stand on claimed land'
 if(c.built.length>=100||c.built.some(b=>dist(p,b)<2.1))return 'Choose clear ground'
 return order(c,{x:p.x,z:p.z,y:height,r:p.face,k,source:a.id,charge:0,paid:delegate?cost:undefined},delegate)})
 station('well','Well','Refill nearby flasks automatically.',[5,1],8)
 station('orchard','Orchard','Grow fruit every four production turns.',[4,0,0,0,0,2],9)
 station('granary','Granary','Increase settlement food storage by 200.',[6,1],10)
 station('kiln','Charcoal kiln','Turn wood into furnace fuel.',[5,2],11)
 station('furnace','Blast furnace','Smelt iron with coal or charcoal. At low reserves a rocket crew can burn three spare wood per steel.',[4,5],12)
 station('windmill','Wind generator','Generate more power inside a trade wind corridor.',[5,2,2],13)
 station('bank','Battery bank','Store up to 40 excess grid units.',[1,2,4],14)
 station('pump','Irrigation pump','Spend one power to water all gardens on this island.',[2,2,3],15)
 station('lab','Electronics bench','Turn copper and steel into boards. Keeps four steel available for construction.',[4,2,4],16)
 station('quarry','Power drill','Use two power per turn. On ore islands, send crates to the wharf for collection. Keep monsters 14 m away.',[4,4,2],17)
 station('sawmill','Sawmill','Mill three timber into six planks for construction.',[6,2],18)
 station('medic','Clinic','Spend a meal to heal a nearby injured resident.',[6,2,2,0,0,2],19)
 station('tower','Defense tower','Protect a 30 m perimeter with powered shots.',[4,4,3],20)
 station('recycler','Reclaimer','Process recovered wreckage into iron and copper.',[3,3,2],21)
 station('charger','Charging dock','Use two power for one extra crate per robot. Ore islands supply the wharf.',[2,2,3],22)
 for(let [id,title,tip,k] of [['current','Tidal rotor','Generate power from the current beneath your boat.',23],['wave','Wave buoy','Harvest the rise and fall of waves off the coast.',24]]){
 add(id,'Marine power',title,tip,[3,3,2],({p,c,a,height,dist,delegate})=>{
 if(a.owner!==c.id||height>-.15||dist(a,p)>a.radius+24)return 'Move into open water near a claimed coast'
 if(c.built.some(b=>dist(p,b)<3))return 'Move away from nearby structures'
 return order(c,{x:p.x,z:p.z,y:0,r:p.face,k,source:a.id,paid:delegate?[3,3,2]:undefined},delegate)})}
 add('pause','Production','Pause nearest machine','Toggle operation within five metres. Idle machines use no power.',[],({p,c,dist})=>{
 let b=c.built.filter(b=>b.k>=8&&!b.lifted&&dist(b,p)<5).sort((a,b)=>dist(a,p)-dist(b,p))[0]
 if(!b)return 'Move closer to a machine';b.off=!b.off})
 add('salvage','Production','Dismantle structure','Recover two timber and scrap from a nearby structure.',[],({p,c,dist})=>{
 let i=c.built.findIndex(b=>b.k>=8&&!b.lifted&&dist(p,b)<3)
 if(i<0||c.leader!==p.id)return 'Leader must stand by a machine'
 c.built.splice(i,1);c.stock[0]+=2;c.mill.scrap++})
 add('priority','Production','Change grid priority','Rotate priority between food, defense, and industry.',[],({p,c})=>{
 if(p.id!==c.leader)return 'Leader only';c.mill.priority=(c.mill.priority+1)%3})
 add('surge','Production','Emergency generator','Burn two charcoal to store 12 units in a battery.',[],({c})=>{
 if(c.mill.fuel<2||c.mill.power+12>c.mill.capacity)return 'Need two fuel and battery space';c.mill.power+=12;c.mill.fuel-=2})
 add('fertilize','Production','Compost','Spend two meals to produce three fertilizer.',[0,0,0,0,0,2],({c})=>{c.mill.compost+=3})
 add('irrigate','Production','Hand water','Use flask water at a garden to add two meals.',[],({p,c,close})=>{
 if(!close(3)||!p.water)return 'Need garden and water';p.water--;c.food+=2})
 add('seed','Production','Replant grove','Restore eight local wood nodes from planks and compost.',[],({a,c})=>{
 if(a.tier||!c.mill.compost||!c.mill.planks)return 'Needs home grove, compost and planks'
 c.mill.compost--;c.mill.planks--;a.ore=Math.min(40,a.ore+8);a.empty={}})
 add('reinforce','Production','Reinforce armor','Spend two steel for a personal 30-point damage shield.',[],({p,c})=>{
 if(c.mill.steel<2||p.shielding>0)return 'Needs steel and no active shield';c.mill.steel-=2;p.shielding=30})
 add('automaton','Production','Assemble labor robot','Use two circuit boards and two steel to build a robot.',[],({c})=>{
 let m=c.mill;if(m.boards<2||m.steel<2)return 'Need two boards and two steel';m.boards-=2;m.steel-=2;c.robots++})
 add('scrap','Production','Scavenge battlefield','Collect scrap near defeated monsters.',[],({p,c,dist,monsters})=>{
 let m=monsters.find(m=>m.hp<=0&&dist(p,m)<10&&!m.looted);if(!m)return 'No nearby wreck';m.looted=true;c.mill.scrap+=3})
}
// Timber and ore use the same economy turn. Only the home beach
// has direct access to the camp store. Returning cranes can set down a
// sling even when automatic extraction has stopped at the storage limit.
export const mineLimit=32
export function mineReports(c,islands){
 const ports=new Map()
 for(const b of c.built){
 const a=islands[b.source]
 if(!a?.tier||b.lifted||![17,22].includes(b.k))continue
 let port=ports.get(a.id)
 if(!port){
 const total=c.wharves?.[a.id]||0,route=c.routes?.find(w=>w.target===a.id)
 port={id:a.id,tier:a.tier,total,available:Math.max(0,total-(route?.reserve||0)),mined:0,
 route:!!route,waiting:[],machines:0,owned:c.owned?c.owned.includes(a.id):a.owner===c.id}
 ports.set(a.id,port)
 }
 port.machines++
 port.mined+=b.off?0:b.mined||0
 const reason=b.off?'paused':b.wait||(!b.busy?'starting':'')
 if(reason&&!port.waiting.includes(reason))port.waiting.push(reason)
 }
 return [...ports.values()]
}
function extractBatch(c,b,a,world,energy){
 const remote=a?.tier>0
 b.mined=0
 if(!a||remote&&a.owner!==c.id)b.wait='claim lost'
 else if(b.k===22&&!c.robots)b.wait='needs robot'
 else if(remote&&(c.wharves?.[a.id]||0)>=mineLimit)b.wait='wharf full'
 else if(!a.ore)b.wait='deposit empty'
 else if(remote&&!(c.gov?.peace>world.t)&&world.monsters?.some(m=>m.hp>0&&world.dist(m,b)<14))b.wait='monster nearby'
 else if(energy<2)b.wait='needs 2 power'
 else{
 const room=remote?mineLimit-(c.wharves?.[a.id]||0):Infinity
 const n=Math.min(b.k===17?1:c.robots,a.ore,room)
 if(remote){
 c.wharves??={}
 c.wharves[a.id]=(c.wharves[a.id]||0)+n
 }else c.stock[a.tier]+=n
 a.ore-=n;b.busy=true;b.mined=n
 return 2
 }
 return 0
}
export function runPlant(c,world){
 const {t,islands,monsters,dist,group}=world
 for(const b of c.built)if(b.k===17||b.k===22){b.mined=0;delete b.wait}
 for(const b of c.built)if(b.off){b.busy=false;delete b.wait}
 const m=c.mill,active=c.built.filter(b=>!b.off),count=k=>active.filter(b=>b.k===k).length
 // Snapshot alarms before any tower fires, so multiple lines see the
 // same sensor value even when an earlier machine clears the danger.
 const alarms=new Set()
 if(!(c.gov?.peace>t))for(const b of active){
 if((b.k===17||b.k===22)&&islands[b.source]?.tier&&islands[b.source].owner===c.id&&
 monsters?.some(e=>e.hp>0&&dist(e,b)<14))alarms.add(b.source)
 }
 m['mine alarms']=alarms.size
 m.capacity=40*count(14);m.foodCap=500+200*count(10)
 m.generation=active.reduce((n,b)=>n+output(b),0)
 let energy=m.power+m.generation
 const bill=c.autoBuild?null:world.bill
 const target=Math.max(c.chips?.target||0,world.bill?.cpu||0)
 const plan=target?chipPlan(c,target):null
 // Machines may be built in any order. Only completed batches use quota.
 const reserve=plan&&!c.autoBuild?plan.immediate:null
 const priority=k=>[[15,19,20,16,17],[20,17,19,16],[16,17,22]][m.priority].indexOf(k)
 for(let b of active.sort((x,y)=>(priority(x.k)<0?9:priority(x.k))-(priority(y.k)<0?9:priority(y.k)))){
 let a=islands[b.source]
 b.busy=false
 const rule=c.lines?.[b.k]
 if(b.wait==='controller')delete b.wait
 if(rule){
 const {out}=sampleRule(c,rule)
 rule.out=out
 if(!out){b.wait='controller';continue}
 }
 if(stages[b.k-27]){
 const i=b.k-27
 if(plan&&c.autoBuild){b.wait='tribe project';continue}
 if(plan&&!plan.batches[i]){b.wait='stock target';continue}
 const used=fabricate(c,b,energy)
 if(used&&plan){
 plan.batches[i]--
 if(i===0)plan.immediate[5]--
 if(i===4)plan.immediate[2]--
 }
 energy-=used;continue
 }
 switch(b.k){
 case 8:for(let p of group)if(dist(b,p)<5)p.water=p.kit.flask?8:2;break
 case 9:if(++b.charge>=4){b.busy=true;c.food+=m.compost?7:3;if(m.compost)m.compost--;b.charge=0};break
 case 11:if(c.stock[0]>=2){c.stock[0]-=2;m.fuel+=3;b.busy=true}break
 case 12:{
 // A small batch of pit charcoal is less efficient than a dedicated kiln.
 const timber=c.known.includes(5)&&m.steel<4&&c.stock[0]>=23&&!count(11)
 const coal=m.coal>(reserve?.[5]||0)
 if(bill&&m.steel>=bill.steel&&c.stock[1]<=bill.iron)break
 if((coal||m.fuel||timber)&&c.stock[1]){
 c.stock[1]--
 if(coal)m.coal--
 else if(m.fuel)m.fuel--
 else c.stock[0]-=3
 m.steel++;b.busy=true}
 break}
 case 15:if(energy>=1&&active.some(x=>x.k===3&&dist(a,x)<a.radius)){c.food+=3;energy--;b.busy=true}break
 case 16:if(energy>=2&&c.stock[2]>(reserve?.[2]||0)&&m.steel>Math.max(4,bill?.steel||0)){m.steel--;c.stock[2]--;m.boards++;energy-=2;b.busy=true}break
 case 17:case 22:energy-=extractBatch(c,b,a,world,energy);break
 case 18:if(c.stock[0]>=3){c.stock[0]-=3;m.planks+=6;b.busy=true}break
 case 19:{let p=group.find(p=>p.hp<100&&dist(p,b)<14);if(p&&c.food){c.food--;p.hp=Math.min(100,p.hp+20);b.busy=true}}break
 case 20:{if(c.gov?.peace>t)break;let m=monsters.find(e=>e.hp>0&&dist(e,b)<30);if(m&&energy>0){m.hp-=22;energy--;m.at=t+(m.hp<=0?95:2);b.busy=true}}break
 case 21:if(m.scrap&&energy>0){m.scrap--;energy--;c.stock[1]++;c.stock[2]++;b.busy=true}break
 }}
 m.used=m.power+m.generation-energy;m.power=Math.min(m.capacity,energy)
}

