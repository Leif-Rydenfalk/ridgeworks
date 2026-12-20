export const cruiseLimit=320

// Reliable sockets carry the complete held-key state and heading in four bytes.
// The heartbeat renews the host's 600 ms input lease even on a straight course.
const controlKeys='wasdcuqeb'
const combinations=Array.from({length:512},(_,bits)=>[...controlKeys].filter((_,i)=>bits&(1<<i)).join(''))
export function packControls(keys,yaw){
 let bits=0
 for(const k of keys){
 const index=controlKeys.indexOf(k)
 if(index>=0)bits|=1<<index
 }
 const turn=Math.round((yaw%(2*Math.PI))*5000)
 return Uint8Array.of(bits,bits>>8,turn,turn>>8)
}
export function readControls(bytes){
 if(bytes.length!==4||bytes[1]>1)return
 const turn=(bytes[2]|bytes[3]<<8)<<16>>16
 if(Math.abs(turn)>31416)return
 return {op:'move',keys:combinations[bytes[0]|bytes[1]<<8],yaw:turn/5000}
}
// World coordinates remain within 7 km. Float32 rounding there is below
// a millimetre, finer than the centimetre fleet snapshots.
export function packPilotPose(m){
 const values=[m.x,m.y,m.z,m.face]
 if(m.pilot)values.push(...m.velocity,...m.q)
 else if(m.velocity)values.push(...m.velocity)
 const bytes=new Uint8Array(1+4*values.length)
 bytes[0]=Number(!!m.pilot)+2*Number(!!m.docked)
 const view=new DataView(bytes.buffer)
 values.forEach((v,i)=>view.setFloat32(1+4*i,v,true))
 return bytes
}
export function readPilotPose(bytes){
 if(bytes[0]>3||(bytes[0]&1?bytes.length!==45:bytes.length!==17&&bytes.length!==29))return
 const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength)
 const f=i=>view.getFloat32(1+i*4,true)
 for(let i=0;i<(bytes.length-1)/4;i++)if(!Number.isFinite(f(i)))return
 const m={op:'pose',pilot:!!(bytes[0]&1),docked:!!(bytes[0]&2),x:f(0),y:f(1),z:f(2),face:f(3)}
 if(bytes.length>=29)m.velocity=[f(4),f(5),f(6)]
 if(m.pilot){
 m.q=[f(7),f(8),f(9),f(10)]
 if(Math.abs(Math.hypot(...m.q)-1)>=.01)return
 }
 return m
}
export function controlStream(){
 let previous,renew=0
 return (keys,yaw,now,force=false)=>{
 const packet=packControls(keys,yaw)
 if(!force&&previous&&now<renew&&previous.every((byte,i)=>byte===packet[i]))return
 previous=packet;renew=now+200
 return packet
 }
}
// Land packets contain a fixed-width list of close players and a UTF-8 patch.
// Distant players, labels and slow settlement state reuse the last received baseline.
const stride=26, writer=new TextEncoder(),reader=new TextDecoder()
// Orbit uses centimetres and a signed quaternion. Non-pilot rows keep
// their variable-length construction, targeting and beam fields in the tail.
const orbitTag=0x6001,fleetTag=0x6002,deltaTag=0x6003,fleetPatchTag=0x6005,orbitStride=28
// Ordered WebSocket messages let us acknowledge eight decoded snapshots at
// a time. Only binary server messages consume credit, including the shore
// frames a pilot may receive while switching realms.
export function snapshotReceipt(socket){
 let sequence=0
 return ()=>{
 sequence=(sequence+1)&65535
 if(!(sequence&7)&&socket.readyState===1)socket.send(Uint8Array.of(sequence,sequence>>8))
 }
}
export function expandFleet(buffer,inflate){
 if(buffer.byteLength<2||new DataView(buffer).getUint16(0,true)!==0x6004)return buffer
 const data=inflate(new Uint8Array(buffer,2))
 return data.byteOffset===0&&data.byteLength===data.buffer.byteLength?data.buffer:data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength)
}
export function isOrbitFrame(buffer){
 const tag=buffer.byteLength>=12&&new DataView(buffer).getUint16(0,true)
 return tag===orbitTag||tag===fleetTag||tag===deltaTag||tag===fleetPatchTag
}
export function packFleet({t,fleet,...state}){
 const ships=fleet.map(row=>{
 if(row[0]<0)return row
 const [id,crew,x,y,z,heading,shield,q,version]=row
 return [id,Math.round(x*100),Math.round(y*100),Math.round(z*100),version,q||heading,crew,shield,heading]
 })
 return packOrbit(t,ships,null,state)
}
export function packOrbit(orbitMotion,ships,guards,state){
 const vessels=ships.filter(q=>q[0]<0)
 const count=ships.length-vessels.length
 const tail=state||vessels.length||guards.length?writer.encode(JSON.stringify([vessels,state||guards])):null
 const out=new Uint8Array(12+(orbitStride+(state?9:0))*count+(tail?.length||0)),view=new DataView(out.buffer)
 view.setUint16(0,state?fleetTag:orbitTag,true);view.setUint16(2,count,true);view.setFloat64(4,orbitMotion,true)
 let at=12
 for(const row of ships){
 if(row[0]<0)continue
 view.setUint32(at,row[0],true)
 for(let axis=1;axis<=3;axis++)view.setInt32(at+axis*4,row[axis],true)
 view.setUint32(at+16,row[4],true)
 if(row[4]){
 for(let j=0;j<4;j++)view.setInt16(at+20+j*2,Math.round(row[5][j]*32000),true)
 }else view.setFloat64(at+20,row[5],true)
 if(state){
 view.setUint8(at+28,row[6]);view.setFloat32(at+29,row[7],true);view.setFloat32(at+33,row[8],true)
 at+=9
 }
 at+=orbitStride
 }
 if(tail)out.set(tail,at)
 return out
}
// Each motion packet refers directly to the last full fleet. Losing a
// motion sample never invalidates later samples, even across sector moves.
export function flightBase(t,fleet){
 const index=new Map()
 for(let i=0;i<fleet.length;i++)if(fleet[i][0]>0)index.set(fleet[i][0],i)
 return {t,fleet,index}
}
export function flightDelta(time,ships,guards,base){
 const bots=ships.filter(q=>q[0]<0),count=ships.length-bots.length
 const tail=bots.length||guards.length?writer.encode(JSON.stringify([bots,guards])):null
 // 9 bits of fleet index, 7 changed components. Signed differences
 // use 1–4 bytes, with the same cm and quaternion precision as v2.
 const bytes=new Uint8Array(20+count*orbitStride+(tail?.length||0))
 const view=new DataView(bytes.buffer)
 view.setUint16(0,deltaTag,true);view.setUint16(2,count,true)
 view.setFloat64(4,time,true);view.setFloat64(12,base.t,true)
 let at=20
 function write(n){
 let u=(n<<1)^(n>>31)
 while(u>=128){bytes[at++]=u|128;u>>>=7}
 bytes[at++]=u
 }
 for(const row of ships){
 if(row[0]<0)continue
 const i=base.index.get(row[0]),prior=base.fleet[i]
 if(!prior||i>=512||prior[8]!==row[4])return null
 const start=at
 at+=2
 let flags=i
 for(let j=0;j<3;j++){
 const diff=row[j+1]-Math.round(prior[j+2]*100)
 if(diff){flags|=512<<j;write(diff)}
 }
 if(row[4]){
 for(let j=0;j<4;j++){
 const diff=Math.round(row[5][j]*32000)-Math.round(prior[7][j]*32000)
 if(diff){flags|=4096<<j;write(diff)}
 }
 }else{
 // Full fleets use float32 headings, motion uses float64.
 flags|=4096;view.setFloat64(at,row[5],true);at+=8
 }
 view.setUint16(start,flags,true)
 }
 if(tail){bytes.set(tail,at);at+=tail.length}
 return bytes.slice(0,at)
}
function readFlightDelta(view,count,base){
 if(!base||base.t!==view.getFloat64(12,true))throw Error('Missing fleet baseline')
 let at=20,guards=[]
 const ships=new Array(count)
 function read(){
 let u=0
 for(let shift=0;shift<=21;shift+=7){
 const b=view.getUint8(at++)
 u|=(b&127)<<shift
 if(b<128)return (u>>>1)^-(u&1)
 }
 throw Error('Invalid motion difference')
 }
 for(let i=0;i<count;i++){
 const flags=view.getUint16(at,true),prior=base.fleet[flags&511]
 at+=2
 const row=ships[i]=[prior[0],0,0,0,prior[8],null]
 for(let j=0;j<3;j++)row[1+j]=Math.round(prior[2+j]*100)+((flags&(512<<j))?read():0)
 if(prior[8]){
 const q=row[5]=new Array(4)
 for(let j=0;j<4;j++)q[j]=(Math.round(prior[7][j]*32000)+((flags&(4096<<j))?read():0))/32000
 }else{row[5]=view.getFloat64(at,true);at+=8}
 }
 if(at<view.byteLength){
 const [bots,patrols]=JSON.parse(reader.decode(new Uint8Array(view.buffer,at)))
 ships.push(...bots);guards=patrols
 }
 return {orbitMotion:view.getFloat64(4,true),ships,guards}
}
// Ordered fleet messages use byte differences before compression. Keep the
// original wire image separate from gameplay objects that can be mutated.
const fleetWire=Symbol('fleetWire')
export function fleetPatch(bytes,prior){
 const out=new Uint8Array(bytes.length+8)
 const view=new DataView(out.buffer)
 out.set(bytes.subarray(0,12))
 view.setUint16(0,fleetPatchTag,true)
 out.set(prior.subarray(4,12),12)
 const end=Math.min(bytes.length,prior.length)
 for(let i=12;i<end;i++)out[i+8]=bytes[i]-prior[i]
 out.set(bytes.subarray(end),end+8)
 return out
}
function restoreFleet(view,base){
 const prior=base?.[fleetWire]
 if(!prior||new DataView(prior.buffer).getFloat64(4,true)!==view.getFloat64(12,true))throw Error('Missing fleet patch baseline')
 const out=new Uint8Array(view.byteLength-8)
 out.set(new Uint8Array(view.buffer,0,12))
 new DataView(out.buffer).setUint16(0,fleetTag,true)
 out.set(new Uint8Array(view.buffer,20),12)
 for(let i=12,end=Math.min(prior.length,out.length);i<end;i++)out[i]+=prior[i]
 return out.buffer
}
export function unpackOrbit(buffer,base){
 const view=new DataView(buffer),count=view.getUint16(2,true),ships=new Array(count)
 if(view.getUint16(0,true)===fleetPatchTag)return unpackOrbit(restoreFleet(view,base))
 if(view.getUint16(0,true)===deltaTag)return readFlightDelta(view,count,base)
 const full=view.getUint16(0,true)===fleetTag
 let at=12,guards=[]
 for(let i=0;i<count;i++,at+=orbitStride){
 const version=view.getUint32(at+16,true)
 const orientation=version?[view.getInt16(at+20,true)/32000,view.getInt16(at+22,true)/32000,
 view.getInt16(at+24,true)/32000,view.getInt16(at+26,true)/32000]:view.getFloat64(at+20,true)
 const id=view.getUint32(at,true),x=view.getInt32(at+4,true),y=view.getInt32(at+8,true),z=view.getInt32(at+12,true)
 if(full){
 ships[i]=[id,view.getUint8(at+28),x/100,y/100,z/100,view.getFloat32(at+33,true),view.getFloat32(at+29,true),version?orientation:null,version]
 at+=9
 }else ships[i]=[id,x,y,z,version,orientation]
 }
 if(at<buffer.byteLength){
 const [vessels,patrols]=JSON.parse(reader.decode(new Uint8Array(buffer,at)))
 ships.push(...vessels);guards=patrols
 }
 if(full){
 const result={...guards,t:view.getFloat64(4,true),fleet:ships}
 Object.defineProperty(result,fleetWire,{value:new Uint8Array(buffer)})
 return result
 }
 return {orbitMotion:view.getFloat64(4,true),ships,guards}
}
export function packMotion(rows,metadata){
 const tail=writer.encode(metadata)
 const frame=new Uint8Array(2+stride*rows.length+tail.length)
 const view=new DataView(frame.buffer)
 view.setUint16(0,rows.length,true)
 for(let i=0;i<rows.length;i++)writePose(view,2+i*stride,rows[i])
 frame.set(tail,2+rows.length*stride)
 return frame
}
function writePose(view,at,row){
 const [id,,crew,x,y,z,yaw,mode,hp,hunger,awake,pitch,roll,bearing]=row
 view.setUint32(at,id,true)
 view.setInt32(at+4,Math.round(x*1000),true)
 view.setInt16(at+8,Math.round(y*500),true)
 view.setInt32(at+10,Math.round(z*1000),true)
 view.setInt16(at+14,Math.round(yaw*4000),true)
 view.setUint8(at+16,crew)
 view.setUint8(at+17,mode+(awake?128:0))
 view.setUint8(at+18,Math.round(Math.max(0,Math.min(100,hp))))
 view.setUint8(at+19,Math.round(Math.max(0,Math.min(100,hunger))))
 view.setInt16(at+20,Math.round(pitch*4000),true)
 view.setInt16(at+22,Math.round(roll*4000),true)
 view.setInt16(at+24,Math.round(bearing*4000),true)
}
// Player IDs increase in join order. With patch=3, skip departed slots and
// insert absolute poses while keeping deltas for players still in view.
// Both heading flags together only occur on short walks, which never set bit 7.
const skipPoses=0x98,insertPose=0x99
// Compare quantized integers so a hundred small movements accumulate without drift.
export function motionPatch(rows,prior,t,metadata='',short=false,roster=false,sparse=false){
 const count=rows.length
 if(!prior||(!roster&&prior.length!==count))return null
 // Patch 4 carries names only for arrivals and renames. A shorter
 // roster also needs an empty edit map so the receiver drops stale IDs.
 let edits=sparse&&prior.length!==count?{}:null

 const bytes=new Uint8Array(10+count*(roster?30:23)+metadata.length),v=new DataView(bytes.buffer)
 v.setUint16(0,0x8000|count,true);v.setFloat64(2,t,true)
 let pos=10,cursor=0
 for(let i=0;i<count;i++){
 const b=rows[i]
 let a=prior[cursor]
 if(!a||a[0]!==b[0]){
 if(!roster)return null
 const from=cursor
 while(a&&a[0]<b[0])a=prior[++cursor]
 if(cursor!==from){
 bytes[pos++]=skipPoses;v.setUint16(pos,cursor-from,true);pos+=2
 }
 if(!a||a[0]!==b[0]){
 if(sparse)(edits??={})[b[0]]=b[1]
 bytes[pos++]=insertPose;writePose(v,pos,b);pos+=stride
 continue
 }
 }
 cursor++
 if(sparse&&a[1]!==b[1])(edits??={})[b[0]]=b[1]
 const slot=pos++
 let mask=0
 const dx=Math.round(b[3]*1000)-Math.round(a[3]*1000)
 const dz=Math.round(b[5]*1000)-Math.round(a[5]*1000)
 // The two heading flags are mutually exclusive in a regular row.
 // Together they mark signed byte deltas for walking and gentle turns.
 if(short&&(dx||dz)&&dx>=-128&&dx<=127&&dz>=-128&&dz<=127){
 const dy=Math.round(b[4]*500)-Math.round(a[4]*500)
 const yaw=Math.round(b[6]*4000),turn=yaw-Math.round(a[6]*4000)
 if(dy>=-128&&dy<=127&&turn>=-128&&turn<=127&&b[13]===b[6]&&
 b[2]===a[2]&&b[7]===a[7]&&b[10]===a[10]&&
 b[11]===a[11]&&b[12]===a[12]&&b[8]===a[8]&&Math.round(a[9])===Math.round(b[9])){
 bytes[slot]=24|(dy?2:0)|(turn?4:0)
 bytes[pos++]=dx;bytes[pos++]=dz
 if(dy)bytes[pos++]=dy
 if(turn)bytes[pos++]=turn
 continue
 }
 }
 if(dx||dz){
 if(Math.abs(dx)>32767||Math.abs(dz)>32767)return null
 mask|=1;v.setInt16(pos,dx,true);v.setInt16(pos+2,dz,true);pos+=4}
 const h=Math.round(b[4]*500)
 if(h!==Math.round(a[4]*500)){mask|=2;v.setInt16(pos,h,true);pos+=2}
 const yaw=Math.round(b[6]*4000),heading=Math.round(b[13]*4000)
 if(yaw!==Math.round(a[6]*4000)){mask|=4;v.setInt16(pos,yaw,true);pos+=2}
 if(heading!==Math.round(a[13]*4000)){
 if(heading===yaw)mask|=8
 else{mask|=16;v.setInt16(pos,heading,true);pos+=2}}
 if(Math.round(b[11]*4000)!==Math.round(a[11]*4000)||Math.round(b[12]*4000)!==Math.round(a[12]*4000)){
 mask|=32;v.setInt16(pos,Math.round(b[11]*4000),true);v.setInt16(pos+2,Math.round(b[12]*4000),true);pos+=4}
 if(b[2]!==a[2]||b[7]!==a[7]||b[10]!==a[10]){
 mask|=64;bytes[pos++]=b[2];bytes[pos++]=b[7]+(b[10]?128:0)}
 if(Math.round(a[8])!==Math.round(b[8])||Math.round(a[9])!==Math.round(b[9])){
 mask|=128
 for(let j=8;j<=9;j++)bytes[pos++]=Math.round(Math.max(0,Math.min(100,b[j])))}
 bytes[slot]=mask
 }
 if(edits){
 const fields=metadata.trim().slice(1,-1).trim()
 metadata='{'+(fields?fields+',':'')+'"edits":'+JSON.stringify(edits)+'}'
 }
 if(metadata){
 const text=writer.encode(metadata)
 if(pos+text.length>bytes.length){
 const out=new Uint8Array(pos+text.length)
 out.set(bytes.subarray(0,pos));out.set(text,pos);return out
 }
 bytes.set(text,pos);pos+=text.length
 }
 return bytes.subarray(0,pos)
}
function readPatch(view,count,previous,far){
 const people=new Array(count)
 let pos=10,cursor=0
 for(let i=0;i<count;i++){
 let mask=view.getUint8(pos++)
 if(mask===skipPoses){
 cursor+=view.getUint16(pos,true);pos+=2
 mask=view.getUint8(pos++)
 }
 if(mask===insertPose){
 people[i]=readPose(view,pos,previous.names);pos+=stride
 continue
 }
 const row=previous.people[cursor++]
 if(!mask){people[i]=row;continue}
 // A walking step is the common case. Construct only the final row
 // and keep previous poses immutable for the interpolation buffer.
 if((mask&24)===24){
 const x=(Math.round(row[3]*1000)+view.getInt8(pos++))/1000
 const z=(Math.round(row[5]*1000)+view.getInt8(pos++))/1000
 const y=mask&2?((Math.round(row[4]*500)+view.getInt8(pos++))<<16>>16)/500:row[4]
 const yaw=mask&4?((Math.round(row[6]*4000)+view.getInt8(pos++))<<16>>16)/4000:row[6]
 people[i]=[row[0],row[1],row[2],x,y,z,yaw,row[7],row[8],row[9],row[10],row[11],row[12],yaw]
 continue
 }
 const b=people[i]=row.slice()
 if(mask&1){
 b[3]=(Math.round(row[3]*1000)+view.getInt16(pos,true))/1000
 b[5]=(Math.round(row[5]*1000)+view.getInt16(pos+2,true))/1000;pos+=4}
 if(mask&2){b[4]=view.getInt16(pos,true)/500;pos+=2}
 if(mask&4){b[6]=view.getInt16(pos,true)/4000;pos+=2}
 if(mask&8)b[13]=b[6]
 if(mask&16){b[13]=view.getInt16(pos,true)/4000;pos+=2}
 if(mask&32){b[11]=view.getInt16(pos,true)/4000;b[12]=view.getInt16(pos+2,true)/4000;pos+=4}
 if(mask&64){b[2]=view.getUint8(pos++);const flags=view.getUint8(pos++);b[7]=flags&127;b[10]=!!(flags&128)}
 if(mask&128){b[8]=view.getUint8(pos++);b[9]=view.getUint8(pos++)}
 }
 const meta=pos<view.byteLength?JSON.parse(reader.decode(new Uint8Array(view.buffer,view.byteOffset+pos,view.byteLength-pos))):null
 if(meta?.edits){
 const names={}
 for(const row of people)names[row[0]]=meta.edits[row[0]]??row[1]
 meta.names=names
 delete meta.edits
 }
 const d={...previous,...meta,t:view.getFloat64(2,true),people}
 if(d.names!==previous.names)for(let i=0;i<count;i++){
 const row=people[i]
 if(d.names[row[0]]!==row[1]){people[i]=row.slice();people[i][1]=d.names[row[0]]}}
 return appendDistant(d,previous,far)
}
// A distant roster has its own baseline. A length prefix keeps both samples in one message.
export function withDistant(near,far){
 const data=new Uint8Array(6+near.byteLength+far.byteLength)
 const view=new DataView(data.buffer)
 view.setUint16(0,0x4000,true)
 view.setUint32(2,near.byteLength,true)
 data.set(near,6);data.set(far,6+near.byteLength)
 return data
}
function appendDistant(d,previous,far){
 if(far){d.far=far.people;d.distant=far}
 if(d.far?.length){
 if(d.far!==previous?.far||d.names!==previous?.names||!d.visibleFar)
 d.visibleFar=d.far.filter(row=>!Object.hasOwn(d.names,row[0]))
 if(d.visibleFar.length)d.people=d.people.concat(d.visibleFar)
 }
 return d
}
export function unpackMotion(buffer,previous){
 const view=new DataView(buffer)
 if(view.getUint16(0,true)!==0x4000)return unpackRows(view,previous)
 const n=view.getUint32(2,true)
 const far=unpackRows(new DataView(buffer,6+n),previous?.distant)
 return unpackRows(new DataView(buffer,6,n),previous,far)
}
function unpackRows(view,previous,far){
 const count=view.getUint16(0,true)
 if(count&0x8000)return readPatch(view,count&0x7fff,previous,far)
 let d={...previous,...JSON.parse(reader.decode(new Uint8Array(view.buffer,view.byteOffset+2+count*stride,view.byteLength-2-count*stride)))}
 d.people=new Array(count)
 for(let i=0;i<count;i++)d.people[i]=readPose(view,2+i*stride,d.names)
 // A crossing player can still exist in the slower distant sample.
 return appendDistant(d,previous,far)
}
function readPose(view,at,names){
 const id=view.getUint32(at,true),flags=view.getUint8(at+17)
 return [id,names[id],view.getUint8(at+16),view.getInt32(at+4,true)/1000,view.getInt16(at+8,true)/500,
 view.getInt32(at+10,true)/1000,view.getInt16(at+14,true)/4000,flags&127,view.getUint8(at+18),view.getUint8(at+19),
 !!(flags&128),view.getInt16(at+20,true)/4000,view.getInt16(at+22,true)/4000,view.getInt16(at+24,true)/4000]
}

