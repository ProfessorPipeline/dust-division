import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const paint = new THREE.MeshStandardMaterial({vertexColors:true, roughness:0.66, metalness:0.1, flatShading:true});
const rubber=0x17202e, ink=0x0d1523, tread=0x313d4d, rim=0x627289, alloy=0xb3cad7, white=0xfff8de, yellow=0xffba24;

// Bake the individual pieces into one draw call per rigid part.
function builder(){
  const pieces=[];
  function part(geometry,color,x,y,z,rx=0,ry=0,rz=0){
    const g=geometry.index ? geometry.toNonIndexed():geometry;
    g.deleteAttribute('uv');
    g.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x,y,z);
    const c=new THREE.Color(color), rgb=new Float32Array(g.attributes.position.count*3);
    for(let i=0;i<rgb.length;i+=3)c.toArray(rgb,i);
    g.setAttribute('color',new THREE.BufferAttribute(rgb,3));
    pieces.push(g);
  }
  function box(c,w,h,d,...args){part(new THREE.BoxGeometry(w,h,d),c,...args)}
  function drum(c,r,h,...args){part(new THREE.CylinderGeometry(r,r,h,12),c,...args)}
  // Armor sloped between successive octagonal cross sections.
  function armor(c,x,z,...layers){
    const rings=layers.map(([y,w,d,b])=>{
      const a=w/2,k=d/2;
      return [[-a+b,-k],[a-b,-k],[a,-k+b],[a,k-b],[a-b,k],[-a+b,k],[-a,k-b],[-a,-k+b]].map(([u,v])=>[u,y,v]);
    });
    const data=[];
    for(let j=1;j<rings.length;j++){
      const lo=rings[j-1],hi=rings[j];
      for(let i=0;i<8;i++){
        const n=(i+1)%8;
        data.push(...lo[i],...hi[i],...hi[n],...lo[i],...hi[n],...lo[n]);
      }
    }
    const last=rings[rings.length-1];
    for(let i=1;i<7;i++)data.push(...last[0],...last[i+1],...last[i],...rings[0][0],...rings[0][i],...rings[0][i+1]);
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(data,3));
    g.computeVertexNormals();
    part(g,c,x,0,z);
  }
  return {box,drum,armor,finish(){return mergeGeometries(pieces)}};
}

