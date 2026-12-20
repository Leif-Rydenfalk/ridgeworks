// Node 22+. Separate disposable server process, actual WebSocket traffic, no browser.
import {cranePlan,switchPlan} from '../rules/rover.mjs'
import {placeRock,systemLayout,surfaceSites,advanceSites} from '../rules/surface.mjs'
import {inflateRawSync} from 'node:zlib'
import {snapshotReceipt,expandFleet,isOrbitFrame,unpackOrbit,packPilotPose,packControls,unpackMotion} from '../rules/snapshot.mjs'
import {Worker,workerData,parentPort} from 'node:worker_threads'
import {fork,execFileSync} from 'node:child_process'
import {once} from 'node:events'
import {mkdtempSync,readFileSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {setTimeout as pause} from 'node:timers/promises'
import assert from 'node:assert/strict'
if(process.argv.includes('--full-fleets'))process.env.RIDGE_ORBIT_V4='1'
if(process.argv.includes('--crowd128')){
 process.env.RIDGE_TEST_PLAYERS='128'
 process.env.RIDGE_CLIENT_THREADS='4'
 }
 if(process.argv.includes('--unpaced'))process.env.RIDGE_UNPACED='1'
 if(process.argv.includes('--classroom')){
 process.env.RIDGE_CLASSROOM='1'
 process.env.RIDGE_INPUT_HZ??='30'
 process.env.RIDGE_SPREAD??='1'
 process.env.RIDGE_STEPS??='150'
}
const mixed=workerData?.mixed??(process.argv.includes('--mixed')||process.argv.includes('--classroom'))
const formation=workerData?.formation??process.argv.includes('--formation')
const serveClass=process.argv.includes('--class-host')
const classAddress=process.env.RIDGE_CLASS_WORLD
if(serveClass||classAddress)assert.ok(mixed&&!(serveClass&&classAddress),'use --mixed with either --class-host or RIDGE_CLASS_WORLD')
const dir=mkdtempSync(join(tmpdir(),'ridge-session-'))
let host,origin,clients=[]
const beginGroup=parentPort&&once(parentPort,'message')
async function start(profile='islands',slot=profile){
 const classroom=serveClass&&slot==='fleet'
 host=fork(new URL('../host.mjs',import.meta.url),[],{cwd:dir,env:{...process.env,RIDGE_CLASS_PROBE:classroom?'disposable':'',RIDGE_BIND:classroom?'lan':'127.0.0.1',RIDGE_PORT:'0',RIDGE_ORIGIN:'',RIDGE_SCENARIO:profile,RIDGE_SAVE:join(dir,slot+'.json')}})
 const [{port,host:address}]=await once(host,'message',{signal:AbortSignal.timeout(8000)})
 origin='http://'+address+':'+port
}
async function flightWorld(slot='fleet'){
 // Seed a disposable eight-crew campaign at rocket technology. Use the shared
 // world's normal tick rate and save loader, without touching a live save.
 await start('islands','seed')
 await stop()
 const save=JSON.parse(readFileSync(join(dir,'seed.json'),'utf8'))
 for(const c of save.crews){
 c.tech=5;c.known=[1,2,3,4,5];c.stock[4]=80+c.id
 save.yards[c.id].delivered=40+c.id
 }
 writeFileSync(join(dir,slot+'.json'),JSON.stringify(save),{flag:'wx'})
 await start('islands',slot)
}
async function stop(){
 // Let the WebSocket implementation drain its own handles before the
 // worker exits. Terminating while a socket is writing can abort Node.
 const closing=clients.filter(c=>c.ws.readyState!==3).map(({ws})=>new Promise(done=>{
 ws.addEventListener('close',done,{once:true})
 ws.close()
 }))
 clients=[]
 if(parentPort&&closing.length)await Promise.all(closing)
 if(host?.exitCode===null){
 const exit=once(host,'exit')
 host.kill('SIGTERM')
 assert.equal((await exit)[0],0)
 }
}
async function until(fn,label){
 for(let i=0;i<480;i++){if(fn())return;await pause(25)}
 throw Error('Timed out waiting for '+label)
}
async function connect(legacy=!!process.env.RIDGE_LEGACY,fastOrbit=false,cookie,format,hold=false){
 let ws=new WebSocket(origin.replace('http','ws')+(fastOrbit?(fastOrbit==='text'?'/mp?patch&orbit':process.env.RIDGE_ORBIT_V2?'/mp?patch&orbit=2' :process.env.RIDGE_ORBIT_V3?'/mp?patch&orbit=3':process.env.RIDGE_ORBIT_V4?'/mp?patch&orbit=4':'/mp?patch&orbit=4&fleet=2'):legacy?'/mp':format?'/mp?patch='+format:process.env.RIDGE_WIDE?'/mp?patch':process.env.RIDGE_V2?'/mp?patch=2':process.env.RIDGE_V3?'/mp?patch=3':'/mp?patch=4')+(process.env.RIDGE_UNPACED||legacy&&!fastOrbit?'':'&flow=1'),{headers:{Origin:origin,...(cookie?{Cookie:cookie}:{})}})
 let c={ws,hold,received:0,compressed:0,deltas:0,frames:0,bytes:0,gaps:[],send:(op,data={})=>ws.send(JSON.stringify({op,...data}))}
 ws.binaryType='arraybuffer';clients.push(c)
 ws.onmessage=({data})=>{
 const wireBytes=Buffer.byteLength(data)
 if(typeof data!=='string'){
 c.received++
 const raw=expandFleet(data,inflateRawSync)
 if(raw!==data)c.compressed++
 const tag=new DataView(raw).getUint16(0,true)
 if(tag===0x6005)c.fleetPatches=(c.fleetPatches||0)+1
 if(tag===0x6002)c.fullFleets=(c.fullFleets||0)+1
 data=raw
 if(!c.hold)c.receipt?.()
 }
 const packed=typeof data!=='string'&&isOrbitFrame(data)
 const d=typeof data==='string'?JSON.parse(data):packed?unpackOrbit(data,c.snap):unpackMotion(data,c.snap)
 if(d.id&&d.flowControl)c.receipt=snapshotReceipt(ws)
 if(d.id){c.resumed=d.resumed;c.awake=d.awake;c.saved=d.saved;c.id=d.id;c.rocks=d.rocks;c.motionHz=d.motionHz;c.orbitHz=d.orbitHz;c.binaryPilot=d.pilotPose===1;c.controls=d.controls}
 if(d.orbitMotion!==undefined){
 if(packed&&new DataView(data).getUint16(0,true)===0x6003)c.flightPatches=(c.flightPatches||0)+1
 assert.ok(fastOrbit&&c.snap?.fleet,'fast poses require a subscribed pilot and an initial fleet')
 assert.ok(!d.surface&&!d.yard&&!d.remaining)
 assert.equal(packed,fastOrbit!=='text')
 if(formation){
 if(c.measuring){
 const now=performance.now()
 if(c.time)c.gaps.push(now-c.time)
 c.time=now;c.frames++;c.bytes+=wireBytes;c.fastCount++
 const remote=d.ships.find(row=>row[0]===c.follow)
 if(remote?.[4]===1){
 c.firstPose??=remote
 if(Math.abs(remote[1]-c.firstPose[1])+Math.abs(remote[3]-c.firstPose[3])>100)c.moved=true
 if(Math.abs(remote[5][1]-c.firstPose[5][1])>.1)c.turned=true
 }
 }
 return
 }
 c.fast??=[]
 c.fast.push({...d,baseline:c.snap.fleet})
 return
 }
 if(d.fleet){
 assert.equal(packed,fastOrbit===true,'full fleet format')
 if(formation){
 assert.equal(d.crystal,80+c.team%8)
 assert.equal(d.yard.delivered,40+c.team%8)
 }
 }
 if(d.private){
 if(d.private.boat?.impact&&!c.boatHit)c.boatHit=d.private.boat.impact
 if(d.private.airHit&&!c.airHit){
 c.airHit=d.private.airHit;c.impactFrame=c.snap
 }
 c.inventory=(c.inventory||0)+1;c.kg=d.private.flightKg;c.power=d.private.throttle;c.kit=d.private.kit;c.deck=d.private.deck}
 if(Number.isInteger(d.route))c.route=d.route
 if(d.correct)c.correction=d.correct
 if(Number.isInteger(d.payload)){c.load=d.payload;c.manifest=d.manifest}
 if(d.impulse)c.impulse=d.impulse
 if(d.patrolHit)c.hit=d
 if(d.raftRejected)c.raftRejected=d.notice
 if(d.design){c.designs??=new Map();c.designs.set(d.design,d)}
 if(d.people||d.fleet){
 if(d.people&&!c.snap)c.initial=d
 let now=performance.now()
 if(c.start&&d.people){
 c.worldGaps.push((d.t-c.lastWorld)*1000);c.lastWorld=d.t
 const pose=d.people.find(row=>row[0]===c.id),yaw=pose?.[6]
 if(pose)c.travel2=Math.max(c.travel2,(pose[3]-c.start[3])**2+(pose[5]-c.start[5])**2)
 if(Number.isFinite(yaw)){
 const delta=yaw-c.lastYaw
 c.rotation+=Math.abs(Math.atan2(Math.sin(delta),Math.cos(delta)));c.lastYaw=yaw
 }}

 if(c.time)c.gaps.push(now-c.time)
 if(d.people&&d.crew===c.snap?.crew)c.deltas++
 c.time=now;c.snap=d;c.frames++;c.bytes+=wireBytes
 }}
 await until(()=>c.id||ws.readyState===3,'hello')
 assert.ok(c.id,'server closed before greeting')
 return c
}
try{
 if(!parentPort&&!mixed&&!formation&&!process.argv.includes('--load')){
 if(!process.env.RIDGE_UNPACED){
 await start('islands','slow-reader')
 const slow=await connect(false,false,undefined,'4',true),fast=await connect(true)
 await until(()=>slow.received>=16&&fast.snap?.people,'browser credit fills')
 const before=fast.frames,stale=slow.snap.t
 slow.ws.send(Uint8Array.of(99,0))
 await until(()=>fast.frames>=before+12,'legacy player advances while peer stalled')
 assert.equal(slow.received,16)
 assert.ok(slow.compressed>0&&slow.receipt&&!fast.receipt)
 fast.send('wake')
 slow.hold=false
 for(let i=0;i<16;i++)slow.receipt()
 await until(()=>slow.received>=36&&slow.snap.t>stale&&slow.snap.people.some(r=>r[0]===fast.id&&r[10]),'fresh delta after backpressure')
 assert.ok(slow.inventory>=1)
 console.log('PASS paused browser bounded to sixteen snapshots, invalid credit ignored, independent legacy peer and delta recovery')
 await stop()
 }
 if(!process.env.RIDGE_UNPACED&&!process.env.RIDGE_ORBIT_V2&&!process.env.RIDGE_ORBIT_V3&&!process.env.RIDGE_ORBIT_V4){
 await flightWorld('delayed')
 const delayed=await connect(false,true,undefined,undefined,true),live=await connect(false,true)
 delayed.send('flight');live.send('flight')
 await until(()=>delayed.received===16&&delayed.snap?.fleet&&live.fleetPatches>0,'flight window fills')
 const oldTime=delayed.snap.t,oldFull=delayed.fullFleets,oldPatch=delayed.fleetPatches||0
 await until(()=>live.snap.t>oldTime+.4,'other pilot continues')
 assert.equal(delayed.received,16)
 delayed.hold=false
 for(let i=0;i<16;i++)delayed.receipt()
 await until(()=>delayed.fullFleets>oldFull&&delayed.fleetPatches>oldPatch,'resume with a full fleet then differences')
 assert.equal(delayed.snap.crystal,80)
 assert.equal(delayed.snap.yard.delivered,40)
 console.log('PASS stalled pilot gets fresh crew fleet and resumes patches alongside a live pilot')
 await stop()
 }
 {
 await flightWorld()
 const shipwright=await connect(false,true),dockhand=await connect(),outsider=await connect()
 shipwright.send('wake')
 await until(()=>shipwright.snap?.crew.leader===shipwright.id,'first awake shipwright')
 dockhand.send('wake')
 outsider.send('join',{n:1})
 const hull=[[0,0,0,1,0],[0,0,1,2,2],[1,0,0,9,0]]
 shipwright.send('flight');shipwright.send('hull',{cells:hull})
 shipwright.send('pose',{pilot:true,x:4,y:20,z:0,face:0,q:[0,0,0,1]})
 await until(()=>shipwright.snap?.yard?.schedule?.leader===shipwright.id&&outsider.snap?.crew.id===1,'crew yards')
 const build={count:2,role:'guard',node:2,version:1,revision:0}
 shipwright.send('batchShips',{...build,version:0})
 shipwright.send('batchShips',build)
 shipwright.send('batchShips',build)
 await until(()=>dockhand.snap?.crew.schedule?.batch?.left===2,'shore sees pending escorts')
 dockhand.send('batchShips',{revision:1,cancel:true})
 shipwright.send('hull',{cells:hull.slice(0,2)})
 await until(()=>dockhand.snap.crew.schedule.status.includes('Blast furnace')&&shipwright.snap.yard.schedule.revision===1,'crew sees steel shortage')
 assert.equal(dockhand.snap.crew.schedule.batch.blocks,3)
 assert.equal(dockhand.snap.crew.schedule.bill.cpu,2)
 assert.equal(outsider.snap.crew.schedule.batch,undefined)
 assert.equal(shipwright.snap.yard.count,0)
 await stop()
 await start('islands','fleet')
 const successor=await connect()
 successor.send('wake')
 await until(()=>successor.snap?.crew.schedule?.batch?.blocks===3,'recover order after restart')
 successor.send('batchShips',{revision:0,cancel:true})
 await pause(160)
 assert.equal(successor.snap.crew.schedule.revision,1)
 successor.send('batchShips',{revision:1,cancel:true})
 await until(()=>successor.snap.crew.schedule.revision===2&&!successor.snap.crew.schedule.batch,'cancel on shore as successor')
 assert.equal(successor.snap.crew.schedule.free,8)
 await stop()
 console.log('PASS queued escorts, stale orders, island visibility, crew isolation, original blueprint, successor cancellation')
 }
 {
 // Two people take opposing runways on the water. All movement after
 // loading the fixture goes through the live host and normal controls.
 await start('midgame','runway-seed')
 await stop()
 const fixture=JSON.parse(readFileSync(join(dir,'runway-seed.json'),'utf8'))
 const team=fixture.crews[0]
 // Clear the temporary runway of unrelated marine contacts.
 for(const b of team.hulls)if(b.type<=2)b.z-=50
 team.built=team.built.filter(b=>b.k!==2)
 const first=team.hulls.find(q=>q.type===4)
 // Both pilots can board in the same tick. A walk to one seat would
 // leave the first plane drifting across the runway with the current.
 Object.assign(first,{x:-5.5,z:-161.3,r:Math.PI/2})
 const other={...first,id:team.hulls.length+1,x:4.6,z:-161.3,r:-Math.PI/2}
 team.hulls.push(other)
 writeFileSync(join(dir,'runway.json'),JSON.stringify(fixture),{flag:'wx'})
 await start('midgame','runway')
 const eastbound=await connect(),westbound=await connect(false,false,null,3),witness=await connect()
 const seat=(c,id)=>c.snap?.people.find(row=>row[0]===id)
 eastbound.send('vehicle',{id:first.id});westbound.send('vehicle',{id:other.id})
 await until(()=>[eastbound,westbound,witness].every(c=>seat(c,eastbound.id)?.[7]===3&&seat(c,westbound.id)?.[7]===3),'both aircraft occupied')
 for(let i=0;i<30&&!(eastbound.airHit&&westbound.airHit);i++){
 eastbound.send('move',{keys:'w'});westbound.send('move',{keys:'w'})
 await pause(100)
 }
 // Check the frame carrying the actual contact, before the current
 // turns and slides the planes past each other during continued thrust.
 for(const c of [eastbound,westbound]){
 c.send('move',{keys:'b'})
 assert.equal(c.airHit?.part,'Fuselage')
 const row=id=>c.impactFrame.people.find(p=>p[0]===id)
 // The centre spacing changes as the floats pitch on different waves.
 // Compare the actual nose probes (0.61 m radius) in world space.
 function nose(q){
 const pitch=q[11],roll=q[12],yaw=q[13]
 const up=Math.cos(roll),side=Math.sin(roll)
 const back=-2.6*Math.cos(pitch)+up*Math.sin(pitch)
 return [q[3]+side*Math.cos(yaw)-back*Math.sin(yaw),q[4]+up*Math.cos(pitch)+2.6*Math.sin(pitch),q[5]+side*Math.sin(yaw)+back*Math.cos(yaw)]
 }
 const a=nose(row(eastbound.id)),b=nose(row(westbound.id))
 const gap=Math.hypot(...b.map((x,i)=>x-a[i]))
 assert.ok(a[0]<b[0]&&gap>=1.214&&gap<1.6,'separate nose probes at impact '+gap)
 }
 assert.ok(seat(witness,eastbound.id)[3]<seat(witness,westbound.id)[3],'observer sees the correct flight order')
 assert.equal(witness.airHit,undefined)
 assert.ok(Math.abs(eastbound.airHit.dv-westbound.airHit.dv)<.001,'matching collision impulses')
 console.log('PASS two opposing aircraft, matched pilot impacts and private telemetry')
 await stop()
 {
 const harbor=structuredClone(fixture),port=harbor.crews[0]
 port.hulls=port.hulls.filter(b=>b.id!==other.id)
 const motor=port.hulls.find(b=>b.type===2)
 Object.assign(motor,{x:2.7,z:-161.3,r:Math.PI/2})
 writeFileSync(join(dir,'taxi.json'),JSON.stringify(harbor),{flag:'wx'})
 await start('midgame','taxi')
 const pilot=await connect(),helm=await connect(false,false,null,3),visitor=await connect()
 pilot.send('vehicle',{id:first.id});helm.send('vehicle',{id:motor.id})
 await until(()=>seat(visitor,pilot.id)?.[7]===3&&seat(visitor,helm.id)?.[7]===2,'air and marine seats')
 // Release the boarding line so the motorboat can take the impulse.
 helm.send('action',{action:'drift'})
 for(let i=0;i<35&&!(pilot.airHit&&helm.boatHit);i++){
 pilot.send('move',{keys:'w'})
 await pause(100)
 }
 pilot.send('move',{keys:'b'})
 assert.equal(pilot.airHit?.part,'Fuselage')
 assert.ok(helm.boatHit?.dv>.6)
 assert.ok(helm.boatHit.dv*760<=pilot.airHit.dv*520+.01)
 await until(()=>seat(visitor,helm.id)?.[3]>3,'observer sees boat pushed east')
 assert.ok(!visitor.airHit&&!visitor.boatHit&&!helm.airHit&&!pilot.boatHit)
 console.log('PASS seaplane pushes piloted motorboat, observer sees displacement and private impact reports stay separate')
 await stop()
 }
 Object.assign(first,{x:85,z:-138})
 team.mill.power=40
 writeFileSync(join(dir,'lift.json'),JSON.stringify(fixture),{flag:'wx'})
 await start('midgame','lift')
 const leader=await connect(),helper=await connect()
 const craft=c=>c.snap?.parked.find(b=>b.type===4&&b.id===first.id&&b.crew===0)
 await until(()=>craft(helper)&&craft(leader),'remote aircraft')
 helper.send('recover',{id:first.id});await pause(250)
 assert.ok(!craft(helper).reserved&&helper.snap.crew.robots===3)
 leader.send('recover',{id:first.id});leader.send('recover',{id:first.id})
 await until(()=>craft(helper)?.drone,'recovery visible to crew')
 helper.send('vehicle',{id:first.id})
 await until(()=>craft(helper)?.drone?.loaded,'robot lifts aircraft')
 assert.equal(helper.snap.crew.robots,2)
 await until(()=>craft(leader)?.drone?.phase==='Inbound','load reaches travel height')
 await stop();await start('midgame','lift')
 const returningPilot=await connect()
 await until(()=>craft(returningPilot),'sling reload')
 assert.ok(craft(returningPilot).y>15&&craft(returningPilot).reserved)
 assert.equal(returningPilot.snap.crew.robots,2)
 await until(()=>craft(returningPilot)?.reserved===false,'delivery and robot release')
 assert.equal(returningPilot.snap.crew.robots,3)
 assert.ok(Math.hypot(craft(returningPilot).x,craft(returningPilot).z+130)<27)
 console.log('PASS shared recovery leader, duplicate request, crew reservation, restart and robot release')
 await stop()
 await start('midgame','manifest')
 const helm=await connect(),loader=await connect(),bystander=await connect()
 helm.send('vehicle',{n:2})
 helm.send('action',{action:'anchor'})
 await until(()=>helm.deck?.anchored,'moored for loading')
 loader.send('ride',{n:helm.id})
 await until(()=>loader.deck,'passenger manifest')
 helm.send('destination',{n:8});helm.send('action',{action:'autopilot'})
 await until(()=>loader.deck?.anchored&&loader.deck.port,'iron berth')
 const msg={id:loader.deck.id,revision:0,island:8,task:'load',side:0}
 bystander.send('deck',msg)
 await pause(260);assert.equal(helm.snap.crew.manualOre,0)
 loader.send('deck',msg);helm.send('deck',msg)
 await until(()=>helm.deck?.kg===24&&loader.deck?.kg===24&&bystander.snap.crew.manualOre===1,'single shared crate')
 assert.deepEqual(bystander.snap.racks.find(q=>q[0]===helm.id)[1],[[1],[]])
 helm.ws.close()
 await until(()=>loader.snap.crew.seats.some(q=>q.pilot===loader.id),'new cargo skipper')
 loader.send('deck',{...msg,revision:1,side:1,task:'shift'})
 await until(()=>loader.deck?.revision===2,'cargo handed over')
 await stop();await start('midgame','manifest')
 const next=await connect()
 await until(()=>next.snap?.parked.some(b=>b.type===2&&b.deckRevision===2),'parked cargo restart')
 assert.deepEqual(next.snap.parked.find(b=>b.type===2).bays,[[],[1]])
 console.log('PASS pilot and navigator share one load, reject bystander and retain shifted crate on restart')
 await stop()
 }
 {
 await start('midgame','refit')
 const rigger=await connect(),observer=await connect()
 await until(()=>rigger.snap?.parked.some(b=>b.type===1),'free sailing raft')
 const id=rigger.snap.parked.find(b=>b.type===1).id
 const rig=()=>observer.snap?.rigs?.find(r=>r[0]===rigger.id)
 rigger.send('vehicle',{id})
 await until(()=>rig()?.[2],'visible sail')
 const position=()=>observer.snap.people.find(row=>row[0]===rigger.id).slice(3,6)
 const docked=position()
 await pause(900)
 assert.equal(docked[0],position()[0]);assert.equal(docked[2],position()[2])
 console.log('PASS raised sail holds at the beach while pilot opens the workshop')
 rigger.send('action',{action:'anchor'})
 observer.send('refit',{id,n:2,before:0})
 await pause(200)
 assert.equal(rig()[1],0)
 rigger.send('refit',{id,n:1,before:0})
 await until(()=>rig()?.[1]===1,'observer sees second sail')
 rigger.send('action',{action:'sail'})
 await until(()=>rig()?.[2]===false,'observer sees lowered sails')
 let mask=1
 for(const n of [8,64,16,32]){
 rigger.send('refit',{id,n,before:mask})
 rigger.send('refit',{id,n,before:mask})
 mask|=n
 await until(()=>rig()?.[1]===mask,'observer sees each corner float')
 }
 await until(()=>rigger.deck?.capacity?.join()==='6,6','expanded racks')
 assert.equal(rigger.deck.revision,4)
 observer.send('saveRaft',{id,n:121})
 rigger.send('saveRaft',{id,n:120})
 await pause(240)
 assert.ok(!observer.snap.crew.raftPlans)
 assert.equal(observer.raftRejected,'Anchor your sailing raft first')
 assert.equal(rigger.raftRejected,'Check your fitted parts again')
 for(let i=0;i<2;i++)rigger.send('saveRaft',{id,n:121})
 await until(()=>observer.snap.crew.raftPlans?.length,'crew blueprint')
 assert.deepEqual(observer.snap.crew.raftPlans,[121])
 const copies={n:2,rig:121,revision:0}
 observer.send('printRaft',copies)
 rigger.send('printRaft',{...copies,n:5})
 rigger.send('printRaft',{...copies,rig:127})
 await pause(240)
 assert.ok(!observer.snap.crew.raftOrder)
 rigger.send('printRaft',copies);rigger.send('printRaft',copies)
 await until(()=>observer.snap.crew.raftRevision===1,'one accepted batch')
 await stop();await start('midgame','refit')
 const dock=await connect()
 await until(()=>dock.snap?.parked.some(b=>b.id===id&&b.rig===121&&b.deckRevision===4),'refit survives restart')
 assert.deepEqual(dock.snap.crew.raftPlans,[121])
 await until(()=>dock.snap.crew.raftRevision===2,'workers finish after restart')
 const launches=()=>dock.snap.parked.filter(b=>b.id!==id&&b.crew===0&&b.type===1&&b.rig===121)
 await until(()=>launches().length===2,'two matching boats')
 dock.send('printRaft',copies)
 await pause(250)
 assert.equal(dock.snap.crew.raftRevision,2)
 console.log('PASS crew blueprint access, stale batch, restart and two exact launches')
 console.log('PASS shared rig, owner check, furl, duplicate float orders and persistent wing sail with twelve slots')
 await stop()
 }
 {
 await start('midgame','tandem')
 const pilot=await connect(),mate=await connect(),third=await connect()
 const row=c=>c.snap?.people.find(p=>p[0]===c.id)
 const seat=()=>mate.snap?.crew.seats.find(s=>s.plane)
 pilot.send('vehicle',{n:4,walk:true})
 await until(()=>seat()?.pilot===pilot.id,'walk to plane')
 mate.send('ride',{n:pilot.id})
 await pause(180)
 assert.equal(row(mate)[7],0,'no remote boarding')
 mate.send('ride',{n:pilot.id,walk:true})
 await until(()=>seat()?.navigator===mate.id&&mate.kg===585,'walk to rear cockpit')
 third.send('ride',{n:pilot.id,walk:true})
 mate.send('destination',{n:8})
 await until(()=>seat()?.suggestion===8,'flight suggestion')
 pilot.send('adopt',{n:8})
 for(let i=0;i<36&&row(pilot)[4]<12;i++){
 pilot.send('move',{keys:'wu'})
 await pause(200)
 }
 assert.ok(row(pilot)[4]>10,'loaded climb')
 mate.send('vehicle')
 mate.send('requestFlight',{n:pilot.id})
 await until(()=>seat()?.request,'control request')
 const request=seat().request
 third.send('giveFlight',{n:mate.id,request})
 pilot.send('giveFlight',{n:mate.id,request:request-1})
 await pause(120)
 assert.equal(row(mate)[7],6,'no airborne exit or stale transfer')
 assert.equal(row(third)[7],0)
 assert.equal(seat().pilot,pilot.id)
 pilot.send('giveFlight',{n:mate.id,request})
 await until(()=>seat()?.pilot===mate.id&&seat().navigator===pilot.id&&mate.power===100,'powered seat swap')
 assert.ok(row(mate)[4]>10)
 assert.equal(mate.kg,585)
 mate.send('move',{keys:'d'})
 await until(()=>Math.abs(row(mate)[12])>.1,'new pilot banks')
 const positions=mate.snap.people.filter(q=>q[0]===pilot.id||q[0]===mate.id)
 assert.ok(Math.abs(positions[0][12]+positions[1][12])<.01,'passenger rotates with aircraft')
 mate.ws.close()
 await until(()=>row(pilot)?.[7]===3&&pilot.kg===520&&pilot.power===100,'flying pilot disconnect')
 assert.ok(row(pilot)[4]>10)
 console.log('PASS two-seat takeoff, rear navigation, consent, bank, airborne handover and pilot loss')
 await stop()
 }
 {
 await start('midgame','boarding')
 const skipper=await connect(),nav=await connect(),third=await connect()
 const row=c=>c.snap?.people.find(p=>p[0]===c.id)
 const pilotSeat=()=>nav.snap?.crew.seats.find(s=>s.pilot===skipper.id)
 skipper.send('vehicle',{n:2})
 await until(()=>pilotSeat()&&row(skipper)?.[7]===2,'helm at pier')
 nav.send('ride',{n:skipper.id})
 await until(()=>pilotSeat()?.navigator===nav.id&&row(nav)[7]===6,'navigator aboard')
 third.send('ride',{n:skipper.id})
 nav.send('move',{keys:'wa',yaw:2})
 nav.send('action',{action:'anchor'})
 nav.send('destination',{n:8})
 await until(()=>pilotSeat()?.suggestion===8,'navigator suggests iron')
 assert.equal(row(third)[7],0)
 assert.ok(Math.abs(row(skipper)[13])<.01)
 skipper.send('adopt',{n:9})
 await pause(170)
 assert.equal(pilotSeat().suggestion,8)
 skipper.send('adopt',{n:8})
 await until(()=>pilotSeat()?.suggestion==null,'pilot adopts chart pin')
 nav.send('vehicle')
 await until(()=>row(nav)[7]===0&&!pilotSeat()?.navigator,'navigator disembarks onto pier')
 assert.ok(row(nav)[4]>1)
 nav.send('ride',{n:skipper.id})
 await until(()=>row(nav)[7]===6,'reboard')
 for(let i=0;i<10;i++){
 skipper.send('move',{keys:'wd',yaw:0})
 await pause(90)
 }
 const steering=()=>nav.snap.helms?.find(reading=>reading[0]===skipper.id)
 await until(()=>steering()?.[1]>75,'navigator sees starboard helm')
 assert.ok(Math.abs(steering()[2])<=3142&&steering()[3]>0&&steering()[4]>30)
 console.log('PASS navigator sees pilot steering and relative wind')
 const underway=row(nav)
 assert.ok(underway[5]<-165&&underway[13]>.25,'pilot moves despite navigator controls')
 skipper.send('move',{keys:'w',yaw:0})
 await until(()=>steering()?.[1]<10,'wheel centers when pilot releases steering')
 nav.send('vehicle');await pause(120)
 assert.equal(row(nav)[7],6)
 const helm=nav.snap.people.find(p=>p[0]===skipper.id)
 assert.ok(Math.abs(Math.hypot(helm[3]-row(nav)[3],helm[5]-row(nav)[5])-1.44)<.2)
 skipper.ws.close()
 await until(()=>row(nav)[7]===2&&nav.snap.crew.seats.some(s=>s.pilot===nav.id),'navigator inherits moving boat')
 assert.ok(!nav.snap.parked.some(b=>b.type===2))
 const moved=row(nav).slice()
 await pause(180)
 assert.ok(Math.hypot(row(nav)[3]-moved[3],row(nav)[5]-moved[5])>.2,'inherited momentum')
 third.send('ride',{n:nav.id})
 await pause(180)
 assert.equal(row(third)[7],0)
 await stop();await start('midgame','boarding')
 const next=await connect()
 await until(()=>next.snap?.parked.some(b=>b.type===2),'offline boat returned')
 assert.ok(!next.snap.crew.seats.length&&!next.snap.parked.some(b=>b.passenger))
 console.log('PASS two-seat motorboat, suggestions, moving exit lock, remote refusal, pilot loss and restart')
 await stop()
 }
 {
 await start('midgame','barter')
 const maker=await connect(),other=await connect(),helper=await connect()
 other.send('join',{n:1})
 await until(()=>other.snap?.crew.leader===other.id&&maker.snap?.crew.leader===maker.id,'separate trade leaders')
 maker.send('treaty',{n:1})
 await until(()=>other.snap.crew.offers.includes(0),'received treaty')
 other.send('treaty',{n:0,establish:true})
 other.send('treaty',{n:0,establish:true})
 await until(()=>maker.snap.crew.treaties.includes(1)&&other.snap.crew.stock[0]>=3,'ally has wood')
 const order={action:'offer',n:1,give:2,send:2,want:0,take:3,trips:3}
 const reply={action:'accept',n:0,id:1}
 maker.send('trade',{...order,plan:121})
 helper.send('trade',order)
 await pause(220)
 assert.equal(other.snap.crew.trade.deals.length,0)
 maker.send('trade',order)
 await until(()=>other.snap.crew.trade.deals[0]?.phase==='offered','trade proposed')
 other.send('trade',{...reply,plan:121})
 assert.ok(!('proposer' in other.snap.crew.trade.deals[0]))
 helper.send('trade',reply)
 await pause(180)
 assert.equal(maker.snap.crew.trade.deals[0].phase,'offered')
 maker.send('join',{n:1})
 other.send('vote',{n:maker.id})
 await until(()=>maker.snap.crew.id===1,'offer maker visits partner')
 maker.send('vote',{n:maker.id});other.send('vote',{n:maker.id})
 await until(()=>maker.snap.crew.leader===maker.id,'visiting maker elected')
 maker.send('trade',reply)
 await pause(180)
 assert.equal(other.snap.crew.trade.deals[0].phase,'offered')
 maker.send('join',{n:0})
 await until(()=>maker.snap.crew.id===0&&other.snap.crew.leader===other.id,'return to own beach')
 other.send('trade',reply);other.send('trade',reply)
 await until(()=>maker.snap.ships.some(s=>s.merchant&&s.load===2)&&other.snap.crew.trade.deals[0]?.phase==='outbound','one reserved merchant')
 const boat=maker.snap.ships.find(s=>s.merchant)
 maker.send('vehicle',{id:boat.id})
 await pause(200)
 assert.ok(maker.snap.ships.some(s=>s.merchant))
 await stop();await start('midgame','barter')
 const replacement=await connect()
 await until(()=>replacement.snap?.crew.trade.deals[0]?.phase==='outbound','save resumes deal')
 replacement.send('trade',{action:'stop',n:0,id:1})
 await until(()=>['recalled','cancelled'].includes(replacement.snap.crew.trade.deals[0]?.phase),'leader recalls shipment')
 console.log('PASS bilateral offer, elected leaders, reserved raft, duplicate acceptance and recall after restart')
 await stop()
 }
 {
 await start('islands','outpost-seed');await stop()
 const saved=JSON.parse(readFileSync(join(dir,'outpost-seed.json'),'utf8'))
 const crew=saved.crews[0],port=saved.islands[24],resting=saved.monsters.find(m=>m.island===25)
 port.owner=0;saved.t=5;crew.food=10
 saved.islands[48].owner=0
 crew.known=[1];crew.stock=[13,10,7,0,0];crew.robots=1
 Object.assign(resting,{hp:0,at:95,looted:true})
 for(const k of [17,13])crew.built.push({k,x:port.x+(k===17?0:4),y:1,z:port.z,source:24,r:0})
 writeFileSync(join(dir,'outpost.json'),JSON.stringify(saved),{flag:'wx'})
 await start('islands','outpost')
 const leader=await connect(),helper=await connect(),neighbor=await connect()
 leader.send('wake')
 await until(()=>leader.snap?.crew.leader===leader.id,'elect mine leader')
 helper.send('wake');neighbor.send('join',{n:1})
 await until(()=>neighbor.snap?.crew.id===1&&helper.snap?.crew.built[0]?.wait==='monster nearby','crew sees alarm')
 helper.send('action',{action:'sanctuary'})
 await pause(200)
 assert.equal(helper.snap.crew.food,10)
 leader.send('action',{action:'sanctuary'});leader.send('action',{action:'sanctuary'})
 await until(()=>helper.snap.crew.wharves?.[24]===1&&leader.snap.crew.wharves?.[24]===1,'sanctuary opens the mine')
 assert.equal(leader.snap.crew.food,5);assert.equal(leader.snap.crew.stock[2],7)
 assert.ok(!neighbor.snap.crew.wharves?.[24])
 const plan={n:48,revision:0,mask:7,turn:0}
 helper.send('outpost',plan)
 await pause(200)
 assert.equal(helper.snap.crew.sites.length,0)
 leader.send('outpost',plan);leader.send('outpost',plan)
 await until(()=>helper.snap.crew.sites.length===3,'crew accepts one order')
 assert.equal(helper.snap.crew.outpostRevision,1)
 assert.equal(helper.snap.crew.stock[2],0)

 await stop();await start('islands','outpost')
 const returning=await connect()
 await until(()=>returning.snap?.crew.wharves?.[24]>=1,'stored output restored')
 assert.ok(returning.snap.crew.gov.peace>returning.snap.t)
 assert.equal(returning.snap.crew.sites.length,3)
 returning.send('wake')
 await until(()=>returning.snap.crew.leader===returning.id,'leader returns')
 returning.send('outpost',{n:48,revision:1,cancel:true})
 await until(()=>returning.snap.crew.outpostRevision===2,'cancel after restart')
 assert.equal(returning.snap.crew.stock[2],7)
 assert.equal(returning.snap.crew.sites.length,0)
 console.log('PASS outpost authority, duplicate dispatch, save and cancellation')
 await stop()
 const record=JSON.parse(readFileSync(join(dir,'outpost.json'),'utf8'))
 assert.deepEqual(record.monsters.find(m=>m.island===25),resting)
 console.log('PASS shared mine alarm, sanctuary authorization, separate wharf, monster and storage persistence')
 }
 await start('islands','class')
 const page=await fetch(origin),header=page.headers.get('set-cookie')
 assert.ok(header?.includes('HttpOnly')&&header.includes('SameSite=Lax'))
 const cookie=header.split(';')[0]
 assert.equal((await fetch(origin,{headers:{Cookie:cookie}})).headers.get('set-cookie'),null)
 const invite=await fetch(origin+'/?crew=2',{headers:{Cookie:cookie}})
 assert.equal(invite.status,200)
 assert.equal(invite.headers.get('set-cookie'),null)
 assert.equal((await fetch(origin+'/?crew=8')).status,404)
 assert.equal((await fetch(origin+'/?crew=2&extra=1')).status,404)
 const pupil=await connect(false,false,cookie)
 assert.ok(pupil.saved&&!pupil.resumed&&!pupil.awake)
 await until(()=>pupil.snap,'beach preview')
 assert.equal(pupil.snap.crew.leader,0)
 assert.equal(pupil.snap.ranking[0][5],0)
 assert.equal(pupil.snap.members.length,0)
 pupil.send('name',{name:'Juniper'})
 pupil.send('join',{n:1})
 pupil.send('wake')
 pupil.send('gather',{island:1,node:0})
 await until(()=>pupil.snap?.crew.stock[0]===3,'harvest wood')
 pupil.send('action',{action:'basket'})
 await until(()=>pupil.kit?.basket,'craft basket')
 const closed=once(pupil.ws,'close')
 const nextTab=await connect(false,false,cookie)
 assert.equal((await closed)[0].code,4001)
 await until(()=>nextTab.snap&&nextTab.kit?.basket,'one active builder')
 assert.equal(nextTab.snap.people.length,1)
 assert.equal(nextTab.snap.crew.stock[0],0)
 await stop()
 const disk=readFileSync(join(dir,'class.json'),'utf8')
 assert.ok(!disk.includes(cookie.split('=')[1]))
 assert.equal(JSON.parse(disk).profiles.length,1)
 assert.equal(JSON.parse(disk).profiles[0][1].stats.work,3)
 await start('islands','class')
 const restored=await connect(false,false,cookie)
 const guest=await connect(false,false,(await fetch(origin)).headers.get('set-cookie').split(';')[0])
 await until(()=>restored.snap&&guest.snap&&restored.kit&&guest.kit,'independent students')
 assert.ok(restored.awake&&restored.resumed&&restored.kit.basket)
 assert.equal(restored.snap.crew.id,1)
 assert.equal(restored.snap.crew.leader,restored.id)
 assert.equal(guest.snap.ranking[1][5],1)
 guest.send('join',{n:1})
 await until(()=>guest.snap.crew.id===1,'sleeping visitor')
 assert.equal(guest.snap.members.length,1)
 restored.send('vote',{n:guest.id})
 guest.send('wake')
 await until(()=>restored.snap.members.length===2,'awake pair')
 assert.equal(restored.snap.crew.leader,restored.id)
 assert.equal(restored.snap.ranking[1][5],2)
 guest.send('join',{n:0})
 await until(()=>guest.snap.crew.id===0,'visitor returns')
 assert.equal(restored.snap.people.find(q=>q[0]===restored.id)[1],'Juniper')
 assert.ok(!guest.awake&&!guest.resumed&&!guest.kit.basket)
 assert.equal(guest.snap.crew.id,0)
 assert.ok(!JSON.stringify(restored.snap).includes(JSON.parse(disk).profiles[0][0]))
 restored.send('gather',{island:1,node:1})
 await until(()=>restored.snap.crew.stock[0]===5,'restored basket harvest bonus')
 console.log('PASS shared browser profiles, tab handoff, restart, separate sleeper and restored harvest bonus')
 await stop()
 await start()
 const [a,b]=await Promise.all([connect(),connect()])
 await until(()=>a.snap?.people.length===2&&b.snap?.people.length===2,'two sleepers')
 assert.equal(a.snap.people[0][1],'Builder '+a.snap.people[0][0])
 a.send('name',{name:'Nova'})
 await until(()=>b.snap.people.some(row=>row[1]==='Nova'),'identity baseline change')
 assert.ok(a.snap.people.every(p=>!p[10]))
 for(const c of [a,b])c.send('wake')
 await until(()=>a.snap.members.length===2,'both eligible to vote')
 for(const c of [a,b]){c.send('gather',{island:0,node:0});c.send('vote',{n:b.id})}
 await until(()=>a.snap.crew.stock[0]===3&&b.snap.crew.leader===b.id,'shared mining and vote')
 b.send('project',{n:5})
 await until(()=>a.snap.crew.project===5,'leader publishes rocket project')
 a.send('project',{n:1})
 a.send('autoBuild',{n:5,enabled:true})
 await pause(300)
 assert.equal(b.snap.crew.project,5)
 assert.ok(!b.snap.crew.autoBuild)
 b.send('autoBuild',{n:5,enabled:true})
 await until(()=>a.snap.crew.dispatch==='Recruit a helper or build a robot','shared project instructions')
 b.send('autoBuild',{n:5,enabled:false})
 await until(()=>!a.snap.crew.autoBuild,'stop project work')
 assert.equal(b.snap.crew.stock[0],3)
 a.send('gather',{island:0,node:1})
 await until(()=>b.snap.crew.stock[0]===6,'second node')
 b.send('place',{n:2})
 await until(()=>a.snap.built.length===1,'shared pier')
 assert.equal(b.controls,1)
 b.ws.send(packControls('w',Math.PI/2))
 await until(()=>a.snap.people.some(p=>p[0]===b.id&&p[3]>.4&&p[6]>1.5),'move and rotate')
 b.ws.close()
 await until(()=>a.snap.crew.leader===a.id&&a.snap.people.length===1,'leader handover')
 console.log('PASS simultaneous mining, single payout, election, pier, turn while moving, disconnect')
 await stop();await start()
 const back=await connect()
 await until(()=>back.snap,'rejoin')
 assert.equal(back.snap.built.length,1)
 assert.equal(back.snap.crew.stock[0],2)
 assert.equal(back.snap.crew.project,5)
 console.log('PASS elected leader sets project, survives handover and restart without reserving stock')
 assert.ok(back.snap.local.find(q=>q[0]===0)[3][1]>back.snap.t)
 console.log('PASS restart restores shared buildings, harvest cooldowns and inventory')
 back.send('join',{n:2})
 await until(()=>back.snap.crew.id===2,'distant player')
 const observers=await Promise.all([connect(false,false,null,4),connect(false,false,null,3),connect(false,false,null,2),connect(false,false,null,1),connect(true)])
 await until(()=>observers.every(c=>c.initial),'mixed first packets')
 for(const c of observers){
 assert.ok(c.initial.far.some(p=>p[0]===back.id),'distant player present on first packet')
 assert.equal(c.initial.crew.id,0)
 }
 for(const n of [0,2,0]){
 back.send('join',{n});back.send('name',{name:'Reef'+n})
 await until(()=>observers.every(c=>{
 const rows=c.snap.people.filter(r=>r[0]===back.id)
 return rows.length===1&&rows[0][2]===n&&rows[0][1]==='Reef'+n&&
 !!c.snap.far.find(r=>r[0]===back.id)===(n===2)
 }),'all versions follow crew change and rename')
 }
 back.ws.close()
 await until(()=>observers.every(c=>!c.snap.people.some(r=>r[0]===back.id)),'discard disconnected peer across patch versions')
 console.log('PASS simultaneous legacy and binary distant rosters with v1, v2, v3, v4 crossings and departure')
 await stop();await start('midgame')
 const pilot=await connect(),mate=await connect(false,true)
 await until(()=>pilot.snap&&mate.snap,'midgame')
 const mode=(c)=>c.snap.people.find(row=>row[0]===c.id)[7]
 assert.equal(mode(pilot),0)
 const motor=c=>c.snap.parked.find(h=>h.type===2&&h.crew===0)
 assert.ok(motor(pilot)&&pilot.snap.parked.some(h=>h.type===4))
 pilot.send('vehicle')
 await until(()=>mode(pilot)===2&&!motor(mate),'boat occupied')
 mate.send('vehicle')
 const startTime=performance.now(),initialZ=pilot.snap.people[0][5]
 pilot.frames=0;pilot.gaps=[]
 for(let i=0;i<15;i++){pilot.send('move',{yaw:0,keys:'w'});await pause(100)}
 pilot.send('move',{yaw:0,keys:''})
 const rate=pilot.frames*1000/(performance.now()-startTime)
 const sorted=pilot.gaps.slice().sort((a,b)=>a-b)
 console.log('Private movement',rate.toFixed(1),'updates/s, p95',Math.round(sorted[Math.floor(sorted.length*.95)]),'ms')
 assert.ok(rate>48&&mode(mate)===0&&pilot.snap.people[0][5]<initialZ-6)
 pilot.send('vehicle')
 await pause(150);assert.equal(mode(pilot),2)
 await pause(1950);pilot.send('vehicle')
 await until(()=>mode(pilot)===0&&motor(mate),'parked motorboat')
 let mooring=motor(mate)
 assert.ok(mooring.z<initialZ-6)
 mate.send('vehicle',{n:4});await pause(160)
 assert.equal(mode(mate),0)
 pilot.send('vehicle')
 await until(()=>mode(pilot)===2&&!motor(mate),'board same hull and remove parked model')
 pilot.send('vehicle')
 await until(()=>mode(pilot)===0&&motor(mate),'leave again')
 mooring=motor(mate)
 console.log('PASS exclusive seat, no remote boarding, speed lock and parked boat')
 assert.ok(pilot.snap.crew.robots>0&&pilot.snap.crew.known.includes(5))
 const chassis=switchPlan()
 chassis.push([0,3,0,13])
 mate.send('rover',{plan:chassis})
 await until(()=>mode(mate)===5&&pilot.snap.rovers?.some(r=>r.driver===mate.id),'remote rover seat')
 assert.equal(pilot.snap.rovers[0].design.cells.length,27)
 await until(()=>pilot.snap.rovers[0].powered===0,'motor interlock')
 pilot.send('switch');await pause(200)
 assert.equal(mate.snap.rovers[0].powered,0)
 mate.send('switch')
 await until(()=>pilot.snap.rovers[0].powered===6,'driver enables six motors')
 const initialRover=mate.snap.people.find(p=>p[0]===mate.id)
 for(let i=0;i<6;i++){mate.send('move',{keys:'w'});await pause(140)}
 mate.send('move',{keys:''})
 await until(()=>pilot.snap.people.some(p=>p[0]===mate.id&&Math.hypot(p[3]-initialRover[3],p[5]-initialRover[5])>.25),'remote rover motion')
 await pause(720);mate.send('vehicle')
 await until(()=>mode(mate)===0&&pilot.snap.parked.some(b=>b.type===6),'park rover')
 console.log('PASS modified Trail blueprint, shared driver, motion and parking')
 const startBoards=pilot.snap.crew.mill.boards
 await until(()=>pilot.snap.crew.mill.boards>startBoards&&mate.snap.crew.mill.generation>0&&mate.snap.crew.parts.CPU>0,'live power and production')
 const truck=c=>c.snap.parked.find(b=>b.type===6)
 const routeID=truck(pilot).id
 pilot.send('switch',{id:routeID})
 await until(()=>truck(mate).switchOn===false,'parked switch off')
 pilot.send('haul',{id:routeID,enabled:true})
 await pause(200)
 assert.ok(!truck(mate).controller)
 mate.send('switch',{id:routeID})
 await until(()=>truck(pilot).switchOn===true,'parked switch on')
 mate.send('ferry',{id:routeID,n:8})
 await until(()=>pilot.snap.crew.routes.some(r=>r.ferry?.id===routeID),'mate books ferry')
 pilot.send('ferry',{id:routeID,n:8,cancel:true})
 await until(()=>truck(mate)&&!mate.snap.crew.routes.some(r=>r.ferry),'release ferry reservation')
 console.log('PASS shared rover reservation and cancellation')
 mate.send('haul',{id:routeID,enabled:true})
 await until(()=>truck(pilot)?.hauling&&pilot.snap.haulers?.length===1,'shared rover controller')
 pilot.send('haul',{id:routeID,enabled:false})
 await until(()=>!truck(mate)?.hauling&&!mate.snap.haulers.length,'pause from another client')
 mate.send('haul',{id:routeID,enabled:true})
 await until(()=>truck(pilot)?.hauling,'resume installed controller')
 console.log('PASS synchronized autonomous driving, pause and resume')
 const rig=cranePlan()
 rig[5][5]=11
 pilot.send('crane',{n:0,plan:rig})
 mate.send('crane',{n:0,plan:rig})
 await until(()=>[mate,pilot].every(c=>c.snap.crew.routes[0].crane?.capacity===6&&c.snap.cranes.some(k=>k.target===8)),'shared dock installation')
 mate.send('batch',{n:0,size:4})
 await until(()=>pilot.snap.crew.routes[0].batch===4,'remote batch change')
 console.log('PASS two operators share a custom six-crate dock and change its trip limit')
 const quota={n:0,target:40,reserve:3,revision:0}
 mate.send('restock',quota)
 pilot.send('restock',{...quota,target:-1})
 await pause(200)
 assert.ok(!pilot.snap.crew.routes[0].revision)
 pilot.send('restock',quota)
 await until(()=>mate.snap.crew.routes[0].reserve===3,'leader sets wharf reserve')
 pilot.send('restock',{...quota,target:0})
 await pause(200)
 assert.equal(mate.snap.crew.routes[0].targetStock,40)
 mate.send('chips',{revision:0,target:2})
 await pause(190)
 assert.ok(!pilot.snap.crew.chips)
 pilot.send('chips',{revision:0,target:12})
 await until(()=>mate.snap.crew.chips?.target===12,'elected leader sets CPU target')
 pilot.send('chips',{revision:0,target:0})
 const line={n:18,revision:0,rule:{gate:18,inputs:[['wood','>=',11],['planks','<',24]]}}
 mate.send('line',line)
 await pause(180)
 assert.ok(!pilot.snap.crew.lines?.[18])
 pilot.send('line',line)
 await until(()=>mate.snap.crew.lineRevision?.[18]===1,'leader publishes sawmill control')
 pilot.send('line',{...line,rule:null})
 await pause(160)
 assert.deepEqual(mate.snap.crew.lines[18].inputs,line.rule.inputs)
 for(let c of clients)c.send('flight')
 await until(()=>clients.every(c=>c.snap.fleet?.length===2),'joint launch')
 console.log('PASS shared technology, motorboat, active automation and two pilots in orbit')
 const cells=[[0,0,0,1,0],[0,0,1,2,2],[0,1,0,9,0]]
 const pose={pilot:true,q:[0,.6,0,.8],face:0,x:3,y:6,z:-4}
 pilot.send('hull',{cells});pilot.send('pose',pose)
 await until(()=>mate.designs?.has(pilot.id)&&mate.snap.fleet.find(q=>q[0]===pilot.id)[8]===1,'replicated ship')
 assert.deepEqual(mate.designs.get(pilot.id).cells,cells)
 assert.deepEqual(mate.snap.fleet.find(q=>q[0]===pilot.id)[7],pose.q)
 const firstFast=mate.fast?.length||0,firstFull=mate.frames
 const began=performance.now()
 for(let i=1;i<=40;i++){
 pilot.send('pose',{...pose,x:3+i*.05})
 await pause(25)
 }
 const seconds=(performance.now()-began)*.001
 const stream=mate.fast.slice(firstFast)
 const extraHz=stream.length/seconds,actualHz=extraHz+(mate.frames-firstFull)/seconds
 assert.ok(extraHz>30&&actualHz>40,'extra ship samples between full frames: '+extraHz.toFixed(1)+' Hz, total '+actualHz.toFixed(1)+' Hz')
 assert.ok(stream.every(d=>d.ships.some(([id,x,y,z,v,q])=>id===pilot.id&&x>=300&&x<=500&&y===600&&z===-400&&v===1&&q[1]===.6)))
 assert.ok(stream.some(d=>d.ships.find(row=>row[0]===pilot.id)[1]>Math.round(100*d.baseline.find(row=>row[0]===pilot.id)[2])),'movement delivered before next full frame')
 pilot.send('pose',pose)
 await until(()=>mate.snap.fleet.find(q=>q[0]===pilot.id)[2]===3,'return after flight sample')
 if(!process.env.RIDGE_ORBIT_V2&&!process.env.RIDGE_ORBIT_V3&&!process.env.RIDGE_ORBIT_V4)assert.ok(mate.fleetPatches>0,'crew fleet patches active')
 assert.ok(!pilot.fast)
 console.log('PASS nearby flight stream',actualHz.toFixed(1),'updates/s including',extraHz.toFixed(1),'additional samples/s with legacy pilot')
 pilot.send('pose',{...pose,x:7010})
 await until(()=>pilot.correction,'visible edge correction')
 assert.deepEqual(pilot.correction,[3,6,-4])
 pilot.send('pose',{...pose,x:5})
 await until(()=>mate.snap.fleet.find(q=>q[0]===pilot.id)[2]===5,'movement after correction')
 mate.send('hull',{cells})
 mate.send('pose',{...pose,x:8,y:38,velocity:[-320,0,0]})
 pilot.send('pose',{...pose,x:3,y:38,velocity:[420,0,0]})
 await until(()=>pilot.impulse&&mate.impulse,'two-sided collision')
 assert.ok(pilot.impulse[0]<0&&pilot.impulse[0]===-mate.impulse[0])
 console.log('PASS network pilot contact exchanges equal opposing impulses')
 pilot.send('commission',{role:'cargo',node:0})
 await until(()=>mate.snap.yard.count===1,'shipyard order')
 pilot.send('prospect',{enabled:true})
 await until(()=>mate.snap.yard.belt?.auto,'shared prospect setting')
 const copy=mate.snap.fleet.find(q=>q[0]<0)
 assert.deepEqual(mate.designs.get(copy[0]).cells,cells)
 pilot.send('hull',{cells:cells.slice(0,2)})
 await until(()=>mate.designs.get(pilot.id).version===2,'new layout')
 assert.equal(mate.designs.get(pilot.id).cells.length,2)
 assert.equal(mate.designs.get(copy[0]).cells.length,3)
 pilot.ws.close()
 await until(()=>mate.snap.fleet.length===2&&mate.snap.fleet.some(q=>q[0]<0&&q[11]===1),'independent launch after pilot leaves')
 await stop();await start('midgame')
 const newcomer=await connect()
 await until(()=>newcomer.snap?.parked,'saved vehicles')
 assert.deepEqual(newcomer.snap.crew.lines[18].inputs,line.rule.inputs)
 assert.equal(newcomer.snap.crew.chips.target,12)
 newcomer.send('chips',{revision:1,target:0})
 await until(()=>newcomer.snap.crew.chips?.target===0,'successor restores continuous chip production')
 console.log('PASS CPU target authorization, stale edit rejection, restart and succession')
 assert.equal(newcomer.snap.crew.routes[0].targetStock,40)
 newcomer.send('restock',{...quota,target:0,reserve:0,revision:1})
 await until(()=>newcomer.snap.crew.routes[0].revision===2,'new leader removes limits')
 console.log('PASS cargo targets, permission checks, stale edits, restart and succession')
 newcomer.send('line',{n:18,revision:1,rule:null})
 await until(()=>newcomer.snap.crew.lineRevision[18]===2&&!newcomer.snap.crew.lines[18],'successor clears rule')
 console.log('PASS factory rule authorization, shared update, stale edit rejection, restart and succession')
 assert.equal(motor(newcomer).z,mooring.z)
 assert.equal(newcomer.snap.parked.find(b=>b.type===6).design.cells.length,27)
 assert.ok(truck(newcomer).controller&&truck(newcomer).hauling)
 console.log('PASS restored boat position, modified Trail chassis and controller')
 newcomer.send('freight',{revision:0,kind:1,goal:3})
 await until(()=>newcomer.snap.crew.freight.kind===1,'island freight board')
 newcomer.send('freight',{revision:0,cancel:true})
 newcomer.send('flight')
 await until(()=>newcomer.snap?.yard?.count===1&&newcomer.designs?.has(copy[0]),'restore active convoy')
 assert.deepEqual(newcomer.designs.get(copy[0]).cells,cells)
 assert.ok(newcomer.snap.yard.belt.auto)
 assert.equal(newcomer.snap.yard.belt.ships[0].capacity,4)
 console.log('PASS pilots exchange oriented hulls, build a copy, edit, disconnect and rejoin a saved convoy')
 const prospector=await connect()
 prospector.send('flight')
 await until(()=>prospector.snap?.remaining,'asteroid chart')
 prospector.send('freight',{revision:1,cancel:true})
 const dock=await connect()
 await until(()=>dock.snap?.crew.freight?.revision===1,'shore dispatch')
 const ore=prospector.snap.remaining[1],crystals=prospector.snap.crystal
 prospector.send('hull',{cells})
 const rock=placeRock(prospector.rocks[1],prospector.snap.t)
 const mining={...pose,x:rock.x,y:rock.y+rock.r+8,z:rock.z,velocity:[0,0,0]}
 prospector.send('hull',{cells:[[0,0,0,1,0]]})
 prospector.send('pose',mining)
 prospector.send('mine',{node:1,shipVersion:2})
 await until(()=>prospector.snap.fleet.some(q=>q[0]===prospector.id&&q[2]===rock.x&&q[8]===0),'rejected hull pose')
 assert.equal(prospector.snap.remaining[1],ore)
 assert.equal(prospector.snap.crystal,crystals)
 prospector.send('hull',{cells})
 prospector.send('pose',mining)
 prospector.send('mine',{node:1,shipVersion:1})
 await until(()=>prospector.snap.fleet.some(q=>q[0]===prospector.id&&q[8]===3),'repaired hull')
 assert.equal(prospector.snap.remaining[1],ore)
 console.log('PASS rejected and stale hulls cannot bypass cargo capacity')
 prospector.send('pose',mining)
 prospector.send('mine',{node:1,shipVersion:3})
 await pause(180)
 assert.equal(prospector.load,0)
 const match=()=>{
 placeRock(rock,prospector.snap.t)
 prospector.send('pose',{...mining,x:rock.x,y:rock.y+rock.r+8,z:rock.z,velocity:[rock.vx,rock.vy,rock.vz]})
 }
 match()
 prospector.send('mine',{node:1,shipVersion:3})
 await until(()=>prospector.load===3&&prospector.snap.remaining[1]===ore-3,'loaded asteroid ore')
 assert.equal(prospector.snap.crystal,crystals)
 await pause(710)
 match()
 prospector.send('mine',{node:1,shipVersion:3})
 await until(()=>prospector.load===4,'cargo limit')
 prospector.send('pose',{...mining,x:0,y:6,z:0})
 await until(()=>prospector.load===0&&prospector.snap.crystal===crystals+4,'banked cargo')
 console.log('PASS asteroid capture speed, hold capacity, ore conservation and unloading')
 assert.equal(dock.snap.crew.freight.done,0,'crystals cannot fill an iron order')
 assert.equal(newcomer.snap.yard.freight.kind,1,'stale and unauthorized cancellation refused')
 const surveyor=await connect()
 surveyor.send('flight')
 await until(()=>surveyor.snap?.surface?.length===33,'surface sharing')
 // Keep the exact inventory assertions clear of the six-second production tick.
 await until(()=>surveyor.snap.t%6<3&&newcomer.snap.t===surveyor.snap.t,'synchronized stock before production')
 const worlds=systemLayout(),sites=surfaceSites(worlds)
 advanceSites(sites,worlds,surveyor.snap.t)
 const vein=sites[0]
 const foot={x:vein.x,y:vein.y+2,z:vein.z,face:0,pilot:false}
 const iron=surveyor.snap.yard.iron
 surveyor.send('pose',foot)
 surveyor.send('surface',{node:0})
 await until(()=>surveyor.load===3&&newcomer.snap.surface[0][0]===45,'shared iron extraction')
 assert.equal(newcomer.snap.yard.iron,iron)
 assert.deepEqual(surveyor.manifest,[0,3,0,0,0])
 surveyor.send('hull',{cells})
 surveyor.send('pose',{...pose,velocity:[21,0,0]})
 await pause(130)
 assert.equal(surveyor.load,3)
 assert.equal(dock.snap.crew.freight.flying,3)
 assert.equal(dock.snap.crew.freight.done,0)
 surveyor.send('pose',{...pose,velocity:[0,0,0]})
 await until(()=>surveyor.load===0&&newcomer.snap.yard.iron===iron+3,'iron cargo landed')
 await until(()=>dock.snap.crew.freight.done===3&&newcomer.snap.yard.freight.done===3,'shared freight receipt')
 assert.equal(dock.snap.crew.freight.flying,0)
 console.log('PASS island request and pilot delivery, permission, material and arrival checks')
 console.log('PASS surface ore remains aboard until slow Juniper approach')
 // A second independent surveyor is still at the vein.
 const second=await connect()
 second.send('flight')
 await until(()=>second.snap?.surface,'second surveyor')
 advanceSites(sites,worlds,second.snap.t)
 Object.assign(foot,{x:vein.x,y:vein.y+2,z:vein.z})
 const steel=surveyor.snap.yard.steel,cpu=surveyor.snap.yard.cpu
 for(const miner of [second,newcomer]){
 miner.send('pose',foot)
 miner.send('drill',{node:0})
 }
 await until(()=>clients.every(a=>a===dock?a.snap.crew.operations.some(q=>q.node===0):a.snap.surface[0][1]===0),'crew drill')
 assert.equal(second.route,40)
 assert.equal(newcomer.snap.yard.steel,steel-2)
 assert.equal(newcomer.snap.yard.cpu,cpu-1)
 await stop();await start('midgame')
 const returning=await connect()
 returning.send('flight')
 await until(()=>returning.snap?.surface?.[0]?.[2]>0,'restored working drill')
 assert.equal(returning.snap.yard.freight.done,3,'delivery survives a restart')
 assert.deepEqual(returning.snap.surface[0],[44,0,1])
 console.log('PASS shared vein, concurrent drill order billed once, saved production')
 const wing=await connect(false,'text')
 wing.send('flight')
 await until(()=>wing.snap?.fleet,'second pilot in orbit')
 advanceSites(sites,worlds,returning.snap.t)
 const landing={...pose,x:sites[3].x,y:sites[3].y+6,z:sites[3].z}
 for(const v of [returning,wing]){
 v.send('hull',{cells})
 v.send('pose',landing)
 }
 const foe=v=>v.snap.patrols?.find(q=>q[0]==='patrol-1-0')
 await until(()=>foe(wing)?.[5]&&foe(returning)?.[5],'shared patrol charge')
 assert.equal(foe(wing)[5],foe(returning)[5])
 await until(()=>wing.fast?.some(d=>d.guards.some(row=>row[0]==='patrol-1-0'&&row[5]&&row[6])),'fast patrol warning and aim')
 assert.ok(!returning.fast)
 function fire(v){
 const [,x,y,z]=foe(v)
 const d=Math.hypot(x-landing.x,y-landing.y,z-landing.z)
 v.send('salvo',{patrol:'patrol-1-0',dx:(x-landing.x)/d,dy:(y-landing.y)/d,dz:(z-landing.z)/d})
 }
 fire(returning)
 await until(()=>foe(wing)?.[4]===18,'shared damage')
 fire(wing)
 await until(()=>wing.hit?.disabled&&!foe(wing)&&!foe(returning),'shared defeat')
 assert.equal(returning.hit.disabled,false)
 await stop();await start('midgame')
 const scout=await connect()
 scout.send('flight');scout.send('pose',landing)
 await until(()=>scout.snap?.fleet?.some(q=>q[0]===scout.id&&q[2]===landing.x),'return to battlefield')
 assert.ok(!foe(scout))
 console.log('PASS shared patrol lock, two-pilot damage, defeat and save recovery')
 await stop()}
 if(serveClass){
 await flightWorld()
 assert.match(origin,/^http:\/\/192\.168\./,'no classroom network')
 console.log('RIDGE_CLASS_WORLD='+origin)
 const done=AbortSignal.timeout(180000)
 const [reason]=await Promise.race([once(host,'message',{signal:done}).catch(()=>['expired']),once(host,'exit').then(()=>['unexpected exit'])])
 console.log('Class world',reason)
 assert.notEqual(reason,'unexpected exit')
 }else if(parentPort){
 origin=workerData.origin
 const finish=new Promise(done=>parentPort.on('message',message=>{
 if(message.finish)done()
 }))
 try{
 const result=await crowd(workerData.count,workerData.offset)
 if(result)parentPort.postMessage(result)
 await finish
 }finally{parentPort.close()}
 }else{
 if(classAddress){
 const url=new URL(classAddress)
 assert.ok(/^192\.168\.\d+\.\d+$/.test(url.hostname)&&url.protocol==='http:'&&url.origin===classAddress&&Number(url.port)>1024,'expected a temporary classroom address')
 const response=await fetch(classAddress,{redirect:'error',signal:AbortSignal.timeout(8000)})
 await response.body?.cancel()
 assert.ok(response.ok&&response.headers.get('ridge-class-probe')==='disposable','refusing to join a live campaign')
 origin=classAddress
 }else if(formation||mixed)await flightWorld();else await start()
 // Only pin the disposable host and this driver. Apply to all existing
 // threads before creating client workers, which inherit the driver mask.
 const serverCPUs=process.env.RIDGE_HOST_CPUS,clientCPUs=process.env.RIDGE_CLIENT_CPUS
 if(serverCPUs||clientCPUs){
 assert.ok(host,'use affinity only with a local server')
 assert.equal(process.platform,'linux','CPU isolation requires Linux taskset')
 const parse=list=>{
 assert.match(list??'',/^\d+(,\d+)*$/,'supply both CPU lists as comma-separated CPU numbers')
 const cpus=list.split(',').map(Number)
 assert.ok(cpus.every(n=>n<1048576),'invalid CPU number')
 return new Set(cpus)
 }
 const server=parse(serverCPUs),driver=parse(clientCPUs)
 assert.ok([...server].every(n=>!driver.has(n)),'overlapping host and client CPUs')
 for(const [pid,list] of [[host.pid,serverCPUs],[process.pid,clientCPUs]]){
 execFileSync('taskset',['-acp',list,String(pid)],{stdio:['ignore','ignore','inherit']})
 // Linux can silently intersect a requested mask with the cgroup's CPUs.
 const actual=readFileSync('/proc/'+pid+'/status','utf8').match(/^Cpus_allowed:\s*([a-f0-9,]+)/mi)
 assert.ok(actual,'CPU affinity unavailable')
 const expected=[...parse(list)].reduce((mask,n)=>mask|(1n<<BigInt(n)),0n)
 assert.equal(BigInt('0x'+actual[1].replaceAll(',','')),expected,'kernel narrowed CPU affinity')
 }
 console.log('Isolated host CPUs',serverCPUs,'client CPUs',clientCPUs)
 }
 const count=Number(process.env.RIDGE_TEST_PLAYERS||32),threads=Number(process.env.RIDGE_CLIENT_THREADS||(mixed?2:1))
 assert.ok(Number.isInteger(count)&&count>=2&&count<=512)
 assert.ok(Number.isInteger(threads)&&threads>=1&&threads<=Math.min(count,16))
 if(mixed)assert.ok(!formation&&threads>=2&&threads%2===0&&count>=4&&count%2===0,'mixed needs even clients and threads, without --formation')
 if(threads===1)report([await crowd(count,0)],count)
 else{
 // Keep every client connected through the slowest worker's last sample.
 const workers=Array.from({length:threads},(_,i)=>{
 const offset=Math.floor(count*i/threads)
 return new Worker(new URL(import.meta.url),{workerData:{mixed,base:mixed&&i>=threads/2?count/2:0,formation:mixed?i>=threads/2:formation,origin,offset,count:Math.floor(count*(i+1)/threads)-offset}})
 })
 try{
 const groups=await Promise.all(workers.map(async w=>(await once(w,'message'))[0]))
 const teams=new Map(groups.flatMap(g=>g.teams)),pilots=groups.flatMap(g=>g.pilots)
 if(mixed){
 assert.equal(pilots.length,count/2)
 const shore=[...teams].filter(([id])=>!pilots.includes(id)).map(([,team])=>team)
 assert.deepEqual(pilots.map(id=>teams.get(id)).sort(),shore.sort(),'balanced crews across realms')
 }
 assert.equal(teams.size,count)
 const results=workers.map(async w=>(await once(w,'message'))[0])
 const begin=performance.now()+150
 for(const w of workers)w.postMessage({teams,pilots,begin})
 const samples=await Promise.all(results)
 if(mixed){
 const failures=[]
 for(const orbital of [false,true]){
 try{report(samples.filter(r=>r.formation===orbital),count/2,orbital)}
 catch(error){failures.push(error)}
 }
 if(failures.length)throw new AggregateError(failures,'mixed classroom timing failed')
 console.log('PASS',count,'simultaneous island and orbital clients sharing',new Set(teams.values()).size,'crew stores')
 }else report(samples,count)
 }finally{
 await Promise.all(workers.map(async w=>{
 if(w.threadId===-1)return
 const ended=new Promise(resolve=>w.once('exit',resolve))
 w.postMessage({finish:true})
 const deadline=setTimeout(()=>w.terminate(),20000)
 try{await ended}finally{clearTimeout(deadline)}
 }))
 }
 }
 }
}finally{await stop()}

async function crowd(count,offset){
 for(let i=0;i<count;i+=16)await Promise.all(Array.from({length:Math.min(16,count-i)},async(_,j)=>{
 const c=formation?await connect(false,process.env.RIDGE_ORBIT_TEXT?'text':true):await connect()
 if(formation){
 c.team=offset+i+j-(workerData?.base||0)
 c.send('join',{n:c.team%8});c.send('flight')
 c.send('hull',{cells:[[0,0,0,1,0],[0,0,1,2,2],[0,1,0,9,0]]})
 c.send('pose',flightPose(c.team,0))
 }else{c.team=(offset+i+j)%8;c.send('join',{n:c.team});c.send('wake')}
 }))
 if(formation)await until(()=>clients.every(c=>c.snap?.fleet?.some(q=>q[0]===c.id&&q[8]===1)),'flight formation launch')
 else await until(()=>clients.every(c=>c.snap?.crew.id===c.team&&c.snap.people.some(p=>p[0]===c.id&&p[10])),'awake on assigned island')
 let startTime,teams=new Map(clients.map(c=>[c.id,c.team%8])),pilots=formation?[...teams.keys()]:[]
 if(parentPort){
 parentPort.postMessage({teams:[...teams],pilots})
 const [sync]=await beginGroup
 if(sync.finish)return
 teams=sync.teams;pilots=sync.pilots
 startTime=sync.begin;await pause(Math.max(0,startTime-performance.now()))
 }
 if(formation){
 const ids=pilots
 for(const c of clients){
 c.follow=ids[(ids.indexOf(c.id)+1)%ids.length]
 c.frames=c.bytes=c.time=c.fastCount=c.flightPatches=0;c.gaps=[];c.measuring=true
 }
 }
 const self=c=>c.snap.people.find(p=>p[0]===c.id)
 if(!formation)for(let c of clients){
 c.frames=c.bytes=c.deltas=c.inventory=0;c.gaps=[];c.time=0;c.start=self(c);c.startTime=c.lastWorld=c.snap.t;c.worldGaps=[];c.travel2=0;c.lastYaw=c.start[6];c.rotation=0
 }
 const begin=startTime??performance.now(),iterations=Number(process.env.RIDGE_STEPS||30)
 assert.ok(Number.isInteger(iterations)&&iterations>=30)
 const rate=Number(process.env.RIDGE_INPUT_HZ||(classAddress?clients[0].motionHz:10))
 assert.ok(Number.isInteger(rate)&&rate>=10&&rate<=60)
 const finish=begin+iterations*100
 let deadline=begin,commands=0
 while(performance.now()<finish){
 const seconds=(performance.now()-begin)/1000
 commands++
 for(let c of clients){
 if(formation){
 const pose=flightPose(c.team,seconds)
 if(c.binaryPilot&&!process.env.RIDGE_JSON_INPUT)c.ws.send(packPilotPose(pose))
 else c.send('pose',pose)
 continue
 }
 const yaw=seconds*.5+(process.env.RIDGE_SPREAD?c.id%30*.14:0)
 if(c.controls&&!process.env.RIDGE_LEGACY&&!process.env.RIDGE_JSON_INPUT)c.ws.send(packControls('w',yaw))
 else c.send('move',{keys:'w',yaw})
 }
 deadline=Math.max(performance.now(),deadline+1000/rate)
 await pause(Math.max(1,Math.min(deadline,finish)-performance.now()))
 if(!formation&&!clients[0].mid&&performance.now()>=(begin+finish)/2)for(const c of clients){c.mid=self(c);c.rotation=0}
 }
 const elapsed=(performance.now()-begin)/1000
 const gaps=clients.flatMap(c=>c.gaps).sort((a,b)=>a-b)
 const slowest=Math.min(...clients.map(c=>c.frames))
 if(classAddress)console.log('LAN group',offset,formation?'flight':'shore','min Hz',(slowest/elapsed).toFixed(1),'min sector Hz',formation?(Math.min(...clients.map(c=>c.flightPatches))/elapsed).toFixed(1):'-','p99 ms',Math.round(gaps[Math.floor(gaps.length*.99)]),'max queued input',Math.max(...clients.map(c=>c.ws.bufferedAmount)))
 if(formation){
 for(const c of clients){
 assert.ok(c.snap.fleet.length===pilots.length&&c.designs?.has(c.follow),'complete formation and remote hull')
 if(!process.env.RIDGE_ORBIT_V2&&!process.env.RIDGE_ORBIT_TEXT)assert.ok(c.flightPatches>elapsed*10,'sector patches active')
 else assert.ok(!c.flightPatches,'legacy peers never receive patches')
 assert.ok(c.fastCount>elapsed*10&&c.moved&&c.turned&&!c.correction,'moving and rotating remote pilot')
 }
 }else{
 for(const c of clients){
 const end=self(c)
 assert.ok(c.travel2>1,'player moved')
 assert.ok(Number.isFinite(end[6])&&c.rotation>.1,'player turned during second half')
 }
 assert.ok(clients.every(c=>c.deltas>0&&c.snap.crew.id===c.team&&c.snap.local.length),'delta baselines retained')
 for(const c of clients){
 assert.ok(c.inventory>=2,'private inventory continues updating')
 assert.ok(c.snap.members.every(([id])=>teams.get(id)===c.team),'crew roster isolated')
 if(mixed){
 assert.equal(c.snap.crew.stock[4],80+c.team,'shore and orbit share crystal stores')
 assert.deepEqual(new Set(c.snap.members.map(([id])=>id)),new Set([...teams].filter(([,team])=>team===c.team).map(([id])=>id)),'complete crew includes pilots')
 assert.ok(!c.snap.people.some(([id])=>pilots.includes(id)),'no orbital ghosts on land')
 }
 assert.equal(new Set(c.snap.people.map(p=>p[0])).size,c.snap.people.length,'no duplicate near and distant rows')
 }
 }
 assert.ok(slowest/elapsed>=10&&clients.every(c=>c.ws.readyState===1),'sustained at least ten updates/s per client')
 const simulated=formation?null:Math.min(...clients.map(c=>c.snap.t-c.startTime))
 return {formation,elapsed,commands,rate,slowest,gaps,simulated,worldGaps:formation?[]:clients.flatMap(c=>c.worldGaps),frames:clients.reduce((n,c)=>n+c.frames,0),target:formation?clients[0].orbitHz:clients[0].motionHz,bytes:clients.reduce((n,c)=>n+c.bytes,0)}
}
function flightPose(index,seconds){
 const angle=seconds*.6,s=Math.sin(angle),c=Math.cos(angle)
 // Rigid formation of independent ships on a curved course above Juniper.
 return {pilot:true,x:(index%24-12)*8+18*s,y:400,z:(Math.floor(index/24)-10)*8+18*c,
 face:Math.PI/2-angle,q:[0,-Math.sin((Math.PI/2-angle)/2),0,Math.cos((Math.PI/2-angle)/2)],velocity:[10.8*c,0,-10.8*s]}
}
function report(results,count,orbital=formation){
 const {rate,target}=results[0]
 if(orbital)assert.ok(results.every(r=>r.formation&&r.target===target&&[30,60].includes(target)),'all load workers must be in orbit')
 const sent=Math.min(...results.map(r=>r.commands/r.elapsed))
 const elapsed=Math.max(...results.map(r=>r.elapsed)),slowest=Math.min(...results.map(r=>r.slowest))
 const hz=Math.min(...results.map(r=>r.slowest/r.elapsed))
 const gaps=results.flatMap(r=>r.gaps).sort((a,b)=>a-b)
 const bandwidth=results.reduce((sum,r)=>sum+r.bytes/r.elapsed,0)
 console.log(orbital?'Orbital formation':'Island crowd','· client threads',results.length)
 console.log('Mean snapshot bytes',Math.round(results.reduce((sum,r)=>sum+r.bytes,0)/results.reduce((sum,r)=>sum+r.frames,0)))
 console.log('Minimum movement commands per client per second',sent.toFixed(1),'requested',rate)
 if(!orbital){
 const intervals=results.flatMap(r=>r.worldGaps).sort((a,b)=>a-b)
 console.log('World sample spacing p95',intervals[Math.floor(intervals.length*.95)].toFixed(1),'ms, p99',intervals[Math.floor(intervals.length*.99)].toFixed(1),'ms')
 }
 if(!orbital)console.log('Minimum world seconds received per real second',Math.min(...results.map(r=>r.simulated/r.elapsed)).toFixed(3))
 if(sent<rate*.8)console.log('Underdriven test, observed minimum updates/s',hz.toFixed(1),'p99 gap',Math.round(gaps[Math.floor(gaps.length*.99)]),'ms')
 assert.ok(sent>=rate*.8,'load driver fell below 80% of requested command rate')
 console.log('PASS',count,classAddress?'classroom LAN sockets,':'loopback sockets,',elapsed.toFixed(2),'s, minimum snapshots',slowest,'minimum updates/s',hz.toFixed(1),'target',target,'p95 gap',Math.round(gaps[Math.floor(gaps.length*.95)]),'ms, p99',Math.round(gaps[Math.floor(gaps.length*.99)]),'ms, total snapshot KiB/s',Math.round(bandwidth/1024))
}
