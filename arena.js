import * as THREE from 'three'

// Copper Basin. All geometry and track art are built locally at startup.
export function arena(scene) {
  const boxes = [], ramps = []
  let seed = 8723
  const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647
  const tau = Math.PI * 2, ink = 0x253342, ivory = 0xfff0ce, amber = 0xffaf21
  const team = s => s > 0 ? 0x1689fd : 0xf13a36
  const sky = new THREE.Mesh(new THREE.SphereGeometry(340,48,32), new THREE.ShaderMaterial({
    side:THREE.BackSide,depthWrite:false,
    vertexShader:`varying vec3 v;
    void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec3 v;
    void main(){
      vec3 ray=normalize(v);
      vec3 c=mix(vec3(1.,.805,.6),vec3(.18,.67,.95),smoothstep(-.06,.28,ray.y));
      c=mix(c,vec3(.022,.20,.64),smoothstep(.15,.80,ray.y));
      float s=max(0.,dot(ray,normalize(vec3(-.6,.58,-1.))));
      c+=vec3(1.,.85,.56)*(.55*pow(s,30.)+smoothstep(.997,.9975,s));
      gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
    }`
  }))
  scene.add(sky)
  // Bake the scenery into a few vertex-colored batches.
  let verts=[], colors=[]
  const color=new THREE.Color(), mat=new THREE.Matrix4(), p=new THREE.Vector3()
  function tri(c,a,b,d){
    color.setHex(c)
    verts.push(...a,...b,...d)
    for(let i=0;i<3;i++)colors.push(color.r,color.g,color.b)
  }
  function bake(casts=true,lit=true) {
    const g=new THREE.BufferGeometry()
    g.setAttribute('position',new THREE.Float32BufferAttribute(verts,3))
    g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3))
    g.computeVertexNormals()
    const Material=lit?THREE.MeshLambertMaterial:THREE.MeshBasicMaterial
    const mesh=new THREE.Mesh(g,new Material({vertexColors:true,side:THREE.DoubleSide,fog:lit}))
    mesh.castShadow=casts
    mesh.receiveShadow=casts
    scene.add(mesh)
    verts=[]; colors=[]
  }
  const cube=new THREE.BoxGeometry().toNonIndexed(), cloud=new THREE.DodecahedronGeometry(1,0)
  function shape(c,x,y,z,w,h,d,ry=0,rz=0,g=cube){
    mat.makeRotationFromEuler(new THREE.Euler(0,ry,rz)).scale(p.set(w,h,d)).setPosition(x,y,z)
    color.setHex(c)
    const a=g.attributes.position
    for(let i=0;i<a.count;i++){
      p.fromBufferAttribute(a,i).applyMatrix4(mat)
      verts.push(p.x,p.y,p.z)
      colors.push(color.r,color.g,color.b)
    }
  }
  for(let i=0;i<22;i++){
    const t=tau*i/22, y=27+rand()*53
    for(let k=-3;k<=3;k++){
      shape(0xfff8ea,177*Math.sin(t)+k*10*Math.cos(t),y+rand()*3,177*Math.cos(t)-k*10*Math.sin(t),10+rand()*7,(4-Math.abs(k))*(1+rand()*1.7),8,t,0,cloud)
    }
  }
  bake(false,false)

  // Wind-carved sandstone spires with irregular shared strata.
  function mesa(x,z,r,h) {
    const ring=Array.from({length:9},(_,i)=>{
      const a=i/9*tau,rad=r*(.83+rand()*.32)
      return [Math.sin(a)*rad,rand()*.055,Math.cos(a)*rad]
    })
    let last
    for(const [alt,k,c] of [[-.1,1.3,0],[.24,1,0xb95235],[.32,.81,0xd66a40],[.62,.76,0xbb5337],[.67,.75,0xe58451],[.7,.74,0xffac6c],[.75,.65,0xbd5032],[.93,.62,0xda6236],[.98,.65,0xeb7945],[1,.59,0xffaa64]]){
      const next=ring.map(([a,b,d])=>[x+a*k,h*(alt+b),z+d*k])
      if(last)last.forEach((v,i)=>{
        const j=(i+1)%ring.length
        tri(c,v,last[j],next[i]); tri(c,next[i],last[j],next[j])
      })
      last=next
    }
    last.forEach((v,i)=>tri(0xffaa64,v,last[(i+1)%ring.length],[x,h,z]))
  }
  for(let i=0;i<56;i++){
    const a=i/56*tau, r=107+rand()*45
    mesa(Math.sin(a)*r,Math.cos(a)*r,12+rand()*23,15+rand()**2*44)
  }
  for(let i=0;i<72;i++){
    const a=i/72*tau, r=74/Math.max(Math.abs(Math.cos(a)),Math.abs(Math.sin(a)))+rand()*14
    mesa(Math.sin(a)*r,Math.cos(a)*r,6+rand()*8,3+rand()**3*23)
  }
  shape(0xe89555,0,-.55,0,330,1,330)
  bake(false)

  const art=document.createElement('canvas')
  art.width=art.height=2048
  const ctx=art.getContext('2d')
  ctx.scale(2048/120,2048/120);ctx.translate(60,60)
  ctx.fillStyle='#edb575';ctx.fillRect(-60,-60,120,120)
  for(let i=0;i<4000;i++){
    ctx.fillStyle=i%2?'#ffde9922':'#cf854619'
    ctx.beginPath();ctx.ellipse(rand()*120-60,rand()*120-60,rand()*2,rand()*.6,rand()*tau,0,tau);ctx.fill()
  }
  function line(col,w){ctx.lineWidth=w;ctx.strokeStyle=col;ctx.stroke()}
  for(const s of [-1,1]){
    ctx.beginPath()
    ctx.moveTo(12*s,60);ctx.lineTo(12*s,14);ctx.bezierCurveTo(12*s,-12,37*s,-9,37*s,15)
    ctx.bezierCurveTo(37*s,48,54*s,45,54*s,0)
    ctx.bezierCurveTo(54*s,-53,12*s,-57,12*s,-16);ctx.lineTo(12*s,0)
    line('#b4784144',13);line('#ffe0a251',12)
    ctx.setLineDash([2,2]);line('#fff2ceac',.26);ctx.setLineDash([])
    ctx.rotate(Math.PI)
    ctx.fillStyle=s<0?'#167ff7':'#f64430'
    ctx.fillRect(-28,53,56,1)
    ctx.fillStyle='#fff4d4'
    for(let i=-6;i<=6;i++){
      ctx.fillRect(i*4-1.6,49,3.2,.22)
      ctx.fillRect(i*4-1.6,48,.22,1)
    }
    for(let i=0;i<10;i++){
      ctx.beginPath()
      const a=rand()*tau
      ctx.arc(rand()*90-45,rand()*90-45,rand()*12+8,a,a+rand()*2)
      line('#77431d1f',2);line('#e8b575',1.2)
    }
  }
  ctx.beginPath();ctx.arc(0,0,11,0,tau);line('#fff4d5',.45)
  ctx.beginPath();ctx.moveTo(-60,0);ctx.lineTo(60,0);line('#fff4d5',.2)
  for(let i=0;i<40000;i++){
    ctx.fillStyle=i%3?'#7b431b29':'#fffad344'
    ctx.fillRect(rand()*120-60,rand()*120-60,rand()*.21,.08)
  }
  const tex=new THREE.CanvasTexture(art);tex.colorSpace=THREE.SRGBColorSpace;tex.anisotropy=8
  const ground=new THREE.Mesh(new THREE.PlaneGeometry(120,120),new THREE.MeshLambertMaterial({map:tex}))
  ground.rotation.x=-Math.PI/2;ground.receiveShadow=true;scene.add(ground)

  function ramp(x,z,dir){
    const w=10,d=13,h=4
    ramps.push({x,z,w,d,h,dir})
    function pt(u,v,y=0){return [x+u,h*v+y,z+dir*(v-.5)*d]}
    function strip(c,a,b,l,r,offset=.025) {
      tri(c,pt(a,l,offset),pt(b,l,offset),pt(a,r,offset))
      tri(c,pt(b,l,offset),pt(b,r,offset),pt(a,r,offset))
    }
    strip(0x465668,-5,5,0,1,0)
    shape(ink,x,2,z+dir*6.45,10,4,.1)
    for(const s of [-1,1]){
      tri(ink,pt(5*s,0),pt(5*s,1),pt(5*s,1,-4))
      strip(amber,4*s,5*s,0,1)
      for(let i=0;i<9;i++)strip(ink,4*s,5*s,i/9,(i+.5)/9,.04)
      for(const v of [.15,.41,.67]){
        const a=pt(0,v+.15,.04),b=pt(s*3,v,.04),c=pt(s*3,v+.084,.04),e=pt(0,v+.234,.04)
        tri(ivory,a,b,c);tri(ivory,a,c,e)
      }
    }
  }
  function cover(x,z,w,d,h,c){
    boxes.push({x,z,w,d,h})
    shape(ink,x,h/2,z,w,h,d)
    shape(c,x,h/2,z,w+.04,h-.8,d+.04)
    shape(ivory,x,h-.75,z,w+.06,.23,d+.06)
    for(const s of [-1,1]){
      for(let i=1;i<w;i+=1.2)shape(ink,x-w/2+i,h*.45,z+s*d/2,.095,h*.59,.12)
      for(let i=1;i<d;i+=1.2)shape(ink,x+s*w/2,h*.45,z-d/2+i,.12,h*.59,.095)
    }
  }
  for(const s of [-1,1]){
    cover(0,17*s,8,5,3.7,team(s))
    cover(24*s,0,6,13,5.3,0xe97923)
    for(const t of [-1,1]){
      ramp(t*12,27*s,-s);ramp(t*37,12*s,-s)
      cover(t*34,s*32,9,6,4.6,team(s))
      cover(t*49,s*17,6,10,3.5,0xe97923)
      for(let i=-5;i<=5;i++){
        const x=t===1?i*11:61*s,z=t===1?61*s:i*11
        const a=t===1?0:Math.PI/2
        shape(ink,x,1.3,z,11,2.6,2,a)
        shape(ivory,x,1.35,z,10.8,1.7,2.04,a)
        shape(t===1?team(s):amber,x,2.48,z,10.8,.34,2.1,a)
        if(i%2===0){
          shape(ink,x,6,z,.24,12,.24)
          shape(team(t===1?s:i>0?1:-1),x,8.4,z,1.95,6,.26,a)
          for(let j=0;j<3;j++)shape(ivory,x,6.1+j*.56,z,1.96,.21,.27,a,-.26)
        }
      }
    }
  }
  bake()
  return {boxes,ramps}
}
