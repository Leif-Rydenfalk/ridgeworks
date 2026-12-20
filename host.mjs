// Ridgeworks shared archipelago
import {dispatchOutpost} from './rules/production.mjs'
import {list,moveKit,runPlant,govern,equip,prepare,use,privateState} from './rules/index.mjs'
import {programLine} from './rules/production.mjs'
import {stages,fabricate,steelCost,projectPlan,chipPlan,yardSupply,setChipTarget} from './rules/chips.mjs'
import {fleetPatch,packFleet,packOrbit,flightBase,flightDelta,readPilotPose,readControls,cruiseLimit,packMotion,motionPatch,withDistant} from './rules/snapshot.mjs'
import {makePatrols,advancePatrols,patrolHit,reroute,contacts,freshYard,describe,commission,scheduleShips,startQueued,yardNeeds,advanceYards,aimTarget} from './rules/orbital.mjs'
import {tradeOrder,tradeView} from './rules/trade.mjs'
import {voyagePorts,deckStatus,handleDeck,flow,sailing,order,labor,installCrane,supplyProject,stopProject,charter,freight,helm,berth,shipment,restock} from './rules/maritime.mjs'
import {flightMass,carried,cutsPier,deckHeight,landing,harborContacts,payloadKg,sinkage,driftYaw,mass,refit,raftWood,rudderGain} from './rules/harbor.mjs'
import {parking,bookFerry,recall} from './rules/ferry.mjs'
import {reaperPlan,cutDeposit,haul,setHauling,loadRover,unloadRover,trailPlan,roverSpec,roverObstacles,driveRover,depot,loadSize} from './rules/rover.mjs'
import {recoveryPower,requestLift,advanceLift,hullTypes,reach,launchHull,clearStarterLane,board,trackHull,park,embark,detach,followPilot,passHelm} from './rules/vehicles.mjs'
import {beltRock,placeRock,systemLayout,surfaceSites,advanceSites,extract} from './rules/surface.mjs'
import {integrate,fly,aircraftContacts} from './rules/motion.mjs'
import {checkpointSource,manifest,stow,settleCargo,minerals} from './rules/surface.mjs'
import {randomBytes} from 'node:crypto'
import {readFileSync,writeFileSync,renameSync,existsSync} from 'node:fs'
import {listenWorld,binaryFrame,textFrame} from './ws.mjs'
import {deflateRawSync} from 'node:zlib'
import {networkInterfaces} from 'node:os'
function beachHeight(a,x,z){
 let dx=x-a.x,dz=z-a.z,r=Math.sqrt(dx*dx+dz*dz),q=Math.atan2(dz,dx),u=r/a.radius
 let b=a.radius-r+Math.sin(q*3+a.id)*1.45+Math.cos(q*7)*.74+Math.sin(x*.87+z*.24)*.25
 const coast=Math.min(1.7,b*.19)
 if(u*1.52>=1)return coast
 return coast+(1-u*1.52)**1.6*(4.2+2*Math.sin(dx*.3)+2*Math.cos(dz*.35))
}
// Physics samples the end of one step and starts the next at that same
// point. Store the terrain alone, never the changing deck or water level.
function groundAt(p,a){
 if(p.soilIsland!==a.id||p.soilX!==p.x||p.soilZ!==p.z){
 p.soilX=p.x;p.soilZ=p.z;p.soilIsland=a.id
 p.soilHeight=beachHeight(a,p.x,p.z)
 }
 return p.soilHeight
}
function gatherAt(a,i){
 if(i>=18){
 let n=i-18,q=n*2.4,r=a.radius*(.21+.48*(.5+.5*Math.sin(n*53+a.id*7)))
 return {x:a.x+Math.sin(q)*r,z:a.z+Math.cos(q)*r}}
 let q=i*2.39996,r=a.radius*(.7+.15*Math.sin(i*2))
 if(i===0)return {x:a.x+1.6,z:a.z-a.radius+4}
 if(i===1)return {x:a.x+4.9,z:a.z-a.radius+4.3}
 return {x:a.x+Math.sin(q)*r,z:a.z+Math.cos(q)*r}
}
const islands=[],crews=[],monsters=[],claims=[],players=new Map(),shots=[],peers=new Map()
const tags=['Kestrel','Tide','Ember','Grove','Pearl','Reef','Sail','Dawn']
const resources=['wood','iron','copper','titanium','crystal']
const tech=['Camp','Sailing raft','Motorboat','Workshop','Plane','Rocket']
const prereq=[[],[1],[1],[3],[3,4]]
const recipes=[[8],[4,6],[6,4,6],[4,6,4,5],[4,10,6,6,5]]
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z),clamp=(x,l,h)=>Math.min(h,Math.max(l,x))
const worlds=systemLayout(),sitesOnPlanets=surfaceSites(worlds)
let t=0,serial=0,personalKit=null,priorRocks=[]
const pos=(x,z)=>({x,z})
for(let ring=0;ring<5;ring++)for(let i=0;i<8*(1+ring);i++){
 let a=2*Math.PI*i/(8*(1+ring)),r=130+ring*142
 let island={id:islands.length,...pos(Math.sin(a)*r,-Math.cos(a)*r),radius:ring?19+6*Math.cos(i*7):27,tier:ring,ore:38,empty:{},owner:ring?-1:i}
 islands.push(island)
 if(ring>=2)monsters.push({...pos(island.x,island.z+8),island:island.id,hp:ring*15,at:0})
}
for(let i=0;i<8;i++)crews.push({id:i,name:tags[i],leader:0,stock:[0,0,0,0,0],tech:0,known:[],tools:[],food:0,jobs:[0,0,0,0],built:[],robots:0,policy:0,trust:70,treaties:[],offers:[],votes:{},score:0})
let yards=crews.map(freshYard),patrols=makePatrols(worlds)
const personal=process.env.RIDGE_SCENARIO==='midgame'
let save=process.env.RIDGE_SAVE||(personal?'midgame-world.json':'shore-world.json')
// Browser saves are local to this campaign. Keep bearer values out of the save and network snapshots.
const profiles=new Map(),activeProfiles=new Map(),profileLimit=4096,days30=30*86400
const cookieName='ridgeIsland'+Number(process.env.RIDGE_PORT||8945)
function expireProfiles(){
 const cutoff=Date.now()-days30*1000
 for(const [key,record] of profiles)if(!activeProfiles.has(key)&&record.updated<cutoff)profiles.delete(key)
}
function midgame(){
 const c=crews[0],a=islands[0]
 Object.assign(c,{stock:[84,52,36,21,12],food:54,tech:5,known:[1,2,3,4,5],tools:[0,1,2],jobs:[3,3,2,2],robots:3,trust:88})
 for(let [k,x,z] of [[0,-4,-20],[1,6,-17],[2,0,-25],[3,-7,-16],[4,3,-19],[5,9,-19],[6,-8,-20]])c.built.push({x,y:beachHeight(a,x,a.z+z),z:a.z+z,r:0,k})
 for(let i of [8,24,48])islands[i].owner=c.id
}
if(personal&&(!existsSync(save)||process.argv.includes('--test')))midgame()
if(process.argv.includes('--test'))save=''
if(save&&existsSync(save)){
 let d=JSON.parse(readFileSync(save,'utf8'));t=d.t;personalKit=d.personalKit||null;priorRocks=d.rocks||[]
 if(!personal)for(const [key,value] of d.profiles||[])profiles.set(key,value)
 expireProfiles()
 for(const [i,r] of (d.surface||[]).entries())if(sitesOnPlanets[i])Object.assign(sitesOnPlanets[i],r)
 yards=d.yards??yards;patrols=makePatrols(worlds,d.patrols)
 for(let c of d.crews){
 for(let b of c.built)if(b.lifted){b.off=!!b.wasOff;delete b.lifted;delete b.wasOff}
 Object.assign(crews[c.id],c,{leader:0,votes:{}})}
 for(let c of crews){if(!c.known.length&&c.tech)c.known=Array.from({length:c.tech},(_,i)=>i+1)}
 for(let a of d.islands)Object.assign(islands[a.id],a)
 // Keep danger, bait and recovery clocks continuous across restarts.
 const wildlife=new Map((d.monsters||[]).map(m=>[m.island,m]))
 for(const m of monsters)if(wildlife.has(m.island))Object.assign(m,wildlife.get(m.island))
}
for(let c of crews)prepare(c)
// Only seed an untouched second beach in the private midgame. It produces
// timber with the same food, labor and resource rules as a student crew.
if(personal&&!crews[0].tradeIntroduced){
 crews[0].tradeIntroduced=true
 const o=crews[1]
 if(!o.stock.some(Boolean)&&!o.built.length&&!o.jobs.some(Boolean)&&!o.known.length&&!o.food&&!o.robots&&!o.treaties.length&&!o.sites.length&&!o.hulls?.length)
 Object.assign(o,{woodCamp:true,jobs:[2,1,0,0],food:8})
}
if(personal&&!crews[0].shipyard){
 let c=crews[0];c.shipyard=true;c.mill.coal+=16;c.mill.steel+=8
 for(let [k,x,z] of [[23,-7,-163],[24,6,-164],[14,12,-145],[12,-12,-144],[16,-11,-148],[17,11,-151]]){
 c.built.push({k,x,z,y:k>=23?0:beachHeight(islands[0],x,z),r:0,source:0,charge:0})}
 for(let i of [8,24,48])if(!charter(c,islands[i],islands))c.stock[0]+=6
}
if(personal&&!crews[0].chipLine){
 const c=crews[0];c.chipLine=true;c.parts.quartz+=12
 for(let [i] of stages.entries()){
 const x=-8+i*3,z=-138
 c.built.push({k:27+i,x,z,y:beachHeight(islands[0],x,z),source:0,r:0})}
 for(let x of [-12,-9,10,13])c.built.push({k:24,x,z:-168,y:0,r:0,source:0})
}
for(const c of crews){
 for(const [i,w] of c.routes.entries()){
 if(w.driver||!w.berth){delete w.out;delete w.back}
 if(w.sailingTime==null)w.partialRun=true
 if(!w.berth){w.start=berth(islands[c.id],islands[w.target],i);w.berth=true}
 Object.assign(w,{driver:0,id:-1-w.target,type:1,y:.34})}
 const pad=c.built.find(b=>b.k===5)
 c.built=c.built.filter(b=>b.k!==5)
 if(!c.hulls){
 c.hulls=[]
 for(const type of hullTypes)if(c.known.includes(type)&&type!==5)launchHull(c,type,islands[c.id],beachHeight)
 }
 if(c.known.includes(5)&&!c.hulls.some(b=>b.type===5)){
 if(pad)c.hulls.push({id:c.hulls.length+1,type:5,x:pad.x,z:pad.z,r:pad.r})
 else launchHull(c,5,islands[c.id],beachHeight)
 }
 for(const b of c.hulls){if(b.type===6)b.design=roverSpec(b.design.cells,{},true)??b.design
 delete b.passenger;b.driver=0
 if(b.type===4)b.pitch=b.roll=0
 if(!b.liftFlight){
 const ground=beachHeight(nearbyHull(b),b.x,b.z)
 b.y=Math.max(b.type>=4?0:.34,b.type===4?deckHeight(b.x,b.z,crews,ground):ground)
 }}
}
if(personal)clearStarterLane(crews,islands[0],beachHeight)
function nearbyHull(b){return islands.reduce((a,q)=>distance(q,b)-q.radius<distance(a,b)-a.radius?q:a)}
function releaseHull(p){
 if(p.pilotId){detach(p,players.get(p.pilotId));seatsChanged=true}
 if(!p.hull)return
 seatsChanged=true
 const mate=players.get(p.hull.passenger)
 if(passHelm(p,mate)){
 tell(mate,mate.mode===3?'You have flight controls · W/S power · A/D bank':'You have the helm · W throttle · A/D steer')
 return
 }
 park(p,p.mode===3?runwayHeight(p):beachHeight(nearby(p),p.x,p.z))
}
function remember(p){
 if(p?.profile&&activeProfiles.get(p.profile)===p){
 const {name,crew,awake,work,water,rations,bed,pin,shielding,goal,hp,hunger,energy}=p
 const kit={...p.kit}
 for(const control of ['anchor','autopilot','cruise','rudder','drift','sail','ballast'])delete kit[control]
 const a=!p.space&&!p.mode&&nearby(p)
 const ground=a&&beachHeight(a,p.x,p.z)
 const position=ground>.3&&Math.abs(p.y-ground)<1?{x:p.x,y:ground,z:p.z,face:p.face}:null
 profiles.set(p.profile,{updated:Date.now(),position,stats:{name,crew,awake,work,water,rations,bed,pin,shielding,goal,hp,hunger,energy,kit}})
 }
 if(personal&&p&&p.crew===0&&!p.space){
 const {name,work,water,rations,kit,bed,pin,shielding,goal}=p
 personalKit={name,work,water,rations,kit,bed,pin,shielding,goal}
 }
}
function checkpoint(){
 if(!save)return
 if(personal)remember([...players.values()].find(p=>!p.space))
 for(const p of activeProfiles.values())remember(p)
 expireProfiles()
 writeFileSync(save+'.new',JSON.stringify({profiles:[...profiles],t,crews,islands,monsters,personalKit,rocks:rocks.map(checkpointSource),yards,patrols:patrols.map(({id,hp,ready})=>({id,hp,ready})),surface:sitesOnPlanets.map(checkpointSource)}))
 renameSync(save+'.new',save)
}
function nearby(p){
 const cached=p.nearest
 if(cached&&(p.x-cached.x)**2+(p.z-cached.z)**2<cached.safe2)return cached.node
 let first=Infinity,next=Infinity,node
 for(let a of islands){
 let d=Math.sqrt((p.x-a.x)**2+(p.z-a.z)**2)-a.radius
 if(d<first){next=first;first=d;node=a}else if(d<next)next=d
 }
 p.nearest={node,x:p.x,z:p.z,safe2:(next-first)**2/4}
 return node
}
function tell(p,text,details){if(peers.get(p.id)?.open)peers.get(p.id).send(JSON.stringify({notice:text,...details}))}
function members(id){return [...players.values()].filter(x=>x.awake&&x.crew===id)}
function elect(c){
 let group=members(c.id),count=id=>Object.values(c.votes).filter(x=>x===id).length
 if(!group.length){c.leader=0;return}
 let win=group.sort((a,b)=>count(b.id)-count(a.id)||b.work-a.work||a.id-b.id)[0]
 if(!group.some(m=>m.id===c.leader)||count(win.id)>group.length/2)c.leader=win.id
}
function spawn(p){p.approach=null;releaseHull(p);lower(p);let a=islands[p.crew];Object.assign(p,{x:a.x,y:beachHeight(a,a.x,a.z-a.radius+5),z:a.z-a.radius+5,hp:100,vx:0,vz:0,vy:0,omega:0,spin:0,roll:0,pitch:0,mode:0,face:0,keys:'',next:t,hunger:0})}
function player(crew){
 // Allocate frequently accessed physics and replication fields together.
 let id=++serial,p={id,awake:false,crew,name:'Builder '+id,work:0,
 x:0,y:0,z:0,vx:0,vy:0,vz:0,face:0,bearing:null,omega:0,spin:0,pitch:0,roll:0,
 kit:null,mode:0,keys:'',last:-Infinity,next:0,hp:100,hunger:0,energy:100,
 water:0,rations:0,shielding:0,heading:null,chute:false,rest:0,pin:null,partner:-1,goal:-1,
 nearest:null,soilX:0,soilZ:0,soilIsland:-1,soilHeight:0,heel:0,hull:null,approach:null,space:false,hiddenUntil:0,patches:false,sent:null,previous:null,
 pilotId:null,sparse:false,roster:false,short:false,region:null,zone:null,farSent:null,farAt:undefined,privateAt:undefined}
 equip(p);players.set(id,p);spawn(p);if(personal&&crew===0){p.awake=true;p.x=-.45;p.z=islands[0].z-31.3;p.y=1.34;p.face=1.8;if(personalKit)Object.assign(p,personalKit)}elect(crews[crew]);return p
}
function lower(p){
 if(!p.carry)return
 p.carry.off=!!p.carry.wasOff;delete p.carry.wasOff;delete p.carry.lifted;delete p.carry
}
function restoreOre(p){
 // Return unbanked cargo on disconnect or rescue.
 settleCargo(p)
}
function resume(key){
 // Close synchronously before reading stats so two tabs cannot both spend the same supplies.
 const previous=activeProfiles.get(key)
 if(previous)peers.get(previous.id).close(4001,'Opened in another tab')
 const record=profiles.get(key)
 const p=player(record?.stats.crew??0)
 p.tradeIdentity=key||randomBytes(16).toString('hex')
 if(key&&(record||profiles.size<profileLimit)){
 p.profile=key
 activeProfiles.set(key,p)
 if(record){
 Object.assign(p,record.stats,record.position||{})
 p.resumed=true
 if(p.awake)elect(crews[p.crew])
 }else remember(p)
 }
 return p
}
function leave(p){
 restoreOre(p)
 releaseHull(p);lower(p);remember(p);if(p.profile)activeProfiles.delete(p.profile);players.delete(p.id);peers.delete(p.id);let c=crews[p.crew];delete c.votes[p.id];elect(c)}
