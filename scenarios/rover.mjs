import assert from 'node:assert/strict'
import {combinePlan,tipperPlan,unloadRover,loadRover,twinPlan,reaperPlan,cutDeposit,switchPlan,driveRover,roverObstacles,roverSpec,trailPlan} from '../rules/rover.mjs'
const make=n=>({hull:{bins:[n],design:roverSpec(trailPlan())},y:2,x:0,z:0,pitch:0,roll:0,vx:0,vy:0,vz:0,bearing:0,spin:0})
const flat=()=>2,clear=()=>false
for(const hz of [60,120,240]){
 const q=make(0),b=q.hull,feedback={},plan=twinPlan()
 b.design=roverSpec(plan,feedback)
 assert.ok(b.design,feedback.reason)
 assert.deepEqual(roverSpec(b.design.cells),b.design)
 assert.equal(b.design.iron,14)
 assert.ok(!roverSpec(plan.slice(0,-2)),'both shafts need output blocks')
 const c={id:0,gov:{levy:false,vault:[0]}},a={owner:0,tier:0,empty:{},ore:50}
 const nodes=(_,i)=>({x:i>1?20:i?1.7:-1.7,z:-2.1})
 let t=0
 function run(seconds){
 for(let i=0;i<hz*seconds;i++){
 t+=1/hz
 driveRover(q,1/hz,0,0,flat,clear)
 cutDeposit(q,c,a,t,1/hz,flat,nodes)
 }}
 run(1)
 assert.equal(a.ore,50)
 b.switchOn=true
 run(1)
 assert.deepEqual([b.drumSpeed,b.tools[0].drumSpeed],[2.6,-2.6])
 assert.equal(b.bins[0],24)
 assert.equal(a.ore,26)
 q.kit={}
 park(q,2)
 assert.deepEqual([b.drumSpeed,b.tools[0].drumSpeed],[0,0])
 // Leave only the starboard motor on Always. No harvest through a stalled shaft.
 const right=plan.find(row=>row[3]===3&&row[0]>0)
 right[7]=[]
 Object.assign(q,make(0))
 q.hull=b;b.design=roverSpec(plan);b.bins=[0];b.switchOn=false;a.empty={}
 run(1)
 assert.deepEqual([b.drumSpeed,b.tools[0].drumSpeed],[0,-2.6])
 assert.equal(a.ore,14)
 assert.ok(a.empty[1]&&!a.empty[0])
 // Offset the drives along Z so both tips can contact a single outcrop.
 const shared=trailPlan()
 shared.push([0,2,1,13],[0,2,2,13],[-1,1,-2,0],[-1,1,-3,3,1],[0,1,-3,0],
 [-1,1,-4,0],[-1,2,-4,0],[0,2,-4,0],[1,2,-4,0],[1,1,-4,3,1],[2,1,-4,0])
 b.design=roverSpec(shared,feedback)
 assert.ok(b.design,feedback.reason)
 b.bins=[0];a.empty={}
 for(let i=0;i<hz;i++){
 driveRover(q,1/hz,0,0,flat,clear)
 cutDeposit(q,c,a,t+=1/hz,1/hz,flat,(_,j)=>({x:j?20:.7,z:-2.45}))
 }
 assert.equal(a.ore,2)
 assert.equal(b.bins[0],12)
 console.log('PASS',hz,'Hz twin drives, independent wiring, simultaneous cutting and shared ore limit')
}
const p=make(0)
p.y=2.3;p.vy=-4
driveRover(p,1/60,1,1,flat,clear)
assert.ok(p.vy < -4&&p.z===0&&p.spin===0)
function drift(hz){
 const jump=make(0)
 Object.assign(jump,{y:8,vx:3,vz:-4,spin:2})
 for(let i=0;i<hz/2;i++)driveRover(jump,1/hz,1,1,flat,clear)
 assert.ok(Math.abs(jump.bearing-1)<1e-8&&jump.y>6)
 assert.ok(Math.abs(4*jump.vx+3*jump.vz)<1e-8,'free spin cannot redirect a jump')
 const skid=make(0)
 for(let i=0;i<hz;i++)driveRover(skid,1/hz,0,0,flat,clear)
 skid.vx=8
 driveRover(skid,1/hz,1,1,flat,clear)
 const drag=1+.46/hz
 assert.ok(Math.hypot(skid.vx*drag-8,skid.vz*drag)*hz<=1.1*9.82,'shared friction budget')
 for(let i=1;i<hz/4;i++)driveRover(skid,1/hz,1,1,flat,clear)
 assert.ok(skid.x>1&&skid.vx>3&&skid.vx<7&&skid.roll<0)
 return skid.x
}
const reference=drift(240)
for(const hz of [60,120])assert.ok(Math.abs(drift(hz)-reference)<.05)
console.log('PASS airborne momentum, friction circle, lateral load transfer and skid convergence')
function sway(high,load=0){
 const q=make(load)
 const plan=trailPlan()
 plan.push([0,2,1,high?0:13],[0,3,1,high?13:0])
 q.hull.design=roverSpec(plan)
 for(let i=0;i<240;i++)driveRover(q,1/120,0,0,flat,clear)
 q.vx=5
 for(let i=0;i<12;i++)driveRover(q,1/120,0,0,flat,clear)
 return Math.abs(q.roll)
}
assert.ok(sway(true)>sway(false),'raising the same ballast increases roll')
assert.ok(sway(false,24)>sway(false),'roof cargo increases roll')
for(const hz of [60,120,240]){
 const plan=reaperPlan(),q=make(0),feedback={},b=q.hull
 b.design=roverSpec(plan,feedback)
 assert.ok(b.design,feedback.reason)
 assert.deepEqual(roverSpec(b.design.cells),b.design)
 assert.ok(!roverSpec([...plan,[0,1,-2,0]]),'side weld jams drum')
 assert.ok(!roverSpec(plan.slice(0,-2)),'motor needs a load')
 const a={id:0,tier:0,owner:1,ore:30,empty:{}},c={id:0,treaties:[],gov:{levy:true,vault:[0]}}
 let t=0,hit={x:.25,z:-2.1},harvest=0
 const run=n=>{
 for(let i=0;i<n;i++){
 t+=1/hz
 driveRover(q,1/hz,0,0,flat,clear)
 harvest+=cutDeposit(q,c,a,t,1/hz,flat,(_,j)=>j?{x:20,z:20}:hit)
 }}
 run(hz)
 assert.equal(b.phase,0)
 b.switchOn=true;run(hz)
 assert.ok(b.phase<0&&b.drumSpeed===-2.6)
 assert.equal(harvest,0,'no treaty')
 c.treaties=[1];run(Math.floor(hz*.3))
 assert.ok(b.cut>0&&harvest===0)
 hit.z=2.1;run(hz)
 assert.equal(b.cut,0,'contact lost')
 hit.z=-2.1;run(hz*2)
 assert.deepEqual([harvest,a.ore,c.gov.vault[0],b.bins[0]],[12,18,3,9])
 b.switchOn=false;run(hz)
 assert.equal(b.drumSpeed,0)
 const motor=plan.find(row=>row[3]===3)
 plan.push([0,2,-1,16])
 motor[6]=true;motor[7]=['0,2,-1']
 q.hull={design:roverSpec(plan),switchOn:true,bins:[0]}
 for(let i=0;i<hz;i++)driveRover(q,1/hz,0,0,flat,clear)
 assert.equal(q.hull.drumSpeed,2.6)
 console.log('PASS',hz,'Hz powered harvester, contact, switch wiring, treaty and shared depletion')
}
const aircraft={x:0,y:12,z:-1}
const crews=[{built:[],hulls:[aircraft]}]
assert.ok(!roverObstacles(p,crews)(0,-.1))
aircraft.y=2
assert.ok(roverObstacles(p,crews)(0,-.1))
assert.ok(!roverObstacles(p,crews)(0,.1))
function drive(load,hz){
 const rider=make(load)
 for(let i=0;i<3*hz;i++)driveRover(rider,1/hz,i>=hz?1:0,0,flat,clear)
 return rider
}
for(const hz of [60,120,240]){
 const q=make(0),plan=switchPlan()
 q.hull.design=roverSpec(plan)
 assert.deepEqual(roverSpec(q.hull.design.cells),q.hull.design)
 const run=(seconds,turn=0)=>{for(let i=0;i<hz*seconds;i++)driveRover(q,1/hz,1,turn,flat,clear)}
 run(1,1)
 assert.equal(q.hull.powered,0);assert.equal(q.spin,0);assert.equal(q.z,0)
 const inventory={parts:{CPU:1},mill:{boards:1}}
 assert.match(setHauling(q.hull,inventory,true),/wheel power/)
 assert.equal(inventory.parts.CPU,1)
 q.hull.switchOn=true;run(1)
 assert.equal(q.hull.powered,6);assert.ok(q.z<-1)
 q.hull.switchOn=false;run(2)
 assert.ok(Math.abs(q.vz)<.01)
 const wheel=plan.find(row=>row[3]===4)
 wheel[7]=['unknown'];assert.ok(!roverSpec(plan))
 wheel[7]=[]
 q.hull={bins:[0],design:roverSpec(plan)}
 run(1)
 assert.ok(q.spin>0)
 const sensor=switchPlan()
 sensor.at(-2)[3]=8
 q.hull={bins:[0],design:roverSpec(sensor)}
 run(.5);assert.equal(q.hull.powered,0)
 for(let i=0;i<hz;i++)driveRover(q,1/hz,1,0,flat,Object.assign(()=>false,{detect:()=>true}))
 assert.equal(q.hull.powered,6)
 console.log('PASS',hz,'Hz switch, braking, differential steering, wiring validation and proximity')
}
const empty=drive(0,120),loaded=drive(24,120)
assert.ok(empty.z<loaded.z-3&&loaded.z<-4&&loaded.y<empty.y)
assert.ok(Math.abs(loaded.z-drive(24,60).z)<.12)
assert.ok(!roverSpec([...trailPlan(),[0,4,0,13]]))
assert.ok(!roverSpec([...trailPlan(),[0,2,0,1]]))
console.log('PASS airborne suspension, overhead flight, escape overlap, cargo inertia and 60/120 Hz agreement')

