import assert from 'node:assert/strict'
import {driveRover,roverObstacles,roverSpec,trailPlan} from '../rules/rover.mjs'
const make=n=>({hull:{bins:[n],design:roverSpec(trailPlan())},y:2,x:0,z:0,pitch:0,roll:0,vx:0,vy:0,vz:0,bearing:0,spin:0})
const flat=()=>2,clear=()=>false
const p=make(0)
p.y=2.3;p.vy=-4
driveRover(p,1/60,1,1,flat,clear)
assert.ok(p.vy < -4&&p.z===0&&p.spin===0)
const aircraft={x:0,y:12,z:-1}
const crews=[{built:[],hulls:[aircraft]}]
assert.ok(!roverObstacles(p,crews)(0,-.1))
aircraft.y=2
assert.ok(roverObstacles(p,crews)(0,-.1))
assert.ok(!roverObstacles(p,crews)(0,.1))
function drive(load,hz){
 const rider=make(load)
 for(let i=0;i<3*hz;i++)driveRover(rider,1/hz,i>=hz?1:0,0,flat,clear)
 return rider
}
const empty=drive(0,120),loaded=drive(24,120)
assert.ok(empty.z<loaded.z-3&&loaded.z<-4&&loaded.y<empty.y)
assert.ok(Math.abs(loaded.z-drive(24,60).z)<.12)
assert.ok(!roverSpec([...trailPlan(),[0,4,0,13]]))
assert.ok(!roverSpec([...trailPlan(),[0,2,0,1]]))
console.log('PASS airborne suspension, overhead flight, escape overlap, cargo inertia and 60/120 Hz agreement')
