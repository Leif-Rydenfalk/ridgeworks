import {integrate,fly} from '../rules/motion.mjs'
const p={x:1,y:.2,z:0,mode:2,kit:{},pitch:0,roll:0,spin:0,omega:0,keys:'',vx:7,vy:0,vz:-16}
function run(seconds,ground){
 for(let i=0;i<seconds*60;i++){
 integrate(p,1/60,i/60,ground,0)
 if(!Number.isFinite(p.y+p.pitch+p.roll))throw Error('unstable')
 p.x+=p.vx/60;p.z+=p.vz/60
 }}
run(15,-8)
if(Math.abs(p.vx)>.1||Math.abs(p.pitch)+Math.abs(p.roll)<.001||Math.abs(p.y)>1)throw Error('buoyancy')
console.log('PASS roll, pitch, drift damping, buoyancy')
Object.assign(p,{mode:3,keys:'wu',vz:0,vx:0,vy:0,bearing:0,throttle:0})
function flight(n){for(let i=0;i<n*60;i++)fly(p,1/60,0)}
flight(6)
if(p.y<10)throw Error('flight')
p.keys='d';flight(1)
if(p.roll<.35||p.bearing<=0||p.throttle!==1)throw Error('bank and retained throttle')
p.keys='sc';flight(12)
if(p.y>.6)throw Error('descent')
p.keys='b';flight(4);if(Math.hypot(p.vx,p.vz)>.1)throw Error('brakes');console.log('PASS rotation, bank, descent, rollout')
p.y=40;p.chute=true;p.mode=0;run(2,0)
if(p.y<35.9)throw Error('chute')
console.log('PASS chute')
import {aircraftContacts} from '../rules/motion.mjs'
import assert from 'node:assert/strict'
const plane=(x,y,z,vz,bearing=0)=>({mode:3,x,y,z,vx:0,vy:0,vz,bearing,pitch:0,roll:0,spin:0,omega:0,yawRate:0,throttle:1,keys:'',kit:{}})
const resolve=(planes,hulls=[],built=[])=>aircraftContacts(planes,[{hulls,built}],()=>0)
for(const hz of [60,120,240]){
 const solo=plane(0,0,0,0),pair=plane(0,0,0,0)
 pair.hull={passenger:4}
 for(const air of [solo,pair]){
 air.keys='wu'
 for(let i=0;i<hz*5;i++)fly(air,1/hz,0)
 }
 assert.ok(pair.y>1&&pair.y<solo.y&&pair.z>solo.z,'rear passenger extends takeoff')
 const loaded=plane(0,20,3.1,-22),light=plane(0,20,-3.1,22,Math.PI)
 loaded.hull={passenger:3}
 resolve([loaded,light])
 assert.ok(loaded.impact&&light.impact&&loaded.impact.dv<light.impact.dv)
 assert.ok(Math.abs(585*loaded.vz+520*light.vz+65*22)<1e-6)
 console.log('PASS',hz,'Hz loaded takeoff and unequal aircraft collision momentum')
}
for(const hz of [120,240]){
 const a=plane(0,20,7,-45),b=plane(0,20,-7,40,Math.PI)
 for(let i=0;i<hz/6&&!a.impact;i++){
 for(const q of [a,b])q.z+=q.vz/hz
 resolve([a,b])
 }
 assert.equal(a.impact.part,'Fuselage')
 assert.equal(b.impact.part,'Fuselage')
 assert.ok(a.z-b.z>6&&a.vz>b.vz)
 assert.ok(Math.abs(a.vz+b.vz+5)<1e-7)
 assert.ok(a.vz*a.vz+b.vz*b.vz<45*45+40*40)
 assert.equal(a.throttle,0)
 fly(a,1/hz,0)
 assert.ok(a.vz>0,'rebound remains backward')
 console.log('PASS',hz,'Hz head-on intersection, momentum, energy loss and throttle release')
}
for(const side of [-1,1]){
 const p=plane(0,3,1.15,-18)
 const tower={type:5,x:side*4.2,y:0,z:-.6}
 resolve([p],[tower])
 assert.equal(p.impact.part,'Wing')
 assert.ok(p.yawRate*side>0&&p.vz> -18)
 fly(p,1/120,0)
 assert.ok(p.bearing*side>0)
 assert.equal(tower.z,-.6)
 const above=plane(0,12,1,-28)
 resolve([above],[tower])
 assert.equal(above.impact,undefined)
}
const banked=plane(0,4,1,-18)
banked.roll=.78
resolve([banked],[],[{k:10,x:3.6,y:0,z:0}])
assert.equal(banked.impact.part,'Wing')
const level=plane(0,4,1,-18)
resolve([level],[],[{k:10,x:3.6,y:0,z:0}])
assert.equal(level.impact,undefined)
const parked={type:4,x:0,y:0,z:0,r:0}
const taxi=plane(0,0,6.2,-5)
resolve([taxi],[parked])
assert.ok(taxi.z>6.4&&taxi.vz>0&&parked.z===0)
const landing=plane(0,.01,0,-12)
landing.vy=-7
fly(landing,1/120,0)
assert.equal(landing.impact.part,'Landing gear')
assert.ok(landing.y===0&&landing.vy===0&&landing.throttle===0)
console.log('PASS mirrored wing yaw, bank clearance, overflight, parked airframe and hard touchdown')
const slope=plane(0,.18,0,-24)
slope.vy=-8
fly(slope,1/120,0,q=>-q.z)
assert.ok(slope.z<-.19&&slope.y===-slope.z)
assert.ok(slope.vy===0&&slope.throttle===0&&slope.impact.part==='Landing gear')
const drop=plane(0,1,0,-24)
drop.vy=-8
fly(drop,1/120,1,()=>0)
assert.ok(drop.y<1&&drop.vy<0&&!drop.impact)
console.log('PASS terrain at wheel touchdown and clear descent off a ledge')
const practice=plane(0,45,0,-51)
practice.keys='sc'
for(let i=0;i<120*30;i++)fly(practice,1/120,0)
assert.ok(practice.landingSpeed>4&&practice.throttle===0&&practice.y===0)
assert.ok(Math.abs(practice.vz)<.1,'nose down cannot accelerate while parked')
practice.keys='wu'
for(let i=0;i<120*7;i++)fly(practice,1/120,0)
assert.ok(practice.airborne&&practice.landingSpeed===undefined)
const soft=plane(0,.01,0,-15)
soft.airborne=true;soft.vy=-2
fly(soft,1/120,0)
assert.ok(soft.landingSpeed<4&&soft.throttle===1&&!soft.impact)
console.log('PASS hard and soft touchdown readings, idle rollout and takeoff reset')
import {flow} from '../rules/maritime.mjs'
import {requestLift,advanceLift,board,recoveryPower} from '../rules/vehicles.mjs'
for(const hz of [60,120,240]){
 const floats=plane(0,0,48,0)
 floats.throttle=0
 const tick=n=>{for(let i=0;i<hz*n;i++)fly(floats,1/hz,-8,undefined,i/hz,flow)}
 tick(4)
 assert.ok(floats.afloat&&floats.x>4&&floats.y>=0&&floats.y<.4&&Math.abs(floats.pitch)+Math.abs(floats.roll)>.001)
 floats.keys='b';tick(1)
 assert.ok(Math.hypot(floats.vx,floats.vz)<.02)
 floats.keys='wu';tick(7)
 assert.ok(!floats.afloat&&floats.y>10)
 console.log('PASS',hz,'Hz seaplane float trim, current drift, braking and takeoff')
 const home={x:0,z:-130,radius:27},height=()=>1
 let cargo={type:4,x:301,y:1.4,z:-464,r:3.9,id:3}
 let crew={robots:1,hulls:[cargo],built:[],mill:{power:6}}
 const book=()=>requestLift(crew,cargo,home,height,[crew])
 assert.equal(recoveryPower(cargo,home),7)
 assert.ok(book()&&!cargo.liftFlight&&crew.robots===1)
 crew.mill.power=7
 cargo.driver=3;assert.ok(book());cargo.driver=0
 assert.equal(book(),undefined)
 assert.ok(book()&&crew.robots===0&&crew.mill.power===0)
 assert.equal(board({x:301,y:1.4,z:-464,kit:{}},cargo),false)
 let swinging=false,resumed=false,blocked=false
 for(let i=0;i<hz*90&&cargo.liftFlight;i++){
 const f=cargo.liftFlight
 if(f.loaded&&Math.hypot(f.sx,f.sz)>.4)swinging=true
 if(!resumed&&f.loaded&&cargo.y>15){
 crew=JSON.parse(JSON.stringify(crew));cargo=crew.hulls[0];resumed=true
 }
 if(!blocked&&f.phase==='Lowering'){
 crew.built.push({...f.pad,k:14});blocked=true
 }
 const {x,y,z}=cargo
 advanceLift(crew,cargo,home,height,[crew],1/hz)
 assert.ok(Math.hypot(cargo.x-x,cargo.y-y,cargo.z-z)<.6,'continuous movement')
 }
 assert.ok(swinging&&resumed&&blocked&&!cargo.liftFlight)
 assert.ok(Math.hypot(cargo.x-crew.built[0].x,cargo.z-crew.built[0].z)>=6)
 assert.ok(crew.robots===1&&crew.mill.power===0&&cargo.id===3&&crew.hulls.length===1)
 assert.equal(board({x:cargo.x,y:cargo.y,z:cargo.z,kit:{},id:8},cargo),true)
 console.log('PASS',hz,'Hz remote aircraft pickup, reserved resources, suspended load, restart and alternate pad')
}
const crossing=plane(0,26,6.2,0)
const movingLoad={...parked,y:26,liftFlight:{loadVelocity:{vx:0,vy:0,vz:14}}}
resolve([crossing],[movingLoad])
assert.ok(crossing.vz>14&&crossing.impact.part==='Fuselage')
console.log('PASS moving sling load transfers relative impact to crossing pilot')
