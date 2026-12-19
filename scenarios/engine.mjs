import assert from 'node:assert/strict'
import {readFileSync,writeFileSync,mkdtempSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8')
const built=read('play/index.html'),dir=mkdtempSync(join(tmpdir(),'ridge-ray-'))
let T,mergeGeometries
if(built.includes('id="lib-three"')){
 for(let id of ['core','three','util']){
 let code=built.split('id="lib-'+id+'">')[1].split('</script>')[0]
 writeFileSync(join(dir,id+'.mjs'),code.replaceAll("'./three.core.js'","'./core.mjs'").replaceAll("from 'three'","from './three.mjs'"))
 }
 T=await import(join(dir,'three.mjs'))
 ;({mergeGeometries}=await import(join(dir,'util.mjs')))
}else{
 T=await import('three')
 ;({mergeGeometries}=await import('three/addons/utils/BufferGeometryUtils.js'))
}
const coast=read('src/coast.js'),base=read('src/foundry.js')
function section(text,a,b){
 const i=text.indexOf(a),j=text.indexOf(b,i+1)
 assert.ok(i>=0&&j>i,a)
 return text.slice(i,j)
}

let C
if(built.includes('id="lib-physics"')){
 writeFileSync(join(dir,'physics.mjs'),built.split('id="lib-physics">')[1].split('</script>')[0])
 C=await import(join(dir,'physics.mjs'))
}else C=await import('cannon-es')
export {C,T,mergeGeometries,coast,base,section,built,read}
