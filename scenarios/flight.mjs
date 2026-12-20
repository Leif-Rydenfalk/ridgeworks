// Test the actual game tick, physics, ship rendering graph and key bindings with no display.
import assert from 'node:assert/strict'
import {C,T,mergeGeometries,base,section,built,read} from './engine.mjs'
import {cruiseLimit,packPilotPose,readPilotPose,packFleet,expandFleet,unpackOrbit,isOrbitFrame} from '../rules/snapshot.mjs'
import {inflateSync as inflateFleet} from 'three/examples/jsm/libs/fflate.module.js'
import {deflateRawSync} from 'node:zlib'
{
 const f=packFleet({t:3,fleet:[[1,0,2,4,6,0,90,[0,0,0,1],3]],remaining:[1,2]})
 const zipped=Uint8Array.of(4,96,...deflateRawSync(f))
 assert.deepEqual(unpackOrbit(expandFleet(zipped.buffer,inflateFleet)),unpackOrbit(f.buffer))
 assert.equal(expandFleet(f.buffer,inflateFleet),f.buffer)
 console.log('PASS browser fleet decompression and uncompressed fallback')
}
import {beltRock,placeRock,systemLayout,surfaceSites,minerals} from '../rules/surface.mjs'
import {cranePlan,combinePlan,tipperPlan,roverSpec,switchPlan,evaluateGate,trailPlan} from '../rules/rover.mjs'
import {describe} from '../rules/orbital.mjs'
const source=read('src/orbit.js')
if(built.includes('id="game-source"'))assert.ok(built.includes(source),'stale orbit payload')
const shared=[section(base,'function lights','let sun=lights'),
 section(base,'const cube=','renderer.setSize(168'),
 section(base,'let seed=','let land='),
 section(base,'function stone','function pine')].join('\n')