function freightOrder(c,p,m){
 if(c.tech<5||c.leader!==p.id)return tell(p,'Only a crew leader with rockets can request ore')
 const prior=c.freight
 if(m.revision!==(prior?.revision??0))return tell(p,'Freight order changed · review the board')
 const revision=m.revision+1
 if(m.cancel===true&&prior?.kind){
 c.freight={revision}
 return tell(p,prior.done===prior.goal?'Delivery cleared':'Request closed · ships keep their routes')
 }
 if(prior?.kind&&prior.done<prior.goal)return tell(p,'Close the current request first')
 if(![1,2,3,4].includes(m.kind)||![3,6,12,24].includes(m.goal))return
 c.freight={revision,kind:m.kind,goal:m.goal,done:0}
 tell(p,'Requested '+m.goal+' '+minerals[m.kind]+' at Juniper')
}
function replaceShips(p,c,m){
 if(c.leader!==p.id||c.tech<5)return tell(p,'Only the crew leader can change fleet replacement')
 const y=yards[c.id]
 y.replace=typeof m.enabled==='boolean'?m.enabled:!y.replace
}
function batchCommand(p,c,m){
 const y=yards[c.id],error=scheduleShips(c,y,p,m,targetsForFleet)
 if(error)return tell(p,error)
 if(!c.autoBuild)for(const w of c.hands)delete w.supply
 delete y.dispatch
 tell(p,m.cancel?'Unstarted ships cancelled · paid hulls continue':'Ship order saved · crew gathering supplies')
}
function act(p,m){
 if(!m||typeof m!=='object')return
 if(m.op==='wake'){if(!p.awake){p.awake=true;elect(crews[p.crew])}return}
 if(!p.awake&&m.op!=='name'&&m.op!=='join')return
 if(m.op==='move'){
 if(Number.isFinite(m.yaw))p.face=m.yaw%(Math.PI*2)
 p.keys=typeof m.keys==='string'?m.keys.slice(0,14):'';p.last=t;return}
 let c=crews[p.crew],a=nearby(p),near=distance(a,p)<a.radius+4&&p.y<6,arg=Number.isInteger(m.n)?m.n:-1
 if(m.op==='freight')return freightOrder(c,p,m)
 if(m.op==='deck'){
 const driver=p.pilotId?players.get(p.pilotId):p
 if(!driver||driver!==p&&driver.hull?.passenger!==p.id)return
 const notice=handleDeck(c,driver,nearby(driver),m)
 if(notice)return tell(p,notice)
 driver.privateAt=undefined
 const mate=players.get(driver.hull.passenger)
 if(mate)mate.privateAt=undefined
 return
 }
 if(m.op==='saveRaft'){
 const b=p.hull
 if(p.mode!==1||!b||b.type!==1||b.id<1||b.driver!==p.id||!c.hulls.includes(b)||!p.kit.anchor)return tell(p,'Anchor your sailing raft first',{raftRejected:true})
 if(b.id!==m.id||(b.rig||0)!==arg)return tell(p,'Check your fitted parts again',{raftRejected:true})
 c.raftPlans??=[]
 if(c.raftPlans.includes(arg))return tell(p,'Design already saved')
 c.raftPlans.push(arg)
 return tell(p,'Raft blueprint saved')
 }
 if(m.op==='printRaft'){
 if(p.id!==c.leader)return tell(p,'Only the elected leader can order rafts')
 if(m.revision!==(c.raftRevision||0))return tell(p,'The raft order has changed')
 if(c.raftOrder){
 if(arg!==0)return tell(p,'Finish the current raft order first')
 const site=c.sites.find(b=>b.rig!==undefined&&b.tech===1)
 if(site){c.stock[0]+=site.paid[0];c.sites.splice(c.sites.indexOf(site),1)}
 delete c.raftOrder;c.raftRevision++
 c.raftStatus=site?'Stopped · unused timber returned':'Stopped'
 if(!c.autoBuild)for(const w of c.hands)delete w.supply
 return
 }
 if(!c.raftPlans?.includes(m.rig)||arg<1||!c.known.includes(1))return tell(p,'Choose a saved raft')
 if(c.sites.some(b=>b.tech===1)||c.hulls.filter(b=>b.type===1).length+arg>5)return tell(p,'Check available raft berths')
 c.raftOrder={rig:m.rig,total:arg,left:arg}
 c.raftRevision=m.revision+1
 c.raftStatus='Checking timber'
 return
 }
 if(m.op==='refit'){
 const notice=refit(p,c,m.id,m.before,arg,crews)
 p.privateAt=undefined
 return tell(p,notice)
 }
 if(m.op==='requestFlight'){
 const pilot=players.get(p.pilotId)
 if(pilot?.mode!==3||pilot.id!==arg||pilot.hull?.passenger!==p.id)return
 if(pilot.controlRequest>t)return
 pilot.controlRequest=t+15;seatsChanged=true
 return tell(pilot,p.name+' requests flight controls · Enter to swap')
 }
 if(m.op==='giveFlight'){
 if(p.mode!==3||p.hull?.passenger!==arg||!(p.controlRequest>t)||m.request!==p.controlRequest)return
 const mate=players.get(arg)
 if(!passHelm(p,mate,true))return
 seatsChanged=true
 tell(mate,'You have flight controls · W/S power · A/D bank')
 return tell(p,'You are navigating · T to suggest an island')
 }
 if(m.op==='ride'){
 const pilot=players.get(arg)
 if(pilot?.mode===3&&pilot.y>Math.max(0,runwayHeight(pilot))+.6)return tell(p,'Wait for the plane to land')
 if(m.walk&&!p.mode&&!p.carry&&pilot?.mode===3&&pilot.crew===p.crew&&!pilot.hull?.passenger&&pilot.hull?.id>0&&Math.hypot(pilot.vx,pilot.vy,pilot.vz)<=3){
 p.approach=pilot.hull;p.walkPilot=pilot.id;p.bestRange=Infinity;p.until=t+12
 return tell(p,'Walking to the rear seat · WASD cancels')
 }
 const problem=embark(p,pilot)
 if(problem)return tell(p,problem)
 seatsChanged=true
 tell(pilot,p.name+' joined as navigator')
 return tell(p,'Navigator · T to suggest a destination')
 }
 if(m.op==='adopt'){
 if(!p.hull?.passenger||p.suggestion!==arg||!islands[arg])return
 delete p.suggestion
 return act(p,{op:'destination',n:arg})
 }
 if(m.op==='batchShips')return batchCommand(p,c,m)
 if(m.op==='replace')return replaceShips(p,c,m)
 if(m.op==='chips'){
 const error=setChipTarget(c,p,m)
 return tell(p,error||(m.target?'Maintaining '+m.target+' CPUs':'Continuous production resumed'))
 }
 if(m.op==='line'){
 const error=programLine(c,p,arg,m.rule,m.revision)
 return tell(p,error||(m.rule?'Factory rule saved · next production turn':'Automatic control removed'))
 }
 if(m.op==='destination'){
 if(!islands[arg])return
 const {x,z,tier}=islands[arg]
 p.course=null;p.pin={x,z,tier}
 if(p.pilotId){
 const pilot=players.get(p.pilotId)
 if(pilot?.hull?.passenger===p.id){
 pilot.suggestion=arg
 tell(pilot,'Navigator suggests '+resources[tier]+' #'+arg+' · K to mark')
 }
 return tell(p,'Suggested '+resources[tier]+' #'+arg)
 }
 p.kit.autopilot=false
 return tell(p,resources[tier]+' island · '+Math.round(distance(p,p.pin))+(p.mode===3?' m · follow the bearing':' m · P to navigate'))
 }
 if(m.op==='action'){
 if(p.mode>=3&&['autopilot','anchor','cruise','rudder','drift','sail'].includes(m.action))return tell(p,'Boat controls only')
 if((p.hull||p.pilotId)&&m.action==='embassy')return tell(p,'Step out before travelling')
 let fail=use(m.action,{p,c,t,a,releaseHull,delegate:!!m.delegate,dist:distance,crews,islands,monsters,shots,height:beachHeight(a,p.x,p.z),group:members(c.id)})
 if(p.hull&&!p.mode)releaseHull(p)
 if(!fail&&p.tied&&(p.kit.anchor||p.kit.autopilot||p.kit.drift||p.kit.cruise)){
 p.tied=false;p.privateAt=undefined
 }
 if(!fail&&m.action==='anchor'&&p.kit.anchor){p.kit.autopilot=false;p.kit.cruise=false;p.course=null}
 return tell(p,fail||list.find(x=>x.id===m.action)?.title||'Done')
 }
 if(m.op==='switch'){
 const b=m.id===undefined?(p.mode===5?p.hull:null):c.hulls.find(q=>q.type===6&&q.id===m.id&&!q.driver&&!q.atSea&&q.transfer==null)
 if(!b?.design?.switchable)return
 if(m.aux===true){
 if(!b.design.auxiliary||b.hauling)return tell(p,'Auxiliary requires a manual dual-switch rover')
 b.auxOn=!b.auxOn
 return tell(p,b.auxOn?'Auxiliary on':'Auxiliary off')}
 b.switchOn=!b.switchOn
 return tell(p,b.switchOn?'Switch on':'Switch off')
 }
 if(m.op==='name'){p.name=String(m.name).replace(/[^ a-z0-9_-]/gi,'').trim().slice(0,18)||p.name;return}
 if(m.op==='vote'){if(players.get(arg)?.awake&&players.get(arg).crew===c.id)c.votes[p.id]=arg;elect(c);return}
 if(m.op==='join'&&crews[arg]&&arg!==p.crew){let old=p.crew;releaseHull(p);p.crew=arg;delete crews[arg].woodCamp;p.work=0;equip(p);delete crews[old].votes[p.id];elect(crews[old]);spawn(p);elect(crews[arg]);return}
 if(m.op==='home'){if(p.homeAt>t)return tell(p,'Rescue cooldown');let hp=p.hp,h=p.hunger;spawn(p);p.hp=hp;p.hunger=h;p.homeAt=t+60;return}
 if(m.op==='orbit'){if(c.tech<5)return tell(p,'Research rockets first');if(p.mode)return tell(p,'Exit before boarding the rocket');return act(p,{op:'vehicle',n:5,walk:true})}
 if(m.op==='recover'){
 if(p.id!==c.leader)return tell(p,'Only the elected leader can dispatch the recovery drone')
 const b=c.hulls.find(h=>h.id===m.id)
 return tell(p,requestLift(c,b,islands[c.id],beachHeight,crews)||'Robot dispatched to recover the plane')
 }
 if(m.op==='ferry'){
 const w=c.routes.find(r=>r.target===arg)
 const b=c.hulls.find(h=>h.id===m.id)
 if(m.cancel&&w?.ferry?.id!==m.id)return
 if(m.cancel)return tell(p,recall(c,w)||'Rover transfer recalled')
 return tell(p,bookFerry(c,w,b,islands)||'Rover booked on the next crossing')}
 if(m.op==='haul'){
 const b=c.hulls.find(q=>q.type===6&&q.id===m.id)
 if(!b||typeof m.enabled!=='boolean')return
 if(m.enabled&&islands[b.island].owner!==c.id)return tell(p,'Reclaim this island first')
 const error=setHauling(b,c,m.enabled)
 return tell(p,error||(m.enabled?'Automatic hauling started':'Rover parked'))}
 if(m.op==='rover'){
 if(p.mode||p.carry||!c.known.includes(3))return tell(p,'Research Workshop and step out first')
 const reason={},design=roverSpec(m.plan,reason)
 if(!design)return tell(p,reason.reason)
 if(c.hulls.filter(b=>b.type===6).length>=5)return tell(p,'Five rovers already built')
 if(c.stock[0]<design.wood||c.stock[1]<design.iron)return tell(p,'Need '+design.wood+' wood and '+design.iron+' iron')
 if(a.owner!==c.id||distance(p,a)>a.radius+10)return tell(p,'Build at a beach your tribe owns')
 const spot=parking(a,beachHeight,crews,null,design.radius)
 if(spot){
 const b={id:c.hulls.length+1,type:6,design,island:a.id,...spot,driver:0,bins:[0,0,0,0,0]}
 c.stock[0]-=design.wood;c.stock[1]-=design.iron;c.hulls.push(b)
 return act(p,{op:'vehicle',id:b.id})}
 return tell(p,'Clear space around the camp')}
 if(m.op==='gather'){
 const targeted=Number.isInteger(m.node)&&m.node>=0&&m.node<(islands[m.island]?.tier?36:53)&&Number.isInteger(m.island)&&islands[m.island]
 if(targeted)a=targeted
 else if(!near)return tell(p,'Aim at a resource or walk closer')
 if(p.harvest>t)return; if(!a.ore&&!(targeted&&m.node>=18))return tell(p,'Deposit regenerating')
 let node=targeted?m.node:Array.from({length:18},(_,i)=>i).filter(i=>!(a.empty[i]>t)).sort((i,j)=>distance(p,gatherAt(a,i))-distance(p,gatherAt(a,j)))[0]
 if(node===undefined||a.empty[node]>t)return tell(p,'Depleted · try another deposit')
 let hit=gatherAt(a,node)
 if(Math.hypot(distance(p,hit),p.y-beachHeight(a,hit.x,hit.z))>(targeted?p.kit.lens?20:12:4.5))return tell(p,p.mode===5?'Drive within 4.5 m to load':'Move within 12 m of the deposit')
 
 if(a.owner>=0&&a.owner!==c.id&&!c.treaties.includes(a.owner))return tell(p,'Trade treaty needed here')
 if(p.mode===5&&!m.assign){
 const b=p.hull
 if(node>=18||a.id!==b.island)return tell(p,'Use E at a timber or ore deposit')
 if(distance(p,hit)>4.5)return tell(p,'Drive within 4.5 m to load')
 const before=loadSize(b),amount=loadRover(b,c,a,node,t)
 if(b.design.bed&&b.tilt>.08)return tell(p,'Lower the bed before loading')
 if(!amount)return tell(p,'Return to the marked camp to unload')
 p.harvest=t+.45;p.work+=amount
 return tell(p,'Loaded '+(loadSize(b)-before)+' '+resources[a.tier])}
 if(m.assign){
 if(!c.jobs[0]&&!c.jobs[2]&&!c.robots)return tell(p,'Recruit a helper first')
 if(c.harvests.length>=20||c.harvests.some(q=>q.node===node&&q.island===a.id))return tell(p,'Queue full or already assigned')
 c.harvests.push({island:a.id,node});return tell(p,'Crew assigned to deposit')}
 if(node>=18){
 const quartz=(node-18)%8===4,coal=!quartz&&(node-18)%4===0,qty=coal||quartz?(p.kit.pick?6:3):(c.tools.includes(0)?6:3)
 if(quartz)c.parts.quartz+=qty;else if(coal)c.mill.coal+=qty;else c.stock[0]+=qty
 p.harvest=t+.22;a.empty[node]=t+70;p.work+=qty
 return tell(p,'+'+qty+(quartz?' quartz':coal?' coal':' wood'))}
 a.empty[node]=t+42;p.harvest=t+.22;let n=Math.min(a.ore,((c.known.includes(3)?6:c.tools.includes(0)?5:3)+(p.kit.basket?2:0))*(p.kit.pick&&a.tier?2:1));a.ore-=n;p.work+=n
 if(c.gov.levy){let duty=Math.floor(n/4);n-=duty;c.gov.vault[a.tier]+=duty}
 c.stock[a.tier]+=n
 tell(p,'+'+n+' '+resources[a.tier]+(a.owner<0&&a.tier>0?' · build to claim':''))
 return}
 if(m.op==='lift'){
 if(p.mode||p.y>8)return tell(p,'Stand on the island first')
 if(!p.carry){
 const b=c.built.filter(q=>q.k>=8&&q.k!==23&&q.k!==24&&distance(q,p)<4).sort((a,b)=>distance(a,p)-distance(b,p))[0]
 if(!b)return tell(p,'Stand beside a land machine to lift it')
 if(b.lifted)return tell(p,'Already being moved')
 p.carry=b;b.wasOff=b.off;b.off=true;b.lifted=p.id;return tell(p,'Machine lifted · U to place')}
 let x=p.x+Math.sin(p.face)*2.6,z=p.z-Math.cos(p.face)*2.6,y=beachHeight(a,x,z)
 if(a.owner!==c.id||y<.35||crews.some(w=>[...w.built,...w.sites].some(b=>b!==p.carry&&distance({x,z},b)<2.1)))return tell(p,'Face a clear spot on your island')
 Object.assign(p.carry,{x,y,z,source:a.id,r:p.face});lower(p);return tell(p,'Machine placed')}
 if(m.op==='refine'){
 if(arg===6){
 if(!c.stock[1]||!(c.mill.coal||c.mill.fuel))return tell(p,'Need iron and coal or charcoal')
 c.stock[1]--;if(c.mill.coal)c.mill.coal--;else c.mill.fuel--
 c.mill.steel++;p.work++;return tell(p,'+1 steel')}
 if(!stages[arg])return
 let b={k:27+arg}
 fabricate(c,b,Infinity)
 if(b.wait)return tell(p,'Need '+b.wait)
 p.work++;return tell(p,'+'+stages[arg][4]+' '+stages[arg][3])}
 if(m.op==='helper'){
 if(c.jobs.reduce((s,n)=>s+n,0))return tell(p,'Recruit more helpers at a shelter')
 if(!c.food)return tell(p,'Catch a fish or forage first')
 c.jobs[0]++;return tell(p,'A survivor joined your crew')}
 if(m.op==='outpost')return tell(p,dispatchOutpost(c,p,islands[arg],m,list,crews,beachHeight)||(m.cancel?'Unused materials returned':'Crew assigned to island #'+arg))
 if(m.op==='charter')return tell(p,charter(c,islands[arg],islands)||'Cargo route opened')
 if(m.op==='crane'){
 const w=c.routes[arg]
 const error=installCrane(c,w,islands[w?.target],m.plan)
 if(!error)p.work++
 return tell(p,error||'Wind crane installed · reinforced hold carries 16')
 }
 if(m.op==='restock'){
 const w=c.routes[arg]
 return tell(p,restock(c,w,islands[w?.target],p,m)||'Route settings saved')
 }
 if(m.op==='batch'&&c.routes[arg]){
 if(![1,4,8].includes(m.size)&&!(m.size===16&&c.routes[arg].crane))return
 c.routes[arg].batch=m.size
 return tell(p,'Ship up to '+m.size+' per trip')}
 if(m.op==='route'&&c.routes[arg]){let w=c.routes[arg];w.off=!w.off;return}
 if(m.op==='place'){
 let plan=[['Fire',3],['Shelter',6],['Pier',4],['Farm',5],['Bench',8]][arg]
 if(!plan||!near||p.mode||c.stock[0]<plan[1]||c.built.length>=100)return tell(p,'Need wood and solid ground')
 if(Number.isFinite(m.yaw))p.face=m.yaw%(2*Math.PI)
 let q={x:p.x+Math.sin(p.face)*2.6,z:p.z-Math.cos(p.face)*2.6,r:p.face+(Number.isInteger(m.turn)?m.turn%4*Math.PI/2:0),k:arg}
 q.y=beachHeight(a,q.x,q.z)
 if(arg===2){
 if(q.y< -1.1)return tell(p,'Start your pier closer to shore')
 if(crews.some(w=>[...w.hulls,...w.routes].some(b=>cutsPier(q,b))))return tell(p,'Clear boats and planes from the pier site')
 q.y=Math.max(.06,q.y)}
 if(q.y<.1&&arg!==2||crews.some(w=>[...w.built,...w.sites,...w.hulls,...w.routes].some(b=>!b.atSea&&distance(q,b)<2)))return tell(p,'Find a clear patch of ground')
 if(a.owner>=0&&a.owner!==c.id&&!c.treaties.includes(a.owner))return tell(p,'Treaty needed to build here')
 q.source=a.id;if(m.delegate)q.paid=[plan[1]]
 let failure=order(c,q,!!m.delegate)
 if(failure)return tell(p,failure)
 if(a.owner<0&&!m.delegate)a.owner=c.id
 c.stock[0]-=plan[1];tell(p,plan[0]+(m.delegate?' assigned':' built'));return
 }
 if(m.op==='forage'&&near&&p.y<6&&!(p.forage>t)){p.forage=t+10;c.food++;tell(p,'Gathered fruit');return}
 if(m.op==='fish'){
 if(p.mode===3||players.get(p.pilotId)?.mode===3)return tell(p,'Leave the plane before fishing')
 if(beachHeight(a,p.x,p.z)>1.3)return tell(p,'Cast from the shoreline')
 if(p.catchAt>t)return tell(p,'Wait for another bite')
 p.catchAt=t+(p.kit.hook?3:6);let n=c.tools.includes(1)?3:1;c.food+=n;tell(p,'Caught '+n+' fish');return}
 if(m.op==='tool'&&[0,1,2].includes(arg)&&!c.tools.includes(arg)){
 if(c.stock[0]<2)return tell(p,'Needs two wood')
 c.stock[0]-=2;c.tools.push(arg);tell(p,'Crafted '+['axe','net','spear'][arg]);return}
 if(m.op==='autoBuild'){
 if(c.leader!==p.id||arg!==c.project||typeof m.enabled!=='boolean')return
 if(!m.enabled){stopProject(c);return tell(p,'Crew released · paid jobs continue')}
 if(!arg||c.known.includes(arg))return
 if(!c.autoBuild)stopProject(c)
 c.autoBuild=true;c.dispatch='Checking supplies'
 return}
 if(m.op==='project'){
 if(c.leader!==p.id)return tell(p,'Only the elected leader can change the shared project')
 if(!tech[arg])return
 stopProject(c);c.project=arg
 for(const member of members(c.id))tell(member,arg?'Tribe project · '+tech[arg]+' · R for supplies':'Tribe project cleared')
 return}
 if(m.op==='research'){
 let tier=arg>=1&&arg<=5?arg:tech.findIndex((n,i)=>i>0&&!c.known.includes(i))
 if(tier===1&&c.raftOrder)return tell(p,'Finish the raft order first')
 if((c.known.includes(tier)&&!hullTypes.includes(tier))||c.sites.some(b=>b.tech===tier))return
 let steel=steelCost[tier]||0
 if(c.mill.steel<steel)return tell(p,'Smelt '+steel+' steel in Craft or a blast furnace')
 let cost=recipes[tier-1];if(prereq[tier-1]?.some(k=>!c.known.includes(k)))return tell(p,'Requires '+prereq[tier-1].map(i=>tech[i]).join(' and '))
 if(!cost||cost.some((n,i)=>n>c.stock[i]))return tell(p,'Missing materials · see Craft')
 if(hullTypes.includes(tier)){
 if(c.hulls.filter(b=>b.type===tier).length>=5)return tell(p,'Five of this design already built')
 if(!m.delegate&&!launchHull(c,tier,islands[c.id],beachHeight,crews))return tell(p,'Clear a space at the home shore')
 }
 if(m.delegate){
 return tell(p,queueTech(c,tier)||'Crew crafting '+tech[tier])}
 c.mill.steel-=steel;cost.forEach((n,i)=>c.stock[i]-=n)
 c.tech=Math.max(tier,c.tech);if(!c.known.includes(tier))c.known.push(tier);p.work+=8;tell(p,'Crafted '+tech[tier]);return}
 if(m.op==='vehicle'){
 if(p.carry)return tell(p,'Place the machine with U before boarding')
 if(p.hull||p.pilotId){
 const pilot=players.get(p.pilotId)||p
 if(pilot.mode===3&&pilot.y>Math.max(0,runwayHeight(pilot))+.6)return tell(p,'Land before leaving the plane')
 if(Math.hypot(pilot.vx,pilot.vz,pilot.vy)>3)return tell(p,'Slow down before stepping out')
 const foot=landing(pilot,crews,(x,z)=>beachHeight(a,x,z))
 if(!foot)return tell(p,'Find a clear place to step out')
 releaseHull(p);p.x=foot.x;p.y=foot.y;p.z=foot.z
 return}
 if(p.approach&&!m.id&&!m.walk){p.approach=null;return tell(p,'Walk cancelled')}
 const b=[...c.hulls,...c.routes.filter(w=>w.id===m.id)].filter(h=>!h.driver&&!h.liftFlight&&!h.merchant&&h.transfer==null&&!h.ferry&&(m.id||m.walk||Math.abs(h.y-p.y)<=2.2)&&(!m.id||h.id===m.id)&&(arg<0||arg===h.type)).sort((u,v)=>distance(u,p)-distance(v,p))[0]
 if(!b)return tell(p,'No free vehicle · craft one with R')
 p.approach=null
 if(board(p,b,nearbyHull(b)))seatsChanged=true
 else{
 if(m.walk||m.id){p.walkPilot=null;p.approach=b;p.bestRange=Infinity;p.until=t+12;return tell(p,'Walking to '+(b.type===6?'Trail rover':tech[b.type])+' · WASD cancels')}
 return tell(p,'Walk closer to the '+(b.type===6?'Trail rover':tech[b.type])+' · '+Math.ceil(distance(b,p))+' m')}
 return}
 if(m.op==='eat'&&c.food>0&&p.hunger>0){c.food--;p.hunger=Math.max(0,p.hunger-40);p.hp=Math.min(100,p.hp+(p.kit.pouch?35:10));return}
 if(m.op==='shoot'&&p.next<=t){
 
 p.next=t+.42;shots.push({power:c.tools.includes(2)?24:7,x:p.x,z:p.z,y:p.y+1,id:p.id,vx:Math.sin(p.face)*64,vz:-Math.cos(p.face)*64,life:1.7});return}
 if(c.leader!==p.id&&!(p.id===c.gov.deputy&&['hire','job'].includes(m.op)))return tell(p,'Only the elected leader can set policy and jobs')
 if(m.op==='hire'&&!c.built.some(b=>b.k===1))return tell(p,'Build a shelter first')
 if(m.op==='hire'&&c.food>=4&&c.jobs.reduce((a,b)=>a+b)<80){c.food-=4;c.jobs[0]++}
 if(m.op==='bot'&&c.known.includes(3)&&c.stock[1]>=3&&c.stock[2]>=2){c.stock[1]-=3;c.stock[2]-=2;c.robots++}
 if(m.op==='job'&&arg>=0&&arg<4&&Number.isInteger(m.from)&&c.jobs[m.from]>0){c.jobs[m.from]--;c.jobs[arg]++}
 if(m.op==='policy'&&[0,1,2].includes(arg))c.policy=arg
 if(m.op==='treaty'&&crews[arg]&&arg!==c.id){
 let other=crews[arg]
 if(m.establish!==undefined&&m.establish===c.treaties.includes(arg))return
 if(c.treaties.includes(arg)){c.treaties=c.treaties.filter(i=>i!==arg);other.treaties=other.treaties.filter(i=>i!==c.id)}
 else if(c.offers.includes(arg)||!other.leader&&c.trust>=60){c.treaties.push(arg);other.treaties.push(c.id);c.offers=c.offers.filter(i=>i!==arg);other.offers=other.offers.filter(i=>i!==c.id)}
 else if(!other.offers.includes(c.id))other.offers.push(c.id)
 }
 if(m.op==='trade'&&crews[arg])return tell(p,tradeOrder(c,m,crews,islands,t,p.tradeIdentity)||'Trade updated')
}
function dispatchRaft(c,fields=islands,now=t){
 const q=c.raftOrder,site=c.sites.find(b=>b.tech===1)
 const timber=raftWood(q.rig)
 const status=supplyProject(c,{immediate:[site?0:timber],have:c.stock},fields,now)
 if(site||c.stock[0]<timber||c.gov.strike>now){c.raftStatus=status;return}
 c.raftStatus=queueTech(c,1,q.rig)||'Building raft'
}
function queueTech(c,tier,rig){
 const home=islands[c.id],cost=rig===undefined?recipes[tier-1]:[raftWood(rig)],steel=steelCost[tier]
 if(c.sites.some(b=>b.tech===tier))return 'Already queued'
 if(c.hulls.filter(b=>b.type===tier).length>=5)return 'Five of this design already built'
 if(c.mill.steel<steel||cost.some((n,i)=>n>c.stock[i]))return 'Waiting for supplies'
 const q={x:home.x+2,z:home.z-home.radius+10,source:c.id,r:0,tech:tier,paid:cost,steel}
 q.y=beachHeight(home,q.x,q.z)
 if(rig!==undefined)q.rig=rig
 const error=order(c,q,true)
 if(error)return error
 c.mill.steel-=steel;cost.forEach((n,i)=>c.stock[i]-=n)
}
function dispatch(c){
 const plan=projectPlan({tech,recipes,prereq},c)
 if(!plan.next||!c.project){
 stopProject(c)
 for(const member of members(c.id))tell(member,'Crew finished '+tech[c.project])
 return
 }
 c.dispatch=supplyProject(c,plan,islands,t)
 if(plan.waiting||plan.resource>=0||c.sites.length||c.harvests.length||c.gov.strike>t)return
 const home=islands[c.id]
 const worker=c.hands.find(w=>!w.load&&!w.trip&&w.source===c.id&&(w.bot||c.food||w.fed>t))
 if(!worker)return
 if(c.mill.steel<steelCost[plan.next]){
 c.dispatch='Forging steel at camp'
 if(Math.hypot(worker.x-home.x,worker.z-home.z+home.radius-8)>2)return
 c.stock[1]--;if(c.mill.coal)c.mill.coal--;else c.mill.fuel--
 c.mill.steel++
 return
 }
 c.dispatch=queueTech(c,plan.next)||'Building '+tech[plan.next]
}
function economy(){
 for(let c of crews){
 let people=c.jobs.reduce((n,m)=>n+m),use=Math.ceil(people/5)
 govern(c,t,crews)
 runPlant(c,{bill:yardNeeds(yards[c.id]),t,islands,monsters,dist:distance,group:members(c.id).filter(q=>!q.space)})
 if(c.gov.ration)use=Math.ceil(use*.5)
 if(c.gov.long)use+=2
 c.food=Math.min(c.mill.foodCap,Math.max(0,c.food+c.jobs[1]*(c.built.some(b=>b.k===3)?c.policy===1?5:3:1)-use))
 c.trust=clamp(c.trust+(!people?0:!c.food?-9:c.policy===2?-2:2),0,100)
 if(people&&c.trust<20){c.policy=1;c.trust=35;c.votes={};let challenger=members(c.id).find(m=>m.id!==c.leader);if(challenger)c.leader=challenger.id}
 let outposts=islands.filter(a=>a.owner===c.id)

 c.score=outposts.length*15+c.tech*120+c.robots*15+people+c.treaties.length*10+(c.gov.federation>=0?40:0)
 }
 for(let a of islands)a.ore=Math.min(40,a.ore+2)
}
function damagePilot(p){
 p.shield-=12;p.recharge=t+6
 if(p.shield>0){peers.get(p.id)?.send(JSON.stringify({hit:true,shield:p.shield}));return false}
 restoreOre(p);sendHold(p)
 Object.assign(p,{shield:100,docked:true,piloting:false,x:0,y:2,z:0,velocity:null})
 peers.get(p.id)?.send('{"down":true}')
 return true
}
function spaceBattle(dt){
 const targets=[]
 for(const p of players.values())if(p.space){
 if(t>p.recharge)p.shield=Math.min(100,p.shield+3*dt)
 if(p.positioned&&!p.docked&&t-p.last<1)targets.push(p)
 }
 for(const y of yards)for(const q of y.ships)if(q.hp>0&&!q.build)targets.push(q)
 if(targets.length)advancePatrols(patrols,worlds,sitesOnPlanets,targets,t,dt,q=>{
 if(q.space)damagePilot(q)
 else q.hp-=12
 })
 if(targets.length||yards.some(y=>y.ships.length))trackBelt()
 advanceYards(yards,crews,targetsForFleet,t,dt,targets.length?patrols:[])
}
function survival(p,dt,land=false){
 p.hunger=Math.min(100,p.hunger+(p.kit.coat&&land?.12:.24)*dt);if(p.hunger>=100)p.hp-=dt*2
 if(p.hp<=0){spawn(p);if(p.bed?.crew===p.crew)Object.assign(p,p.bed);tell(p,'Rescued by your tribe')}
}
function runwayHeight(p){
 const ground=groundAt(p,nearby(p)),deck=deckHeight(p.x,p.z,crews,ground)
 return p.y>=deck-.05?deck:ground
}
function step(dt){
 let old=t;t+=dt;advanceSites(sitesOnPlanets,worlds,t);spaceBattle(dt);for(let c of crews){if(c.routes.length||c.exchange&&!c.exchange.closed)freight(c,dt,islands,beachHeight,crews,t);if(c.hands.length||c.jobs[0]+c.jobs[2]+c.robots)labor(c,dt,t,islands,gatherAt,beachHeight,crews)
 if(Math.floor(t)!==Math.floor(old)){
 // Tide's woodcutters keep twelve timber for barter. Their first
 // design becomes available only after the workers actually launch it.
 if(personal&&c.woodCamp&&!c.campRaftBuilt&&!c.sites.length&&c.stock[0]>=raftWood(120)+12&&!(c.gov.strike>t))queueTech(c,1,120)
 if(c.autoBuild)dispatch(c)
 else if(c.raftOrder)dispatchRaft(c)
 else{
 const y=yards[c.id]
 if(y.batch)startQueued(c,y,targetsForFleet)
 const bill=yardNeeds(y)
 if(!bill&&y.dispatch!==undefined){
 delete y.dispatch
 for(const w of c.hands)delete w.supply
 }
 if(bill||c.chips?.target){
 const plan=bill?yardSupply(c,bill):chipPlan(c)
 const status=supplyProject(c,plan,islands,t)
 if(bill)y.dispatch=plan.missing.some(Boolean)?status:''
 if(c.chips?.target)c.chips.status=plan.missing.some(Boolean)?status:plan.power?'Materials ready':'Stock ready'
 }
 }
 }
 }if(Math.floor(t/6)!==Math.floor(old/6))economy()
 const aircraft=[]
 for(let p of players.values()){
 if(!p.awake||p.space)continue
 if(p.pilotId){
 survival(p,dt)
 continue
 }
 if(t-p.last>=.6)p.keys=''
 let c=crews[p.crew],a=nearby(p),land=groundAt(p,a)>.08,keys=p.keys
 let f=+keys.includes('w')-keys.includes('s'),side=+keys.includes('d')-keys.includes('a'),motion=moveKit(p,land,t,dt),speed=motion.speed,heading=motion.heading
 if(p.approach){
 const b=p.approach
 const range=distance(p,b)
 if(range<p.bestRange-.5){p.bestRange=range;p.until=t+12}
 if(f||side||p.mode||!c.hulls.includes(b)&&!c.routes.includes(b))p.approach=null
 else if(b.liftFlight||b.transfer!=null||b.ferry||b.merchant){p.approach=null;tell(p,'Vehicle reserved for a crossing')}
 else if(p.walkPilot){
 const pilot=players.get(p.walkPilot)
 if(t>p.until||pilot?.hull!==b||pilot.mode!==3||b.passenger||pilot.y>Math.max(0,runwayHeight(pilot))+.6||Math.hypot(pilot.vx,pilot.vy,pilot.vz)>3){
 p.approach=null;tell(p,'Rear seat unavailable')
 }else if(range<=5.5&&Math.abs(b.y-p.y)<=2.2){p.approach=null;act(p,{op:'ride',n:pilot.id})}
 else{f=1;heading=Math.atan2(b.x-p.x,p.z-b.z)}
 }
 else if(b.driver||t>p.until){tell(p,b.driver?'Seat taken':'Cannot catch this vehicle');p.approach=null}
 else if(board(p,b,nearbyHull(b))){seatsChanged=true;p.approach=null}
 else{f=1;heading=Math.atan2(b.x-p.x,p.z-b.z)}
 }
 if(p.tied){
 if(f){p.tied=false;p.privateAt=undefined}
 else{motion.wind=speed=side=0;p.vx=p.vz=p.yawRate=0}
 }
 if(p.mode===5){
 const b=p.hull
 driveRover(p,dt,f,side,(x,z)=>beachHeight(a,x,z),roverObstacles(p,crews))
 if(b.design.drum){
 const before=loadSize(b),cut=cutDeposit(p,c,islands[b.island],t,dt,beachHeight,gatherAt)
 if(cut){p.work+=cut;tell(p,'Drum collected '+(loadSize(b)-before)+' '+resources[islands[b.island].tier])}
 }
 const unloaded=unloadRover(p,c,islands[b.island])
 if(unloaded)tell(p,a.tier?'Stored '+unloaded+' at the wharf · Cargo routes in Build':'Unloaded '+unloaded+' resources at camp')
 }
 else if(p.mode===3){fly(p,dt,runwayHeight(p),runwayHeight,t,flow);aircraft.push(p)}
 else if(p.mode!==4){
 if(p.hull&&(f||side)&&p.kit.autopilot){
 p.kit.autopilot=false;p.course=null;p.kit.cruise=false;tell(p,'Manual steering')}
 if(p.mode&&p.kit.cruise&&!f)f=1
 p.rowing=false
 if(p.hull&&p.kit.autopilot&&p.pin){
 const nav=helm(p,islands,t,crews)
 p.rowing=!!nav.rowing
 if(nav.message){tell(p,nav.message);speed=motion.wind=0}
 heading=nav.heading;f=nav.throttle;side=0
 }else if(p.mode&&p.kit.autopilot&&p.pin){
 if(distance(p,p.pin)<4){p.kit.autopilot=false;p.kit.anchor=true;p.kit.cruise=false;f=0}
 else{heading=Math.atan2(p.pin.x-p.x,p.z-p.pin.z);f=1;side=0}}
 if(p.mode===2&&p.turbo>t)speed*=1.8
 if(p.mode&&p.kit.ballast)speed*=.78
 if(p.hull){
 const turn=(p.mode===1?1.15*rudderGain(p.hull):1.45)*dt
 const ahead=p.vx*Math.sin(p.bearing)-p.vz*Math.cos(p.bearing)
 p.steer+=(side-p.steer)*dt*5
 const delta=heading-p.bearing
 const auto=p.kit.autopilot&&p.pin
 heading=p.bearing+(auto?clamp(Math.atan2(Math.sin(delta),Math.cos(delta)),-turn,turn):p.kit.rudder||p.kit.anchor?0:p.steer*turn*clamp(ahead/5,-1,1))
 p.helmRate=dt?(heading-p.bearing)/dt:0
 if(p.kit.anchor)p.yawRate=0
 else heading+=driftYaw(p,dt)
 heading%=2*Math.PI;side=0
 }
 let sx=Math.sin(heading),cz=Math.cos(heading),gain=dt*(p.mode?p.kit.drift?.15:1.65:9)
 // Inertia slows the approach to both water velocity and hull speed.
 // Applying current before the mass correction amplified it under load.
 if(p.hull?.bays){
 const kg=carried(p.hull)*24
 gain/=1+kg/(mass(p)-kg-(p.hull.passenger?65:0))
 }
 if(p.hull?.passenger){
 gain/=1+65/(mass(p)-65)
 }
 p.heel=0
 p.rowing=p.mode===1&&!!motion.wind&&!p.kit.drift&&(p.rowing||(!p.kit.sail&&!!f))
 if(motion.wind){
 const sea=flow(p.x,p.z)
 if(p.mode===1&&p.kit.sail&&!p.rowing){
 const cross=sea.wx*cz+sea.wz*sx,rig=p.hull?.rig||0
 const pressure=cross*Math.abs(cross)*(rig&1?1.75:1)
 p.heel=-pressure*.00065/(p.kit.ballast?1.8:1)
 if(f&&!p.kit.drift){
 const slip=pressure*.011*gain
 p.vx+=cz*slip;p.vz+=sx*slip
 }
 }
 if(p.mode===1&&!p.kit.drift)speed=p.kit.sail&&!p.rowing?Math.max(2,sailing({...sea,cx:0,cz:0},sx*Math.sign(f),-cz*Math.sign(f),p.hull?.rig)):4.5
 let trim=p.kit.sail&&!p.rowing?(p.mode===1&&f?0:.35):.04
 p.vx+=(sea.cx+sea.wx*trim)*gain;p.vz+=(sea.cz+sea.wz*trim)*gain}
 if(p.mode===1)speed/=1+payloadKg(p.hull)/520
 if(p.mode===2){
 if(p.hull?.bays)speed/=1+carried(p.hull)*24/1520
 if(p.hull?.passenger)speed/=1+65/1520
 }
 const stride=speed/Math.max(1,Math.sqrt(f*f+side*side))
 p.vx+=((f*sx+side*cz)*stride-p.vx)*gain
 p.vz+=((-f*cz+side*sx)*stride-p.vz)*gain
 p.x=clamp(p.x+p.vx*dt,-810,810);p.z=clamp(p.z+p.vz*dt,-810,810)
 p.bearing=heading
 let ground=groundAt(p,a)
 if(!p.mode)ground=deckHeight(p.x,p.z,crews,ground)
 integrate(p,dt,t,ground,heading)}
 trackHull(p)
 survival(p,dt,land)
 }
 for(const c of crews)for(const b of c.hulls){
 if(b.hauling)haul(b,c,islands[b.island],t,dt,beachHeight,gatherAt,crews)
 if(b.liftFlight)advanceLift(c,b,islands[c.id],beachHeight,crews,dt)
 }
 if(aircraft.length){
 const flying=aircraft.filter(p=>p.mode===3)
 aircraftContacts(flying,crews,runwayHeight)
 for(const p of flying)trackHull(p)
 }
 harborContacts(crews,players,nearby,beachHeight)
 for(const p of players.values())if(p.pilotId){
 const pilot=players.get(p.pilotId)
 if(pilot?.hull?.passenger===p.id)followPilot(p,pilot)
 else releaseHull(p)
 }
 for(const p of players.values())if(p.impact){
 p.lastImpact={...p.impact,until:t+4};delete p.impact
 p.privateAt=undefined
 }
 const buckets=new Map(),peace=crews.map(c=>c.gov.peace>t)
 for(let q of players.values())if(q.awake&&!q.space&&q.y<9&&!(q.hiddenUntil>t)&&!peace[q.crew]){
 let zone=Math.floor(q.x/72)*128+Math.floor(q.z/72)
 if(!buckets.has(zone))buckets.set(zone,[])
 buckets.get(zone).push(q)
 }
 for(let m of monsters){
 let a=islands[m.island]
 if(m.hp<=0){if(t>=m.at){m.hp=a.tier*15;m.looted=false};continue}
 let prey=null,r=65
 let zone=Math.floor(m.x/72)*128+Math.floor(m.z/72)
 for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
 let group=buckets.get(zone+i*128+j)
 if(group)for(let p of group){
 let d=(m.x-p.x)**2+(m.z-p.z)**2
 if(d<r*r){r=Math.sqrt(d);prey=p}
 }} 
 let goal=m.bait?.until>t?m.bait:prey&&distance(m,a)<74?prey:a,dist=distance(m,goal)
 if(dist>2){m.x+=(goal.x-m.x)/dist*dt*(m.slow>t?1:5);m.z+=(goal.z-m.z)/dist*dt*(m.slow>t?1:5)}
 if(prey&&r<3&&m.at<=t){let c=crews[prey.crew];let hit=Math.max(2,12-c.jobs[3]*2-(prey.kit.armour?4:0)),shield=Math.min(prey.shielding,hit)
 prey.hp-=hit-shield;prey.shielding-=shield;if(prey.spikes>t)m.hp-=hit;m.at=t+(m.hp<=0?95:1.4)}
 }
 for(let i=shots.length-1;i>=0;i--){
 let b=shots[i];b.x+=b.vx*dt;b.z+=b.vz*dt;b.life-=dt
 let m=monsters.find(m=>m.hp>0&&distance(m,b)<2.8)
 if(m){let p=players.get(b.id);m.hp-=b.power;b.life=0;if(m.hp<=0){m.at=t+95;if(p)crews[p.crew].stock[islands[m.island].tier]+=3}}
 if(b.life<=0)shots.splice(i,1)
 }
}
const rocks=Array.from({length:40},(_,i)=>beltRock(i,t))
let beltTime=t
function trackBelt(){
 if(beltTime===t)return
 for(const r of rocks)placeRock(r,t)
 beltTime=t
}
const targetsForFleet=rocks.concat(sitesOnPlanets)
advanceSites(sitesOnPlanets,worlds,t)
priorRocks.forEach((a,i)=>{if(rocks[i])Object.assign(rocks[i],{left:a.left,t:a.t})})
const spaceD2=(a,b)=>(a.x-b.x)**2+(a.y-b.y)**2+(a.z-b.z)**2
function sendHold(p,pickup){
 peers.get(p.id)?.send(JSON.stringify({payload:p.hold.length,capacity:p.plan?.capacity??p.holdCapacity??4,manifest:manifest(p),pickup}))
}
function orbitCommand(p,m){
 const c=crews[p.crew]
 if(m.op==='flight'){
 if(p.space)return
 lower(p)
 if(c.tech<5)return tell(p,'Research rockets on the island before launch')
 releaseHull(p);p.hold=[];p.space=true;act(p,{op:'wake'});p.x=0;p.z=0;p.y=2;p.target=0;p.shield=100;p.last=t
 return}
 if(!p.space)return
 const yard=yards[c.id]
 if(m.op==='batchShips')return batchCommand(p,c,m)
 if(m.op==='freight')return freightOrder(c,p,m)
 if(m.op==='abandon'){
 if(p.hold.length){restoreOre(p);sendHold(p);tell(p,'Cargo returned to its deposits')}
 return}
 if(m.op==='hull'){
 if(m.cells===null){p.piloting=false;p.plan=null;p.version=(p.version||0)+1;return}
 let plan=describe(m.cells)
 if(!plan){p.version=(p.version||0)+1;p.plan=null;p.piloting=false;return tell(p,'Shared hull needs up to 384 connected blocks, a core and an engine')}
 p.plan=plan;p.holdCapacity=plan.capacity;p.version=(p.version||0)+1;sendHold(p)
 return}
 if(m.op==='reroute')return tell(p,reroute(yard,m.id,m.node,targetsForFleet,c.id))
 if(m.op==='commission'){
 if(!p.piloting||!p.plan)return tell(p,'Pilot your blueprint before ordering')
 return tell(p,commission(c,yard,p.plan,m.role,m.node,targetsForFleet)||'Crew shipyard started · paid from island stores')}
 if(m.op==='prospect'&&typeof m.enabled==='boolean'){yard.prospect=m.enabled;return}
 if(m.op==='replace')return replaceShips(p,c,m)
 if(m.op==='pose'){
 if(![m.x,m.y,m.z,m.face].every(Number.isFinite))return
 let beyond=Math.hypot(m.x,m.y,m.z)>7000
 if(beyond||p.positioned&&spaceD2(m,p)>(Math.max(.18,t-p.last)*cruiseLimit+24)**2&&Math.hypot(m.x,m.y,m.z)>24){
 peers.get(p.id)?.send(JSON.stringify({correct:[p.x,p.y,p.z],notice:beyond?'Edge of the system · turn back':'Flight position corrected'}))
 return}
 p.positioned=true
 if(Array.isArray(m.q)&&m.q.length===4&&m.q.every(Number.isFinite)&&Math.abs(Math.hypot(...m.q)-1)<.01)p.rotation=m.q
 p.velocity=null
 if(Array.isArray(m.velocity)&&m.velocity.length===3&&m.velocity.every(Number.isFinite)){
 let speed=Math.hypot(...m.velocity)
 if(Number.isFinite(speed))p.velocity=m.velocity.map(v=>v*Math.min(1,cruiseLimit/Math.max(.001,speed)))}
 p.piloting=!!(m.pilot&&p.plan&&p.rotation)
 p.x=m.x;p.y=m.y;p.z=m.z;p.face=m.face;p.last=t;p.docked=!!m.docked
 if(p.hold.length&&p.piloting&&Math.hypot(p.x,p.y,p.z)<45&&p.velocity&&Math.hypot(...p.velocity)<12){
 const items=manifest(p).map((n,i)=>n?n+' '+minerals[i]:'').filter(Boolean)
 settleCargo(p,c);sendHold(p);tell(p,'Unloaded '+items.join(', ')+' at Juniper')}
 }
 if((m.op==='surface'||m.op==='drill')&&Number.isInteger(m.node)){
 const drill=m.op==='drill',r=sitesOnPlanets[m.node]
 if(!drill&&p.harvest>t)return tell(p,'Tool cooling down')
 if(!drill)p.harvest=t+.55
 const before=p.hold.length
 const message=extract(p,c,r,t,drill)
 if(p.hold.length!==before)sendHold(p)
 if(drill&&r?.owner===c.id)peers.get(p.id)?.send(JSON.stringify({route:rocks.length+m.node}))
 return tell(p,message)}
 if(m.op==='mine'&&t>=p.next){
 if(m.shipVersion!==undefined&&(!p.piloting||!p.plan||m.shipVersion!==p.version))
 return tell(p,'Mining requires a confirmed ship · check your hull')
 trackBelt()
 const canMine=r=>r.left&&spaceD2(p,r)<(r.r+44)**2
 let r=Number.isInteger(m.node)?rocks[m.node]:rocks.filter(canMine).sort((a,b)=>Math.sqrt(spaceD2(p,a))-a.r-Math.sqrt(spaceD2(p,b))+b.r)[0];if(r&&!canMine(r))r=null
 if(!r)return tell(p,'Approach a marked asteroid to within 44 m')
 if(!p.velocity&&!p.piloting)return tell(p,'Reload to track moving asteroids with the jetpack')
 if(p.docked||!p.positioned||t-p.last>1||!p.velocity||Math.hypot(p.velocity[0]-r.vx,p.velocity[1]-r.vy,p.velocity[2]-r.vz)>12)
 return tell(p,'Match the asteroid within 12 m/s to collect ore')
 const take=stow(p,r,3)
 if(!take)return tell(p,'Hold full · T → Juniper to unload')
 p.next=t+.65;if(!r.left)r.t=t+140
 sendHold(p,[r.vx,r.vy,r.vz]);tell(p,'Loaded '+take+' crystal'+(m.automatic?'':' · fly to Juniper to unload'))
 }
 if(m.op==='salvo'&&t>=p.next){
 if(![m.dx,m.dy,m.dz].every(Number.isFinite)||Math.abs(Math.hypot(m.dx,m.dy,m.dz)-1)>.01)return
 p.next=t+.22
 if(p.docked||p.piloting&&!p.plan.guns)return
 let targets=[...players.values()].filter(q=>q.space).concat(yards.flatMap(y=>y.ships),patrols.filter(q=>q.center))
 let q=aimTarget(p,m,targets,c)
 if(!q||m.patrol!==undefined&&(!q.center||q.id!==m.patrol))return
 if(q.center){
 const down=patrolHit(q,p.piloting?18:12,t)
 if(down){p.work+=10;c.stock[1]+=2}
 peers.get(p.id)?.send(JSON.stringify({patrolHit:q.id,disabled:down,remainingHP:q.hp}))
 return}
 if(q.id<0){q.hp-=18;if(q.hp<=0)tell(p,'Rival drone disabled');return}
 if(damagePilot(q)){p.work+=30;tell(p,'Rival ship disabled')}
 }
}
const classroom=!personal&&process.env.RIDGE_CLASSROOM==='1'
const tickHz=personal?240:120, motionHz=personal?120:classroom?30:60,orbitHz=classroom?30:60
let counter=0,seatsChanged=false
// Reuse each socket's delivered sector baseline. New arrivals get a full row at the next world update.
// Worker and vessel motion share the player clock between settlement updates.
function actorSample(region){
 const workers=[],ships=[],mobs=[],haulers=[]
 for(const c of crews){
 for(const b of c.hulls)if(b.hauling&&distance(region,b)<215)haulers.push(['r'+c.id+':'+b.id,null,0,b.x,b.y,b.z,b.r,0,0,0,1,b.pitch||0,b.roll||0,b.r])
 for(const b of c.hulls)if(b.liftFlight){
 const f=b.liftFlight,key=c.id+':'+b.id
 if(distance(region,f)<230)haulers.push(['d'+key,null,0,f.x,f.y,f.z,0,0,0,0,1,0,0,0])
 if(f.loaded&&distance(region,b)<230)haulers.push(['a'+key,null,0,b.x,b.y,b.z,b.r,0,0,0,1,0,0,b.r])
 }
 for(let i=0;i<c.hands.length;i++){
 const w=c.hands[i]
 if(distance(region,w)<165)workers.push({id:c.id+'-'+i,x:w.x,y:w.y,z:w.z,r:w.r,load:w.load,boat:w.boat,bot:w.bot})}
 for(const w of c.hulls)if(w.merchant&&distance(region,w)<215)
 ships.push({x:w.x,z:w.z,r:w.r,load:w.load,draft:sinkage(w),id:w.id,crew:c.id,type:1,rig:w.rig,reserved:true,merchant:true})
 for(const w of c.routes)if(!w.driver&&distance(region,w)<215)
 ships.push({x:w.x,z:w.z,r:w.r,load:w.load,draft:sinkage(w),id:w.id,crew:c.id,type:1,reserved:!!w.ferry,deck:w.ferry?.aboard?w.ferry.id:0})
 }
 for(const m of monsters)if(m.hp>0&&(m.x-region.x)**2+(m.z-region.z)**2<220**2)mobs.push([m.island,Math.round(m.x*100)/100,Math.round(m.z*100)/100,m.hp])
 return {workers,ships,mobs,haulers}
}
// Full orbital state owns membership, construction and cargo. Between those
// updates share only nearby poses, aiming and beams within a flight sector.
let orbitBase
const crewFrames=new Map()
// Deflate once per shared sector or crew. Never reuse a dictionary between
// messages. Small frames keep their original tags.
function shoreFrame(bytes){return bytes.length>=768?orbitFrame(bytes):binaryFrame(bytes)}
function orbitFrame(bytes){
 if(bytes.length>=192){
 const data=deflateRawSync(bytes,{level:2})
 if(data.length+2<bytes.length)return binaryFrame(Buffer.concat([Buffer.of(4,96),data]))
 }
 return binaryFrame(bytes)
}
// The OS can accept writes well ahead of a slow browser. Bound that
// backlog per connection and reserve the last two slots for world state.
function snapshot(sock,bytes,messages=1){
 if(!sock.sendFrame(bytes,messages))return false
 if(sock.flow)sock.flow.pending++
 return true
}
function orbitMotion(){
 const groups=new Map()
 for(const [id,sock] of peers){
 const p=players.get(id)
 if(!p?.space||!p.fastOrbit||!p.orbitReady||sock.flow?.pending>=14||sock.bufferedAmount>64000)continue
 const x=Math.round(p.x/240)*240,y=Math.round(p.y/240)*240,z=Math.round(p.z/240)*240
 const key=x+','+y+','+z
 let sector=groups.get(key)
 if(!sector){sector={x,y,z,sockets:[],compact:[],delta:[],compressed:[],ships:[],guards:[]};groups.set(key,sector)}
 if(p.deltaOrbit&&orbitBase&&p.fleetTime===orbitBase.t)(p.compressFleet?sector.compressed:sector.delta).push(sock)
 else if(p.compactOrbit)sector.compact.push(sock)
 else sector.sockets.push(sock)
 }
 if(!groups.size)return
 // A cell corner lies 208 m from its centre. Include every object
 // within 450 m of any pilot, including across sector boundaries.
 const cm=v=>Math.round(v*100)
 function emit(q,kind,make){
 let row
 for(const sector of groups.values())if(spaceD2(q,sector)<660**2){
 row??=[q.id,cm(q.x),cm(q.y),cm(q.z),...make(q)]
 sector[kind].push(row)
 }}
 const pilotRow=p=>[p.piloting?p.version:0,p.piloting?p.rotation:p.face]
 for(const p of players.values())if(p.space)emit(p,'ships',pilotRow)
 const haulerRow=q=>[1,Math.atan2(q.vx,-q.vz),Math.atan2(q.vy,Math.hypot(q.vx,q.vz)),q.fire||0]
 for(const yard of yards)for(const q of yard.ships)emit(q,'ships',haulerRow)
 const patrolRow=q=>[q.hp,q.lock?.id||0,q.beam?[q.beam.x,q.beam.y,q.beam.z]:null]
 for(const q of patrols)if(q.center&&q.hp>0)emit(q,'guards',patrolRow)
 for(const {sockets,compact,delta,compressed,ships,guards} of groups.values()){
 if(ships.length<=1&&!guards.length)continue
 if(delta.length||compressed.length){
 const patch=flightDelta(t,ships,guards,orbitBase)
 if(patch){
 if(delta.length){
 const bytes=binaryFrame(patch)
 for(const sock of delta)snapshot(sock,bytes)
 }
 if(compressed.length){
 const bytes=orbitFrame(patch)
 for(const sock of compressed)snapshot(sock,bytes)
 }
 }else compact.push(...delta,...compressed)
 }
 if(compact.length){
 const bytes=binaryFrame(packOrbit(t,ships,guards))
 for(const sock of compact)snapshot(sock,bytes)
 }
 if(!sockets.length)continue
 const message=textFrame(JSON.stringify({orbitMotion:t,ships,guards}))
 for(const sock of sockets)sock.sendFrame(message)
 }
}
// Keep the actor baseline with the exact row array delivered to each socket.
// Backpressure leaves both baselines untouched until a successful write.
const emptyActors=JSON.stringify({workers:[],ships:[],mobs:[],haulers:[]})
function actorStamp(actors){
 return actors.workers.length||actors.ships.length||actors.mobs.length||actors.haulers.length?JSON.stringify(actors):emptyActors
}
function motionOnly(){
 const cache=new Map(),current=new Map()
 // Overlapping sectors share immutable rows for this instant, even when
 // their recipients have different previous snapshots.
 for(const q of players.values())if(!q.space)current.set(q.id,landRow(q))
 for(const [id,sock] of peers){
 const p=players.get(id)
 if(p.space||!p.sent||sock.flow?.pending>=14||sock.bufferedAmount>64000)continue
 // Only players who received the same rows can share a relative update.
 let packet=cache.get(p.sent)
 if(!packet){
 const rows=[]
 for(const prior of p.sent){
 const row=current.get(prior[0])
 if(row)rows.push(row)}
 const actors=actorSample(p.region)
 const stamp=rows.actors=actorStamp(actors)
 const details=p.sent.actors===stamp?'':stamp
 packet={rows,details,actors}
 cache.set(p.sent,packet)}
 const kind=(sock.flow?'paced-':'')+(p.sparse?'sparse':p.roster?'roster':p.short?'short':p.patches?'patch':'full')
 packet[kind]??=(sock.flow?shoreFrame:binaryFrame)((p.patches&&motionPatch(packet.rows,p.sent,t,packet.details,p.short,p.roster,p.sparse))||packMotion(packet.rows,JSON.stringify({t,...packet.actors,names:p.sparse?Object.fromEntries(packet.rows.map(r=>[r[0],r[1]])):undefined})))
 if(snapshot(sock,packet[kind]))p.sent=packet.rows
 }}
