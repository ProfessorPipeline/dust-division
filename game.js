import * as T from 'three'
import {arena} from './arena.js'
import {tank} from './tank.js'
import {effects} from './fx.js'
const $=id=>document.getElementById(id),scene=new T.Scene(),camera=new T.PerspectiveCamera(58,1,.1,420),renderer=new T.WebGLRenderer({antialias:true}),canvas=renderer.domElement
document.body.prepend(canvas)
let quality=1,camHeight=0,camDistance=10,jumpUntil=0
function resize(){camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setPixelRatio(quality*Math.min(1.25,devicePixelRatio,Math.sqrt(2073600/(innerWidth*innerHeight))));renderer.setSize(innerWidth,innerHeight)}
onresize=resize;resize()
scene.background=new T.Color(0x75d3fb);scene.fog=new T.Fog(0xffddbc,65,210)
const sun=new T.DirectionalLight(0xfff1db,2.1)
sun.position.set(-42,70,32);sun.castShadow=true;Object.assign(sun.shadow.camera,{left:-87,right:87,top:87,bottom:-87,far:220});sun.shadow.mapSize.set(1024,1024);sun.shadow.normalBias=.035
renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap
scene.add(sun,new T.HemisphereLight(0xfffbff,0xffc7a1,1.65))
const {boxes,ramps,beacons,theme}=arena(scene),fx=effects(scene),{sin,cos,abs,atan2,hypot,PI}=Math,clamp=(n,a,b)=>Math.max(a,Math.min(n,b)),delta=a=>atan2(sin(a),cos(a)),dist=(a,b)=>hypot(a.x-b.x,a.z-b.z)
function inside(b,x,z,r=0){return abs(x-b.x)<b.w/2+r&&abs(z-b.z)<b.d/2+r}
function floor(x,z){let b=ramps.find(b=>inside(b,x,z));return b?b.h*(.5+b.dir*(z-b.z)/b.d):0}
let state='menu',yaw=0,keys={},mouse=false,audio=true,score=[0,0],time=0,kills=0,notice='',until=0
const tanks=[],shots=[],items=[]
function spawn(t){
 Object.assign(t,{x:[-6,-18,6,18][t.i%4],z:t.blue?44:-44,y:0,a:t.blue?0:PI,gun:t.blue?0:PI,vx:0,vz:0,vy:0,pitch:0,bank:0,spring:0,springV:0,grace:0,turn:0,hp:100,cd:.35,rapid:0,dead:0,safe:2,stuck:0})
 t.body.visible=true;if(!t.i){yaw=jumpUntil=camHeight=0;camDistance=10}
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
function support(x,z){
 const box=boxes.find(b=>inside(b,x,z,1.35))
 return box?box.h:floor(x,z)
}
function move(t,drive,speed,dt){
 const ox=t.x,oz=t.z,ground=support(ox,oz),forwardX=-sin(t.a),forwardZ=-cos(t.a)
 const onGround=t.y<=ground+.001&&t.vy<=0
 if(onGround)t.grace=.085
 else t.grace-=dt
 const jump=!t.i&&jumpUntil>time&&t.grace>0
 if(jump){
  jumpUntil=t.grace=0
  t.vy=16.8
  for(let i=0;i<6;i++)fx.dust(t.x+Math.random()*3-1.5,t.y+.1,t.z+Math.random()*3-1.5)
 }
 // Separate longitudinal acceleration and lateral grip. Air steering retains momentum.
 const forward=t.vx*forwardX+t.vz*forwardZ,side=t.vx*forwardZ-t.vz*forwardX
 const accel=onGround?(drive*forward<0?62:drive?40:32):drive?5:0
 const v=forward+clamp(drive*speed-forward,-accel*dt,accel*dt)
 const slip=side*Math.exp(-(onGround?10:.16)*dt)
 t.vx=forwardX*v+forwardZ*slip;t.vz=forwardZ*v-forwardX*slip
 function blocked(x,z){
  return abs(x)>58||abs(z)>58||support(x,z)>t.y+.18||tanks.some(e=>e!==t&&!e.dead&&abs(e.y-t.y)<2.2&&hypot(e.x-x,e.z-z)<Math.min(3.35,dist(e,t)))
 }
 if(blocked(ox+t.vx*dt,oz))t.vx*=-.12
 else t.x+=t.vx*dt
 if(blocked(t.x,oz+t.vz*dt))t.vz*=-.12
 else t.z+=t.vz*dt
 const h=support(t.x,t.z),ramp=ramps.find(r=>inside(r,ox,oz))
 if(onGround&&ground-h>.2&&ramp)t.vy+=Math.max(0,t.vz*ramp.dir*ramp.h/ramp.d)
 t.vy-=29*dt;t.y+=t.vy*dt
 if(t.y<=h||(onGround&&!jump&&ground-h<.2)){
  if(t.vy<-6){
   t.springV=-Math.min(5,-t.vy*.24)
   for(let i=0;i<6;i++)fx.dust(t.x+Math.random()*3-1.5,h+.1,t.z+Math.random()*3-1.5)
  }
  t.y=h;t.vy=0
 }
 t.springV+=(-190*t.spring-16*t.springV)*dt;t.spring+=t.springV*dt
 const slope=ramp&&t.y===h?Math.atan(ramp.dir*ramp.h/ramp.d):0
 const pitch=t.y>h?clamp(t.vy*.017,-.22,.25):slope*forwardZ+clamp((v-forward)*.1,-.055,.055)
 t.pitch+=(pitch-t.pitch)*(1-Math.exp(-11*dt))
 t.bank+=(-slope*forwardX+clamp(slip*.025,-.09,.09)-t.bank)*(1-Math.exp(-9*dt))
 if(t.i&&abs(drive*speed)>3&&hypot(t.x-ox,t.z-oz)<dt*1.5&&t.stuck<=0){t.escape=t.a+1.8;t.stuck=1.6}
 t.roll(((t.x-ox)*forwardX+(t.z-oz)*forwardZ))
 if(abs(v)>5&&t.y<=h&&Math.random()<dt*14)fx.dust(t.x+sin(t.a)*1.9,t.y+.2,t.z+cos(t.a)*1.9)
}
let tick=0
function resetTowers(){
 tick=0
 for(const b of beacons){b.owner=0;b.progress=0;b.material.color.set(0xffdf31)}
}
resetTowers()
function simulate(dt){
 tick+=dt
 for(const b of beacons){
  let blue=false,red=false
  for(const t of tanks)if(!t.dead&&dist(b,t)<7){if(t.blue)blue=true;else red=true}
  if(blue!==red)b.progress=clamp(b.progress+(blue?1:-1)*dt,-1,1)
  if(abs(b.progress)===1&&b.owner!==b.progress){
   b.owner=b.progress;b.material.color.set(b.owner>0?0x147cff:0xff2525)
   if(dist(b,me)<7)say(b.owner>0?'TOWER SECURED':'TOWER LOST')
  }
  if(tick>=1&&b.owner&&++score[b.owner>0?0:1]>=90){menu('end');return}
 }
 if(tick>=1)tick-=1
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
 const goal=beacons[(t.i%4+Math.floor(time/19))%3]
 if(goal.owner!==(t.blue?1:-1)&&t.stuck<=0){
  ang=atan2(t.x-goal.x,t.z-goal.z);d=dist(t,goal)>4?30:10
 }
 if(t.stuck>0){t.stuck-=dt;ang=t.escape}
 t.a+=clamp(delta(ang-t.a),-dt*2,dt*2)
 drive=t.stuck>0?1:d>13?1:d<7?-.75:.25;speed=8.5
 }else{
 let turn=+(!!keys.KeyA||!!keys.ArrowLeft)-+(!!keys.KeyD||!!keys.ArrowRight)
 t.turn+=(turn-t.turn)*(1-Math.exp(-14*dt))
 t.a+=t.turn*dt*2.35;yaw+=t.turn*dt*2.35
 drive=+(!!keys.KeyW||!!keys.ArrowUp)-+(!!keys.KeyS||!!keys.ArrowDown)
 speed=keys.ShiftLeft||keys.ShiftRight?25:16
 if(keys.KeyQ)yaw+=dt*2;if(keys.KeyE)yaw-=dt*2
 if(keys.KeyR)yaw=t.a
 t.gun=yaw;target=enemies.find(e=>abs(delta(atan2(t.x-e.x,t.z-e.z)-yaw))<.065)
 shoot=mouse||keys.ControlLeft
 }
 if(shoot&&t.cd<=0)fire(t,target)
 move(t,drive,speed,dt)
 if(!t.i)camHeight+=(t.y-camHeight)*(1-Math.exp(-10*dt))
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
 
 }
 }
 }
 fx.update(dt)
}
function menu(next){
 state=next;keys={};mouse=false;document.exitPointerLock?.()
 $('menu').hidden=false;$('hud').hidden=true;$('full').hidden=$('sound').hidden=false
 $('title').innerHTML=next==='pause'?'TIME<br><b>OUT</b>':score[0]>=90?'BLUE<br><b>WINS</b>':'RED<br><b>WINS</b>'
 $('mode').textContent=score.join('  /  ')+'   •   '+kills+' KNOCKOUTS'
 $('start').textContent=next==='pause'?'RESUME  ➜':'REMATCH  ➜'
}
$('sound').onclick=()=>{audio=!audio;fx.enable(audio);$('sound').textContent=audio?'SOUND ON':'SOUND OFF'}
$('start').onclick=()=>{
 if(state!=='pause'){resetTowers();time=kills=until=0;tanks.forEach(spawn);score=[0,0];shots.slice().forEach(remove);items.forEach(i=>i.next=0)}
 state='play';$('menu').hidden=$('full').hidden=$('sound').hidden=true;$('hud').hidden=false
 fx.enable(audio);canvas.requestPointerLock?.()?.catch(()=>{})
}
async function fullscreen(){
 try{
  if(document.fullscreenElement)await document.exitFullscreen()
  else await document.documentElement.requestFullscreen()
 }catch{
  $('full').textContent='USE F11'
  say('USE F11 FOR FULLSCREEN')
 }
}
$('full').onclick=fullscreen
document.onfullscreenchange=()=>{$('full').textContent=document.fullscreenElement?'EXIT FULLSCREEN':'FULLSCREEN';resize();dirty=true}
onkeydown=e=>{
 if(e.code==='KeyF'&&!e.repeat){fullscreen();return}
 if(state==='play'&&e.code==='Space'){e.preventDefault();if(!e.repeat&&!me.dead)jumpUntil=time+.14}
 if(state!=='play')return;keys[e.code]=true;if(e.code==='KeyP'||e.code==='Escape')menu('pause')}