import {haul,setHauling,loadSize} from '../rules/rover.mjs'
import {board,park} from '../rules/vehicles.mjs'
for(const hz of [60,120,240]){
 const q=make(0),plan=tipperPlan(),feedback={}
 let b=q.hull
 b.design=roverSpec(plan,feedback)
 assert.ok(b.design,feedback.reason)
 assert.equal(b.design.capacity,36)
 assert.deepEqual(roverSpec(b.design.cells),b.design)
 assert.ok(!roverSpec(plan.filter(r=>r[3]!==14)))
 assert.ok(!roverSpec([...plan,[0,2,0,0]]))
 const heavy=tipperPlan()
 heavy.at(-1)[3]=13
 assert.ok(roverSpec(heavy).capacity<36,'longer moment arm reduces payload')
 const a={id:1,owner:0,tier:1,x:0,z:20,radius:25,ore:72,empty:{}}
 const c={id:0,stock:[0,0],gov:{levy:false,vault:[0,0]},hulls:[b],built:[]}
 b.bins=[0,0]
 const run=n=>{for(let i=0;i<n;i++)driveRover(q,1/hz,0,0,flat,clear)}
 for(let node=0;node<3;node++)assert.equal(loadRover(b,c,a,node,0),12)
 run(hz)
 assert.equal(unloadRover(q,c,a),0)
 b.switchOn=true;run(Math.floor(hz/3))
 assert.ok(b.tilt>0&&b.tilt<.5)
 assert.equal(unloadRover(q,c,a),0)
 q.hull=b=JSON.parse(JSON.stringify(b))
 run(hz*2)
 assert.ok(Math.abs(b.tilt-Math.PI/3)<.01)
 q.vx=3;assert.equal(unloadRover(q,c,a),0);q.vx=0
 assert.equal(unloadRover(q,c,a),36)
 assert.equal(unloadRover(q,c,a),0)
 assert.equal(c.wharves[1],36)
 assert.equal(loadRover(b,c,a,3,0),0)
 b.switchOn=false;run(2*hz)
 assert.equal(loadRover(b,c,a,3,0),12)
 const wired=tipperPlan(),motor=wired.find(r=>r[3]===3)
 wired.push([1,2,0,16]);motor[7]=['1,2,0']
 q.hull=b={design:roverSpec(wired),bins:[0,0],switchOn:true}
 run(hz*2);assert.ok(b.tilt>1)
 b={x:0,z:0,y:2,r:Math.PI,type:6,controller:true,design:roverSpec(plan),bins:[0,0],switchOn:false,tilt:0}
 c.hulls=[b];a.ore=36;a.empty={}
 setHauling(b,c,true)
 for(let i=0;i<80*hz&&!b.delivered;i++){
 haul(b,c,a,i/hz,1/hz,()=>2,(_,j)=>({x:j%2,z:14}),[c])
 assert.equal(a.ore+loadSize(b)+c.wharves[1],72)
 }
 assert.equal(b.delivered,36,'auto delivery '+b.job)
 assert.ok(b.tilt>.7)
 console.log('PASS',hz,'Hz tipper geometry, loaded hoist, save, wiring and automatic delivery')
}
for(const hz of [60,120,240]){
 const q=make(0),plan=combinePlan(),design=roverSpec(plan)
 assert.ok(design.auxiliary&&design.bed.wired&&design.drums.length===2)
 assert.deepEqual(roverSpec(design.cells),design)
 const a={id:1,owner:0,tier:1,x:0,z:20,radius:25,ore:36,empty:{}}
 const c={id:0,stock:[0,0],gov:{levy:false,vault:[0,0]},hulls:[],built:[]}
 const nodes=(_,i)=>({x:i>1?20:i?1.7:-1.7,z:-2.1})
 let b=q.hull,t=0
 b.design=design;b.bins=[0,0]
 function run(n){
 for(let i=0;i<hz*n;i++){
 t+=1/hz
 driveRover(q,1/hz,0,0,flat,clear)
 cutDeposit(q,c,a,t,1/hz,flat,nodes)
 }}
 run(1);assert.equal(loadSize(b),0)
 b.switchOn=true;run(1)
 assert.equal(loadSize(b),24)
 assert.ok(!b.lifting&&b.drumOn&&b.tools[0].drumOn)
 b.auxOn=true;run(.3)
 assert.ok(b.lifting&&!b.drumOn&&!b.tools[0].drumOn)
 assert.equal(unloadRover(q,c,a),0)
 q.hull=b=structuredClone(b)
 run(2)
 assert.equal(unloadRover(q,c,a),24)
 assert.equal(c.wharves[1],24)
 b.auxOn=false;run(2)
 assert.ok(b.tilt<.01&&b.drumOn&&b.tools[0].drumOn)
 b={x:0,z:0,y:2,r:Math.PI,type:6,controller:true,design,bins:[0,0],switchOn:true}
 c.hulls=[b];a.ore=36;a.empty={}
 assert.equal(setHauling(b,c,true),undefined)
 for(let i=0;i<120*hz&&!b.delivered;i++){
 haul(b,c,a,i/hz,1/hz,()=>2,(_,j)=>({x:j%2,z:14}),[c])
 assert.equal(a.ore+loadSize(b)+c.wharves[1],60)
 }
 assert.ok(b.delivered>0&&b.tilt>.7,'automatic combine '+b.job+' '+b.tilt+' '+loadSize(b))
 console.log('PASS',hz,'Hz dual input combine, twin harvest, wired unload, saved lift and auto route')
}
function routeTest(rate){
 const a={id:1,owner:1,x:0,z:0,tier:1,radius:25,ore:40,empty:{}}
 const b={...make(0).hull,bins:[0,0,0,0,0],id:1,type:6,x:0,y:2,z:-20,r:Math.PI,driver:0}
 const c={id:1,gov:{levy:true,vault:[0,0]},parts:{CPU:1},mill:{boards:0},stock:[0,0],hulls:[b],built:[{x:0,y:2,z:-10}]}
 assert.ok(setHauling(b,c,true));assert.equal(c.parts.CPU,1)
 c.mill.boards=1
 setHauling(b,c,true);setHauling(b,c,true)
 assert.ok(b.hauling&&b.controller&&!c.parts.CPU&&!c.mill.boards)
 let t=0,detour=0
 const run=n=>{
 for(let i=0;i<n*rate;i++){
 t+=1/rate
 haul(b,c,a,t,1/rate,(island,x,z)=>Math.hypot(x,z)<24?2:-1,(_,i)=>({x:i%2?2:-2,z:3}),[c])
 const d=Math.hypot(b.x,b.z+10)
 assert.ok(d>=2,'no driving through structures')
 detour=Math.max(detour,Math.abs(b.x))
 assert.equal(a.ore+c.stock[1]+loadSize(b)+c.gov.vault[1],40)
 }}
 c.built.push(...[0,1,2,3,4,5,6,7].map(i=>({x:Math.sin(i*Math.PI/4)*3,z:-20+Math.cos(i*Math.PI/4)*3,y:2})))
 run(3);assert.equal(b.job,'Road blocked');assert.equal(a.ore,40)
 c.built.length=1
 for(let i=0;i<40&&!loadSize(b);i++)run(1)
 assert.ok(loadSize(b)&&detour>2)
 const driver={id:8,x:b.x,y:b.y,z:b.z,kit:{}}
 assert.ok(board(driver,b)&&!b.hauling)
 assert.ok(setHauling(b,c,true))
 run(3);assert.equal(loadSize(b),9)
 park(driver,2);setHauling(b,c,true)
 for(let i=0;i<80&&c.stock[1]<18;i++)run(1)
 assert.ok(b.delivered>=18&&b.delivered===c.stock[1],'complete two drop-offs')
 a.owner=2;run(1);assert.equal(b.hauling,false)
 console.log('PASS',rate,'Hz autonomous detour, handoff, resumption, levy and repeated deliveries')
}
routeTest(60);routeTest(120)
for(const rate of [60,120,240]){
 const b={...make(0).hull,id:1,type:6,x:0,y:2,z:-20,r:0,hauling:true,design:roverSpec(reaperPlan())}
 const a={id:0,owner:0,x:0,z:0,radius:25,tier:0,ore:30,empty:{}}
 const c={id:0,gov:{levy:false,vault:[0]},stock:[0],hulls:[b],built:[]}
 let i=0
 const tick=()=>haul(b,c,a,++i/rate,1/rate,flat,(_,i)=>i?{x:20,z:2}:{x:3,z:-10},[c])
 while(i<rate*10)tick()
 assert.equal(a.ore,30,'controller cannot collect with an idle drum')
 b.switchOn=true
 while(!b.cut&&i<rate*22)tick()
 assert.ok(b.cut>0)
 setHauling(b,c,false)
 assert.ok(!b.drumSpeed&&!b.cut)
 b.controller=true;setHauling(b,c,true)
 while(!b.delivered&&i<rate*50)tick()
 assert.equal(b.delivered,12)
 assert.equal(a.ore,18)
 console.log('PASS',rate,'Hz automatic drum alignment, interlock, pause and delivery')
}
const delivery={...make(7).hull,id:1,type:6,x:0,y:2,z:-15.2,r:0,hauling:true}
const crew={id:0,built:[{x:0,y:2,z:-18}],hulls:[delivery],stock:[0]}
haul(delivery,crew,{owner:0,x:0,z:0,radius:25},1,1/60,flat,null,[crew])
assert.equal(crew.stock[0],7)
console.log('PASS unload within 5 m despite blocked approach')

