import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { sections } from './ship'

// Координаты деталей даны в масштабе исходного снимка, от кончика штанги.
export async function makeGagarin(){
  const photo=await new T.TextureLoader().loadAsync(import.meta.env.BASE_URL+'gagarin.webp')
  photo.colorSpace=T.SRGBColorSpace
  photo.anisotropy=8
  const ship=new T.Group()
  const foil=new T.MeshStandardMaterial({map:photo,emissiveMap:photo,emissive:0x858585,bumpMap:photo,bumpScale:.0018,roughness:.65,metalness:.18})
  const cells=new T.MeshStandardMaterial({map:photo,roughness:.35,metalness:.4,side:T.DoubleSide})
  const finish=(color:number,metalness=.48)=>new T.MeshStandardMaterial({color,metalness,roughness:.43,side:T.DoubleSide})
  const silver=finish(0xdedbd2), dark=finish(0x28272b), gold=finish(0xc79559)
  const white=finish(0xeeeae1,.1),black=finish(0x080b12,.15),steel=finish(0x777a81)
  const batches=new Map<T.Material,T.BufferGeometry[]>()
  function add(g:T.BufferGeometry,m:T.Material){
    if(!batches.has(m)) batches.set(m,[])
    batches.get(m)!.push(g.index?g.toNonIndexed():g)
  }
  function ring(y:number,r:number,d:number,m:T.Material,x=0,z=0){
    add(new T.TorusGeometry(r,d,8,64).rotateX(Math.PI/2).translate(x,-y,z),m)
  }
  function drum(y:number,r:number,end:number,h:number,m:T.Material,x=0,z=0,open=false){
    add(new T.CylinderGeometry(r,end,h,48,1,open).translate(x,-y,z),m)
  }
  const v=(x:number,y:number,z:number)=>new T.Vector3(x,-y,z)
  function strut(a:T.Vector3,b:T.Vector3,r:number,m:T.Material){
    const g=new T.CylinderGeometry(r,r,a.distanceTo(b),8)
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(v(0,-1,0),b.clone().sub(a).normalize()))
    add(g.translate(...a.clone().lerp(b,.5).toArray()),m)
  }
  // Разворачиваем видимую сторону снимка к траектории камеры. На тыльной
  // стороне используем полосу обшивки без повторения надписей и окон.
  for(const [index,rows] of sections.entries()){
    const points:T.Vector2[]=[]
    for(let i=1;i<rows.length;i++){
      const [y,r]=rows[i-1], [end,r2]=rows[i]
      const count=Math.ceil((end-y)/5)
      for(let j=0;j<count;j++) points.push(new T.Vector2(T.MathUtils.lerp(r,r2,j/count),-T.MathUtils.lerp(y,end,j/count)))
    }
    const [y,r]=rows[rows.length-1]
    points.push(new T.Vector2(r,-y))
    const g=new T.LatheGeometry(points.reverse(),160)
    const {position:p,uv}=g.attributes
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),z=p.getZ(i),h=-p.getY(i)
      const a=Math.atan2(x,z)
      const radius=Math.hypot(x,z)
      const orbital=index===1
      const angle=a-(orbital?1.06:.08)
      let u=Math.sin(angle)
      if(Math.cos(angle)<0) u*=Math.max(.25,1+Math.cos(angle))
      if(!orbital && h>=500 && h<=733 && u>0) u*=.42
      if(h>=818 && h<=1003) u*=.76
      if(orbital && u<0) u*=.29
      uv.setXY(i,(518+u*radius*.91)/1044,1-h/1160)
      if(h>220 && h<818){
        const fold=orbital?h*.63+3*Math.sin(a*4+h*.04):a*53+1.6*Math.sin(h*.047+a*6)
        const ripple=1.1*Math.sin(fold)+.55*Math.cos(2.4*fold)+.63*Math.sin(91*a+h*.14)
        p.setXYZ(i,x+ripple*Math.sin(a),-h,z+ripple*Math.cos(a))
      }
    }
    g.computeVertexNormals()
    add(g,foil)
  }
  for(const [y,r] of [[181,76],[203,79],[496,74],[740,153],[753,148],[817,140],[899,140],[1002,139],[1067,166]]){
    ring(y,r,2.1,silver)
    ring(y+4,r,1.3,dark)
  }
  // Надписи огибают бытовой отсек и остаются чёткими при приближении.
  function marking(text:string,y:number,width:number,r:number){
    const canvas=document.createElement('canvas')
    canvas.width=768
    canvas.height=160
    const ctx=canvas.getContext('2d')!
    ctx.fillStyle='#f4ecda'
    ctx.fillRect(0,0,768,160)
    ctx.fillStyle='#a32b18'
    ctx.textAlign='center'
    ctx.font='bold 132px Arial'
    ctx.fillText(text,384,127,722)
    const map=new T.CanvasTexture(canvas)
    map.colorSpace=T.SRGBColorSpace
    map.anisotropy=8
    const material=new T.MeshStandardMaterial({map,emissiveMap:map,emissive:0xaaaaaa})
    const strip=new T.CylinderGeometry(r-1,r+1,29,48,1,true,.93-width/2,width)
    add(strip.translate(0,-y,0),material)
  }
  marking('СОЮЗ',307,.74,144)
  marking('Ю. А. ГАГАРИН',345,1.04,147)
  // Кабельные трассы, швы теплозащиты и блоки двигателей ориентации.
  for(let i=0;i<16;i++){
    const a=i*Math.PI/8, x=Math.sin(a),z=Math.cos(a)
    const radial=(r:number,h:number)=>v(r*x,h,r*z)
    if(i!==1 && i!==2){
      const path=[radial(72,499),radial(112,548),radial(129,601),radial(146,731)]
      const curve=new T.CatmullRomCurve3(path)
      add(new T.TubeGeometry(curve,24,i%4===0?2.8:1.2,6,false),i%4===0?gold:steel)
      for(const t of [.22,.48,.77,.94]){
        const clamp=new T.BoxGeometry(9,4,6).rotateY(a)
        add(clamp.translate(...curve.getPoint(t).toArray()),silver)
      }
    }
    strut(radial(140,902),radial(140,1002),1.2,steel)
    strut(radial(139,1003),radial(166,1066),2,silver)
    for(const y of [749,802]){
      add(new T.BoxGeometry(15,9,10).translate(0,-y,151).rotateY(a),silver)
    }
    if(i%2===0){
      drum(771,12,16,24,steel,152*x,152*z)
      drum(788,8,13,14,dark,152*x,152*z,true)
      ring(795,13,1.5,silver,152*x,152*z)
    }
  }
  // Объёмные антенны на бытовом отсеке.
  for(const [a,y,r] of [[1.66,267,36],[-1.28,321,26],[.42,430,16],[.58,260,14]]){
    const g=new T.CylinderGeometry(r,r*.74,36,32).rotateX(Math.PI/2).translate(0,-y,139).rotateY(a)
    add(g,steel)
    add(new T.TorusGeometry(r,2,8,40).translate(0,-y,157).rotateY(a),silver)
    add(new T.CircleGeometry(r*.93,40).translate(0,-y,157.5).rotateY(a),white)
  }
  // Каждое крыло собрано из четырёх секций с рамой и токосъёмными шинами.
  for(const side of [-1,1]){
    strut(v(side*110,911,0),v(side*171,911,0),10,steel)
    for(let i=0;i<4;i++){
      const x=side*(166+83+i*166)
      const panel=new T.PlaneGeometry(164,171)
      const uv=panel.attributes.uv
      for(let j=0;j<uv.count;j++) uv.setXY(j,(703+uv.getX(j)*68)/1044,1-(995-uv.getY(j)*165)/1160)
      add(panel.translate(x,-912,0),cells)
      for(const h of [826,998]) strut(v(x-83,h,0),v(x+83,h,0),2.2,silver)
      for(let j=-4;j<=4;j++){
        const sx=x+j*20.75
        strut(v(sx,826,0),v(sx,998,0),j%4===0?1.9:.55,j%4===0?silver:gold)
      }
      for(let j=1;j<8;j++) strut(v(x-82,826+j*21.5,0),v(x+82,826+j*21.5,0),.55,gold)
    }
  }
  // Кормовая плита, раструб маршевого двигателя и малые сопла.
  drum(1076,165,155,8,steel)
  for(const r of [55,91,135,154]) ring(1081,r,3,silver)
  drum(1094,27,46,36,dark,0,0,true)
  drum(1081,28,28,2,black)
  ring(1112,46,2,gold)
  for(let i=0;i<12;i++){
    const a=i*Math.PI/6,x=Math.sin(a),z=Math.cos(a)
    strut(v(56*x,1083,56*z),v(153*x,1083,153*z),2,silver)
    drum(1084,18,18,6,dark,113*x,113*z)
    drum(1095,8,14,16,black,113*x,113*z,true)
    ring(1103,14,1.5,silver,113*x,113*z)
  }
  for(const [material,parts] of batches){
    ship.add(new T.Mesh(mergeGeometries(parts),material))
  }
  ship.scale.setScalar(.0078)
  ship.rotateX(-Math.PI/2)
  return ship
}
