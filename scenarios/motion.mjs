import {integrate} from '../rules/motion.mjs'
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
p.mode=3;p.keys='u';p.vz=-44;run(4,0)
if(p.y<10)throw Error('flight')
p.keys='c';run(7,0)
if(p.y>.6)throw Error('descent')
console.log('PASS lift and descent')
p.y=40;p.chute=true;p.mode=0;run(2,0)
if(p.y<35.9)throw Error('chute')
console.log('PASS chute')
