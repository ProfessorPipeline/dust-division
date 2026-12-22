import * as T from 'three'
import {arena} from './arena.js'
import {tank} from './tank.js'
import {effects} from './fx.js'
const $=id=>document.getElementById(id),scene=new T.Scene(),camera=new T.PerspectiveCamera(58,1,.1,420),renderer=new T.WebGLRenderer({antialias:true}),canvas=renderer.domElement
document.body.prepend(canvas)
function resize(){camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setPixelRatio(Math.min(1.5,devicePixelRatio));renderer.setSize(innerWidth,innerHeight)}
onresize=resize;resize()
scene.background=new T.Color(0x75d3fb);scene.fog=new T.Fog(0xffddbc,65,210)
const sun=new T.DirectionalLight(0xfff1db,2.1)
sun.position.set(-42,70,32);sun.castShadow=true;Object.assign(sun.shadow.camera,{left:-87,right:87,top:87,bottom:-87,far:220});sun.shadow.mapSize.set(2048,2048);sun.shadow.normalBias=.035
renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap
scene.add(sun,new T.HemisphereLight(0xfffbff,0xffc7a1,1.65))
const {boxes,ramps}=arena(scene),fx=effects(scene),{sin,cos,abs,atan2,hypot,PI}=Math,clamp=(n,a,b)=>Math.max(a,Math.min(n,b)),delta=a=>atan2(sin(a),cos(a)),dist=(a,b)=>hypot(a.x-b.x,a.z-b.z)
function inside(b,x,z,r=0){return abs(x-b.x)<b.w/2+r&&abs(z-b.z)<b.d/2+r}
function floor(x,z){let b=ramps.find(b=>inside(b,x,z));return b?b.h*(.5+b.dir*(z-b.z)/b.d):0}
let state='menu',yaw=0,keys={},mouse=false,audio=true,score=[0,0],time=0,kills=0,notice='',until=0
const tanks=[],shots=[],items=[]
function spawn(t){
 Object.assign(t,{x:[-6,-18,6,18][t.i%4],z:t.blue?44:-44,y:0,a:t.blue?0:PI,gun:t.blue?0:PI,v:0,vy:0,hp:100,cd:.35,rapid:0,dead:0,safe:2,stuck:0})
 t.body.visible=true;if(!t.i)yaw=0
}
for(let i=0;i<8;i++){
 const t={...tank(i<4,i),blue:i<4,i};scene.add(t.body);spawn(t);tanks.push(t)
}
const me=tanks[0]
function mesh(g,c){let m=new T.Mesh(g,new T.MeshBasicMaterial({color:c}));scene.add(m);return m}
for(let x of [-30,0,30])for(let z of [-24,24]){
 let m=mesh(new T.OctahedronGeometry(1.15),x?0x30ffa3:0xffcb13)
 let ring=mesh(new T.TorusGeometry(1.4,.065,6,32),m.material.color);ring.rotation.x=PI/2;ring.position.set(x,.16,z)
 items.push({m,ring,x,z,next:0})
}
const bullet=new T.SphereGeometry(.31,10,8)
function fire(t,target){
 let dx=-sin(t.gun),dz=-cos(t.gun),s=mesh(bullet,t.blue?0x44eaff:0xff5523)
 let streak=mesh(new T.CylinderGeometry(.13,.04,2,6),0xfff3a5);s.add(streak);streak.rotation.x=PI/2;streak.position.z=1;s.rotation.y=t.gun
 s.position.set(t.x+dx*2,t.y+1.65,t.z+dz*2)
 fx.shot(t.x+dx*3.3,t.y+1.65,t.z+dz*3.3,!t.i)
 shots.push({s,t,dx,dz,dy:target?(target.y-t.y-.42)/Math.max(3,dist(t,target)):0,life:1.75})
 t.cd=t.i?1.25+Math.random()*.65:t.rapid>0?.19:.55
}
function remove(b){scene.remove(b.s);b.s.material.dispose();b.s.children[0].geometry.dispose();b.s.children[0].material.dispose();shots.splice(shots.indexOf(b),1)}
function say(str){notice=str;until=time+1.45}
function simulate(dt){
 time+=dt
 for(let it of items){
 it.m.visible=it.ring.visible=time>=it.next;it.m.position.set(it.x,1.65+.25*sin(time*3),it.z);it.m.rotation.y=time*2
 if(it.m.visible&&!me.dead&&dist(me,it)<3){if(it.x&&me.hp===100)continue
 if(it.x)me.hp=100;else me.rapid=9
 say(it.x?'ARMOR RESTORED':'RAPID FIRE');fx.pickup();it.next=time+14}
 }
 for(let t of tanks){
 if(t.dead){t.dead-=dt;if(t.dead<=0)spawn(t);continue}
 t.cd-=dt;t.safe-=dt;t.rapid-=dt
 let target=null,drive=0,shoot=false,speed=15
 const enemies=tanks.filter(e=>e.blue!==t.blue&&!e.dead).sort((a,b)=>dist(a,t)-dist(b,t))
 if(t.i){
 target=enemies[0];if(!target)continue
 let d=dist(t,target),g=atan2(t.x-target.x,t.z-target.z)
 t.gun+=clamp(delta(g-t.gun),-dt*3,dt*3)
 shoot=d<47&&abs(delta(g-t.gun))<.09&&target.safe<=0
 let ang=g+sin(time*.8+t.i*5)*.6
 if(t.stuck>0){t.stuck-=dt;ang=t.escape}
 t.a+=clamp(delta(ang-t.a),-dt*2,dt*2)
 drive=t.stuck>0?1:d>13?1:d<7?-.75:.25;speed=8.5
 }else{
 let turn=+(!!keys.KeyA||!!keys.ArrowLeft)-+(!!keys.KeyD||!!keys.ArrowRight)
 t.a+=turn*dt*2.35;yaw+=turn*dt*2.35
 drive=+(!!keys.KeyW||!!keys.ArrowUp)-+(!!keys.KeyS||!!keys.ArrowDown)
 speed=keys.ShiftLeft||keys.ShiftRight?25:16
 if(keys.KeyQ)yaw+=dt*2;if(keys.KeyE)yaw-=dt*2
 if(keys.KeyR)yaw=t.a
 t.gun=yaw;target=enemies.find(e=>abs(delta(atan2(t.x-e.x,t.z-e.z)-yaw))<.065)
 shoot=mouse||keys.Space
 }
 if(shoot&&t.cd<=0)fire(t,target)
 t.v+=(drive*speed-t.v)*Math.min(1,dt*4)
 let ox=t.x,oz=t.z,ground=floor(ox,oz)
 function clear(x,z){return !boxes.some(b=>inside(b,x,z,1.45)&&t.y<b.h)&&!tanks.some(e=>e!==t&&!e.dead&&hypot(e.x-x,e.z-z)<3.35&&hypot(e.x-x,e.z-z)<dist(e,t))&&floor(x,z)<t.y+.85}
 let x=clamp(ox-sin(t.a)*t.v*dt,-58,58),z=clamp(oz-cos(t.a)*t.v*dt,-58,58)
 if(clear(x,oz))t.x=x;if(clear(t.x,z))t.z=z
 let h=floor(t.x,t.z)
 if(t.y<=ground+.02&&ground>h+1)t.vy=abs(t.v)*.42
 t.vy-=24*dt;t.y+=t.vy*dt
 if(t.y<=h){t.y=h;t.vy=0}
 if(t.i&&abs(t.v)>3&&hypot(ox-t.x,oz-t.z)<dt*1.5&&t.stuck<=0){t.escape=t.a+1.8;t.stuck=1.6}
 t.roll(t.v*dt)
 if(abs(t.v)>5&&t.y<=h&&Math.random()<dt*14)fx.dust(t.x+sin(t.a)*1.9,t.y+.2,t.z+cos(t.a)*1.9)
 }
 for(let b of [...shots]){
 let p=b.s.position;p.x+=b.dx*dt*68;p.z+=b.dz*dt*68;p.y+=b.dy*dt*68
 let hit=tanks.find(e=>!e.dead&&e.blue!==b.t.blue&&dist(e,p)<2&&abs(e.y+1.2-p.y)<1.55)
 if((b.life-=dt)<0||abs(p.x)>60||abs(p.z)>60||p.y<floor(p.x,p.z)||boxes.some(o=>inside(o,p.x,p.z)&&p.y<o.h)){fx.hit(p.x,p.y,p.z);remove(b);continue}
 if(hit){
 remove(b);fx.hit(p.x,p.y,p.z);if(hit.safe>0)continue
 hit.hp-=b.t.i?24:35
 if(!b.t.i)say('HIT  +35')
 if(hit.hp<=0){
 hit.dead=3;hit.body.visible=false;fx.boom(hit.x,hit.y+1,hit.z)
 if(!b.t.i){kills++;say('KNOCKOUT')}
 if(++score[hit.blue?1:0]>=15){menu('end');return}
 }
 }
 }
 fx.update(dt)
}
function menu(next){
 state=next;keys={};mouse=false;document.exitPointerLock?.()
 $('menu').hidden=false;$('hud').hidden=true;$('sound').hidden=false
 $('title').innerHTML=next==='pause'?'TIME<br><b>OUT</b>':score[0]>=15?'BLUE<br><b>WINS</b>':'RED<br><b>WINS</b>'
 $('mode').textContent=score.join('  /  ')+'   •   '+kills+' KNOCKOUTS'
 $('start').textContent=next==='pause'?'RESUME  ➜':'REMATCH  ➜'
}
$('sound').onclick=()=>{audio=!audio;fx.enable(audio);$('sound').textContent=audio?'SOUND ON':'SOUND OFF'}
$('start').onclick=()=>{
 if(state!=='pause'){time=kills=until=0;tanks.forEach(spawn);score=[0,0];shots.slice().forEach(remove);items.forEach(i=>i.next=0)}
 state='play';$('menu').hidden=$('sound').hidden=true;$('hud').hidden=false
 fx.enable(audio);canvas.requestPointerLock?.()?.catch(()=>{})
}
onkeydown=e=>{if(state!=='play')return;keys[e.code]=true;if(e.code==='KeyP'||e.code==='Escape')menu('pause')}
onkeyup=e=>keys[e.code]=false
onblur=()=>{if(state==='play')menu('pause')}
canvas.onmousedown=()=>{mouse=true;if(!document.pointerLockElement)canvas.requestPointerLock?.()?.catch(()=>{})}
onmouseup=()=>mouse=false
onmousemove=e=>{if(state==='play')yaw-=e.movementX*.003}
document.onpointerlockchange=()=>{if(!document.pointerLockElement&&state==='play')menu('pause')}
const radar=$('map').getContext('2d')
function drawRadar(){
 radar.save();radar.clearRect(0,0,240,240);radar.translate(120,120)
 radar.rotate(yaw);radar.scale(1.34,1.34)
 radar.fillStyle='#fffcde33';radar.fillRect(-60,-60,120,120)
 radar.fillStyle='#ffffff55'
 for(const b of boxes)radar.fillRect(b.x-b.w/2,b.z-b.d/2,b.w,b.d)
 for(const t of tanks)if(!t.dead){
 radar.fillStyle=t===me?'#ffcd32':t.blue?'#55bfff':'#ff574a'
 radar.beginPath();radar.arc(t.x,t.z,t===me?6:4,0,PI*2);radar.fill()
 }
 radar.translate(me.x,me.z);radar.rotate(-yaw);radar.fillStyle='#ffcd32'
 radar.beginPath();radar.moveTo(-6,-5);radar.lineTo(0,-15);radar.lineTo(6,-5);radar.fill()
 radar.restore()
}
function render(){
 for(let t of tanks){
 t.body.position.set(t.x,t.y,t.z);t.body.rotation.y=t.a;t.turret.rotation.y=t.gun-t.a
 let ramp=ramps.find(r=>inside(r,t.x,t.z))
 t.body.rotation.order='YXZ';t.body.rotation.x=ramp&&t.y<=floor(t.x,t.z)+.1?-Math.atan(ramp.dir*ramp.h/ramp.d)*cos(t.a):0
 }
 if(state==='menu'){
 camera.position.set(me.x+5.6,3.45,37.5);camera.lookAt(me.x+2.55,1.35,me.z+1)
 }else{
 drawRadar();let len=10
 for(let d=1;d<10;d+=.3)if(Math.max(abs(me.x+sin(yaw)*d),abs(me.z+cos(yaw)*d))>59.6||boxes.some(b=>inside(b,me.x+sin(yaw)*d,me.z+cos(yaw)*d,.3)&&b.h>me.y+2+d*.36)){len=Math.max(2,d-.5);break}
 camera.position.set(me.x+sin(yaw)*len,me.y+2+len*.36,me.z+cos(yaw)*len)
 camera.lookAt(me.x-sin(yaw)*17,me.y+1.4,me.z-cos(yaw)*17)
 $('blue').textContent=score[0];$('red').textContent=score[1]
 $('msg').textContent=me.dead?'RESPAWN IN '+Math.ceil(me.dead):time<until?notice:''
 $('health').textContent='ARMOR   '+Math.max(0,me.hp);$('hp').value=me.hp
 $('weapon').textContent=me.rapid>0?'RAPID FIRE   '+Math.ceil(me.rapid):'CANNON'
 $('reload').style.transform='scaleX('+clamp(1-me.cd/(me.rapid>0?.19:.55),0,1)+')'
 }
 renderer.render(scene,camera)
}
let last=performance.now(),previous,dirty=true
addEventListener("resize",()=>dirty=true)
function frame(now){
 let dt=Math.min(.12,(now-last)/1000);last=now
 while(dt>0&&state==='play'){simulate(Math.min(dt,1/60));dt-=1/60}
 if(dirty||state==="play"||previous!==state)render();dirty=false;previous=state;requestAnimationFrame(frame)
}
requestAnimationFrame(frame)
