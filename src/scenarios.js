const scenarios=[
 {id:'islands',name:'Archipelago · Campaign',desc:'Start ashore. Gather wood, build a sailing raft and sail to new ore islands. Hold Shift while flying to climb.'},
 {id:'trail',name:'Trail rover · Suspension lab',desc:'Drive with the arrows. Press Enter to edit the rover, add a Weight and run again. Compare shock compression.'},
 {id:'valley',name:'Foundry Valley',desc:'Repair the conveyor, smelt ore and defend the factory.'},
 {id:'workshop',name:'Orbital workshop',desc:'Free build. F pilots the starter craft, J flies the jetpack. K opens farming and fleet logistics.'},
 {id:'defense',name:'Incoming raid',desc:'An armed ship, a crew and three interceptors. Keep your hull intact.'},
 {id:'diagnostics',name:'Run engineering checks',desc:'Exercise the vehicle, circuit, flight, combat, farming and logistics scenarios in an isolated save.'},
 {id:'sea-test',name:'Run campaign checks',desc:'Verify the scene, focus recovery, trackpad controls and multiplayer connection.'}]
function fullScreen(){(document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen()).catch(()=>toast('Use the browser fullscreen control'));canvas.focus({preventScroll:true})}
function goScenario(id){location.hash=id;location.reload()}
let scenario=location.hash.slice(1)||(location.protocol==='file:'?'workshop':'islands')
const campaign=['islands','sea-test'].includes(scenario)
canvas.tabIndex=0
document.addEventListener('visibilitychange',()=>{if(document.hidden){keys.clear();window.onblur?.()}else if($('menu').hidden)canvas.focus({preventScroll:true})})
if(campaign&&location.protocol==='file:')goScenario('workshop')
else if(campaign)islandRun()
else{
 if(['valley','test'].includes(scenario))requestAnimationFrame(frame)
 else sandbox()
 let head=document.querySelector('header')
 function control(label,fn){let b=document.createElement('button');b.textContent=label;b.style.width='auto';b.style.padding='0 11px';b.onclick=fn;head.append(b)}
 control('Scenarios',()=>{
 let panel=$('switchboard')
 if(panel){panel.remove();return}
 panel=document.createElement('div');panel.id='switchboard'
 panel.style.cssText='position:fixed;top:12%;left:50%;transform:translateX(-50%);background:#142529f5;padding:18px;border-radius:12px;z-index:10;width:min(460px,95vw);max-height:80vh;overflow:auto'
 for(let a of scenarios){
 if(location.protocol==='file:'&&['islands','sea-test'].includes(a.id))continue
 let b=document.createElement('button');b.textContent=a.name;b.style.cssText='padding:9px;width:100%;margin:6px 0';b.onclick=()=>goScenario(a.id);panel.append(b)}
 document.body.append(panel)
});control('⛶',fullScreen)
 window.addEventListener('keydown',e=>{if(e.key==='F11'&&!e.repeat){e.preventDefault();fullScreen()}})
 canvas.addEventListener('pointerdown',()=>canvas.focus({preventScroll:true}))
 if(scenario==='diagnostics'){
 let report=$('report');if(report){report.style.cssText='position:fixed;top:28%;left:22%;width:56%;padding:24px;background:#15282af5;color:#ffca48;font:22px C;line-height:1.5';report.prepend('Engineering checks · ')}}
}

