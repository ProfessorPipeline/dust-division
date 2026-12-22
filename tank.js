import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
export function tank(blue,index){
 const body=new T.Group(),turret=new T.Group(),wheels=[]
 const color=blue?0x143bea:0xde090e,armor=0x50513b,black=0x171717
 const mat=new T.MeshStandardMaterial({vertexColors:true,roughness:.65})
 function assemble(group,draw){
  let pieces=[]
  function part(geo,c,x,y,z,rx=0,rz=0){
   let g=geo.toNonIndexed();g.rotateX(rx).rotateZ(rz).translate(x,y,z)
   const a=new Float32Array(g.attributes.position.count*3),rgb=new T.Color(c)
   for(let i=0;i<a.length;i+=3)rgb.toArray(a,i)
   g.setAttribute('color',new T.BufferAttribute(a,3));pieces.push(g)
  }
  draw((c,x,y,z,w,h,d,r=0)=>part(new T.BoxGeometry(w,h,d),c,x,y,z,r),part)
  const m=new T.Mesh(mergeGeometries(pieces),mat);m.castShadow=m.receiveShadow=true;group.add(m)
 }
 assemble(body,(box,part)=>{
  box(armor,0,.89,0,2.4,.61,3.8);box(armor,0,.83,-1.9,2.25,.42,.55,-.48)
  for(const s of [-1,1]){
   box(color,s*1.12,1.14,0,.84,.42,3.96)
   box(color,s*1.12,.96,-1.98,.83,.37,.57,-.6)
   box(0xffffff,s*.89,1.357,0,.135,.02,3.97)
   box(black,s*1.15,1.39,1.35,.67,.085,.65)
   for(let i=0;i<5;i++)box(0x484848,s*1.15,1.442,1.1+i*.12,.58,.02,.055)
   box(black,s*.86,.85,1.93,.62,.22,.11)
   box(0xff3514,s*.86,.85,2,.48,.12,.04)
   box(0xffeeac,s*1.15,1.31,-1.99,.28,.13,.09)
  }
  part(new T.CylinderGeometry(.63,.75,.22,10),black,0,1.3,0)
 })
 const wheel=new T.Group()
 assemble(wheel,(box,part)=>{
  for(let [r,d,c] of [[.63,.8,black],[.42,.84,0x353535],[.32,.86,0x101010],[.17,.9,armor]])part(new T.CylinderGeometry(r,r,d,18),c,0,0,0,0,Math.PI/2)
  for(let i=0;i<16;i++){let a=i*Math.PI/8;box(0x292929,0,.63*Math.cos(a),.63*Math.sin(a),.8,.075,.16,a)}
 })
 for(let x of [-1.32,1.32])for(let z of [-1.22,1.22]){let w=wheel.clone();w.position.set(x,.66,z);body.add(w);wheels.push(w)}
 turret.position.y=1.65;body.add(turret)
 assemble(turret,(box,part)=>{
  part(new T.CylinderGeometry(.58,.8,.33,8),armor,0,-.11,0)
  box(armor,0,.12,-.38,.54,.52,1.22);box(black,0,.07,-1.82,.31,.31,1.86)
  box(color,0,.07,-2.87,.6,.54,.68);box(black,0,.07,-3.22,.39,.33,.04)
  box(color,0,.15,.25,.44,.28,.28)
 })
 return {body,turret,roll(d){for(let w of wheels)w.rotation.x-=d/.66}}
}
