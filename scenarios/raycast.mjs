// Exercise actual meshes and the campaign picker with Three.js, without a browser or display.
import assert from 'node:assert/strict'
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
new Function('T','mergeGeometries','assert',`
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
`)(T,mergeGeometries,assert)
console.log('PASS Three.js island raycasts on wood, ore, coal, quartz, palms, delegated clicks and solid occlusion')
