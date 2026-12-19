import { Euler, Quaternion, Vector3, MathUtils } from 'three'

// Команды в осях корпуса. Прибор смотрит вдоль −Z.
// Первые несколько пикселей компенсируют дрожание пальца.
// Оставшийся ход плавно переходит от точной коррекции к полной тяге.
export function deflection(pixels:number,width:number){
  const travel=Math.max(55,width*.38)
  const dead=Math.max(5,travel*.10)
  const u=MathUtils.clamp((pixels-dead)/(travel-dead),0,1)
  return u*(.16+.84*u)
}

const reach=3
const latchTime=3.5
export class Flight {
  // position — положение условной осевой точки при соосном корабле.
  readonly tip=new Vector3()
  readonly tipSpeed=new Vector3()
  private arm=new Vector3()
  braking=false
  phase:'approach'|'capture'|'docked'|'failed'='approach'
  private captureTime=0
  private capturePosition=new Vector3()
  private captureAttitude=new Quaternion()
  private aligned=new Quaternion()
  private seated=new Vector3(0,0,-.55)
  result=''
  constructor(){
    this.measure()
  }

  private measure(){
    this.arm.set(0,0,-reach).applyQuaternion(this.attitude)
    this.tip.copy(this.position).add(this.arm)
    this.tip.z+=reach
    this.tipSpeed.copy(this.angular).applyQuaternion(this.attitude).cross(this.arm).add(this.velocity)
  }

  private fail(reason:string,hint:string){
    this.phase='failed'
    this.stop=reason
    this.result=hint
  }

  private contact(){
    const miss=Math.hypot(this.tip.x,this.tip.y)
    const drift=Math.hypot(this.tipSpeed.x,this.tipSpeed.y)
    const closing=-this.tipSpeed.z
    const angle=MathUtils.radToDeg(this.attitude.angleTo(this.aligned))
    // Учебные пределы, не паспортные допуски ССВП.
    if(miss>.28) this.fail('Промах мимо конуса',`Смещение ${miss.toFixed(2)} м. До контакта сведите X и Y к нулю левой ручкой.`)
    else if(closing>.15+1e-8) this.fail('Слишком быстро',`Скорость ${closing.toFixed(3)} м/с. Начните тормозить раньше клавишей Q или «−».`)
    else if(closing<.06-1e-8) this.fail('Не хватило скорости',`Скорость ${closing.toFixed(3)} м/с. Цель при контакте — 0,06–0,15 м/с.`)
    else if(angle>4 || this.angular.length()>MathUtils.degToRad(.5)) this.fail('Ошибка ориентации',`Отклонение ${angle.toFixed(1)}°. Выровняйте корабль по трём осям и погасите вращение.`)
    else if(drift>.03) this.fail('Боковой снос',`Снос ${drift.toFixed(3)} м/с. Снизьте его до 0,03 м/с или меньше.`)
    else {
      this.phase='capture'
      this.capturePosition.copy(this.position)
      this.captureAttitude.copy(this.attitude)
      this.velocity.setScalar(0)
      this.angular.setScalar(0)
      this.braking=false
      this.result=`Контакт ${closing.toFixed(3)} м/с · смещение ${Math.round(miss*100)} см`
    }
  }

  private pull(dt:number){
    this.captureTime+=dt
    const fraction=MathUtils.smoothstep(this.captureTime,.6,latchTime)
    this.position.lerpVectors(this.capturePosition,this.seated,fraction)
    this.attitude.slerpQuaternions(this.captureAttitude,this.aligned,fraction)
    this.measure()
    if(this.captureTime>=latchTime){
      this.phase='docked'
      this.stop='Стыковка завершена'
    }
  }

  get message(){
    if(this.phase==='capture') return this.captureTime<.6?'Захват':'Стягивание'
    return this.stop
  }

  get brakeDistance(){
    const speed=Math.max(0,-this.velocity.z)
    return Math.max(0,(speed*speed-.10**2)/(.08*Math.max(.1,1-this.attitude.x**2*2-this.attitude.y**2*2)))
  }

  position = new Vector3(.65,-.35,150)
  velocity = new Vector3()
  attitude = new Quaternion().setFromEuler(new Euler(.025,.055,-.07,'YXZ'))
  angular = new Vector3()
  rud = new Vector3()
  ruo = new Vector3()
  stop = ''
  private elapsed = 0
  private axis = new Vector3()
  private rotation = new Quaternion()

  // Ориентир из SoyCOM для аналогового контура, не калибровка МС.
  private rate(input:number){
    const u=Math.abs(input)
    const degrees=u<.06 ? 0 : u<.7 ? .8*(u-.06)/.64 : .8+1.6*(u-.7)/.3
    return MathUtils.degToRad(Math.sign(input)*degrees)
  }

  advance(seconds:number){
    // Дробим интервал для расчёта тяги при одновременном развороте.
    const dt=1/120
    this.elapsed+=seconds
    while(this.elapsed+1e-10>=dt && !this.stop){
      this.elapsed-=dt
      if(this.phase==='capture'){
        this.pull(dt)
        continue
      }
      for(const key of ['x','y','z'] as const){
        const limit=MathUtils.degToRad(4)*dt
        const delta=this.rate(this.ruo[key])-this.angular[key]
        this.angular[key]+=MathUtils.clamp(delta,-limit,limit)
      }
      const speed=this.angular.length()
      if(speed>0){
        this.axis.copy(this.angular).normalize()
        this.rotation.setFromAxisAngle(this.axis,speed*dt)
        this.attitude.multiply(this.rotation).normalize()
      }
      const acceleration=this.axis.copy(this.rud).multiplyScalar(.04).applyQuaternion(this.attitude)
      // Помощник компенсирует поперечную скорость конечной тягой, без телепортации.
      if(this.braking){
        const drift=Math.hypot(this.velocity.x,this.velocity.y)
        const gain=Math.min(1/dt,.04/Math.max(drift,1e-12))
        acceleration.x=-this.velocity.x*gain
        acceleration.y=-this.velocity.y*gain
        if(drift<=.04*dt) this.braking=false
      }
      this.position.addScaledVector(this.velocity,dt).addScaledVector(acceleration,.5*dt*dt)
      this.velocity.addScaledVector(acceleration,dt)
      this.measure()
      if(this.tip.z<=0) this.contact()
      else if(this.position.length()>300) this.fail('Вне зоны подхода','Начните заново и проверьте направление тяги.')
    }
  }
}
