import assert from 'node:assert/strict'
import {packMotion,unpackMotion} from '../rules/snapshot.mjs'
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

import {motionBuffer} from '../rules/snapshot.mjs'
for(const hz of [30,60]){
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
}
