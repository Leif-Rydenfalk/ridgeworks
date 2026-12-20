import assert from 'node:assert/strict'
import {deflateRawSync} from 'node:zlib'
import {fleetPatch,snapshotReceipt,packPilotPose,readPilotPose,flightBase,flightDelta,packFleet,isOrbitFrame,packOrbit,unpackOrbit,readControls,packControls,controlStream,withDistant,motionPatch,packMotion,unpackMotion} from '../rules/snapshot.mjs'
import {WSConn,textFrame,binaryFrame,relayWrites} from '../ws.mjs'
import {EventEmitter} from 'node:events'
{
 const fleet=Array.from({length:64},(_,i)=>[i+1,i%8,i*5.1,20+i,-i*.5,i*.12,85+i%14,[0,Math.sin(i),0,Math.cos(i)],i+1])
 const yard={iron:30,haulers:[],order:'Quartz'}
 const first=packFleet({t:2,fleet,yard,remaining:[32,40]})
 const client=unpackOrbit(first.buffer)
 client.yard.iron=0
 const next=packFleet({t:2.1,fleet:fleet.map(row=>row.map((v,j)=>j===2?v+.23:v)),yard,remaining:[32,40]})
 const patch=fleetPatch(next,first)
 const size=b=>deflateRawSync(b,{level:2}).length
 assert.ok(isOrbitFrame(patch.buffer))
 assert.ok(size(patch)<size(next)/2)
 const second=unpackOrbit(patch.buffer,client)
 assert.deepEqual(second,unpackOrbit(next.buffer))
 assert.equal(client.yard.iron,0)
 const changed=packFleet({t:2.2,fleet:fleet.slice(1),yard:{iron:9,haulers:[[-3,7,14]]},remaining:[29,40]})
 const third=fleetPatch(changed,next)
 assert.throws(()=>unpackOrbit(third.buffer,client),/baseline/)
 assert.throws(()=>unpackOrbit(third.buffer),/baseline/)
 assert.deepEqual(unpackOrbit(third.buffer,second),unpackOrbit(changed.buffer))
 const restored=unpackOrbit(changed.buffer)
 assert.deepEqual(unpackOrbit(fleetPatch(next,changed).buffer,restored),second)
 console.log('PASS 64 moving ships compressed fleet bytes',size(next),'patch',size(patch),'cargo, roster and missed baseline recovery')
}
{
 const socket={readyState:1,send:bytes=>acks.push(bytes[0]|bytes[1]<<8)},acks=[]
 const receive=snapshotReceipt(socket)
 for(let i=0;i<65544;i++)receive()
 assert.equal(acks.length,8193)
 assert.deepEqual(acks.slice(-3),[65528,0,8])
 socket.readyState=3
 for(let i=0;i<8;i++)receive()
 assert.equal(acks.length,8193)
 console.log('PASS cumulative browser receipts wrap and stop on close')
}
{
 const pose={op:'pose',x:-6543.2345,y:.25,z:31,face:-1.234,pilot:true,docked:true,q:[0,0,0,1],velocity:[-2,120,0]}
 const bytes=packPilotPose(pose)
 assert.equal(bytes.length,45)
 const offset=Buffer.concat([Buffer.of(1,2),bytes]).subarray(2)
 const decoded=readPilotPose(offset)
 assert.ok(Math.abs(decoded.x-pose.x)<.001)
 assert.deepEqual(decoded,{...pose,x:Math.fround(pose.x),face:Math.fround(pose.face)})
 const eva=packPilotPose({...pose,pilot:false,docked:false})
 assert.equal(eva.length,29)
 assert.deepEqual(readPilotPose(eva).velocity,pose.velocity)
 const legacy=packPilotPose({...pose,pilot:false,velocity:null})
 assert.equal(legacy.length,17)
 assert.ok(!readPilotPose(legacy).velocity)
 assert.ok(!readPilotPose(eva).pilot&&!readPilotPose(eva).docked)
 for(const invalid of [bytes.subarray(1),packPilotPose({...pose,q:[0,0,0,0]}),packPilotPose({...pose,x:Infinity}),packPilotPose({...pose,velocity:[NaN,0,0]})])assert.equal(readPilotPose(invalid),undefined)
 console.log('PASS binary flight and EVA controls, docking, sliced frames and invalid telemetry')
}
{
 const writes=[]
 const wire=Object.assign(new EventEmitter(),{setNoDelay(){},write(bytes){writes.push(bytes)}})
 const socket=new WSConn(wire,{headers:{},socket:wire})
 const movement=binaryFrame(Uint8Array.of(11,12)),inventory=textFrame('{"private":{}}')
 assert.ok(socket.sendFrame(Buffer.concat([movement,inventory]),2))
 assert.ok(socket.sendFrame(movement))
 assert.equal(socket.msgsOut,3)
 assert.equal(writes.length,2)
 assert.equal(socket.bytesOut,2*movement.length+inventory.length)
 assert.deepEqual(writes[0].subarray(movement.length),inventory)
 assert.deepEqual(writes[1],movement)
 console.log('PASS movement and private inventory maintain separate frame boundaries and counters')
}
{
 const create=()=>{
 const wire=Object.assign(new EventEmitter(),{setNoDelay(){},write(){}})
 return new WSConn(wire,{headers:{},socket:wire})
 }
 const slow=create(),fast=create(),live=new Map([[7,slow],[8,fast]])
 const frame=binaryFrame(new Uint8Array(65536))
 const credits=[],credit=batch=>credits.push(batch)
 slow.socket.writableNeedDrain=true
 const combined=Buffer.concat([frame,textFrame('{"private":{}}')])
 relayWrites([7,frame,8,{bytes:combined,count:2}],live,credit)
 assert.equal(fast.msgsOut,2)
 relayWrites([7,frame],live,credit)
 assert.deepEqual(credits,[[8,combined.length]])
 assert.equal(slow.socket.listenerCount('drain'),1)
 slow.socket.writableNeedDrain=false
 slow.socket.emit('drain')
 assert.deepEqual(credits[1],[7,2*frame.length])
 relayWrites([7,frame],live,credit)
 assert.deepEqual(credits[2],[7,frame.length])
 slow.socket.writableNeedDrain=true
 relayWrites([7,frame],live,credit)
 live.delete(7);slow.socket.emit('drain')
 assert.equal(credits.length,3)
 console.log('PASS socket thread releases only drained player bytes and ignores departed sockets')
}
for(let bits=0;bits<512;bits++){
 const keys=[...'wasdcuqeb'].filter((_,i)=>bits&(1<<i)).join('')
 const yaw=(bits-256)*.135
 const value=readControls(packControls(keys,yaw))
 assert.equal(value.keys,keys)
 assert.ok(Math.abs(value.yaw-yaw%(2*Math.PI))<=.000101)
}
for(const bytes of [[255,255,0,0],[0,0,255,127],[1],[1,2,3,4,5]])assert.equal(readControls(bytes),undefined)
const input=controlStream()
assert.ok(input('wd',0,0))
assert.ok(!input('dw',0,100))
assert.ok(input('wd',0,200))
assert.ok(input('w',0,201))
assert.ok(input('w',.4,202))
assert.ok(input('',.4,203))
assert.ok(input('',.4,204,true))
console.log('PASS all 512 control combinations, heading wrap, immediate changes, heartbeat and forced release')
const formation=Array.from({length:512},(_,i)=>[65535+i,-699999+i,700000,20,i%2?0:17,i%2?-1.44:[0,Math.sin(i),0,Math.cos(i)]])
const freighter=[-35,8,4,9,1,1.2,.01,'patrol-1-0']
const beam=['patrol-1-0',1,2,3,36,-35,[1,2,3]]
for(const withBots of [false,true]){
 const packet=packOrbit(87.2,withBots?[...formation,freighter]:formation,withBots?[beam]:[])
 assert.ok(isOrbitFrame(packet.buffer))
 const sample=unpackOrbit(packet.buffer)
 assert.equal(sample.orbitMotion,87.2)
 assert.deepEqual(sample.guards,withBots?[beam]:[])
 if(withBots)assert.deepEqual(sample.ships.pop(),freighter)
 assert.equal(sample.ships.length,512)
 for(const [i,row] of sample.ships.entries()){
 assert.deepEqual(row.slice(0,5),formation[i].slice(0,5))
 if(row[4])assert.ok(row[5].every((v,j)=>Math.abs(v-formation[i][5][j])<.000016))
 else assert.equal(row[5],formation[i][5])
 }
}
assert.ok(!isOrbitFrame(packMotion([],JSON.stringify({t:2})).buffer))
const shared={t:8.25,crystal:11,remaining:[20,24],yard:{iron:18},patrols:[beam],
 fleet:[[8,4,-7000,24.25,6400,1.5,77.5,[0,.6,0,.8],2],[9,2,1,3,-7,-1,100,null,0],[-1,6,9,4,3,1,12,null,1,'cargo']]}
