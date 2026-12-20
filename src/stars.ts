import * as T from 'three'

// Задаём постоянные направления на звёзды, а не их расстояния до корабля.
export function makeStarfield(){
  const count=36000
  const directions=new Float32Array(count*3)
  const brightness=new Float32Array(count)
  let seed=1961
  function random(){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    return seed/4294967296
  }
  const direction=new T.Vector3()
  for(let i=0;i<count;i++){
    const z=2*random()-1
    const radius=Math.sqrt(1-z*z)
    const angle=2*Math.PI*random()
    direction.set(radius*Math.cos(angle),radius*Math.sin(angle),z).toArray(directions,i*3)
    brightness[i]=random()**4
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.BufferAttribute(directions,3))
  geometry.setAttribute('brightness',new T.BufferAttribute(brightness,1))
  const material=new T.ShaderMaterial({
    uniforms:{pixelRatio:{value:1}},
    transparent:true,depthWrite:false,
    vertexShader:`
      uniform float pixelRatio;
      attribute float brightness;
      varying float intensity;
      void main(){
        // Условная сфера радиусом 3 км даёт слабый параллакс при движении.
        // Перенос берём из матрицы камеры, поэтому в покое фон не дрейфует.
        const float visualRadius=3000.0;
        vec4 clip=projectionMatrix*viewMatrix*vec4(position,1.0/visualRadius);
        gl_Position=clip.xyww;
        gl_PointSize=(2.0+2.6*brightness)*pixelRatio;
        intensity=0.32+0.65*brightness;
      }
    `,
    fragmentShader:`
      varying float intensity;
      void main(){
        vec2 delta=gl_PointCoord-0.5;
        float alpha=intensity*exp(-16.0*dot(delta,delta));
        gl_FragColor=vec4(0.88,0.93,1.0,alpha);
      }
    `
  })
  const stars=new T.Points(geometry,material)
  stars.frustumCulled=false
  stars.renderOrder=-1
  return stars
}
