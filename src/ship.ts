import * as T from 'three'

export const sections=[
  [[110,4],[119,6],[129,14],[141,16],[156,42],[159,13],[175,34],[181,76],[202,80],[220,66]],
  [[198,53],[228,98],[263,125],[310,139],[360,143],[401,135],[450,113],[486,76],[501,69]],
  [[492,74],[514,95],[548,113],[601,128],[728,144],[740,153],[753,147],[780,156],[814,140],[837,137],[845,139],[1003,139],[1063,165],[1074,165],[1076,0]],
]

// Сечения заданы в пикселях снимка ISS066-E-001176. Текстура рассчитана на вид спереди.
export async function makeSoyuz() {
  const map = await new T.TextureLoader().loadAsync(`${import.meta.env.BASE_URL}gagarin.webp`)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  const material = new T.MeshPhongMaterial({map, specular:0x171719, shininess:32, side:T.DoubleSide})
  const ship = new T.Group()
  function part(geometry:T.BufferGeometry) {
    const p = geometry.getAttribute('position')
    const uv = geometry.getAttribute('uv')
    for(let i=0;i<p.count;i++){
      uv.setXY(i,(p.getX(i)+518)/1044,1-(620-p.getY(i))/1160)
    }
    ship.add(new T.Mesh(geometry,material))
  }
  function hull(rows:number[][]){
    const profile = rows.slice().reverse().map(([y,r])=>new T.Vector2(r,620-y))
    part(new T.LatheGeometry(profile,96))
  }
  sections.forEach(hull)
  function fitting(x:number,y:number,z:number,w:number,h:number,depth:number){
    part(new T.SphereGeometry(1,32,20).scale(w,h,depth).translate(x-518,620-y,z))
  }
  fitting(600,263,96,33,43,33)
  fitting(347,321,4,34,19,21)
  fitting(381,315,4,26,10,9)
  fitting(502,269,133,14,16,14)
  fitting(447,439,95,13,16,10)
  fitting(594,600,104,17,24,12)
  fitting(523,1076,0,43,10,39)
  for(const [x,width] of [[246,262],[791,308]]){
    part(new T.BoxGeometry(width,172,7).translate(x-518,620-912,70))
    for(let j=1;j<4;j++){
      part(new T.BoxGeometry(3,174,10).translate(x-518-width/2+j*width/4,620-912,73))
    }
  }
  ship.scale.setScalar(.0066)
  return ship
}