const fullOrbit=packFleet(shared).buffer
assert.ok(isOrbitFrame(fullOrbit))
assert.deepEqual(unpackOrbit(fullOrbit),shared)
console.log('PASS 512 orbital poses, mixed jetpacks, haulers and patrol beams')
// Compare the new wire format against a complete independently encoded
// v2 pose at every precision boundary, including a skipped sample.
{
 const fleet=formation.map(([id,x,y,z,v,q],i)=>[id,i%8,x/100,y/100,z/100,.123456,90,v?q:null,v])
 const server=flightBase(80,fleet)
 const client=unpackOrbit(packFleet({t:80,fleet}).buffer)
 const moved=formation.map(([id,x,y,z,v,q],i)=>[id,x+(i%2?1400000:0),y-i*2,z-64,v,
 v?[Math.sin(i),-q[1],Math.cos(i),-q[3]]:q+i*.0003])
 for(const rows of [formation,moved,[moved[511],moved[7],moved[0],freighter],[freighter]]){
 const bytes=flightDelta(81,rows,[beam],server)
 assert.ok(isOrbitFrame(bytes.buffer))
 assert.deepEqual(unpackOrbit(bytes.buffer,client),unpackOrbit(packOrbit(81,rows,[beam]).buffer))
 assert.throws(()=>unpackOrbit(bytes.buffer,{...client,t:79}),/baseline/)
 }
 const pose=[...formation[0]]
 pose[4]++
 assert.equal(flightDelta(82,[pose],[],server),null,'refit needs independent sample')
 assert.equal(flightDelta(82,[[999,0,0,0,0,0]],[],server),null,'late join needs independent sample')
 assert.deepEqual(client,unpackOrbit(packFleet({t:80,fleet}).buffer),'baseline remains immutable')
 console.log('PASS 512 matching orbital patches across sector changes, skipped samples, hull refits and late joins')
}
const rows=Array.from({length:512},(_,i)=>[65536+i,'Crew '+i,i%8,810-i*3,i%64,-810+i*3,Math.sin(i)*6.28,i%4,99.4,5,!!(i%2),-.3,.65,-5.23])
const names=Object.fromEntries(rows.map(a=>[a[0],a[1]]))
const receive=(a,state,prior)=>unpackMotion(packMotion(a,JSON.stringify(state)).buffer,prior)
const first=receive(rows,{names,crew:{stock:[12]},far:[rows[0]],local:[]})
assert.equal(first.people.length,512)
for(let [i,row] of first.people.entries()){
 for(let [j,v] of row.entries()){
 if([3,4,5,6,8,11,12,13].includes(j))assert.ok(Math.abs(v-rows[i][j])<=(j===8?.5:.016))
 else assert.equal(v,rows[i][j])
 }}
