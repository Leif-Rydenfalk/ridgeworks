const fs=require('node:fs')
const source="import {inflateSync as inflateFleet} from 'three/examples/jsm/libs/fflate.module.js'\nimport {outpostParts,outpostPlan,mineReports,mineLimit,machineNames,readings,readMeter,sampleRule} from './rules/production.mjs'\nimport {projectPlan,steelCost,chipPlan,cpuTargets} from './rules/chips.mjs'\nimport {cranePlan,craneSpec,combinePlan,tipperPlan,twinPlan,reaperPlan,switchPlan,evaluateGate,trailPlan,roverSpec,depot,loadSize} from './rules/rover.mjs'\nimport {placeRock,systemLayout,surfaceSites,minerals} from './rules/surface.mjs'\nimport {cutsPier,rigParts,sinkage,cargoRoll,floats,floatLayout,raftWood,raftTrim} from './rules/harbor.mjs'\n"+fs.readFileSync('rules/snapshot.mjs','utf8')+'\n'+['foundry','orbit','coast','scenarios'].map(name=>fs.readFileSync('src/'+name+'.js','utf8')).join('\n')
const js=require('esbuild').buildSync({
 stdin:{contents:source,sourcefile:'ridgeworks.js',resolveDir:__dirname},
 bundle:true,minify:true,write:false,loader:{'.woff2':'dataurl'}
}).outputFiles[0].text
const page=fs.readFileSync('ui.html','utf8').replace('Foundry Valley','Archipelago')
 .replace('/*GAME*/',()=>js.replaceAll('</script','<\\/script'))
fs.mkdirSync('play',{recursive:true})
fs.writeFileSync('play/index.next',page)
fs.renameSync('play/index.next','play/index.html')
// Remote builds can return the exact self-contained page over a text channel.
if(process.argv.includes('--emit-gzip')){
 const digest=require('node:crypto').createHash('sha256').update(page).digest('hex')
 const bytes=require('node:zlib').gzipSync(page)
 process.stdout.write(JSON.stringify({sha256:digest,gzip:bytes.toString('base64')})+'\n')
}
