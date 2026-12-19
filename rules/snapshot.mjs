export const cruiseLimit=320
// Land packets contain a fixed-width list of close players and a UTF-8 patch.
// Distant players, labels and slow settlement state reuse the last received baseline.
const stride=26, writer=new TextEncoder(),reader=new TextDecoder()
export function packMotion(rows,metadata){
 const tail=writer.encode(metadata)
 const frame=new Uint8Array(2+stride*rows.length+tail.length)
 const view=new DataView(frame.buffer)
 view.setUint16(0,rows.length,true)
 for(let i=0;i<rows.length;i++){
 let [id,,crew,x,y,z,yaw,mode,hp,hunger,awake,pitch,roll,bearing]=rows[i],at=2+i*stride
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
 frame.set(tail,2+rows.length*stride)
 return frame
}
export function unpackMotion(buffer,previous){
 const view=new DataView(buffer),count=view.getUint16(0,true)
 let d={...previous,...JSON.parse(reader.decode(new Uint8Array(buffer,2+count*stride)))}
 d.people=new Array(count)
 for(let i=0;i<count;i++){
 let at=2+i*stride,id=view.getUint32(at,true),flags=view.getUint8(at+17)
 d.people[i]=[id,d.names[id],view.getUint8(at+16),view.getInt32(at+4,true)/1000,view.getInt16(at+8,true)/500,
 view.getInt32(at+10,true)/1000,view.getInt16(at+14,true)/4000,flags&127,view.getUint8(at+18),view.getUint8(at+19),
 !!(flags&128),view.getInt16(at+20,true)/4000,view.getInt16(at+22,true)/4000,view.getInt16(at+24,true)/4000]
 }
 // A crossing player can still exist in the slower distant sample.
 if(d.far?.length)for(let row of d.far)if(!Object.hasOwn(d.names,row[0]))d.people.push(row)
 return d
}

// Render hulls, riders and camera on one clock. Hold the last sample on stalls.
export function motionBuffer(hz){
 const frames=[]
 let offset,shown=-Infinity
 return {
 push(d,now){
 const lag=now*.001-d.t,prior=frames.at(-1)
 if(!prior||d.t<=prior.t||d.t-prior.t>.25||Math.abs(lag-offset)>.25){
 frames.length=0;offset=lag;shown=-Infinity
 }else offset=Math.min(lag,offset+.00008)
 frames.push({t:d.t,rows:new Map(d.people.map(row=>[row[0],row]))})
 if(frames.length>12)frames.shift()
 },
 sample(now){
 const last=frames.at(-1)
 shown=Math.max(shown,Math.min(last.t,now*.001-offset-2/hz))
 while(frames.length>2&&frames[1].t<=shown)frames.shift()
 const [a,b]=frames
 const f=b?Math.max(0,Math.min(1,(shown-a.t)/(b.t-a.t))):0
 return row=>{
 const key=row[0],u=a.rows.get(key),v=b?.rows.get(key)
 if(!u||!v||u[7]!==row[7]||v[7]!==row[7]||u[2]!==row[2]||v[2]!==row[2]||
 Math.hypot(u[3]-row[3],u[4]-row[4],u[5]-row[5])>12)return row
 const r=row.slice()
 for(let j of [3,4,5,6,11,12,13]){
 let diff=v[j]-u[j]
 if(j>=6&&Math.abs(diff)>Math.PI)diff=Math.atan2(Math.sin(diff),Math.cos(diff))
 r[j]=u[j]+diff*f}
 return r
 }
 }
 }
}