const delta=receive([rows[0]],{t:1},first)
assert.equal(delta.crew.stock[0],12)
assert.equal(delta.people.length,1)
const moved=receive([rows[1]],{names:{65537:'Renamed'},far:[rows[0]],t:2},delta)
assert.equal(moved.people[0][1],'Renamed')
assert.deepEqual(moved.people[1],rows[0])
console.log('PASS 512-player binary frame round trip, baseline inheritance and sector crossing')

let walkers=rows,walking=first,wide=0,small=0
for(let i=1;i<=180;i++){
 const next=walkers.map((a,j)=>{
 const b=a.slice()
 b[3]+=[-.128,.127,.128,-.129,.023,.08,.09,.1][j%8]
 b[5]-=.04731;b[4]+=j%2?.003:0
 b[6]+=j%4?.008:0;b[13]=j%19?b[6]:.35
 if(j%27===0)b[9]+=.8
 return b
 })
 const patch=motionPatch(next,walkers,i,'',true)
 wide+=motionPatch(next,walkers,i).length;small+=patch.length
 const view=unpackMotion(patch.slice().buffer,walking)
 assert.deepEqual(view,receive(next,{t:i},walking))
 if(i%7){walkers=next;walking=view}
}
assert.ok(small<wide*.8)
console.log('PASS 512 walkers, mixed strides and skipped sends',small,'bytes vs',wide)
let prev=rows,base=first
for(let tick=1;tick<=90;tick++){
 const next=prev.map((a,i)=>{
 if(i%3===1)return a
 const b=a.slice()
 b[3]+=Math.sin(tick+i)*.05321;b[4]=Math.cos(tick/8)*4;b[5]-=.00101
 b[6]=Math.sin(i+tick/5);b[13]=i%2?b[6]:-b[6];b[11]=tick*.01;b[12]=-tick*.01
 b[7]=tick%5;b[2]=tick%8;b[8]=100-tick;b[9]=tick*.57;b[10]=tick%2===0
 return b})
 const extra=tick===23?{names:{...names,65537:'Reef'}}:{}
 const packet=motionPatch(next,prev,tick,tick===23?JSON.stringify(extra):'')
 const received=unpackMotion(packet.slice().buffer,base)
 assert.deepEqual(received,receive(next,{t:tick,...extra},base))
 if(tick%4!==0){prev=next;base=received}
}
assert.equal(motionPatch(rows.slice(1),rows,1),null)
assert.equal(motionPatch([...rows].reverse(),rows,1),null)
assert.equal(motionPatch(rows.map(a=>{const b=a.slice();b[3]+=50;return b}),rows,1),null)
console.log('PASS quantized relative frames, skipped writes, crew switches, rename, respawn and full fallback')