function landRow(x){
 return [x.id,x.name,x.crew,x.x,x.y,x.z,x.face,x.mode,x.hp,x.hunger,x.awake,x.pitch,x.roll,x.bearing??x.face]
}
let lastDesigns=new Map(),designRevision=0
function broadcast(){
 const list=[...players.values()],land=list.filter(x=>!x.space),pilots=list.filter(x=>x.space)
 if(pilots.length>1)contacts(pilots,t,(p,impulse)=>peers.get(p.id)?.send(JSON.stringify({impulse,version:p.version})))
 const ranking=crews.map(c=>[c.name,c.score,c.leader,c.tech,c.trust,0,c.project||0])
 const packets=new Map(),rosters=crews.map(()=>[]),bases=crews.flatMap(w=>w.built)
 for(const a of list)if(a.awake){ranking[a.crew][5]++;rosters[a.crew].push([a.id,a.name,a.work])}
 const sites=crews.flatMap(c=>c.sites)
 const cranes=crews.flatMap(c=>c.routes.filter(w=>w.crane).map(w=>({
 id:c.id+':'+w.id,x:w.end.x,z:w.end.z,target:w.target,
 swing:w.crane.swing,lift:w.crane.lift,phase:Math.round(w.crane.phase*1000)/1000,
 hook:w.crane.hook,heading:w.loading?Math.atan2(w.x-w.end.x,w.end.z-w.z):Math.atan2(w.end.x-islands[w.target].x,islands[w.target].z-w.end.z),
 reach:w.loading?Math.hypot(w.x-w.end.x,w.z-w.end.z):4.5
 })))
 const rovers=crews.flatMap(c=>c.hulls.filter(b=>b.type===6&&b.driver).map(({driver,design,bins,island,powered,switchOn,auxOn,phase,drumSpeed,drumOn,cut,tools,tilt,lifting,stalled})=>({driver,design,bins,island,powered,switchOn,auxOn,phase,drumSpeed,drumOn,cut,tools,tilt,lifting,stalled})))
 const deckPlans=crews.flatMap(c=>c.hulls.filter(b=>b.atSea).map(b=>({crew:c.id,id:b.id,design:b.design,island:b.island,bins:b.bins,atSea:true})))
 const parked=crews.flatMap(c=>c.hulls.filter(b=>!b.driver&&!b.atSea&&!b.merchant).map(b=>{
 if(b.type!==4)return {...b,crew:c.id}
 const f=b.liftFlight,home=islands[c.id]
 return {id:b.id,type:4,crew:c.id,x:b.x,y:b.y,z:b.z,r:b.r,reserved:!!f,
 cost:!f&&distance(b,home)>home.radius+6?recoveryPower(b,home):0,
 drone:f?{phase:f.phase,x:f.x,y:f.y,z:f.z,loaded:!!f.loaded,remaining:Math.ceil(distance(f,f.loaded?f.pad:b))}:undefined}
 }))
 const operations=crews.map(()=>[])
 for(const [i,r] of sitesOnPlanets.entries())if(r.owner>=0){
 const cargo=yards[r.owner].ships.filter(q=>q.node===rocks.length+i&&q.role==='cargo')
 operations[r.owner].push({node:i,planet:worlds[r.world].name,kind:r.kind,bin:r.bin,left:r.left,delivered:r.delivered||0,ships:cargo.length,inTransit:cargo.reduce((n,q)=>n+q.load,0)})
 }
 const belt=yards.map(y=>({
 auto:!!y.prospect,delivered:y.crystals||0,
 ships:y.ships.filter(s=>s.role==='cargo'&&s.node<rocks.length).map(s=>{
 const r=rocks[s.node]
 const state=s.build?'Building':s.load&&!s.mining||s.load&&(s.pending!=null||!r.left)?'Returning':s.mining?'Mining':!r.left?'Depleted':'Outbound'
 return {id:s.id,node:s.node,state,load:s.load,capacity:s.plan.capacity,left:r.left}
 })
 }))
 const decksInUse=land.filter(p=>p.hull?.bays).map(p=>[p.id,p.hull.bays])
 // The vane shows air moving past the hull. Send one compact reading per
 // vessel so navigators and onlookers see the pilot's steering too.
 const helms=[]
 for(const p of land)if(p.mode===1||p.mode===2){
 const {wx,wz}=flow(p.x,p.z),dx=wx-p.vx,dz=wz-p.vz
 const rate=p.mode===1?1.15*rudderGain(p.hull):1.45
 const input=p.kit.anchor?0:p.kit.autopilot&&p.pin?p.helmRate/rate:p.kit.rudder?0:p.steer
 helms.push([p.id,Math.round(clamp(input||0,-1,1)*100),Math.round(Math.atan2(dx,-dz)*1000),Math.round(Math.hypot(dx,dz)*10),Math.round(Math.hypot(p.vx,p.vz)*10)])
 }
 const rigs=land.filter(p=>p.mode===1).map(p=>[p.id,p.hull?.rig||0,!!p.kit.sail&&!p.rowing,!!p.rowing])
 const seats=crews.map(()=>[])
 for(const p of land)if(p.hull?.id>0&&[1,2,3].includes(p.mode))
 seats[p.crew].push({pilot:p.id,navigator:p.hull.passenger,suggestion:p.suggestion,plane:p.mode===3||undefined,request:p.controlRequest>t?p.controlRequest:undefined})
 const orders=crews.map(c=>{
 if(c.tech<5)return
 const order=c.freight||{revision:0}
 let flying=0
 if(order.kind)for(const s of yards[c.id].ships)
 if(s.role==='cargo'&&s.load&&(targetsForFleet[s.node]?.kind||4)===order.kind)flying+=s.load
 return {...order,flying,leader:c.leader}
 })
 for(const p of pilots){
 const order=orders[p.crew]
 if(order?.kind&&p.hold.length)order.flying+=manifest(p)[order.kind]
 }
 const schedules=yards.map((y,i)=>{
 const c=crews[i]
 if(c.tech<5)return
 const order=y.batch,bill=yardNeeds(y)
 const view={leader:c.leader,revision:y.revision||0,free:8-y.plans.length-(order?.left||0),replace:y.replace}
 if(y.ships.length)view.ships=y.ships.map(s=>[-s.id,s.role,Math.ceil(s.hp),s.load,Math.ceil(100*s.build/s.plan.duration),s.fire?1:0])
 if(!bill)return view
 const plan=yardSupply(c,bill)
 const needs=plan.missing.map((n,k)=>n?n+' '+['wood','iron','copper','titanium','crystal','coal','quartz'][k]:'').filter(Boolean)
 const blocked=[]
 const available=k=>c.built.some(b=>b.k===k&&!b.off)
 if(bill.steel>c.mill.steel&&!available(12))blocked.push('Blast furnace')
 for(const [idx,n] of plan.batches.entries())if(n&&!available(idx+27))blocked.push(stages[idx][0])
 if(plan.power&&!c.mill.power&&!c.mill.generation)blocked.push('Power')
 const status=c.autoBuild?'Tribe project first':blocked.length?'Build or activate '+blocked.join(', '):needs.length?y.dispatch||'Checking supplies':plan.power?'Producing CPUs':bill.steel>c.mill.steel?'Smelting steel':'Waiting for the slipway'
 if(order){
 const site=sitesOnPlanets[order.node-rocks.length]
 view.batch={role:order.role,count:order.count,left:order.left,blocks:order.plan.cells.length,to:site?worlds[site.world].name+' · '+minerals[site.kind]:'Crystal '+(order.node+1)}
 }
 return {...view,bill,needs,status,stock:[c.stock[1],c.mill.steel,c.parts.CPU]}
 })
 const crewView=crews.map(({hands,routes,hulls,exchange,...c})=>({...c,raftBerths:5-hulls.filter(b=>b.type===1).length,schedule:schedules[c.id],freight:orders[c.id],ports:voyagePorts(crews[c.id],islands),manualOre:hulls.reduce((s,b)=>s+carried(b),0),seats:seats[c.id],trade:tradeView(crews[c.id],crews,islands),belt:belt[c.id],operations:operations[c.id],owned:islands.filter(a=>a.owner===c.id&&a.tier).map(a=>a.id),routes:routes.map(w=>({target:w.target,targetStock:w.targetStock,reserve:w.reserve,revision:w.revision,load:w.load,off:w.off,deliveries:w.deliveries,ferry:w.ferry,batch:w.batch||8,crane:w.crane&&{swing:w.crane.swing,lift:w.crane.lift,capacity:w.crane.capacity,hook:w.crane.hook,cycles:w.crane.cycles},lastRun:w.lastRun,state:shipment(w),kg:payloadKg(w)}))}))
 const serialize=JSON.stringify
 const crewText=crewView.map(v=>serialize(v)),memberText=rosters.map(v=>serialize(v))
 const ranks=serialize(ranking),decks=serialize(deckPlans)
 const regional=new Map()
 for(let r of rocks)if(!r.left&&r.t<t&&!pilots.some(p=>p.hold.includes(r)))r.left=30
 const landRows=land.map(landRow)
 const vessels=yards.flatMap(y=>y.ships)
 const patrolView=pilots.length?patrols.filter(q=>q.hp>0&&q.center&&pilots.some(p=>spaceD2(q,p)<450**2)).map(q=>
 [q.id,q.x,q.y,q.z,q.hp,q.lock?.id||0,q.beam?[q.beam.x,q.beam.y,q.beam.z]:null,q.world]):[]
 const fleet=pilots.map(q=>[q.id,q.crew,q.x,q.y,q.z,q.face,q.shield,q.piloting?q.rotation:null,q.piloting?q.version:0])
 orbitBase=pilots.some(p=>p.deltaOrbit)?flightBase(t,fleet):null
 for(let q of vessels)fleet.push([q.id,q.crew,q.x,q.y,q.z,Math.atan2(q.vx,-q.vz),q.hp,null,1,q.role,q.load,1-q.build/q.plan.duration,q.fire||0,Math.atan2(q.vy,Math.hypot(q.vx,q.vz))])
 const designs=new Map()
 for(let q of [...pilots,...vessels])if(q.plan&&(q.id<0||q.piloting))designs.set(q.id,[q.version||1,q.plan.cells])
 // Recheck every recipient's version list only when a pilot or vessel changes.
 // A backed-up socket retains its old revision until it receives the new designs.
 if(designs.size!==lastDesigns.size||[...designs].some(([id,[v]])=>lastDesigns.get(id)?.[0]!==v))designRevision++
 lastDesigns=designs
 const designFrames=new Map()
 const surface=pilots.length?sitesOnPlanets.map(r=>[r.left,r.owner,r.bin]):[]
 const yardViews=yards.map((y,i)=>({schedule:schedules[i],freight:orders[i],belt:belt[i],haulers:y.ships.filter(s=>s.role==='cargo').map(s=>[s.id,s.pending??s.node,s.load]),operations:operations[i],iron:crews[i].stock[1],steel:crews[i].mill.steel,cpu:crews[i].parts.CPU,delivered:y.delivered,lost:y.lost,replace:y.replace,count:y.ships.length}))
 for(let [id,sock] of peers){
 if(sock.flow?.pending>=16||sock.bufferedAmount>128000)continue
 const p=players.get(id),c=crews[p.crew]
 const ix=Math.floor(p.x/55),iz=Math.floor(p.z/55)
 const key=p.space?'orbit'+p.crew:((ix+16)*32+iz+16)*crews.length+p.crew
 if(!packets.has(key)){
 let region=pos((ix+.5)*55,(iz+.5)*55)
 if(p.space){
 packets.set(key,{state:{fleet,patrols:patrolView,t,surface,yard:yardViews[c.id],remaining:rocks.map(r=>r.left),crystal:c.stock[4]}})
 }else{
 // The sector owns positions and labels. Crew stock, members and parking
 // permissions must stay separate even for two people standing together.
 const cell=region.x*2048+region.z
 let area=regional.get(cell)
 if(!area){
 const near=[],far=[]
 for(let i=0;i<land.length;i++){
 const actor=land[i],dx=actor.x-region.x
 if(dx<=-255||dx>=255)continue
 const dz=actor.z-region.z,d=dx*dx+dz*dz
 if(d<130**2)near.push(landRows[i])
 else if(d<255**2)far.push(landRows[i])
 }
 const shared={
 helms:serialize(helms.filter(([id])=>distance(players.get(id),region)<255)),
 racks:serialize(decksInUse.filter(([id])=>distance(players.get(id),region)<255)),rigs:serialize(rigs.filter(([id])=>distance(players.get(id),region)<255)),
 rovers:serialize(rovers.filter(b=>players.has(b.driver)&&distance(region,players.get(b.driver))<300)),
 cranes:serialize(cranes.filter(q=>distance(region,q)<200)),
 sites:serialize(sites.filter(q=>distance(region,q)<180)),
 built:serialize(bases.filter(q=>distance(region,players.get(q.lifted)??q)<200)),
 local:serialize(islands.filter(a=>(a.x-region.x)**2+(a.z-region.z)**2<205**2).map(a=>[a.id,a.ore,a.owner,a.empty]))
 }
 const stamp=near.actors=actorStamp(actorSample(region))
 const motion=serialize({t,shots:shots.filter(m=>distance(region,m)<200).map(m=>[m.x,m.y,m.z])})
 area={shared,region,near,far,motion,stamp,distant:new Map(),rosterDistant:new Map(),sparseDistant:new Map()}
 regional.set(cell,area)
 }
 const state={...area.shared,crew:crewText[c.id],members:memberText[c.id],ranking:ranks,deckPlans:decks,
 parked:serialize(parked.filter(b=>b.crew===c.id||distance(region,b)<215))}
 packets.set(key,{...area,state,fields:Object.keys(state),variants:new Map()})
 }
 }
 if(p.space&&p.designRevision!==designRevision){
 p.seenDesigns??=new Map()
 for(let id of p.seenDesigns.keys())if(!designs.has(id))p.seenDesigns.delete(id)
 for(let [n,[version,cells]] of designs)if(n!==p.id&&p.seenDesigns.get(n)!==version){
 if(!designFrames.has(n))designFrames.set(n,textFrame(serialize({design:n,version,cells})))
 if(sock.sendFrame(designFrames.get(n)))p.seenDesigns.set(n,version)}
 p.designRevision=designRevision
 }
 const packet=packets.get(key)
 if(p.space){
 const format=p.compressFleet?'compressed':p.compactOrbit?'compact':'text'
 if(p.compactOrbit)packet.raw??=packFleet(packet.state)
 let bytes
 if(p.fleetDiff){
 // Only patch against this crew's previous broadcast, and only if this
 // connection received it. A skipped send or crew change gets a full frame.
 if(!packet.version){
 packet.previous=crewFrames.get(c.id)
 packet.version=Symbol()
 packet.current={version:packet.version,raw:packet.raw,fullSize:packet.previous?.fullSize}
 crewFrames.set(c.id,packet.current)
 }
 if(packet.previous&&sock.fleetVersion===packet.previous.version){
 packet.patch??=orbitFrame(fleetPatch(packet.raw,packet.previous.raw))
 // Avoid encoding a second full copy when the patch is already
 // substantially smaller. Compare directly when membership shrinks.
 if(!packet.compressed&&packet.patch.length<packet.previous.fullSize*.8&&packet.raw.length>=packet.previous.raw.length*.9)bytes=packet.patch
 else{
 packet.compressed??=orbitFrame(packet.raw)
 if(packet.patch.length<packet.compressed.length)bytes=packet.patch
 }
 }
 }
 if(!bytes)bytes=packet[format]??=p.compactOrbit?(p.compressFleet?orbitFrame:binaryFrame)(packet.raw):textFrame(serialize(packet.state))
 if(packet.current&&packet.compressed)packet.current.fullSize=packet.compressed.length
 if(p.compactOrbit?snapshot(sock,bytes):sock.sendFrame(bytes)){
 p.orbitReady=true;p.fleetTime=t;sock.fleetVersion=packet.version
 }
 }
 else{
 // Legacy names belong to the exact delivered baseline, including
 // when a socket skipped the previous settlement update.
 let labelsChanged=false
 if(!p.sparse){
 packet.names??=serialize(Object.fromEntries(packet.near.map(r=>[r[0],r[1]])))
 labelsChanged=p.lastNames!==packet.names
 }
 // Most recipients in a sector also shared their previous crew state.
 // Reuse its diff, keeping individual baselines for late or stalled peers.
 let mask=packet.lastMask
 if(mask===undefined||packet.lastState!==p.previous){
 mask=0
 for(let i=0;i<packet.fields.length;i++){
 const field=packet.fields[i]
 if(p.previous?.[field]!==packet.state[field])mask|=1<<i
 }
 packet.lastState=p.previous;packet.lastMask=mask
 }
 // Spread the 2 Hz updates over five settlement ticks. Everyone in one
 // crew shares a distant baseline, while private inventories alternate.
 const period=Math.floor((counter+tickHz/10*(c.id%5))/(tickHz/2))
 let refresh=p.zone!==key||p.farAt!==period
 // A first patch includes a binary distant roster. Legacy clients
 // need that roster in JSON even when both have no prior rows.
 const base=p.patches?p.sent:undefined
 if(!packet.variants.has(base))packet.variants.set(base,new Map())
 const variants=packet.variants.get(base)
 const variant=mask*64+(sock.flow?32:0)+Number(labelsChanged)*16+(p.sparse?8:p.roster?6:p.short?4:p.patches?2:0)+Number(refresh)
 if(!variants.has(variant)){
 let more=''
 for(let bits=mask;bits;bits&=bits-1){
 const field=packet.fields[31-Math.clz32(bits&-bits)]
 more+=',"'+field+'":'+packet.state[field]
 }
 if(labelsChanged)more+=',"names":'+packet.names
 if(base?.actors!==packet.stamp)more+=','+packet.stamp.slice(1,-1)
 if(refresh&&!p.patches)more+=',"far":'+serialize(packet.far)
 const metadata=packet.motion.slice(0,-1)+more+'}'
 let movement=motionPatch(packet.near,base,t,metadata,p.short,p.roster,p.sparse)
 if(!movement){
 if(p.sparse)packet.names??=serialize(Object.fromEntries(packet.near.map(r=>[r[0],r[1]])))
 movement=packMotion(packet.near,p.sparse?metadata.slice(0,-1)+',"names":'+packet.names+'}':metadata)
 }
 variants.set(variant,{movement,frames:new Map()})}
 const item=variants.get(variant)
 let distant=null
 if(refresh&&p.patches){
 const distantFrames=p.sparse?packet.sparseDistant:p.roster?packet.rosterDistant:packet.distant
 if(!distantFrames.has(p.farSent)){
 const prior=p.farSent
 const same=p.sparse||prior?.length===packet.far.length&&prior.every((row,i)=>row[0]===packet.far[i][0]&&row[1]===packet.far[i][1])
 const labels=()=>packet.farLabels??=serialize({t,names:Object.fromEntries(packet.far.map(r=>[r[0],r[1]]))})
 const patch=(same||p.roster)&&motionPatch(packet.far,prior,t,same?'':labels(),p.roster,p.roster,p.sparse)
 if(!patch)packet.farFull??=packMotion(packet.far,labels())
 distantFrames.set(prior,patch||packet.farFull)}
 distant=distantFrames.get(p.farSent)
 }
 if(!item.frames.has(distant))item.frames.set(distant,(sock.flow?shoreFrame:binaryFrame)(distant?withDistant(item.movement,distant):item.movement))
 let bytes=item.frames.get(distant)
 const privatePeriod=Math.floor((counter+tickHz/10*(id%5))/(tickHz/2))
 // Deliver seat instruments with the first frame after boarding or
 // handing over the helm, even when a regular inventory just went out.
 const inventoryDue=p.privateAt!==privatePeriod||p.privateMode!==p.mode||p.privateMate!==p.hull?.passenger
 if(inventoryDue){
 const skipper=p.pilotId?players.get(p.pilotId):p
 const deck=skipper?.hull&&deckStatus(c,skipper,nearby(skipper))
 const boat=p.mode===1||p.mode===2?{kg:mass(p),tied:p.tied||undefined,rowing:p.rowing||undefined,id:p.hull?.id,rig:p.hull?.rig||0,impact:p.lastImpact?.until>t?p.lastImpact:undefined}:undefined
 // Separate WebSocket messages in a single write. Never memoize private inventory.
 const inventory={flightKg:skipper?.mode===3?flightMass(skipper):undefined,afloat:p.mode===3&&p.afloat||undefined,landingSpeed:p.mode===3?p.landingSpeed:undefined,airHit:p.mode===3&&p.lastImpact?.until>t?p.lastImpact:undefined,deck,...privateState(p,groundAt(p,nearby(p))),boat,flow:flow(p.x,p.z)}
 bytes=Buffer.concat([bytes,textFrame(serialize({private:inventory}))])
 }
 if(!snapshot(sock,bytes,inventoryDue?2:1))continue
 if(!p.sparse)p.lastNames=packet.names
 if(inventoryDue){p.privateAt=privatePeriod;p.privateMode=p.mode;p.privateMate=p.hull?.passenger}
 if(refresh&&p.patches)p.farSent=packet.far
 p.region=packet.region;p.sent=packet.near;p.previous=packet.state;p.zone=key;if(refresh)p.farAt=period
 }

 }
}

