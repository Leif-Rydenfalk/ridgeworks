// Exercise actual meshes and the campaign picker with Three.js, without a browser or display.
import assert from 'node:assert/strict'
import {floats,floatLayout} from '../rules/harbor.mjs'
import {followPilot} from '../rules/vehicles.mjs'
import {T,mergeGeometries,coast,base,section,built} from './engine.mjs'
if(built.includes('id="game-source"'))assert.ok(built.includes(coast),'stale campaign payload')
const makeBudget=new Function(section(coast,'function frameBudget','function islandRun')+';return frameBudget')()
const budget=makeBudget()
for(let i=0;i<100;i++)assert.equal(budget(1000,false),0)
for(let i=0;i<60;i++)assert.equal(budget(i%15?17:90,true),0)
for(let i=0;i<30;i++)budget(85,true)
assert.equal(budget(90,true),2)
for(let i=0;i<700;i++)budget(16,true)
assert.equal(budget(16,true),0)
console.log('PASS isolated spikes and menus preserve detail, sustained slow frames reduce it, smooth play restores it')
const setup=[
 section(base,'const cube=','const names='),
 'const copy=(()=>{'+section(base,'const names=','renderer.setSize(168')+';return copy})()',
 section(base,'let seed=','let land='),
 section(base,'function stone','function pine'),
 section(coast,' const v=',' s.background='),
 section(coast,' function beachHeight','const clouds='),
 section(coast,' const threads=',' const sea=new T.Mesh'),
 section(coast,' const colors=',' const templates='),
 section(coast,' const templates=[]',' const models=new Map()'),
 section(coast,' function showRig',' function drawCrane'),
 section(coast,' const mineRay=',' let hints=false')
].join('\n')
new Function('T','mergeGeometries','assert','followPilot','floats','floatLayout',`
const pi=Math.PI,V=T.Vector3,s=new T.Scene(),cam=new T.PerspectiveCamera(68,16/9,.06,3800)
const me={},awake=true,dialog=false,models=new Map(),document={pointerLockElement:true},first=true
const innerWidth=1600,innerHeight=900,world={islands:[]},cameraPos=new V(),extra={kit:{}}
const messages=[],send=(op,data)=>messages.push({op,...data}),toast=()=>{}
${setup}
drawWind(.6,0,0)
assert.ok(points.array.every(Number.isFinite))
for(let j=0;j<threads;j++){
 let n=j*2*(segments+1)
 let x=points.getX(n),end=n+segments*2
 let slope=(points.getZ(end)-points.getZ(n))/(points.getX(end)-x)
 let center=(points.getX(n)+points.getX(end))/2
 assert.ok(slope*Math.cos(center*Math.PI/84)<0,'wind ribbon direction')
}
console.log('PASS 48 visible trade wind ribbons follow sailing lanes')
assert.equal(templates.length,42)
assert.equal(templates[droneTemplate].children.filter(q=>q.name==='blade').length,4)
const cable=new T.Box3().setFromObject(templates[slingTemplate])
assert.ok(Math.abs(cable.max.y-cable.min.y-1)<.001)
console.log('PASS four recovery rotors and unit length sling')
const raft=templates[1].clone()
showOars(raft,true,0)
assert.ok(raft.oars.every(o=>o.visible))
assert.ok(raft.oars[0].rotation.z>0&&raft.oars[1].rotation.z<0)
showOars(raft,false,1)
assert.ok(raft.oars.every(o=>!o.visible))
showDeck(raft,[[1,2],[3,4]],false)
assert.equal(raft.deckCrates.children.length,4)
assert.ok(raft.deckCrates.children[0].position.x<0)
assert.ok(raft.deckCrates.children[2].position.x>0)
showDeck(raft,undefined,false)
assert.equal(raft.deckCrates.children.length,0)
console.log('PASS port and starboard crate positions and empty deck')
for(let mask=0;mask<=7;mask++)for(let raised of [true,false]){
 showRig(raft,mask,raised)
 for(const [name,visible] of [['main',raised],['wing',raised&&!!(mask&1)],['keel',!!(mask&2)],['rudder',!!(mask&4)]]){
 const part=raft.getObjectByName(name)
 assert.equal(part.visible,visible)
 assert.ok(!new T.Box3().setFromObject(part).isEmpty())
 }
}
console.log('PASS all eight rig combinations with raised and furled sails')
for(const f of floats){
 const rgb=raft.getObjectByName('float'+f.bit).children[0].geometry.attributes.color
 const paint=new T.Color(f.side?0x27b6aa:0xf16a38)
 assert.ok(Math.abs(rgb.getX(0)-paint.r)<1e-5&&Math.abs(rgb.getY(0)-paint.g)<1e-5,'keep port and starboard paint after merging')
}
for(let bits=0;bits<128;bits++){
 showRig(raft,bits)
 const layout=floatLayout(bits)
 const bays=layout.capacity.map(n=>Array(n).fill(1))
 showDeck(raft,bays,false)
 assert.equal(raft.deckCrates.children.length,8+layout.parts.length)
 for(const f of floats){
 const pod=raft.getObjectByName('float'+f.bit)
 assert.equal(pod.visible,!!(bits&f.bit))
 if(pod.visible)assert.ok(raft.deckCrates.children.some(o=>o.position.x===f.x&&o.position.z===-f.forward))
 }
}
showDeck(raft,undefined,false);showRig(raft,0)
console.log('PASS 128 raft assemblies and matching cargo mount positions')
// Both pilots sit inside the moving model. Rays straight ahead must
// clear the spars and cargo, while the lower field of view hits the deck.
for(const mode of [1,2]){
 const boat=templates[mode].clone()
 if(mode===1)showRig(boat,7,true)
 showDeck(boat,[[1,2,3,4],[1,2,3,4]],mode===2)
 const row=[1,'Pilot',0,10,.4,-71,0,mode,100,0,true,.035,-.048,1.24]
 const eye=helmEye(row)
 boat.position.set(row[3],row[4],row[5])
 boat.rotation.set(row[11],-row[13],row[12],'YXZ')
 if(mode===1)assert.ok(!boat.getObjectByName('vane').visible)
 showSteering(boat,mode===2,row[13],[1,100,-500,85,225],1)
 if(mode===2){
 assert.equal(boat.getObjectByName('north').rotation.z,row[13])
 assert.ok(Math.abs(boat.getObjectByName('speed').rotation.z)<.00001)
 }
 const turn=boat.getObjectByName(mode===1?'rudder':'wheel')
 const axis=mode===1?'y':'z'
 assert.ok(mode===1?turn.rotation.y>.55:turn.rotation.z< -1.9)
 if(mode===1){
 const vane=boat.getObjectByName('vane')
 assert.ok(Math.abs(vane.rotation.y-1.74)<1e-5)
 const before=vane.rotation.y
 showSteering(boat,false,row[13],[1,0,5750,85],.02)
 assert.ok(Math.abs(vane.rotation.y-before)<.04)
 assert.ok(vane.visible)
 for(const angle of [-3141,-1570,-640,0,1570,3141]){
 showSteering(boat,false,row[13],[1,0,angle,1],1)
 const air=v(0,0,-1).applyQuaternion(vane.quaternion).applyAxisAngle(v(0,1,0),-row[13])
 assert.ok(air.y<0,'slack windsock always droops')
 assert.ok(Math.abs(Math.atan2(air.x,-air.z)-angle/1000)<.0001,'droop retains apparent wind bearing')
 }
 }
 showSteering(boat,mode===2,row[13],[1,0,0,0],1)
 assert.ok(Math.abs(turn.rotation[axis])<.00001)
 boat.updateMatrixWorld(true)
 const seat=boat.worldToLocal(eye.clone())
 assert.ok(seat.distanceTo(mode===1?v(.54,1.70,1.19):v(0,1.825,.34))<1e-6)
 const aim=v(0,0,-1).applyQuaternion(boat.quaternion)
 const sight=new T.Raycaster(eye,aim,.06,6)
 assert.equal(sight.intersectObject(boat).length,0,'clear horizon at a loaded helm')
 const tilt=seatPitch(mode)
 sight.ray.direction.set(X(row[13])*Z(tilt),X(tilt),-Z(row[13])*Z(tilt))
 assert.equal(sight.intersectObject(boat).length,0,'default camera clears helm and loaded cargo')
 sight.ray.direction.copy(v(0,-.85,-1).normalize().applyQuaternion(boat.quaternion))
 assert.ok(sight.intersectObject(boat).length,'boat visible below the horizon')
}
console.log('PASS loaded raft and motorboat seat transforms, forward visibility, wind vane and helm travel')
{
 const plane=templates[3].clone()
 for(const bank of [-.68,0,.71])for(const tilt of [-.23,.32]){
 const row=[3,'Pilot',0,10,21,-71,0,3,100,0,true,tilt,bank,1.59]
 plane.position.set(row[3],row[4],row[5])
 plane.rotation.set(tilt,-row[13],-bank,'YXZ')
 plane.updateMatrixWorld(true)
 const mate={}
 followPilot(mate,{mode:3,x:row[3],y:row[4],z:row[5],bearing:row[13],pitch:tilt,roll:bank})
 const observer=[4,'Observer',0,mate.x,mate.y,mate.z,0,6,100,0,true,mate.pitch,mate.roll,mate.bearing]
 const eye=helmEye(observer)
 assert.ok(plane.worldToLocal(eye.clone()).distanceTo(v(0,2.655,.84))<1e-6)
 const ray=new T.Raycaster(eye,v(0,0,-1).applyQuaternion(plane.quaternion),.06,6)
 assert.ok(!ray.intersectObject(plane).length,'rear seat clears airframe')
 flightDials(plane,tilt,bank,30,-6)
 assert.ok(Math.abs(plane.getObjectByName('groundSpeed').rotation.z)<1e-6)
 assert.ok(plane.getObjectByName('verticalSpeed').rotation.z>1)
 assert.equal(plane.getObjectByName('horizon').rotation.z,bank)
 for(const turn of [0,pi/2,-pi/2]){
 cockpit(cam,row,row[13]+turn,seatPitch(3))
 const seat=plane.worldToLocal(cam.position.clone())
 assert.ok(seat.distanceTo(v(0,1.989,-.57))<1e-6)
 const dir=cam.getWorldDirection(v())
 const look=dir.clone().applyQuaternion(plane.quaternion.clone().invert())
 assert.ok(look.distanceTo(v(X(turn)*Z(seatPitch(3)),X(seatPitch(3)),-Z(turn)*Z(seatPitch(3))))<1e-6)
 const ray=new T.Raycaster(cam.position,dir,.06,6)
 assert.ok(ray.intersectObject(plane).every(hit=>hit.object.material.transparent),'clear nose and side views')
 }
 }
}
console.log('PASS cockpit seat, banked head turns, instrument response and sight lines')
for(let o of templates)assert.ok(!new T.Box3().setFromObject(o.clone()).isEmpty())
for(let tier of [0,1]){
 let a={x:0,z:-130-tier*142,radius:27,tier,id:tier}
 world.islands.push(a);terrain.set(tier,island(a))
 s.updateMatrixWorld(true)
 for(let node of [0,18,19,22]){
 const m=drops.get(tier)[node],goal=m.getWorldPosition(v())
 goal.y+=node===0?(tier?.2:.09):node===19?1:.52
 cameraPos.copy(goal).add(v(0,0,-3))
 cam.position.copy(cameraPos).add(v(0,1,0));cam.lookAt(goal);cam.updateMatrixWorld()
 assert.equal(mineTarget()?.node,node,'locked '+tier+' '+node)
 document.pointerLockElement=null
 assert.ok(clickMine(800,450,true))
 assert.deepEqual(messages.pop(),{op:'gather',island:tier,node,assign:true})
 const wall=box(s,white,goal.x,goal.y+.5,goal.z-1,2,3,.1)
 wall.updateMatrixWorld();models.set('base0',wall)
 assert.equal(mineTarget(800,450),null)
 models.clear();s.remove(wall);document.pointerLockElement=true
 }}
`)(T,mergeGeometries,assert,followPilot,floats,floatLayout)
console.log('PASS Three.js island raycasts on wood, ore, coal, quartz, palms, delegated clicks and solid occlusion')
