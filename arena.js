import * as T from 'three'
export function arena(scene){
 const boxes=[],ramps=[],beacons=[],terrain=new T.MeshLambertMaterial(),walls=new T.MeshLambertMaterial()
 const ground=new T.Mesh(new T.PlaneGeometry(340,340),terrain);ground.rotation.x=-Math.PI/2;ground.receiveShadow=true;scene.add(ground)
 const cube=new T.BoxGeometry(),stone=new T.MeshLambertMaterial({color:0x595c5e})
 function block(x,y,z,w,h,d,m=walls){
  let o=new T.Mesh(cube,m);o.scale.set(w,h,d);o.position.set(x,y,z);o.castShadow=o.receiveShadow=true;scene.add(o);return o
 }
 let seed=5;function rand(){return (seed=seed*16807%2147483647)/2147483647}
 for(let i=0;i<48;i++){
  const a=i*Math.PI/24,r=88+rand()*22,m=new T.Mesh(new T.ConeGeometry(21+rand()*20,14+rand()*40,6),walls)
  m.position.set(r*Math.cos(a),0,r*Math.sin(a));scene.add(m)
 }
 for(let s of [-1,1]){
  block(60*s,.85,0,1,1.7,120);block(0,.85,60*s,120,1.7,1)
  for(let k of [-1,1]){
   for(let [x,z,w,d,h] of [[21,21,9,9,4],[42,34,11,6,6],[33,10,6,12,4],[6,9,6,4,3]]){
    boxes.push({x:x*k,z:z*s,w,d,h});block(x*k,h/2,z*s,w,h,d)
    block(x*k,h,z*s,w+.2,.24,d+.2,stone)
   }
   for(let [x,z] of [[12,28],[45,12]]){
    ramps.push({x:k*x,z:s*z,w:10,d:13,h:4,dir:-s})
    let ramp=block(k*x,1.92,s*z,10,.23,Math.hypot(13,4),stone)
    ramp.rotation.x=s*Math.atan2(4,13)
    for(let i=1;i<13;i++)block(k*x,i*2/13,s*(z+6-i),10,i*4/13,1)
   }
  }
 }
 for(let x of [-23,0,23]){
  let material=new T.MeshBasicMaterial({color:0xffe041})
  let ring=new T.Mesh(new T.RingGeometry(6.6,7,48),material);ring.rotation.x=-Math.PI/2;ring.position.set(x,.06,0);scene.add(ring)
  block(x,4,0,.27,8,.27,stone);block(x,8.5,0,1.6,1.6,1.6,material)
  beacons.push({x,z:0,material})
 }
 const tex=document.createElement('canvas');tex.width=tex.height=256
 const ctx=tex.getContext('2d');ctx.fillStyle='#ccc';ctx.fillRect(0,0,256,256)
 for(let i=0;i<18000;i++){ctx.fillStyle=rand()<.5?'#fff5':'#0002';ctx.fillRect(rand()*256,rand()*256,2,3)}
 terrain.map=new T.CanvasTexture(tex);terrain.map.wrapS=terrain.map.wrapT=T.RepeatWrapping;terrain.map.repeat.set(28,28)
 function theme(i){
  const [g,w,sky]=[[0x77aa44,0x637b31,0x99ccff],[0x34384b,0x135951,0x151636],[0xd8f2ff,0xaac7e6,0xc0e1ff],[0xe2b751,0xa87836,0x62acfb],[0xb8552a,0x843920,0xffb875]][i]
  terrain.color.set(g);walls.color.set(w);scene.background.set(sky);scene.fog.color.set(sky)
 }
 theme(0);return {boxes,ramps,beacons,theme}
}