const harness=`
const V=T.Vector3,pi=Math.PI,keys=new Set(),previewMat=new T.MeshBasicMaterial()
const innerWidth=1280,innerHeight=800,scenario='launch',location={host:'',hash:''}
const localStorage={getItem:()=>null,setItem(){}},toast=()=>{},resize=()=>{}
const fake=()=>({style:{},classList:{toggle(){}},append(){},insertAdjacentHTML(){},querySelector:()=>fake(),hidden:true,innerHTML:'',textContent:'',toDataURL(){}})
const document={createElement:fake,querySelector:fake,head:fake(),body:fake()},canvas=fake(),renderer={render(){},setSize(){}}
const uiNodes=new Map(),$=id=>{if(!uiNodes.has(id))uiNodes.set(id,fake());return uiNodes.get(id)}
let socket,reconnect
const sessionStorage=localStorage,WebSocket=class {constructor(){socket=this;this.readyState=1}send(){}},setTimeout=fn=>{reconnect=fn}
let onresize,onkeydown,onkeyup,onfocus,onblur,frame
const requestAnimationFrame=f=>frame=f
${section(base,'onkeyup=e=>',';onblur=')}
`
const scenario=`
 assert.equal(planets.length,12)
 for(let a of planets)for(let b of planets)if(a!==b){
 let gap=Math.hypot(Math.hypot(a.base.x-star.x,a.base.z)-Math.hypot(b.base.x-star.x,b.base.z),a.base.y-b.base.y)
 assert.ok(gap>a.r+b.r,'overlapping planetary paths')}
 console.log('PASS separated orbital paths')
 const run=n=>{for(let i=0;i<Math.round(n*120/90);i++)tick(1/120)}
 assert.ok(piloting)
 let messages=[]
 spaceID=5;orbitalWS={readyState:1,send:d=>messages.push(JSON.parse(d))}
 publishHull()
 const hull=messages[0].cells
 assert.ok(describe(hull))
 assert.equal(hull.length,ship.shapes.length)
 designs.set(7,{version:1,cells:hull})
 let remote=remoteModel(7,1)
 assert.equal(remote.children.length,hull.length)
 assert.equal(remote.children.filter(b=>b.position.lengthSq()===0).length,1)
 forget(7,remote)
 console.log('PASS replicated starter spacecraft',hull.length,'welded cells')
 flightSetting('circle');assert.equal(flightMode,'assist')
 keys.add(' ');run(260);keys.clear();run(150)
 let h=orbitalState(tv(ship.position),tv(ship.velocity)).height
 assert.ok(h>25,'launch altitude '+h)
 onkeydown({key:'r'});onkeyup({key:'r'})
 run(720)
 let a=orbitalState(tv(ship.position),tv(ship.velocity))
 assert.equal(flightMode,'coast','speed matching burn')
 assert.equal(ship.linearDamping,0)
 assert.ok(Math.abs(a.side.length()-a.circular)<3)
 const prediction=forecast(tv(ship.position),tv(ship.velocity),planetTime,30)
 assert.equal(prediction.points.length,181)
 assert.equal(prediction.impact,null)
 run(900)
 const error=tv(ship.position).distanceTo(prediction.points[60])
 assert.ok(error<2,'10-second free-flight prediction error '+error)
 console.log('PASS assisted launch, orbital burn, engine cutoff, 10-second flight error',error.toFixed(3),'m')
 let period=2*pi*(a.height+a.planet.r)/a.circular
 const initial=tv(ship.position)
 run(Math.round(period*90))
 assert.ok(tv(ship.position).distanceTo(initial)<10,'coasting orbit did not close')
 console.log('PASS full coast orbit',period.toFixed(1),'s, closure error',tv(ship.position).distanceTo(initial).toFixed(2),'m')
 assert.equal(forecast(vec(0,60,0),vec(0,-1,0),planetTime,40).impact,'Juniper')
 plotFlight(25000);assert.ok(trace.visible)
 onkeydown({key:'o'});onkeyup({key:'o'});run(1)
 assert.equal(flightMode,'assist')
 assert.ok(ship.linearDamping>0)
 ship.velocity.set(0,0,cruiseLimit+200);run(1)
 assert.ok(Math.abs(ship.velocity.length()-cruiseLimit)<.001)
 console.log('PASS connected velocity limit',cruiseLimit)
 const spare=new C.Body({mass:1,position:new C.Vec3(47,10,0)})
 items.push(spare);correctPosition([0,90,0]);assert.equal(spare.position.x,47);items.pop()
 assert.ok(core.m.position.distanceTo(vec(0,90,0))<.01)
 assert.equal(ship.velocity.length(),0)
 let landing=tv(terra.b.position).add(vec(0,terra.r+10,0))
 ship.position.copy(landing);alignClock(planetTime+2550)
 assert.ok(Math.abs(tv(ship.position).distanceTo(terra.b.position)-terra.r-10)<.001)
 console.log('PASS independent assembly correction and paused planet-relative position')
 ship.position.set(0,4,0);ship.velocity.setZero();normal.copy(up);aim.copy(front)
 const crystal={name:'Crystal',r:8,b:new C.Body({position:new C.Vec3(0,65,-315)}),crystal:true}
 for(const destination of [terra,planets.at(-1),crystal,home]){
 navigate(destination)
 for(let i=0;i<120*130&&trip;i++)tick(1/120)
 const gap=tv(ship.position).distanceTo(destination.b.position)-destination.r
 assert.ok(!trip&&Math.abs(gap-(destination.crystal?15:6))<3,destination.name+' gap '+gap+' stage '+trip?.stage)
 console.log('PASS guided arrival',destination.name,gap.toFixed(1),'m')
 if(destination===terra){
 pilot();assert.ok(hold&&!overhead&&jet)
 keys.add('w');run(55);keys.clear();run(60)
 assert.ok(closestVein(eye).d<7,'jetpack reaches deposit')
 const rest=eye.clone().sub(tv(terra.b.position))
 for(let i=0;i<720;i++){clockTarget=planetTime+.7;tick(1/120)}
 clockTarget=null
 assert.ok(eye.clone().sub(tv(terra.b.position)).distanceTo(rest)<.25,'clock correction keeps the hovering miner above the vein')
 assert.ok(tv(ship.position).sub(tv(terra.b.position)).distanceTo(hold.offset)<1,'unpiloted station keeping')
 orbitActive=true
 onkeydown({key:'y'});onkeyup({key:'y'})
 assert.equal(messages.at(-1).op,'surface')
 onkeydown({key:'u'});onkeyup({key:'u'})
 assert.equal(messages.at(-1).op,'drill')
 pilot();assert.ok(piloting&&!hold)
 orderShip('cargo')
 assert.deepEqual(messages.slice(-3).map(m=>m.op),['hull','pose','commission'])
 assert.ok(messages.at(-2).pilot)
 orbitActive=false
 console.log('PASS surface EVA, ore selection, hover and reboarding')
 }
 }
 location.host='test.invalid'
 connectedSpace()
 let packet=data=>socket.onmessage({data:JSON.stringify(data)})
 let hello={id:8,orbitHz:60,rocks:[{x:300,y:50,z:0,r:12}]}
 let fleetPacket={t:240,crystal:15,remaining:[22],yard:{count:0},fleet:[[8,0,0,2,0,0,100]]}
 packet({...hello,pilotPose:1,orbitHz:30})
 const outgoing=[]
 socket.send=value=>outgoing.push(value)
 spaceSend({op:'pose',x:2,y:3,z:4,face:0,docked:true,pilot:false})
 assert.ok(readPilotPose(outgoing.pop()).docked)
 assert.equal(orbitHz,30)
 const jetPose={op:'pose',x:2,y:3,z:4,face:0,docked:false,pilot:false,velocity:[17,0,3]}
 spaceSend(jetPose)
 assert.deepEqual(JSON.parse(outgoing.pop()),jetPose)
 packet({...hello,pilotPose:1,jetPose:1})
 spaceSend(jetPose)
 assert.deepEqual(readPilotPose(outgoing.pop()),jetPose)
 packet(hello);packet(fleetPacket)
 {
 const oldEye=eye.clone(),oldVelocity=vel.clone(),wasFlying=piloting
 piloting=false
 const offset=veins[0].g.position.clone().add(vec(0,5,0))
 eye.copy(tv(terra.b.position)).add(offset)
 packet({...fleetPacket,t:240.03})
 assert.equal(planetTime,240,'small clock differences stay smooth')
 packet({...fleetPacket,t:240.7})
 assert.equal(planetTime,240.7,'fleet clock correction while hovering')
 assert.ok(eye.distanceTo(trackAt(terra,240.7).add(offset))<.001)
 assert.ok(closestVein(eye).d<7,'fleet correction preserves mining range')
 packet(fleetPacket)
 eye.copy(oldEye);vel.copy(oldVelocity);piloting=wasFlying
 console.log('PASS fleet clock correction preserves miner position and reach')
 }
 const other=[9,0,3,4,5,0,100,null,0]
 packet({...fleetPacket,fleet:[...fleetPacket.fleet,other]})
 const yardBeforePose=sharedYard
 packet({orbitMotion:240.02,guards:[],ships:[[9,312,458,594,0,.3],[10,0,0,0,1,0]]})
 assert.deepEqual(remoteShips.get(9).to.toArray(),[3.12,4.58,5.94])
 assert.ok(!remoteShips.has(10)&&sharedYard===yardBeforePose&&spaceOre===15&&oreBodies[0].left===22)
 packet({orbitMotion:240.04,guards:[],ships:[[9,0,0,0,1,[0,0,0,1]]]})
 assert.equal(remoteShips.get(9).to.x,3.12,'newer layouts wait for a complete frame')
 assert.equal(orbitHz,60)
 console.log('PASS orbital motion preserves ship designs, yard and asteroid inventory')
 const sight=core.m.position.clone().add(vec(0,0,-45))
 const contact=['patrol-1-0',...sight.toArray(),36,spaceID,core.m.position.toArray(),1]
 packet({...fleetPacket,patrols:[contact]})
 glidePeers(.016,core.m.position)
 const foe=closePatrol(core.m.position)
 assert.ok(foe?.beam.visible&&foe.hp===36)
 packet({orbitMotion:240.05,ships:[],guards:[[contact[0],234,456,-111,18,0,null]]})
 assert.equal(foe.hp,18);assert.equal(foe.to.z,-1.11);assert.equal(foe.shot,null)
 packet({...fleetPacket,patrols:[contact]})
 const lumen=planets[2],pole=tv(lumen.b.position).addScaledVector(up,lumen.r+10)
 const opposite=tv(lumen.b.position).addScaledVector(up,-lumen.r-10)
 packet({...fleetPacket,patrols:[['patrol-1-0',...opposite.toArray(),36,0,null,1]]})
 assert.ok(!clearShot(pole,foe)&&!closePatrol(pole),'no targeting through Lumen')
 packet({...fleetPacket,patrols:[contact]})
 assert.equal(invaders.length,0)
 const beforeAim=aim.clone(),beforeVelocity=tv(ship.velocity)
 const focusKey=()=>{onkeydown({key:'x'});onkeyup({key:'x'})}
 const at=core.m.position.clone()
 if(!overhead)changeView()
 zoom=1800
 focusKey()
 assert.ok(overhead&&tracked===foe)
 orbitCamera(at,1/60)
 assert.ok(cam.position.distanceTo(at)>1450&&cam.position.distanceTo(at)<1800)
 const eased=cam.position.distanceTo(at)
 focusKey();orbitCamera(at,1/60)
 assert.ok(!tracked&&Math.abs(cam.position.distanceTo(at)-eased)<.001,'release holds distance')
 zoom=14;focusKey()
 function frameTarget(delta,center=at){
 foe.position.copy(center).add(delta);foe.to.copy(foe.position)
 for(let i=0;i<120;i++)orbitCamera(center,1/120)
 cam.updateMatrixWorld()
 for(const point of [center,foe.position]){
 const p=point.clone().project(cam)
 assert.ok(Math.abs(p.x)<.8&&Math.abs(p.y)<.8&&Math.abs(p.z)<1,'outside shot '+p.toArray()+' for '+delta.toArray())
 }
 assert.ok(tracked===foe)
 }
 frameTarget(vec(0,0,-45))
 frameTarget(vec(-130,12,72))
 frameTarget(vec(0,120,0),pole)
 assert.ok(cam.position.distanceTo(lumen.b.position)>lumen.r+1)
 const high=pole.clone().addScaledVector(up,260)
 frameTarget(vec(0,-210,0),high)
 // Sweep an entire vertical loop in continuous motion.
 for(let i=1;i<=600;i++){
 const angle=i*Math.PI/300
 const lastRotation=cam.quaternion.clone()
 foe.position.copy(high).add(vec(0,-210*Math.cos(angle),210*Math.sin(angle)))
 foe.to.copy(foe.position)
 orbitCamera(high,1/120);cam.updateMatrixWorld()
 assert.ok(cam.quaternion.angleTo(lastRotation)<.08,'abrupt camera rotation at '+i)
 const screen=foe.position.clone().project(cam)
 assert.ok(Math.abs(screen.x)<.82&&Math.abs(screen.y)<.82&&screen.z<1,'tracked target escaped at '+i)
 }
 assert.ok(beforeAim.equals(aim)&&beforeVelocity.equals(tv(ship.velocity)))
 const priorZoom=zoom
 canvas.onwheel({preventDefault(){},deltaY:-100})
 assert.ok(zoom<priorZoom&&tracked===foe)
 look(20,-30);assert.ok(!tracked)
 foe.to.copy(sight);foe.position.copy(sight)
 focusKey();assert.equal(tracked,foe)
 const closer=['patrol-2-0',...at.clone().add(vec(10,1,0)).toArray(),36,0,null,2]
 packet({...fleetPacket,patrols:[contact,closer]})
 assert.equal(closePatrol(at),foe,'hold target despite closer patrol')
 console.log('PASS orbit framing, pole crossings, surface clearance, free look and stable target selection')
 const sent=[]
 socket.send=d=>sent.push(JSON.parse(d))
 nextShot=0;overhead=true;shoot()
 assert.ok(!sent.some(d=>d.op==='salvo'))
 shoot(null,true)
 assert.ok(sent.some(d=>d.op==='salvo'&&d.patrol===contact[0]&&d.dz<-.99))
 packet(fleetPacket);assert.ok(!tracked&&!closePatrol(core.m.position))
 overhead=false
 console.log('PASS shared interceptor mesh, warning line, orbit-view cannon salvo and removal')
 const emptyMass=ship.mass
 ship.velocity.set(10,0,0)
 packet({payload:3,capacity:4})
 assert.equal(ship.mass,emptyMass+18)
 assert.ok(Math.abs(ship.velocity.x*ship.mass-10*emptyMass)<.001)
 packet({payload:0,capacity:4})
 assert.equal(ship.mass,emptyMass)
 console.log('PASS asteroid payload increases inertia and conserves pickup momentum')
 let before=ship.velocity.x
 packet({impulse:[ship.mass*2,0,0],version:publication})
 assert.ok(Math.abs(ship.velocity.x-before-2)<.0001)
 assert.ok(orbitActive&&oreBodies[0].g.visible)
 packet({payload:3,capacity:4,manifest:[0,2,0,1,0]})
 assert.equal(contents,'2 iron · 1 titanium')
 navigate(home)
 assert.ok(trip.delivery)
 socket.onclose()
 assert.ok(!trip&&!payload&&!contents)
 assert.equal(ship.mass,emptyMass)
 assert.ok(!orbitActive&&!oreBodies[0].g.visible&&!sharedYard&&reconnect)
 reconnect();packet(hello);packet(fleetPacket)
 assert.ok(oreBodies.length===1&&oreBodies[0].g.visible&&orbitActive)
 console.log('PASS correction, reconnect and single asteroid collider')
 const deposit=oreBodies[0],routeTarget=crystalTarget(deposit)
 deposit.r.path=beltRock(0).path
 positionBelt(planetTime)
 publishHull()
 navigate(routeTarget,true)
 assert.ok(!trip,'unconfirmed ship cannot start a sortie')
 packet({...fleetPacket,fleet:[[8,0,0,2,0,0,100,[0,0,0,1],publication]]})
 assert.ok(thrustBudget(4)<thrustBudget(0))
 const normalMass=dryMass
 dryMass=5000;navigate(routeTarget,true);dryMass=normalMass
 assert.ok(!trip,'automatic trip requires enough thrust to hover with cargo')
 navigate(routeTarget,true)
 keys.add('w');tick(1/120);keys.clear()
 assert.ok(!trip,'steering takes over')
 navigate(routeTarget,true)
 deposit.left=0;tick(1/120)
 assert.ok(!trip&&!payload,'empty asteroid cancels the outbound trip')
 deposit.left=22;ship.position.set(0,6,0);ship.velocity.setZero()
 navigate(routeTarget,true)
 for(let i=0;i<120*100&&trip?.stage!==3;i++)tick(1/120)
 assert.equal(trip?.stage,3)
 const orbitRock=beltRock(0,planetTime)
 assert.ok(deposit.g.position.distanceTo(vec(orbitRock.x,orbitRock.y,orbitRock.z))<.001)
 assert.ok(tv(deposit.b.position).distanceTo(deposit.g.position)<.001)
 assert.ok(ship.velocity.length()>12&&tv(ship.velocity).sub(tv(deposit.b.velocity)).length()<2)
 const requests=[]
 socket.send=d=>requests.push(JSON.parse(d))
 orbitalFrame(1e6,core.m.position)
 assert.ok(requests.some(m=>m.op==='mine'&&m.node===0&&m.shipVersion===publication))
 const original=tv(ship.velocity).multiplyScalar(ship.mass)
 const incoming=tv(deposit.b.velocity)
 packet({payload:3,capacity:4,pickup:incoming.toArray()})
 assert.ok(tv(ship.velocity).multiplyScalar(ship.mass).distanceTo(original.addScaledVector(incoming,18))<.001)
 console.log('PASS moving asteroid rendezvous, synchronized collider and momentum transfer')
 tick(1/120)
 assert.equal(trip.body,routeTarget)
 deposit.left=0;tick(1/120)
 assert.equal(trip.body,home,'partial load returns on depletion')
 for(let i=0;i<120*100&&trip?.stage!==4;i++)tick(1/120)
 assert.equal(trip?.stage,4,'wait for server confirmation')
 assert.ok(core.m.position.length()<45&&ship.velocity.length()<12)
 packet({payload:0,capacity:4});tick(1/120)
 assert.ok(!trip&&!payload)
 console.log('PASS steer to cancel, exhausted rock, automatic mining, partial return and bank confirmation')
 requests.length=0
 life=-10;tick(1/90)
 assert.ok(requests.some(m=>m.op==='abandon'),'reset cancels pending pickups before the next flight')
 assert.ok(!running&&!piloting&&!trip,'ship loss cancels guidance and resets safely')
 console.log('PASS surface warning, trajectory mesh and manual return to assisted control')
 orbitActive=false;life=100;homeView()
 function settle(weight,mode){
 example(5)
 for(let p of map.values())if(p.k===15)p.ch=mode
 if(weight)put(0,3,0,13)
 start();run(180)
 const slides=hinges.filter(h=>h instanceof Slide)
 assert.equal(slides.length,4)
 const travel=slides.map(h=>h.travel)
 console.log('Suspension',weight,mode,travel)
 assert.ok(travel.every(t=>t>.56&&t<.99))
 for(let h of slides){
 const d=h.bodyB.pointToWorldFrame(h.pivotB).vsub(h.bodyA.pointToWorldFrame(h.mount))
 assert.ok(d.cross(h.normal).length()<.01,'axle escaped rail')}
 const compression=1-travel.reduce((a,b)=>a+b,0)/4
 stop();assert.ok(!sim.constraints.some(h=>h instanceof Slide))
 return compression
 }
 const light=settle(false,2),loaded=settle(true,2),heavy=settle(true,3)
 assert.ok(loaded>light+.06&&heavy<loaded-.06)
 const bottom=settle(true,1)
 assert.ok(Math.abs(bottom-.42)<.015,'compression stop under overload')
 example(5);start();keys.add('arrowup');run(110);keys.clear()
 assert.ok(ship.position.z < -1,'suspended wheels drive forward')
 stop()
 for(const key of ['arrowup','arrowdown','arrowleft','arrowright']){
 example(5);start();run(90);keys.add(key);run(110);keys.clear()
 const facing=front.clone().applyQuaternion(ship.quaternion)
 console.log('Rover',key,ship.position.z,facing.x)
 if(key==='arrowup'||key==='arrowdown'){
 assert.ok(ship.position.z*(key==='arrowup'?-1:1)>1,'drive '+key)
 assert.ok(Math.abs(facing.x)<.05&&Math.abs(ship.position.x)<.1,'tracking '+key)}
 else assert.ok(facing.x*(key==='arrowleft'?-1:1)>.05,'turn '+key)
 stop()}
 example(5);start();run(100)
 const shocks=hinges.filter(j=>j instanceof Slide)
 ship.applyImpulse(new C.Vec3(0,105,0))
 let peak=0
 for(let i=0;i<60;i++){tick(1/120);peak=Math.max(peak,...shocks.map(j=>j.travel))}
 run(220)
 assert.ok(peak>1&&peak<1.41,'rebound '+peak)
 assert.ok(shocks.every(j=>Math.abs(j.travel-.872)<.04),'settled after bounce')
 stop()
 console.log('PASS independent wheel travel, ballast, heavy springs, rebound, powered drive and steering')
 for(const n of [6,7]){
 example(n);start();run(100);keys.add('arrowup');run(110);keys.clear()
 assert.equal(hinges.filter(h=>h instanceof Slide).length,(n-3)*2)
 assert.ok(ship.position.z < -1,'heavy vehicle drive '+n)
 stop()}
 console.log('PASS six and eight-wheel workshop drives')
 example(11);start();run(90)
 const hoistPart=map.get('-1,3,1')
 assert.ok(hoistPart.hoist&&hoistPart.joint)
 assert.ok(Math.abs(hoistPart.angle)<.06,'rest angle '+hoistPart.angle)
 sw=true;run(180)
 assert.ok(Math.abs(hoistPart.angle-Math.PI/3)<.06,'tilt angle '+hoistPart.angle)
 assert.ok(pos(map.get('0,3,-1')).y>pos(map.get('0,3,1')).y+1)
 sw=false;run(180)
 assert.ok(Math.abs(hoistPart.angle)<.06,'lowering '+hoistPart.angle)
 stop()
 console.log('PASS hinged cargo bed at rest, powered rise, end stop and return')
 example(13)
 const crane=stamp()
 loadPlan(crane);start();run(120)
 const swivel=map.get('0,1,0'),boom=map.get('0,3,0'),load=map.get('1,2,-3')
 assert.equal(hinges.length,2)
 assert.equal(swivel.joint.bodyB,boom.joint.bodyA)
 const beforeLift=pos(load)
 sw=true;run(240)
 console.log('Crane swivel',swivel.angle,boom.angle,pos(load).toArray())
 assert.ok(Math.abs(swivel.angle-pi/2)<.06&&Math.abs(boom.angle)<.06)
 assert.ok(pos(load).x<beforeLift.x-2)
 aux=true;run(200)
 console.log('Crane lift',swivel.angle,boom.angle,pos(load).toArray())
 assert.ok(Math.abs(swivel.angle-pi/2)<.06&&Math.abs(boom.angle-pi/3)<.06)
 assert.ok(pos(load).y>beforeLift.y+2)
 sw=false;run(240)
 assert.ok(Math.abs(swivel.angle)<.06&&Math.abs(boom.angle-pi/3)<.06)
 aux=false;run(200)
 assert.ok(pos(load).distanceTo(beforeLift)<.18)
 stop();assert.equal(stamp(),crane)
 console.log('PASS crane carries a weight through independent yaw, lift, swing back and return')
 example(4)
 put(0,0,0,5);put(0,1,0,14,4,11)
 for(let x=0;x<=3;x++)put(x,2,0,0)
 put(0,0,-1,0)
 for(let x=0;x<=2;x++)put(x,0,-2,0)
 put(2,1,-2,0);put(2,2,-2,0)
 const pivot=map.get('0,1,0')
 start();sw=true;run(220)
 console.log('Obstructed angle and stall time',pivot.angle,pivot.stall)
 assert.ok(pivot.angle>.15&&pivot.angle<pi/4&&pivot.stall>.4,'support on fixed base stops the arm')
 sw=false;run(180)
 assert.ok(Math.abs(pivot.angle)<.05&&pivot.stall===0&&pivot.goal===0)
 stop()
 pivot.rev=true
 start();sw=true;run(240)
 assert.ok(Math.abs(pivot.angle+pi/2)<.05&&pivot.goal===-90&&pivot.stall===0)
 stop()
 pivot.ch=1;start();sw=true;run(45)
 assert.ok(!pivot.servo&&!pivot.joint.motorEquation.enabled,'legacy passive bearing')
 stop()
 console.log('PASS support contact, stall, recovery, reverse travel and legacy hinge')
 example(4)
 put(0,0,0,5);put(0,1,0,17);put(0,2,0,20,0,0,false,['0,1,0'])
 const timed=put(0,3,0,14,0,12,false,['0,2,0'])
 put(0,3,-1,0)
 start();run(32)
 assert.equal(timed.goal,0)
 run(42);assert.equal(timed.goal,120);assert.ok(timed.angle>.1)
 run(45);assert.equal(timed.goal,0)
 stop()
 console.log('PASS clock through inverter into north-facing servo')
 example(12);start();run(170)
 const clearance=hinges.filter(j=>j instanceof Slide).map(j=>j.travel-.58)
 console.log('Remaining compression travel in metres',clearance)
 assert.ok(clearance.length===4&&clearance.every(v=>v>.04&&v<.42))
 const lift=map.get('-1,3,1'),shafts=[map.get('-1,1,-3'),map.get('1,1,-3')]
 assert.ok(lift.hoist&&shafts.every(p=>p.joint&&!p.out))
 assert.notEqual(shafts[0].joint.bodyB,shafts[1].joint.bodyB)
 sw=true;run(90)
 assert.ok(shafts.every(p=>p.out&&Math.abs(p.joint.bodyB.angularVelocity.x)>1))
 aux=true;run(180)
 assert.ok(shafts.every(p=>!p.out))
 assert.ok(Math.abs(lift.angle-Math.PI/3)<.06,'combined hoist angle '+lift.angle)
 aux=false;run(180)
 assert.ok(shafts.every(p=>p.out)&&Math.abs(lift.angle)<.06)
 stop()
 console.log('PASS edited dual-channel cutter interlock and hoist on separate workshop bodies')
`
const code=source.replace(' requestAnimationFrame(render)\n}',scenario+'\n}')
assert.notEqual(code,source)
new Function('packPilotPose','readPilotPose','cranePlan','combinePlan','tipperPlan','roverSpec','switchPlan','evaluateGate','trailPlan','T','C','mergeGeometries','assert','describe','cruiseLimit','systemLayout','surfaceSites','minerals','beltRock','placeRock',harness+shared+code+'\nsandbox()')(packPilotPose,readPilotPose,cranePlan,combinePlan,tipperPlan,roverSpec,switchPlan,evaluateGate,trailPlan,T,C,mergeGeometries,assert,describe,cruiseLimit,systemLayout,surfaceSites,minerals,beltRock,placeRock)
