// Exercise the real input handlers with a controlled intersection result.
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import assert from 'node:assert/strict'
const source=readFileSync(new URL('../src/coast.js',import.meta.url),'utf8')
const targeting=source.slice(source.indexOf(' function mineTarget'),source.indexOf(' let hints=false'))
const click=source.slice(source.lastIndexOf('canvas.onpointerup='),source.lastIndexOf('canvas.onpointerleave=null;'))
runInNewContext(`

const first=true,me={},awake=true,dialog=false,document={pointerLockElement:null},aimPoint={set(x,y){this.x=x;this.y=y}},innerWidth=1600,innerHeight=900,cam={},canvas={},extra={kit:{}},v=()=>({})
let hitIndex=1,distance=2,captured=false,messages=[],dragging
const cameraPos={x:0,z:0,distanceTo:()=>distance},world={islands:[{x:0,z:0,radius:28}]}
const terrain=new Map([[0,{visible:true}]])
const deposits=[0,1,2].map(node=>({visible:true,userData:{island:0,node},getWorldPosition:v}))
const drops=new Map([[0,deposits]])
const mineRay={setFromCamera(){},intersectObjects(nodes){return nodes[hitIndex]?[{object:{parent:nodes[hitIndex]}}]:[]}}
function send(op,data){messages.push({op,...data})}
let placement=null;function clickVehicle(){return false}function toast(){}
function grab(){captured=true}

${targeting}
${click}
function tap(x,y){dragging={x,y,b:0};canvas.onpointerup()}
tap(1200,225)
assert.equal(aimPoint.x,.5);assert.equal(aimPoint.y,.5)
assert.equal(captured,false)
assert.deepEqual(messages.pop(),{op:'gather',island:0,node:1})
document.pointerLockElement=canvas;hitIndex=2;tap(40,55)
assert.equal(aimPoint.x,0);assert.equal(aimPoint.y,0)
assert.equal(messages.pop().node,2)
distance=16;tap(10,10);assert.equal(messages.length,0)
extra.kit.lens=true;tap(10,10);assert.equal(messages.length,1)
dragging={moved:true,b:0};canvas.onpointerup();assert.equal(messages.length,1)
console.log('PASS client pointer, aim, direct hit, distance, lens, drag suppression')

`,{assert,console},{timeout:1500})