function label(index){
  const canvas=document.createElement('canvas');
  canvas.width=256;canvas.height=128;
  const ctx=canvas.getContext('2d');
  ctx.font='italic 1000 126px Arial, sans-serif';
  ctx.textAlign='center';ctx.fillStyle='#fffae5';
  ctx.fillText(String(index+1).padStart(2,'0'),128,110);
  const map=new THREE.CanvasTexture(canvas);
  map.colorSpace=THREE.SRGBColorSpace;
  const mesh=new THREE.Mesh(new THREE.PlaneGeometry(1.02,.52),new THREE.MeshBasicMaterial({map,alphaTest:.45}));
  mesh.rotation.x=-Math.PI/2;
  mesh.position.set(.13,.402,.16);
  return mesh;
}
export function tank(blue,index){
  const main=blue?0x1762ed:0xef332b, light=blue?0x319cff:0xff6241, dark=blue?0x153782:0x9f192c;
  const body=new THREE.Group(), turret=new THREE.Group();
  turret.position.set(0,1.65,-.18);
  body.add(turret);
  const hull=builder(), {box,drum,armor}=hull;
  const across=Math.PI/2;
  armor(dark,0,0,[.28,1.65,3.38,.26],[.81,2.1,3.95,.32],[1.08,2,3.69,.22]);
  armor(main,0,0,[.87,2.56,3.9,.26],[1.19,2.21,3.25,.25]);
  drum(rubber,1,.14,0,1.23,-.18);
  drum(rim,.88,.06,0,1.31,-.18);
  const roller=builder();
  roller.drum(tread,.35,.08,0,0,0,0,0,across);
  for(const s of [-1,1]){
    roller.drum(rim,.285,.04,.05*s,0,0,0,0,across);
    roller.drum(rubber,.216,.04,.08*s,0,0,0,0,across);
    roller.drum(yellow,.103,.05,.101*s,0,0,0,0,across);
    roller.box(alloy,.035,.075,.36,.099*s,0,0);
    const x=1.14*s;
    // Continuous belts with cleats wrapping over both idlers.
    box(rubber,.65,.82,2.98,x,.46,0);
    for(const dir of [-1,1]){
      drum(rubber,.41,.65,x,.46,dir*1.49,0,0,across);
      for(let j=0;j<6;j++){
        const a=dir*(j+.5)*Math.PI/6;
        box(tread,.695,.093,.162,x,.46-.41*Math.cos(a),dir*1.49+.41*Math.sin(a),-a);
      }
    }
    for(let j=-7;j<=7;j++)box(tread,.695,.09,.16,x,.052,j*.2);
    armor(main,x,0,[.88,.79,3.89,.12],[1.04,.79,3.87,.13],[1.17,.65,3.58,.12]);
    box(white,.16,.016,3.57,x,1.172,0);
    for(const d of [-1,1]){
      box(ink,.52,.205,.135,x,.995,d*1.908);
      box(d===1?0xff2e18:0xffea8c,.41,.118,.145,x,1.01,d*1.918);
      box(d===1?0xff8364:white,.39,.042,.148,x,1.03,d*1.919);
    }
    for(let i=0;i<3;i++)box(dark,.04,.13,.43,s*1.536,.964,(i-1)*.52);
    // Twin flared exhausts around the slatted rear radiator.
    drum(ink,.184,.33,.648*s,.723,1.928,across);
    drum(alloy,.171,.12,.648*s,.723,2.05,across);
    drum(rubber,.136,.021,.648*s,.723,2.112,across);
    drum(0xff7322,.081,.024,.648*s,.723,2.114,across);
    box(yellow,.118,.12,.14,.56*s,.47,1.84);
  }
  box(ink,.86,.49,.21,0,.79,1.912);
  for(let i=0;i<4;i++)box(rim,.77,.038,.06,0,.64+i*.1,2.025);
  box(ink,1.19,.029,.422,0,1.196,1.342);
  for(let i=-4;i<=4;i++)box(tread,.063,.05,.39,i*.124,1.214,1.342);

  const top=builder();
  top.armor(dark,0,0,[-.34,1.75,1.79,.31],[-.2,2.13,2.04,.36]);
  top.armor(main,0,0,[-.2,2.13,2.04,.36],[.16,2.13,2.04,.36],[.39,1.69,1.64,.26]);
  top.box(white,.153,.015,1.63,-.485,.391,0);
  top.box(white,.153,.32,.018,-.485,.28,.92,-.85);
  top.box(white,.153,.35,.018,-.485,-.02,1.021);
  top.box(ink,.74,.24,.085,.133,0,1.026);
  for(let i=-1;i<=1;i++)top.box(0x56faff,.173,.09,.103,.133+.214*i,.021,1.031);
  for(let s of [-1,1]){
    top.box(light,.127,.234,.89,1.05*s,-.022,0);
    top.box(white,.137,.24,.153,1.053*s,-.022,.215);
  }
  top.drum(rubber,.308,.47,0,0,-.988,across);
  top.drum(light,.257,.43,0,0,-1.152,across);
  top.drum(tread,.151,1.6,0,0,-2.047,across);
  top.drum(alloy,.178,.14,0,0,-1.46,across);
  top.drum(yellow,.16,.104,0,0,-2.49,across);
  top.drum(rubber,.23,.48,0,0,-2.879,across);
  top.drum(rim,.235,.093,0,0,-3.074,across);
  top.drum(ink,.161,.015,0,0,-3.122,across);
  top.drum(tread,.079,.13,.648,.43,.552);
  top.drum(ink,.018,.85,.648,.891,.61,.143);
  top.drum(yellow,.042,.107,.648,1.317,.67,.143);
  for(const [group,b] of [[body,hull],[turret,top]]){
    const mesh=new THREE.Mesh(b.finish(),paint);
    mesh.castShadow=mesh.receiveShadow=true;
    group.add(mesh);
  }
  turret.add(label(index));
  const wheels=new THREE.InstancedMesh(roller.finish(),paint,10);
  body.add(wheels);
  let angle=0;
  const m=new THREE.Matrix4();
  function roll(distance){
    angle-=distance/.35;
    m.makeRotationX(angle);
    for(let i=0;i<10;i++)wheels.setMatrixAt(i,m.setPosition(i<5?-1.43:1.43,.46,((i%5)-2)*.73));
    wheels.instanceMatrix.needsUpdate=true;
  }
  roll(0);
  return {body,turret,roll};
}