const nearSample=rows.slice(0,16),farSample=rows.slice(16)
const labels=list=>Object.fromEntries(list.map(r=>[r[0],r[1]]))
const keyframe=list=>packMotion(list,JSON.stringify({names:labels(list)}))
const sector=unpackMotion(withDistant(keyframe(nearSample),keyframe(farSample)).buffer)
assert.equal(sector.people.length,512)
const movedFar=farSample.map(r=>{const q=r.slice();q[3]+=1;return q})
const nextSector=unpackMotion(withDistant(motionPatch(nearSample,nearSample,2),motionPatch(movedFar,farSample,2)).buffer,sector)
assert.equal(nextSector.people[16][3],rows[16][3]+1)
const crossing=unpackMotion(keyframe(rows.slice(0,17)).buffer,nextSector)
assert.equal(crossing.people.length,512)
assert.equal(crossing.people[16][3],rows[16][3])
const empty=unpackMotion(withDistant(keyframe(nearSample),keyframe([])).buffer,crossing)
assert.equal(empty.people.length,16)
console.log('PASS independent distant updates, roster overlap and empty sectors')

// Independent near/far membership, reordered joins at the sector boundary,
// sparse departures, skipped writes and renamed builders all share this path.
{
 let a=rows.slice(0,173),b=rows.slice(173)
 let prior=unpackMotion(withDistant(keyframe(a),keyframe(b)).buffer)
 let full=0,encoded=0,sparse=0,legacy=prior
 const roundTrip=(cur,old,tick)=>{
 const label=JSON.stringify({t:tick,names:labels(cur)})
 const patch=motionPatch(cur,old,tick,label,true,true)
 assert.ok(patch)
 encoded+=patch.length;full+=packMotion(cur,label).length
 const compact=motionPatch(cur,old,tick,'{"shots":[]}',true,true,true)
 sparse+=compact.length
 return [compact,patch]
 }
 for(let tick=1;tick<=100;tick++){
 const next=[],distant=[]
 for(let i=0;i<rows.length;i++){
 if((i+tick)%61===0)continue
 const q=rows[i].slice()
 q[3]+=tick*.017;q[5]-=tick*.019
 if(i%3===0)q[13]=q[6]=tick*.002
 if(i%13===0)q[1]='Captain '+tick
 if(i%4===0)q[7]=tick%7
 if(i%8===0)q[9]=tick*.4
 if((i+tick*3)%512<173)next.push(q)
 else distant.push(q)
 }
 const [near,near3]=roundTrip(next,a,tick),[far,far3]=roundTrip(distant,b,tick)
 const v3=unpackMotion(withDistant(near3,far3).buffer,legacy)
 const actual=unpackMotion(withDistant(near,far).buffer,prior)
 const expected=unpackMotion(withDistant(keyframe(next),keyframe(distant)).buffer)
 assert.deepEqual(v3.people,expected.people)
 assert.deepEqual(v3.names,expected.names)
 assert.deepEqual(v3.distant.people,expected.distant.people)
 assert.deepEqual(actual.people,expected.people)
 assert.deepEqual(actual.names,expected.names)
 assert.deepEqual(actual.distant.people,expected.distant.people)
 assert.deepEqual(actual.distant.names,expected.distant.names)
 assert.deepEqual(actual.shots,[])
 assert.equal(actual.edits,undefined)
 if(tick%7!==0){a=next;b=distant;prior=actual;legacy=v3}
 }
 assert.ok(sparse<encoded*.7)
 console.log('PASS patch 4 sparse names',sparse,'bytes vs',encoded,'with patch 3')
 assert.ok(encoded<full*.7)
 const original=rows.slice(0,3),baseline=unpackMotion(keyframe(original).buffer)
 const renamed=original[1].slice()
 renamed[1]='⚓️ Åsa "岛"'.repeat(30)
 for(const extra of ['', '{}', ' { } ']){
 const change=motionPatch([renamed],original,110,extra,true,true,true)
 const received=unpackMotion(change.slice().buffer,baseline)
 assert.deepEqual(received.names,{[renamed[0]]:renamed[1]})
 assert.equal(received.people[0][1],renamed[1])
 const departure=motionPatch([], [renamed],111,extra,true,true,true)
 assert.deepEqual(unpackMotion(departure.slice().buffer,received).names,{})
 assert.equal(baseline.people[1][1],original[1][1])
 }
 const all=rows.slice(0,511)
 const replaced=motionPatch([rows[511]],all,200,JSON.stringify({names}),true,true)
 assert.deepEqual(unpackMotion(replaced.slice().buffer,receive(all,{names})).people,receive([rows[511]],{names}).people)
 const gone=motionPatch([],all,201,'',true,true)
 assert.equal(unpackMotion(gone.slice().buffer,receive(all,{names})).people.length,0)
 console.log('PASS 512 builders crossing sectors, skipped deliveries and replacements ·',encoded,'bytes versus',full,'full')
}
import {motionBuffer} from '../rules/snapshot.mjs'
for(const hz of [30,60,120]){
 const history=motionBuffer(hz)
 let latest,previous,worst=0
 for(let frame=0,i=0;frame<360;frame++){
 const now=frame*1000/120
 while(i*1000/hz+[0,5,2,11,0,3][i%6]<=now){
 const t=i/hz,angle=(3+t)%(Math.PI*2)
 latest=[1,'Sailor',0,12*t,.42,-10,angle,2,100,0,true,.1,.2,angle]
 history.push({t,people:[latest]},i*1000/hz+[0,5,2,11,0,3][i%6]);i++
 }
 const view=history.sample(now)(latest)
 if(frame>20)worst=Math.max(worst,Math.abs(view[3]-previous-.1))
 previous=view[3]
 }
 assert.ok(worst<.003,'uneven boat speed '+worst)
 const jump=[...latest];jump[3]=700
 history.push({t:3,people:[jump]},3000)
 assert.equal(history.sample(3000)(jump)[3],700)
 console.log('PASS',hz,'Hz movement on 120 Hz display with 11 ms jitter, worst step error',worst.toFixed(5),'m')
 const gap=motionBuffer(hz),pose=t=>[1,'Pilot',0,t*12,.42,-10,0,2,100,0,true,0,0,0]
 const prior=pose(1-1/hz),current=pose(1)
 for(const t of [1-1/hz,1])gap.push({t,people:[pose(t)],workers:[{id:'crew',x:5*t,y:1,z:0,r:0}]},1000*t)
 for(const ms of [10,30,50,80,100]){
 const at=gap.sample(1000+2000/hz+ms)
 const time=1+Math.min(.05,ms/1000)
 assert.ok(Math.abs(at(current)[3]-time*12)<.0001)
 assert.ok(Math.abs(at(['wcrew',null,0,5,1,0,0,0])[3]-time*5)<.0001)
 }
 assert.equal(current[3],12)
 const back=pose(1.12)
 gap.push({t:1.12,people:[back]},1120)
 assert.ok(gap.sample(1120)(back)[3]>=12.6-1e-7)
 for(const change of [{7:0},{2:3},{3:14},{6:Math.PI}]){
 const transition=motionBuffer(hz),next=Object.assign(pose(1),change)
 transition.push({t:1-1/hz,people:[prior]},1000-1000/hz)
 transition.push({t:1,people:[next]},1000)
 const end=transition.sample(1200)(next)
 if(change[6])assert.equal(end[6],Math.PI)
 else assert.equal(end[3],next[3])
 }
 console.log('PASS',hz,'Hz brief stall, bounded coasting, worker motion, crew and seat transitions')
}
{
 const stream=motionBuffer(60)
 let latest,previous,next=0,steps=0,worst=0
 // Simulate bursts followed by long gaps, then a healthy 60 Hz stream.
 for(let frame=0;frame<1200;frame++){
 if(frame===next){
 const t=frame/120
 latest=[1,'Harbor',0,t*10,0,0,0,2,100,0,true,0,0,0]
 stream.push({t,people:[latest]},t*1000)
 next+=frame<600?[15,2,4,3][steps++%4]:2
 }
 const x=stream.sample(frame*1000/120)(latest)[3]
 if(frame>240&&frame<600)worst=Math.max(worst,Math.abs(x-previous-10/120))
 if(frame>0)assert.ok(x>=previous-1e-6,'interpolation never reverses a steady course')
 previous=x
 }
 assert.ok(worst<.01,'coastal jitter '+worst)
 assert.ok(Math.abs(previous-1195/12)<.001,'restored nominal delay')
 console.log('PASS 125 ms gaps on a 120 Hz display, worst settled step error',worst.toFixed(5),'m, normal latency restored')
}
