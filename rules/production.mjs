import {evaluateGate} from './rover.mjs'
import {fabricate,stages,chipPlan} from './chips.mjs'
import {carried} from './harbor.mjs'
import {order,output} from './maritime.mjs'
// One controller per machine type across a crew's islands. Read the same
// inventory that the next batch can spend, after any earlier station ran.
export const machineNames={9:'Orchard',11:'Charcoal kiln',12:'Blast furnace',15:'Irrigation pump',16:'Electronics bench',17:'Power drill',18:'Sawmill',19:'Clinic',20:'Defense tower',21:'Reclaimer',22:'Charging dock',...Object.fromEntries(stages.map(([name],i)=>[27+i,name]))}
const raw=['wood','iron','copper','titanium','crystal']
export const readings=[...raw,'coal','fuel','steel','boards','planks','scrap','power','food','robots','quartz',...stages.map(row=>row[3]),'ashore','aboard','on hook']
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
 station('quarry','Power drill','Automatically mine the current island with two power.',[4,4,2],17)
 station('sawmill','Sawmill','Mill three timber into six planks for construction.',[6,2],18)
 station('medic','Clinic','Spend a meal to heal a nearby injured resident.',[6,2,2,0,0,2],19)
 station('tower','Defense tower','Protect a 30 m perimeter with powered shots.',[4,4,3],20)
 station('recycler','Reclaimer','Process recovered wreckage into iron and copper.',[3,3,2],21)
 station('charger','Charging dock','Trade power for a second robotic mining cycle.',[2,2,3],22)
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
export function runPlant(c,world){
 const {t,islands,monsters,dist,group}=world
 for(const b of c.built)if(b.off){b.busy=false;delete b.wait}
 const m=c.mill,active=c.built.filter(b=>!b.off),count=k=>active.filter(b=>b.k===k).length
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
 case 17:if(energy>=2&&a?.ore>0){a.ore--;c.stock[a.tier]++;energy-=2;b.busy=true}break
 case 18:if(c.stock[0]>=3){c.stock[0]-=3;m.planks+=6;b.busy=true}break
 case 19:{let p=group.find(p=>p.hp<100&&dist(p,b)<14);if(p&&c.food){c.food--;p.hp=Math.min(100,p.hp+20);b.busy=true}}break
 case 20:{let m=monsters.find(e=>e.hp>0&&dist(e,b)<30);if(m&&energy>0){m.hp-=22;energy--;m.at=t+(m.hp<=0?95:2);b.busy=true}}break
 case 21:if(m.scrap&&energy>0){m.scrap--;energy--;c.stock[1]++;c.stock[2]++;b.busy=true}break
 case 22:if(c.robots&&energy>=2&&a.ore){let n=Math.min(c.robots,a.ore);c.stock[a.tier]+=n;a.ore-=n;energy-=2;b.busy=true}break
 }}
 m.used=m.power+m.generation-energy;m.power=Math.min(m.capacity,energy)
}

