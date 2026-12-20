const {spawnSync}=require('node:child_process')
const assert=require('node:assert/strict')
function check(args,scenario='islands'){
 const result=spawnSync(process.execPath,args,{env:{...process.env,RIDGE_SCENARIO:scenario},stdio:'inherit'})
 if(result.error) throw result.error
 assert.equal(result.status,0,args.join(' ')+' '+scenario)
}
if(process.argv.includes('--campaign')){
 for(let crew=0;crew<8;crew++)check(['host.mjs','--test','--voyage','--expedition='+crew])
 process.exit(0)
}
check(['scenarios/expedition.mjs'])
check(['scenarios/motion.mjs'])
check(['scenarios/harbor.mjs'])
check(['scenarios/rover.mjs'])
check(['scenarios/maritime.mjs'])
check(['scenarios/trade.mjs'])
check(['scenarios/ferry.mjs'])
check(['scenarios/chips.mjs'])
check(['scenarios/orbital.mjs'])
check(['scenarios/surface.mjs'])
check(['scenarios/snapshot.mjs'])
check(["scenarios/targeting.mjs"])
check(['scenarios/raycast.mjs'])
check(['scenarios/flight.mjs'])
check(['host.mjs','--test','--voyage'])
check(['host.mjs','--test','--voyage','--floats'])
check(['host.mjs','--test'])
check(['host.mjs','--test'],'midgame')