// Render hulls, riders and camera on one clock. Bridge brief packet gaps
// visually, without ever advancing the server's collision or gathering state.
export function motionBuffer(hz){
 const frames=[]
 // Measure how old the last available sample was just before delivery.
 // Keep normal controls responsive, easing toward a longer playout delay
 // only when repeated wide gaps would exhaust the coasting window.
 const normal=2/hz
 let offset,shown=-Infinity,delay=normal,target=normal,lastSample
 return {
 push(d,now){
 const lag=now*.001-d.t,prior=frames.at(-1)
 if(!prior||d.t<=prior.t||d.t-prior.t>.25||Math.abs(lag-offset)>.25){
 frames.length=0;offset=lag;shown=-Infinity;delay=target=normal;lastSample=undefined
 }else{
 offset=Math.min(lag,offset+.00008)
 const age=now*.001-offset-prior.t
 target=Math.max(normal,target-(d.t-prior.t)*.035,Math.min(.125,age-.012))
 }
 const rows=new Map()
 for(const row of d.people)rows.set(row[0],row)
 for(const row of d.haulers||[])rows.set(row[0],row)
 for(const w of d.workers||[])rows.set('w'+w.id,['w'+w.id,null,0,w.x,w.y,w.z,w.r,0])
 for(const w of d.ships||[])rows.set('s'+w.crew+':'+w.id,['s'+w.crew+':'+w.id,null,0,w.x,0,w.z,w.r,0])
 for(const [n,x,z] of d.mobs||[])rows.set('m'+n,['m'+n,null,0,x,0,z,0,0])
 frames.push({t:d.t,rows})
 if(frames.length>Math.max(12,Math.ceil(.14*hz)+2))frames.shift()
 },
 sample(now){
 const last=frames.at(-1)
 const elapsed=Math.max(0,(now-(lastSample??now))*.001)
 lastSample=now
 delay+=Math.max(-elapsed*.04,Math.min(elapsed*.08,target-delay))
 shown=Math.max(shown,Math.min(last.t+.05,now*.001-offset-delay))
 while(frames.length>2&&frames[1].t<=shown)frames.shift()
 const [a,b]=frames
 const span=b?b.t-a.t:0
 const f=b?Math.max(0,(shown-a.t)/span):0
 return row=>{
 const key=row[0],u=a.rows.get(key),v=b?.rows.get(key)
 if(!u||!v||u[7]!==row[7]||v[7]!==row[7]||u[2]!==row[2]||v[2]!==row[2]||
 Math.hypot(u[3]-row[3],u[4]-row[4],u[5]-row[5])>12)return row
 if(u===v||f===1)return v
 // Never project a roster change, a distant refresh or a launch jump.
 if(f>1&&(span>.08||row[10]===false||row[7]===4||
 Math.hypot(v[3]-u[3],v[4]-u[4],v[5]-u[5])>span*(row[7]===3?85:row[7]?45:18)))return v
 const r=row.slice()
 for(let j of row.length===8?[3,4,5,6]:[3,4,5,6,11,12,13]){
 let diff=v[j]-u[j]
 if(j>=6&&Math.abs(diff)>Math.PI)diff=Math.atan2(Math.sin(diff),Math.cos(diff))
 r[j]=f>1&&j>=6&&Math.abs(diff)>span*4?v[j]:u[j]+diff*f}
 return r
 }
 }
 }
}