const scout=[[0,1,0,1],[0,0,0,0],...[-1,1].flatMap(z=>[[0,0,z,0],[1,0,z,4,1,4],[-1,0,z,4,3,4,true]])]
assert.equal(roverSpec(scout).contacts.length,4)
assert.ok(!roverSpec([...trailPlan(),[2,1,1,0]]),'tyre intersects bodywork')
const narrow=[[0,1,0,1],[0,0,0,0],[0,0,-1,0],[-1,0,-1,4,3,4,true],[1,0,-1,4,1,4],
 ...[-2,-1,0,1,2].map(x=>[x,0,1,0]),[-3,0,1,4,3,4,true],[3,0,1,4,1,4]]
assert.ok(roverSpec(narrow))
const feedback={}
assert.ok(!roverSpec([...narrow,[0,1,-1,0],[0,2,-1,0],[1,2,-1,0],[2,2,-1,13],[3,2,-1,13],[3,3,-1,13],[3,4,-1,13]],feedback))
assert.match(feedback.reason,/wheelbase/)
assert.ok(!roverSpec([...trailPlan(),[1,0,0,0]]),'spring bypass weld')
assert.ok(!roverSpec(trailPlan().map(row=>row[3]===4?row.slice(0,6):row)),'wrong wheel direction')
function simulate(plan,steer=0){
 const q=make(0)
 q.hull.design=roverSpec(plan)
 for(let i=0;i<240;i++)driveRover(q,1/120,0,i>120?steer:0,flat,clear)
 return q
}
const offset=trailPlan(3).map(([x,y,z,...parts])=>[x+6,y+2,z-7,...parts])
assert.deepEqual(roverSpec(offset).contacts,roverSpec(trailPlan(3)).contacts)
const ballast=simulate([...trailPlan(),[1,2,1,13]])
assert.ok(ballast.roll<-.002&&ballast.pitch>.02,'off-centre mass compresses its corner')
assert.ok(simulate(trailPlan(4),1).spin<simulate(trailPlan(),1).spin,'longer wheelbase turns more slowly')
for(const n of [3,4]){
 const b={...make(0).hull,id:1,type:6,x:0,y:2,z:-20,r:Math.PI,driver:0,design:roverSpec(trailPlan(n)),hauling:true}
 const a={id:0,owner:0,x:0,z:0,tier:0,radius:25,ore:60,empty:{}}
 const c={id:0,gov:{levy:false,vault:[0]},stock:[0],hulls:[b],built:[]}
 let peak=0
 for(let i=0;i<3600&&!b.delivered;i++){
 haul(b,c,a,i/60,1/60,flat,(_,j)=>({x:0,z:-10+j%4}),[c])
 peak=Math.max(peak,loadSize(b))
 assert.equal(loadSize(b)+c.stock[0]+a.ore,60)}
 assert.equal(peak,n*12)
 assert.equal(c.stock[0],peak)
 console.log('PASS',n*2,'wheel automated pickup and return with',peak,'cargo')
}
