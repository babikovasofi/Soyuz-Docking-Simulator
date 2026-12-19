import * as T from 'three'

// На высоте около 400 км Земля занимает диск радиусом около 70° в направлении +Z.
// Это карта отражений для материалов, а не фон визира.
function earthSky(){
  const width=512, height=256
  const pixels=new Uint8Array(width*height*4)
  for(let y=0;y<height;y++){
    const latitude=Math.PI*((y+.5)/height-.5)
    for(let x=0;x<width;x++){
      const longitude=2*Math.PI*((x+.5)/width-.5)
      const z=Math.cos(latitude)*Math.sin(longitude)
      const edge=T.MathUtils.smoothstep(z,.32,.38)
      const brightness=edge*(.55+.45*z)
      pixels.set([155*brightness,192*brightness,245*brightness,255],4*(y*width+x))
    }
  }
  const sky=new T.DataTexture(pixels,width,height)
  sky.mapping=T.EquirectangularReflectionMapping
  sky.needsUpdate=true
  return sky
}

export function stationLights(scene:T.Scene,renderer:T.WebGLRenderer){
  scene.environment=earthSky()
  const sun=new T.DirectionalLight(0xfff3e5,2.88)
  scene.add(sun)
  sun.castShadow=true
  sun.shadow.mapSize.set(2048,2048)
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=T.PCFShadowMap
  renderer.shadowMap.autoUpdate=false
  sun.position.set(-5,7,4).setLength(110)
  scene.environmentIntensity=.31
  let radius=0
  return (distance:number)=>{
    const r=distance<6?6:distance<=25?30:90
    if(radius===r) return
    radius=r
    Object.assign(sun.shadow.camera,{left:-r,right:r,top:r,bottom:-r,near:1,far:220})
    sun.shadow.camera.updateProjectionMatrix()
    sun.shadow.normalBias=r*.00085
    sun.shadow.bias=-.000008
    renderer.shadowMap.needsUpdate=true
  }
}