if(process.argv.includes('--test')){
 const check=(ok,name)=>{if(!ok)throw Error(name);console.log('PASS',name)}
 if(personal){
 let p=player(0),c=crews[0]
 peers.set(p.id,{bufferedAmount:0,sendFrame:()=>true})
 broadcast()
 check(JSON.parse(p.previous.crew).ports[0][0]===8,'private crew snapshot includes cargo availability')
 peers.delete(p.id)
 check(!p.mode&&c.hulls.length===4,'physical hulls at midgame pier')
 act(p,{op:'vehicle'})
 check(p.mode===2&&p.awake&&c.known.includes(5)&&c.robots>0,'midgame ship and launch gear')
 const guest=player(0)
 act(guest,{op:'ride',n:p.id})
 check(guest.mode===6&&mass(p)===825,'navigator mass adds 65 kg')
 act(guest,{op:'action',action:'anchor'})
 act(guest,{op:'move',keys:'w',yaw:1.8})
 step(1/60)
 check(!guest.kit.anchor&&Math.abs(guest.vx-p.vx)<1e-6,'only pilot controls boat')
 act(guest,{op:'destination',n:8})
 check(p.suggestion===8&&!p.pin,'navigator suggests without changing course')
 act(p,{op:'adopt',n:8});check(p.pin?.tier===1,'pilot approves')
 act(p,{op:'vehicle'})
 check(!p.mode&&guest.mode===2&&guest.hull.driver===guest.id&&mass(guest)===760,'navigator inherits helm on pilot exit')
 leave(guest)
 act(p,{op:'vehicle'})
 const copper=c.stock[2]
 economy()
 check(c.mill.boards===1&&c.mill.coal===14&&c.stock[2]===copper-2&&c.mill.generation>=17&&c.mill.used===17&&c.parts.CPU===2,'iron and coal feed powered circuit factory')
 check(c.routes.length===3,'three cargo ships dispatched')
 act(p,{op:'batch',n:0,size:4});act(p,{op:'batch',n:0,size:999})
 check(c.routes[0].batch===4,'set route limit and reject cargo beyond hull capacity')
 act(p,{op:'batch',n:0,size:8})
 act(p,{op:'vehicle'});check(!p.mode&&c.hulls.every(b=>!b.driver),'leave boat in water')
 check(p.y>1&&Math.abs(p.x)<1.25,'step onto the pier')
 act(p,{op:'vehicle'})
 // A moored raft crosses the inbound leg, clear of the destination itself.
 const anchoredRaft={id:501,type:1,x:1.2,y:.34,z:islands[8].z+islands[8].radius+15,r:0}
 const mooredPlane={...anchoredRaft,id:502,type:4,z:anchoredRaft.z+14,r:Math.PI}
 crews[2].hulls.push(anchoredRaft,mooredPlane)
 act(p,{op:'destination',n:8});check(p.pin.tier===1,'chart selects an iron island')
 act(p,{op:'action',action:'autopilot'})
 check(p.kit.autopilot,'automatic steering engaged')
 step(1/60)
 const mooring=p.course.legs.at(-1)
 let nearestRaft=Infinity,nearestPlane=Infinity
 for(let i=0;i<1800&&p.kit.autopilot;i++){
 step(1/60);nearestRaft=Math.min(nearestRaft,distance(p,anchoredRaft))
 nearestPlane=Math.min(nearestPlane,distance(p,mooredPlane))
 }
 crews[2].hulls.pop();crews[2].hulls.pop()
 check(nearestPlane>7,'approach clears moored seaplane wings')
 check(nearestRaft>5,'approach clears a raft moored 15 m offshore')
 check(distance(p,mooring)<2.2,'reached offshore waypoint within arrival tolerance')
 const arrival=distance(p,islands[8])-islands[8].radius
 check(p.kit.anchor&&!p.kit.autopilot&&arrival>0&&arrival<6,'ore waypoint anchors off the correct island')
 const carriedHome=p.hull
 const take={op:'deck',task:'load',id:p.hull.id,island:8,side:1,revision:0}
 const ore=islands[8].ore
 act(p,take);act(p,take)
 check(ore===islands[8].ore+1&&mass(p)===784,'load once at the anchored motorboat')
 act(p,{op:'destination',n:0});act(p,{op:'action',action:'autopilot'})
 for(let i=0;i<1800&&p.kit.autopilot;i++)step(1/60)
 const ironBefore=c.stock[1]
 const unload={...take,task:'unload',island:0,revision:1}
 act(p,unload);act(p,unload)
 check(p.kit.anchor&&!carriedHome.bays&&c.stock[1]===ironBefore+1,'return across open water and deliver once')
 act(p,{op:'vehicle'})
 act(p,{op:'vehicle',n:4});check(!p.mode,'no remote plane')
 const plane=c.hulls.find(b=>b.type===4)
 check(plane.x===20,'fresh plane on clear runway')
 const old={...plane,x:17},obstacle={k:14,x:20,z:-140}
 const legacy=[{hulls:[old],built:[...c.built,obstacle]}]
 clearStarterLane(legacy,islands[0],beachHeight)
 check(old.x===17,'never move old plane into a new structure')
 legacy[0].built.pop();clearStarterLane(legacy,islands[0],beachHeight)
 check(old.x===20&&old.y===plane.y,'old starter clears wave buoy')
 old.x=17;old.r=.4;clearStarterLane(legacy,islands[0],beachHeight)
 check(old.x===17,'preserve flown plane')
 Object.assign(p,{x:plane.x,y:plane.y,z:plane.z})
 act(p,{op:'vehicle'});check(p.mode===3,'enter parked aircraft')
 p.y+=10;act(p,{op:'vehicle'});check(p.mode===3,'no midair exit')
 p.y=plane.y;act(p,{op:'vehicle'});check(!p.mode,'land and exit')
 Object.assign(p,{x:plane.x,y:plane.y,z:plane.z})
 act(p,{op:'vehicle',id:plane.id})
 for(let i=0;i<1440;i++){
 if(i%24===0)act(p,{op:'move',keys:'wu',yaw:0})
 step(1/240)
 }
 check(p.mode===3&&p.y>10&&p.throttle===1&&!p.lastImpact&&plane.z===p.z,'loaded camp runway clears wave buoys and climbs')
 spawn(p)
 Object.assign(p,{x:plane.x,y:plane.y,z:plane.z})
 act(p,{op:'vehicle',id:plane.id})
 const relief=player(0);Object.assign(relief,{x:p.x,y:p.y,z:p.z})
 act(relief,{op:'ride',n:p.id})
 check(relief.pilotId===p.id,'rear seat boarded before bailout')
 Object.assign(p,{y:25,vy:4,vz:-37,throttle:.84,airborne:true})
 trackHull(p)
 act(p,{op:'action',action:'parachute'})
 check(!p.mode&&p.chute&&!p.hull&&!p.vy&&relief.mode===3&&relief.hull===plane&&plane.driver===relief.id&&relief.vy===4&&relief.vz===-37&&relief.throttle===.84,'parachute leaves navigator flying with the original climb and power')
 leave(relief);spawn(p);p.chute=false
 p.x=-12;p.z=-144;p.y=1.5;p.face=-Math.PI/2
 let forge=c.built.find(b=>b.k===12)
 act(p,{op:'lift'});check(p.carry===forge&&forge.off,'lift whole furnace')
 act(p,{op:'lift'});check(!p.carry&&forge.x< -14&&!forge.off,'place and resume furnace')
 for(let i=0;i<4800;i++)step(.05)
 check(c.routes.every(w=>w.deliveries>0),'all three trade routes returned cargo')
 check(crews[1].hulls.some(b=>b.type===1&&b.rig===120)&&tradeView(c,crews,islands).campReady,'Tide workers launch the four-float design before sharing it')
 check(c.hands.length===8&&c.stock[0]>84,'crew harvested and delivered timber')
 const cargo=c.routes[0]
 Object.assign(p,{x:cargo.x,y:cargo.y,z:cargo.z})
 act(p,{op:'vehicle',id:cargo.id})
 const load=cargo.load,trips=cargo.deliveries
 check(p.hull===cargo&&p.mode===1,'take cargo helm')
 check(p.vx===cargo.vx&&p.vz===cargo.vz,'moving ship keeps its velocity at helm handoff')
 freight(c,1,islands)
 check(cargo.load===load&&cargo.deliveries===trips,'no duplicate cargo payout under manual command')
 act(p,{op:'vehicle'})
 if(Math.hypot(cargo.vx,cargo.vz)>3)check(cargo.driver===p.id,'slow before leaving a moving cargo ship')
 if(cargo.driver){p.vx=p.vz=p.vy=0;act(p,{op:'vehicle'})}
 check(!cargo.driver&&!cargo.out,'release cargo helm and invalidate old path')
 spawn(p)
 const plan=trailPlan(),wood=c.stock[0]=40,iron=c.stock[1]=40
 act(p,{op:'rover',plan:plan.slice(1)})
 check(!p.approach&&c.stock[0]===wood,'reject incomplete chassis without billing')
 act(p,{op:'rover',plan})
 check(c.stock[0]===wood-8&&c.stock[1]===iron-6,'rover materials charged once')
 for(let i=0;i<600&&p.mode!==5;i++)step(1/60)
 check(p.mode===5,'walk to constructed Trail rover')
 const rover=p.hull,home=islands[0],node=1
 home.empty[node]=0;home.ore=30;p.harvest=0
 check(distance(p,gatherAt(home,node))<4.5,'driveway within reach of timber')
 const saved=c.stock[0]
 act(p,{op:'gather',node,island:0})
 check(loadSize(rover)===12&&home.ore===18&&c.stock[0]===saved,'cargo leaves deposit before camp credit')
 const partner=player(0)
 releaseHull(p);Object.assign(partner,{x:rover.x,z:rover.z,y:rover.y})
 act(partner,{op:'vehicle',id:rover.id})
 check(partner.hull===rover&&loadSize(rover)===12,'crew inherits parked payload')
 const camp=depot(home),from=distance(partner,camp)
 partner.bearing=Math.atan2(camp.x-partner.x,partner.z-camp.z)
 // Other workers can add wood on earlier ticks of the drive.
 let beforeUnload
 const startingCount=rover.delivered||0
 for(let i=0;i<240&&loadSize(rover);i++){
 beforeUnload=c.stock[0]
 act(partner,{op:'move',keys:distance(partner,camp)>4.9?'w':''})
 step(1/120)
 check(partner.mode===5&&partner.hull===rover,"suspension keeps the driver aboard")}
 check(c.stock[0]===beforeUnload+12&&rover.delivered===startingCount+12,'credit the full payload on the unloading tick')
 step(1/120)
 check(from>5&&distance(partner,camp)<5&&!loadSize(rover)&&rover.delivered===startingCount+12,'drive cargo to camp and unload once')
 releaseHull(partner)
 home.empty={};home.ore=36
 c.parts.CPU=1;c.mill.boards=1
 const prior=rover.delivered
 act(partner,{op:'haul',id:rover.id,enabled:true})
 for(let i=0;i<2400&&rover.delivered===prior;i++)step(1/120)
 check(rover.delivered>prior&&rover.controller,'automated campaign delivery with midgame buildings')
 act(partner,{op:'haul',id:rover.id,enabled:false})
 const ferry=c.routes.find(w=>w.target===8)
 act(partner,{op:'ferry',id:rover.id,n:8})
 check(ferry.ferry?.id===rover.id,'book a midgame rover on the iron route')
 let crossed=false
 for(let i=0;i<18000&&rover.island!==8;i++){
 step(1/60);crossed||=!!rover.atSea}
 check(crossed&&rover.island===8&&rover.hauling,'land rover at iron camp and resume controller')
 const count=ferry.deliveries
 for(let i=0;i<12000&&ferry.deliveries===count;i++)step(1/60)
 check(ferry.deliveries>count&&rover.delivered>prior&&c.wharves?.[8]!==undefined,'midgame iron travels by rover and sailboat')
 spawn(p);c.stock[0]=40;c.stock[1]=40
 act(p,{op:'rover',plan:reaperPlan()})
 for(let i=0;i<600&&p.mode!==5;i++)step(1/60)
 check(p.mode===5&&p.hull.design.drum,'build and board Reaper')
 const reaper=p.hull,tree=gatherAt(home,2)
 Object.assign(p,{x:tree.x,z:tree.z+2.1,y:beachHeight(home,tree.x,tree.z+2.1),bearing:0})
 home.empty[2]=0;home.ore=30
 act(p,{op:'switch'})
 for(let i=0;i<180&&!loadSize(reaper);i++)step(1/120)
 check(loadSize(reaper)===12&&home.empty[2]>t,'powered drum loads timber through host contact without a gather command')
 releaseHull(p)
 check(!reaper.drumSpeed&&!reaper.cut,'parking stops the cutter')
 spawn(p);act(p,{op:'orbit'})
 for(let i=0;i<300&&!p.mode;i++)step(1/60)
 check(p.mode===4&&p.hull.type===5,'walk to launch pad and board rocket')
 orbitCommand(p,{op:'flight'});check(p.space,'personal launch');process.exit(0)}
 if(process.argv.includes('--voyage')){
 // Play every tribe through its first iron shipment using the same
 // actions and fixed simulation clock as the shared campaign.
 const advance=(seconds,done=()=>false)=>{
 for(let i=0;i<seconds*tickHz&&!done();i++)step(1/tickHz)
 }
 const expanded=process.argv.includes('--floats')
 const expedition=process.argv.find(arg=>arg.startsWith('--expedition='))?.split('=')[1]
 if(expedition!=null&&!/^[0-7]$/.test(expedition))throw Error('Choose expedition 0 through 7')
 for(let team=0;team<8;team++){
 if(expedition!=null&&team!==Number(expedition))continue
 const p=player(team),c=crews[team],mine=islands[8+team*2]
 act(p,{op:'wake'})
 for(let node=0;node<53&&c.stock[0]<(expedition==null&&!expanded?15:24);node++){
 act(p,{op:'gather',island:team,node});advance(.25)
 }
 check(c.stock[0]>=15&&!c.stock[1],tags[team]+' gathers timber before leaving')
 act(p,{op:'research',n:1})
 act(p,{op:'vehicle',n:1,walk:true})
 advance(18,()=>p.mode===1)
 check(p.tied,'board a new raft at beach '+team)
 const boat=p.hull
 if(expanded){
 act(p,{op:'action',action:'anchor'})
 for(const bit of [8,16,32,64])act(p,{op:'refit',id:boat.id,n:bit,before:boat.rig||0})
 check(boat.rig===120&&mass(p)===308,'fit four floats from local timber')
 }
 function sail(port){
 act(p,{op:'destination',n:port.id});act(p,{op:'action',action:'autopilot'})
 step(1/tickHz)
 const endpoint=p.course?.legs.at(-1)
 let rowed=p.rowing
 advance(180,()=>{rowed||=p.rowing;return !p.kit.autopilot})
 const gap=distance(p,port)-port.radius
 check(rowed&&endpoint&&distance(p,endpoint)<2.2&&p.hull===boat&&p.kit.anchor&&gap>0&&gap<6,'raft '+team+' reaches island '+port.id)
 }
 sail(mine)
 act(p,{op:'vehicle'})
 for(let i=0;i<20&&mine.owner<0;i++){
 const yaw=Math.atan2(mine.x-p.x,p.z-mine.z)
 act(p,{op:'place',n:0,yaw})
 if(mine.owner===team)break
 act(p,{op:'move',keys:'w',yaw});advance(.15)
 }
 act(p,{op:'move',keys:'',yaw:0})
 check(mine.owner===team,'claim iron with a campfire')
 act(p,{op:'vehicle',id:boat.id,walk:true});advance(18,()=>p.mode===1)
 act(p,{op:'action',action:'anchor'})
 const crates=expanded?12:6,startRevision=expanded?4:0
 for(let i=0;i<crates;i++)act(p,{op:'deck',task:'load',id:boat.id,side:i%2,island:mine.id,revision:startRevision+i})
 check(carried(boat)===crates&&!c.stock[1],(crates*24)+' kg of iron stays on the raft')
 sail(islands[team])
 act(p,{op:'deck',task:'unload',id:boat.id,island:team,revision:startRevision+crates})
 check(c.stock[1]===crates&&!carried(boat),'unload iron at home')
 if(expanded){
 const stock=c.stock[0]
 for(const bit of [8,16,32,64])act(p,{op:'refit',id:boat.id,n:bit,before:boat.rig})
 check(boat.rig===0&&c.stock[0]===stock+8,'reuse float timber for the motorboat')
 }
 act(p,{op:'vehicle'})
 act(p,{op:'research',n:2})
 check(c.hulls.some(b=>b.type===2)&&c.stock[1]===crates-6,'tribe '+team+' builds a motorboat using its cargo')
 if(expedition!=null){
 for(let node=0;node<53&&c.stock[0]<9;node++){
 act(p,{op:'gather',island:team,node});advance(.25)
 }
 check(c.stock[0]>=9,'three campfires worth of wood')
 const motor=c.hulls.find(b=>b.type===2)
 act(p,{op:'vehicle',id:motor.id,walk:true})
 advance(20,()=>p.mode===2)
 if(p.mode!==2)throw Error('motor boarding '+team)
 const chart=voyagePorts(c,islands)
 check(chart[0][0]===mine.id&&chart[0][1]===0,'chart records the claimed iron port')
 for(const port of [...chart.slice(1).map(([id])=>islands[id]),islands[team]]){
 act(p,{op:'destination',n:port.id});act(p,{op:'action',action:'autopilot'})
 step(1/tickHz)
 const endpoint=p.course?.legs.at(-1)
 advance(150,()=>!p.kit.autopilot)
 const gap=distance(p,port)-port.radius
 check(endpoint&&p.hull===motor&&p.kit.anchor&&distance(p,endpoint)<2.2&&gap>0&&gap<6,'motorboat reaches island '+port.id)
 if(port.id===team)break
 const enemy=monsters.find(m=>m.island===port.id)
 for(let i=0;i<15&&enemy.hp>0;i++){
 act(p,{op:'move',keys:'',yaw:Math.atan2(enemy.x-p.x,p.z-enemy.z)})
 act(p,{op:'shoot'});advance(.46)
 }
 act(p,{op:'vehicle'})
 for(let i=0;i<20&&port.owner<0;i++){
 const yaw=Math.atan2(port.x-p.x,p.z-port.z)
 act(p,{op:'place',n:0,yaw})
 if(port.owner===team)break
 act(p,{op:'move',keys:'w',yaw});advance(.15)
 }
 act(p,{op:'move',keys:'',yaw:0})
 check(port.owner===team&&enemy.hp<=0,'defend and establish '+resources[port.tier]+' camp')
 act(p,{op:'vehicle',id:motor.id,walk:true});advance(18,()=>p.mode===2)
 check(p.hull===motor,'recover the boat after landing')
 }
 act(p,{op:'vehicle'})
 const home=islands[team]
 act(p,{op:'fish'});act(p,{op:'helper'})
 const moveTo=(dest,range)=>{
 for(let i=0;i<100&&distance(p,dest)>range;i++){
 act(p,{op:'move',keys:'w',yaw:Math.atan2(dest.x-p.x,p.z-dest.z)})
 advance(.1)
 }
 act(p,{op:'move',keys:'',yaw:0});advance(.45)
 }
 moveTo(home,16)
 for(let node=0;node<18&&c.stock[0]<11;node++){
 moveTo(gatherAt(home,node),6)
 act(p,{op:'gather',island:team,node});advance(.26)
 }
 moveTo(home,14)
 act(p,{op:'place',n:1,yaw:0})
 act(p,{op:'place',n:3,yaw:Math.PI})
 check(c.jobs[0]&&[1,3].every(k=>c.built.some(b=>b.k===k)),'feed a helper and establish a farm and shelter')
 act(p,{op:'job',from:0,n:1})
 for(let i=0;i<4;i++){
 advance(30,()=>c.food>=5)
 act(p,{op:'hire'})
 }
 check(c.jobs[0]===4&&c.jobs[1]===1,'hire four workers supported by one farmer')
 act(p,{op:'project',n:5});act(p,{op:'autoBuild',n:5,enabled:true})
 for(let i=0;i<2400&&c.autoBuild;i++){
 if(p.hunger>40)act(p,{op:'eat'})
 advance(1)
 }
 check(c.completed===3&&c.hulls.some(b=>b.type===4)&&c.known.includes(5)&&!c.autoBuild,'workers supply and build the workshop, plane and rocket')
 act(p,{op:'orbit'});advance(20,()=>p.mode===4)
 if(p.mode===4)orbitCommand(p,{op:'flight'})
 check(p.space,'board and launch the crew rocket')
 orbitCommand(p,{op:'hull',cells:[[0,0,0,1,0],[0,0,1,2,2],[0,1,0,7,0]]})
 trackBelt()
 const rock=rocks[0],crystal=c.stock[4],reserve=rock.left
 // Meet the rock at its future position and match its tangential velocity.
 for(let frame=0;frame<=400;frame++){
 const angle=Math.PI*frame/200,d=(1-Math.cos(angle))*.5,v=Math.sin(angle)*Math.PI/20
 const path=[rock.x,rock.y+rock.r+6,rock.z],drift=[rock.vx,rock.vy,rock.vz]
 orbitCommand(p,{op:'pose',x:path[0]*d,y:path[1]*d,z:path[2]*d,face:0,velocity:path.map((n,i)=>n*v+drift[i]*d),pilot:true,q:[0,0,0,1]})
 if(frame===200){
 orbitCommand(p,{op:'mine',node:0,shipVersion:p.version})
 check(p.hold.length===3&&c.stock[4]===crystal,'keep asteroid ore aboard until delivery')
 }
 advance(.05)
 }
 check(p.piloting&&!p.hold.length&&rock.left===reserve-3&&c.stock[4]===crystal+3,tags[team]+' beach to asteroid delivery')
 }
 leave(p)
 }
 process.exit(0)
 }
 let p=player(0),b=player(0),c=crews[0];act(p,{op:'wake'});act(b,{op:'wake'})
 let first=player(5);act(first,{op:'wake'});let free=crews[5]
 act(first,{op:'gather',island:5,node:1})
 check(islands[5].empty[1]>0&&!islands[5].empty[0]&&free.stock[0]===3,'exact click')
 first.harvest=0;act(first,{op:'gather',island:8,node:3});check(!islands[8].empty[3],'reject far click')
 act(first,{op:'fish'});check(free.food>0&&!free.built.length,'unrestricted beach')
 free.food=12;act(first,{op:'helper'});act(first,{op:'place',n:0,delegate:true,yaw:Math.PI/2,turn:1})
 check(free.sites[0]?.r===Math.PI&&Math.abs(free.sites[0].x-first.x-2.6)<.01,'use preview bearing and quarter turn')
 check(free.sites.length===1&&free.stock[0]===0&&!free.built.length,'paid crew blueprint')
 for(let i=0;i<230;i++)step(.05)
 check(free.built.length===1&&free.completed===1&&!free.sites.length,'helper built campfire')
 free.stock=[16,10,10,10,10];act(first,{op:'research',n:2});check(!free.known.length,'sail before engine')
 act(first,{op:'research',n:1,delegate:true});act(first,{op:'research',n:1})
 check(free.stock[0]===8&&!free.known.length,'crew reserves raft cost once')
 for(let i=0;i<410;i++)step(.05)
 check(free.known[0]===1&&free.tech===1,'worker made sailing raft')
 const raft=free.hulls[0]
 Object.assign(first,{x:raft.x,y:raft.y,z:raft.z})
 act(first,{op:'vehicle',n:1});check(first.mode===1&&first.kit.sail,'sail raised on boarding')
 const berthX=first.x,berthZ=first.z
 for(let i=0;i<400;i++)step(.05)
 check(first.tied&&first.x===berthX&&first.z===berthZ,'raised sail stays moored while fitting out')
 act(first,{op:'move',keys:'w',yaw:0})
 for(let i=0;i<8;i++)step(.05)
 check(!first.tied&&distance(first,{x:berthX,z:berthZ})>.1,'throttle casts off without an extra command')
 const budget=free.stock[0],fit=(n,before)=>act(first,{op:'refit',id:raft.id,n,before})
 fit(1,0);check(!raft.rig,'no refitting while under way')
 act(first,{op:'action',action:'anchor'})
 const anchored={x:first.x,z:first.z}
 act(first,{op:'move',keys:'w',yaw:0});step(.05)
 check(first.kit.anchor&&distance(first,anchored)<.001,'throttle does not weigh a manually dropped anchor')
 fit(1,0);fit(1,0);fit(2,1);fit(4,3);fit(128,7)
 check(raft.rig===7&&free.stock[0]===budget-7&&mass(first)===324,'rig adds 64 kg and stale orders cost nothing')
 act(first,{op:'saveRaft',id:raft.id,n:7})
 fit(4,7);fit(1,3);fit(2,2)
 check(!raft.rig&&free.stock[0]===budget,'salvage returns exact timber')
 const print=(n,revision)=>act(first,{op:'printRaft',rig:7,n,revision})
 free.stock[0]=0;print(2,0);dispatchRaft(free)
 check(!free.sites.length&&free.hands.some(w=>w.supply?.kind===0),'assign timber gathering for a saved raft')
 {
 const apprentice=structuredClone(free),forest=structuredClone(islands)
 apprentice.stock[0]=0;apprentice.hands=[];apprentice.food=10
 const start=forest[5].ore
 for(let i=0;i<10000&&apprentice.raftOrder;i++){
 labor(apprentice,.05,t+i*.05,forest,gatherAt,beachHeight,[apprentice])
 if(i%20===0&&apprentice.raftOrder)dispatchRaft(apprentice,forest,t+i*.05)
 }
 check(!apprentice.raftOrder&&apprentice.hulls.length===3&&apprentice.hulls.slice(1).every(b=>b.rig===7)&&start-forest[5].ore===30+apprentice.stock[0]+apprentice.hands.reduce((n,w)=>n+(w.load||0),0),'one beach helper harvests and accounts for all timber in two matching rafts')
 }
 free.stock[0]=30;dispatchRaft(free)
 check(free.stock[0]===15&&free.sites[0].rig===7,'reserve only one fitted raft after original changes')
 print(0,1);print(0,1)
 check(free.stock[0]===30&&!free.sites.length&&!free.raftOrder,'cancel returns timber exactly once')
 print(2,2);dispatchRaft(free)
 for(let i=0;i<400&&free.raftOrder;i++)labor(free,.05,t,islands,gatherAt,()=>2,crews)
 check(!free.raftOrder&&free.stock[0]===30&&free.hulls.length===1&&free.raftStatus.includes('blocked'),'landlocked launch stops the batch and restores timber')
 free.stock[0]=budget
 act(first,{op:'research',n:2});check(free.known[1]===2,'motorboat craft')
 free.mill.coal=2;free.parts.quartz=2;act(first,{op:'refine',n:6})
 for(let n=0;n<6;n++)act(first,{op:'refine',n})
 check(free.parts.CPU===2&&free.parts.wafer===2&&free.mill.steel===1,'instant hand refining from quartz and iron')
 leave(first)
 act(p,{op:'vote',n:b.id});act(b,{op:'vote',n:b.id});check(c.leader===b.id,'election')
 act(p,{op:'policy',n:2});check(c.policy===0,'role checks')
 act(b,{op:'treaty',n:1});check(crews[1].treaties.includes(0),'treaty')
 for(let i=0;i<5;i++){
 let start=islands[[0,8,24,48,80][i]]
 p.x=start.x;p.z=start.z;p.y=1.6
 for(let j=0;j<12;j++){Object.assign(p,gatherAt(start,j));act(p,{op:'gather'});for(let q=0;q<11;q++)step(.05)}
 if(i===3){
 c.built.push({k:12,x:0,z:0,source:0})
 Object.assign(p,gatherAt(start,18));p.y=beachHeight(start,p.x,p.z)
 act(p,{op:'gather',island:start.id,node:18});check(c.mill.coal===3,'coal vein')
 p.harvest=0;Object.assign(p,gatherAt(start,22));p.y=beachHeight(start,p.x,p.z)
 act(p,{op:'gather',island:start.id,node:22});check(c.parts.quartz===3,'mine white quartz')
 c.mill.coal+=3;for(let j=0;j<6;j++)economy();check(c.mill.steel>=6,'coal and iron to steel')}
 act(p,{op:'research'});check(c.tech===i+1,tech[i+1])
 }
 let enemy=player(2);crews[2].tech=5;orbitCommand(enemy,{op:'flight'})
 orbitCommand(p,{op:'flight'});enemy.z=-8;p.next=t;orbitCommand(p,{op:'salvo',dx:0,dy:0,dz:-1})
 check(enemy.shield===88,'ship damage')
 p.next=t;orbitCommand(p,{op:'salvo',patrol:'patrol-1-0',dx:0,dy:0,dz:-1})
 check(enemy.shield===88,'patrol auto-aim cannot hit intervening pilot')
 enemy.docked=true;enemy.recharge=t-1;spaceBattle(.1)
 check(enemy.shield>88,'docked shield recharge')
 enemy.docked=false;enemy.shield=88
 c.treaties.push(2);p.next=t;orbitCommand(p,{op:'salvo',dx:0,dy:0,dz:-1});check(enemy.shield===88,'allied protection');leave(enemy);p.next=t
 const captain=player(6),team=crews[6]
 act(captain,{op:'wake'})
 team.robots=5
 act(captain,{op:'project',n:5})
 act(captain,{op:'autoBuild',enabled:true,n:5})
 const workUntil=(seconds,done)=>{
 for(let i=0;i<seconds*20&&!done();i++)step(.05)
 if(!done())console.log(team.known,team.dispatch,team.stock,team.hands.map(w=>[w.task,w.source,w.load,w.supply]))
 return done()
 }
 check(workUntil(100,()=>team.known.includes(1)),'crew gathers timber and launches first raft')
 check(workUntil(50,()=>team.dispatch?.includes('Claim'))&&!team.stock[1],'unclaimed mine blocks automatic orders')
 for(const i of [9,25,49,81])islands[i].owner=6
 check(workUntil(300,()=>team.hands.some(w=>w.boat&&w.load&&w.kind===1)),'physical iron return trip')
 const state=JSON.parse(JSON.stringify(team))
 Object.assign(team,state)
 check(workUntil(1800,()=>team.known.includes(5)&&!team.autoBuild),'saved workers sail, forge and finish rocket project')
 check(team.hulls.map(b=>b.type).join(',')==='1,4,5'&&team.completed===4,'raft, workshop, plane and rocket paid once')
 // The CPU planner hands its workers to a tribe project without
 // abandoning a loaded boat or consuming its cargo twice.
 team.stock=[4,6,0,0,0];team.mill.coal=1;team.parts.quartz=2
 team.robots=1
 act(captain,{op:'chips',revision:0,target:6})
 check(workUntil(360,()=>team.hands.some(w=>w.boat&&w.load===2&&w.kind===2)),'CPU worker sails home with two copper')
 act(captain,{op:'project',n:2})
 act(captain,{op:'autoBuild',enabled:true,n:2})
 for(const k of [27,28,29,30,31,32,24,24,24,24,24,24,24,24])team.built.push({x:0,z:0,source:6,k})
 check(team.autoBuild&&workUntil(360,()=>team.known.includes(2)),'finish motorboat during CPU order')
 check(team.stock[2]===2&&team.parts.quartz===2&&team.parts.CPU===0,'project pauses line and preserves copper cargo')
 check(workUntil(60,()=>team.parts.CPU===6)&&team.stock[2]===0&&team.parts.wafer===1,'CPU automation resumes after construction')
 act(captain,{op:'chips',revision:1,target:0})
 team.stock.fill(0);team.robots=5;team.mill.steel=team.mill.coal=team.mill.fuel=0
 for(const part of Object.keys(team.parts))team.parts[part]=0
 team.built.push({k:12,x:0,z:0,source:6})
 const factory=yards[team.id],design=[[0,0,0,1,0],[0,0,1,2,2],[1,0,0,7,0]]
 orbitCommand(captain,{op:'flight'})
 orbitCommand(captain,{op:'hull',cells:design})
 orbitCommand(captain,{op:'pose',pilot:true,x:2,y:20,z:0,face:0,q:[0,0,0,1]})
 orbitCommand(captain,{op:'batchShips',version:captain.version,revision:0,node:1,count:2,role:'cargo'})
 check(factory.batch?.left===2&&!factory.ships.length,'two ship orders wait without charging empty stores')
 orbitCommand(captain,{op:'replace',enabled:true})
 leave(captain)
 check(workUntil(720,()=>factory.ships.length===2&&!factory.ships[1].build),'robots gather, smelt and supply two haulers after the pilot leaves')
 check(!factory.batch&&factory.plans.length===2&&factory.ships.every(s=>s.plan.capacity===6),'queued hull copies retain cargo bays')
 check(workUntil(120,()=>factory.delivered>=6),'automated convoy delivers asteroid cargo')
 const sunk=factory.ships[0].id
 factory.ships[0].hp=0
 check(workUntil(480,()=>factory.lost===1&&factory.ships.length===2&&factory.ships.every(s=>s.id!==sunk)),'island workers supply automatic replacement after fleet loss')
 const sailor=player(5);sailor.awake=true
 const trial=(rig,heading,keys,hz)=>{
 Object.assign(raft,{rig,x:0,y:.34,z:0,r:heading})
 Object.assign(sailor,{x:0,y:.34,z:0})
 check(board(sailor,raft),'board test raft')
 for(let i=0;i<hz*2;i++){
 if(i%(hz/4)===0)act(sailor,{op:'move',keys,yaw:heading})
 step(1/hz)
 }
 const result={run:-sailor.z,slip:Math.abs(sailor.z),turn:sailor.bearing}
 releaseHull(sailor)
 return result
 }
 for(const hz of [60,120,240]){
 check(trial(1,0,'w',hz).run>trial(0,0,'w',hz).run*1.15,hz+' Hz faster downwind with wing sail')
 check(trial(3,Math.PI/2,'w',hz).slip<trial(1,Math.PI/2,'w',hz).slip*.8,hz+' Hz centerboard cuts leeway')
 check(trial(4,0,'wd',hz).turn>trial(0,0,'wd',hz).turn*1.1,hz+' Hz rudder increases turning authority')
 }
 leave(sailor)
 for(let i=0;i<500;i++)player(i%8)
 orbitCommand(p,{op:'flight'});trackBelt();Object.assign(p,pos(rocks[0].x,rocks[0].z),{y:rocks[0].y,positioned:true,docked:false,last:t,velocity:[rocks[0].vx,rocks[0].vy,rocks[0].vz]});let v=c.stock[4];orbitCommand(p,{op:'mine'});check(c.stock[4]===v&&p.hold.length===3,'space mining reserves ore until delivery')
 restoreOre(p)
 for(let p of players.values()){p.awake=true;p.patches=!!(p.id%2);peers.set(p.id,{bufferedAmount:0,send:()=>{},sendFrame:()=>true})}
 let begin=Date.now();for(let i=0;i<200;i++){step(.05);if(i%2===0)broadcast()}
 console.log(players.size,'simulated players, 200 ticks',Date.now()-begin,'ms')
 process.exit(0)
}
let host=process.env.RIDGE_BIND||'127.0.0.1',port=Number(process.env.RIDGE_PORT||(personal?8946:8945))
if(personal)host='127.0.0.1'
if(host==='lan')host=Object.values(networkInterfaces()).flat().find(a=>a.family==='IPv4'&&a.address.startsWith('192.168.'))?.address||'127.0.0.1'
const threaded=process.env.RIDGE_SOCKET_THREAD===undefined?!personal:process.env.RIDGE_SOCKET_THREAD==='1'
function connect(sock,url,profile){
 if(players.size>=512){sock.close(1008);return}
 const p=resume(profile)
 const options=new URL(url,'http://x').searchParams
 p.sparse=options.get('patch')==='4';p.roster=p.sparse||options.get('patch')==='3';p.short=p.roster||options.get('patch')==='2';p.patches=options.has('patch');p.fastOrbit=options.has('orbit');p.compressFleet=options.get('orbit')==='4';p.fleetDiff=p.compressFleet&&options.get('fleet')==='2';p.deltaOrbit=p.compressFleet||options.get('orbit')==='3';p.compactOrbit=p.deltaOrbit||options.get('orbit')==='2';peers.set(p.id,sock)
 if(!personal&&options.get('flow')==='1'&&(p.sparse||p.compressFleet))sock.flow={acked:0,pending:0}
 trackBelt()
 sock.send(JSON.stringify({flowControl:!!sock.flow,id:p.id,resumed:!!p.resumed,awake:p.awake,saved:!!p.profile,yaw:p.face,islands,resources,tech,recipes,rocks,personal,motionHz,orbitHz,pilotPose:1,jetPose:1,controls:1,reach,prereq,stages,actions:list}))
 let n=0,receipts=0
 sock.on('message',(data,binary)=>{
 if(!sock.open||players.get(p.id)!==p)return
 if(binary&&data.length===2){
 if(!sock.flow||(!threaded&&++receipts>32))return
 const seq=data[0]|data[1]<<8,advance=(seq-sock.flow.acked)&65535
 if(advance&&advance<=sock.flow.pending){sock.flow.acked=seq;sock.flow.pending-=advance}
 return
 }
 if(!threaded&&++n>96)return
 if(binary){
 if(p.space){const pose=readPilotPose(data);if(pose)orbitCommand(p,pose)}
 else{const m=readControls(data);if(m)act(p,m)}
 return
 }
 try{let m=JSON.parse(data);if(m.op==='flight'||p.space){if(!p.space)remember(p);orbitCommand(p,m)}else if(m.op==='orbit'&&p.mode===4&&crews[p.crew].tech>=5){sock.send('{"launch":true}')}else act(p,m)}catch{}
 })
 sock.on('close',()=>{
 leave(p)
 if(!players.size){
 checkpoint()
 if(process.env.RIDGE_CLASS_PROBE==='disposable'&&process.connected)process.send('empty',()=>{})
 }
 })
 // The socket worker applies the input limit before forwarding messages.
 if(!threaded){
 const timer=setInterval(()=>{n=receipts=0},1000)
 sock.once('close',()=>clearInterval(timer))
 }
}
// Monotonic deadlines avoid rounding 16.67 ms to 16 ms. Coalesce overdue packets.
const period=1000/tickHz
let deadline=performance.now()+period
const timings=process.env.RIDGE_PROFILE?{steps:0,physics:0,broadcast:0,motion:0,overruns:0}:null
const profileStart=performance.now()
function pulse(){
 const now=performance.now()
 if(!players.size)deadline=now+period
 else if(now>=deadline){
 let full=false,move=false,orbitDue=false,saveDue=false
 for(let i=0;i<tickHz/10&&now>=deadline;i++){
 step(1/tickHz);if(timings)timings.steps++;deadline+=period;counter++
 full ||= counter%(tickHz/10)===0
 orbitDue ||= counter%(tickHz/orbitHz)===0
 move ||= counter%(tickHz/motionHz)===0
 saveDue ||= counter%(tickHz*10)===0
 }
 if(now>=deadline){deadline=now+period;if(timings)timings.overruns++}
 const afterStep=timings?performance.now():0
 if(seatsChanged){seatsChanged=false;full=true}
 if(full)broadcast()
 else if(move){motionOnly();if(orbitDue)orbitMotion()}
 if(timings){
 timings.physics+=afterStep-now
 if(full||move)timings[full?'broadcast':'motion']+=performance.now()-afterStep
 }
 if(saveDue)checkpoint()
 }
 // A late tick still yields to socket I/O without an extra timer delay.
 const wait=deadline-performance.now()
 if(wait<=0)setImmediate(pulse)
 else setTimeout(pulse,Math.ceil(wait))
}
pulse()
function shutDown(){
 if(timings)console.log('Server ms',JSON.stringify({...timings,elapsed:performance.now()-profileStart,cpu:process.cpuUsage()}))
 checkpoint();process.exit(0)
}
process.on('SIGTERM',shutDown)
if(process.env.RIDGE_CLASS_PROBE==='disposable'&&process.send){
 process.once('disconnect',shutDown)
 setTimeout(shutDown,181000).unref()
}
listenWorld({host,port,personal,cookieName,days30,threaded},port=>{
 process.send?.({port,host});console.log('Ridgeworks on http://'+host+':'+port+'/')
},connect,()=>{if(players.size)checkpoint()})