onkeyup=e=>keys[e.code]=false
onblur=()=>{if(state==='play')menu('pause')}
canvas.onmousedown=()=>{mouse=true;if(!document.pointerLockElement)canvas.requestPointerLock?.()?.catch(()=>{})}
onmouseup=()=>mouse=false
onmousemove=e=>{if(state==='play')yaw-=e.movementX*.003}
document.onpointerlockchange=()=>{if(!document.pointerLockElement&&state==='play')menu('pause')}
function choose(show){
 $('home').hidden=show;$('select').hidden=!show;$('card').classList.toggle('select',show)
 $('full').hidden=$('sound').hidden=show
}
$('play').onclick=()=>choose(true)
$('back').onclick=()=>choose(false)
$('options').onclick=()=>$('prefs').hidden=!$('prefs').hidden
$('closePrefs').onclick=()=>$('prefs').hidden=true
$('leave').onclick=()=>{if(document.fullscreenElement)document.exitFullscreen();$('lobby').hidden=true;menu('pause');$('title').textContent='TEAM TANKS';$('start').textContent='PLAY';$('mode').textContent='OFFLINE PRACTICE';state='end'}
$('main').onclick=()=>{state='menu';$('menu').hidden=true;$('lobby').hidden=false;choose(false)}
function enter(i){theme(i);$('lobby').hidden=true;$('start').click()}
$('random').onclick=()=>enter(Math.floor(Math.random()*5))
;['Grass','Techno','Arctic','Pyramids','Canyon'].forEach((name,i)=>{
 const el=document.createElement('button');el.className='choice';el.ariaLabel=name
 el.style.left=[80,1,1,80,74][i]+'%';el.style.top=[31,31,54,54,72][i]+'%'
 el.onclick=()=>enter(i);$('select').appendChild(el)
})
const radar=$('map').getContext('2d')
function drawRadar(){
 radar.save();radar.clearRect(0,0,240,240);radar.translate(120,120)
 radar.rotate(yaw);radar.scale(1.34,1.34)
 radar.fillStyle='#fffcde33';radar.fillRect(-60,-60,120,120)
 radar.fillStyle='#ffffff55'
 for(const b of boxes)radar.fillRect(b.x-b.w/2,b.z-b.d/2,b.w,b.d)
 for(const b of beacons){radar.strokeStyle=b.owner===0?'gold':b.owner>0?'cyan':'red';radar.lineWidth=2;radar.strokeRect(b.x-6,-6,12,12)}
 for(const t of tanks)if(!t.dead){
 radar.fillStyle=t===me?'#ffcd32':t.blue?'#55bfff':'#ff574a'
 radar.beginPath();radar.arc(t.x,t.z,t===me?6:4,0,PI*2);radar.fill()
 }
 radar.translate(me.x,me.z);radar.rotate(-yaw);radar.fillStyle='#ffcd32'
 radar.beginPath();radar.moveTo(-6,-5);radar.lineTo(0,-15);radar.lineTo(6,-5);radar.fill()
 radar.restore()
}
function render(dt){
 for(let t of tanks){
 t.body.position.set(t.x,t.y+t.spring,t.z)
 t.body.rotation.set(t.pitch,t.a,t.bank,'YXZ');t.turret.rotation.y=t.gun-t.a
 }
 if(state==='menu'){
 camera.position.set(me.x+5.6,3.45,37.5);camera.lookAt(me.x+2.55,1.35,me.z+1)
 }else{
 drawRadar();let len=10
 for(let d=1;d<10;d+=.3)if(Math.max(abs(me.x+sin(yaw)*d),abs(me.z+cos(yaw)*d))>59.6||boxes.some(b=>inside(b,me.x+sin(yaw)*d,me.z+cos(yaw)*d,.3)&&b.h>me.y+2+d*.36)){len=Math.max(2,d-.5);break}
 camDistance=Math.min(len,camDistance+(len-camDistance)*(1-Math.exp(-8*dt)));len=camDistance
 camera.position.set(me.x+sin(yaw)*len,camHeight+2+len*.36,me.z+cos(yaw)*len)
 camera.lookAt(me.x-sin(yaw)*17,camHeight+1.4,me.z-cos(yaw)*17)
 $('blue').textContent=score[0];$('red').textContent=score[1]
 $('msg').textContent=me.dead?'RESPAWN IN '+Math.ceil(me.dead):time<until?notice:''
 $('health').textContent='ARMOR   '+Math.max(0,me.hp);$('hp').value=me.hp
 $('weapon').textContent=me.rapid>0?'RAPID FIRE   '+Math.ceil(me.rapid):'CANNON'
 $('reload').style.transform='scaleX('+clamp(1-me.cd/(me.rapid>0?.19:.55),0,1)+')'
 }
 renderer.render(scene,camera)
}
let slow=0,fast=0,lag=0,step=1/120
let last=performance.now(),previous,dirty=true
addEventListener("resize",()=>dirty=true)
function frame(now){
 let dt=Math.min(.12,(now-last)/1000);last=now
 if(state==='play'){
  lag+=dt
  while(lag>=step&&state==='play'){simulate(step);lag-=step}
  slow=dt>.024?slow+dt:Math.max(0,slow-dt)
  fast=dt<.018?fast+dt:0
  if(slow>1&&quality>.6){quality=Math.max(.6,quality-.15);slow=0;resize()}
  if(fast>5&&quality<1){quality=Math.min(1,quality+.1);fast=0;resize()}
 }
 if(dirty||state==="play"||previous!==state)render(dt);dirty=false;previous=state;requestAnimationFrame(frame)
}
requestAnimationFrame(frame)
