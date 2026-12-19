import * as T from 'three'

// Учебная геометрия ССВП. За ноль принимаем плоскость входа в конус.
export async function makePort(){
  const grain = await new T.TextureLoader().loadAsync(`${import.meta.env.BASE_URL}alloy.webp`)
  grain.anisotropy = 4
  function finish(color:number, roughness=.67, metalness=.16){
    return new T.MeshStandardMaterial({
      color,roughness,metalness,map:grain,bumpMap:grain,bumpScale:.0012
    })
  }
  const steel = finish(0xd0cdc6,.52,.32)
  const rim = finish(0xf0ede5,.4,.36)
  const graphite = finish(0x48494a)
  const rubber = finish(0x161719,.96,0)
  const white = finish(0xffffff,.82,0)
  const port = new T.Group()
  function part(geometry:T.BufferGeometry,material:T.Material,x=0,y=0,z=0){
    const mesh=new T.Mesh(geometry,material)
    mesh.position.set(x,y,z)
    mesh.castShadow=mesh.receiveShadow=true
    port.add(mesh)
    return mesh
  }
  function ring(inner:number,outer:number,z:number,mat:T.Material){
    part(new T.RingGeometry(inner,outer,128),mat,0,0,z)
  }
  ring(.37,.68,0,steel)
  ring(.46,.529,.002,rubber)
  ring(.644,.674,.002,graphite)
  ring(0,.37,-.24,rubber)
  for(const radius of [.375,.414,.459,.485,.512,.531,.644,.675]){
    part(new T.TorusGeometry(radius,.005,8,128),radius>.46 && radius<.53?graphite:rim)
  }
  const funnel=finish(0xbcbab6)
  funnel.side=T.DoubleSide
  part(new T.CylinderGeometry(.37,.085,.24,96,1,true),funnel,0,0,-.12).rotation.x=Math.PI/2
  part(new T.TorusGeometry(.09,.01,8,64),steel,0,0,-.23)

  // Повторяющиеся крепления рисуем одним вызовом на тип детали.
  function repeat(geometry:T.BufferGeometry,mat:T.Material,r:number,z:number,count:number,shift=0){
    const parts=new T.InstancedMesh(geometry,mat,count)
    for(let i=0;i<count;i++){
      const a=(i+shift)*2*Math.PI/count
      parts.setMatrixAt(i,new T.Matrix4().makeRotationZ(a).setPosition(r*Math.cos(a),r*Math.sin(a),z))
    }
    parts.castShadow=parts.receiveShadow=true
    port.add(parts)
  }
  repeat(new T.RingGeometry(.012,.031,24),graphite,.586,.003,24)
  repeat(new T.CylinderGeometry(.02,.022,.016,6).rotateX(Math.PI/2),rim,.586,.01,24)
  repeat(new T.CircleGeometry(.009,6),rubber,.586,.019,24)
  repeat(new T.BoxGeometry(.111,.004,.003),graphite,.589,.002,12,.25)
  repeat(new T.BoxGeometry(.046,.089,.017),graphite,.429,.009,12,.5)
  repeat(new T.BoxGeometry(.026,.062,.019),steel,.429,.012,12,.5)
  repeat(new T.CircleGeometry(.006,10),rubber,.659,.004,72)

  // Рамка, основание и выносной крест разделены по глубине.
  const y=.96
  part(new T.BoxGeometry(.125,.34,.1),graphite,0,.718,-.07)
  part(new T.BoxGeometry(.47,.47,.036),steel,0,y,.033).rotation.z=Math.PI/4
  part(new T.BoxGeometry(.451,.451,.008),graphite,0,y,.053).rotation.z=Math.PI/4
  const screw=new T.CylinderGeometry(.008,.009,.006,12).rotateX(Math.PI/2)
  for(const sign of [-1,1]){
    for(const offset of [-.04,.04]){
      part(screw,rim,sign*.25,y+offset,.06)
      part(screw,rim,offset,y+sign*.25,.06)
    }
    // Короткие подводящие жгуты на тыльной стороне щитка.
    const path=new T.CatmullRomCurve3([
      new T.Vector3(sign*.09,.86,.009),new T.Vector3(sign*.24,.805,.001),
      new T.Vector3(sign*.32,.685,-.025),new T.Vector3(sign*.35,.49,-.085)
    ])
    part(new T.TubeGeometry(path,24,.009,8,false),rubber)
  }
  part(new T.CylinderGeometry(.014,.014,.225,16),steel,0,y,.17).rotation.x=Math.PI/2
  for(const z of [.064,.285]){
    const length = z < .1 ? .54 : .26
    for(const angle of [0,Math.PI/2]){
      part(new T.BoxGeometry(length,.023,.012),white,0,y,z).rotation.z=angle
    }
  }
  return port
}
