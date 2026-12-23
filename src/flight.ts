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
// Учебная оценка для разгона и торможения по каждой оси, не паспортное значение МС.
const angularAcceleration=MathUtils.degToRad(1.2)
// В учебной модели после основного торможения остаётся до 0,05°/с на срок до секунды.
const residualLimit=MathUtils.degToRad(.05)
const residualFraction=.05
const maxCoastSeconds=1
export class Flight {
  // position — положение условной осевой точки при соосном корабле.
  readonly tip=new Vector3()
  readonly tipSpeed=new Vector3()
  private arm=new Vector3()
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
    const rate=MathUtils.radToDeg(this.angular.length())
    const fmt=(n:number,digits=2)=>n.toFixed(digits).replace('.',',')
    if(miss>.28) this.fail('Штанга прошла мимо конуса',`Смещение ${fmt(miss)} м. Левой ручкой сведи X и Y к нулю, затем погаси дрейф встречной тягой.`)
    else if(closing>.15+1e-8) this.fail('Слишком быстрое сближение',`Скорость касания — ${fmt(closing,3)} м/с. Предел — 0,15 м/с. Начни тормозить раньше кнопкой «−» или клавишей Q.`)
    else if(angle>4) this.fail('Корабль не выровнен',`Отклонение ${fmt(angle,1)}°. Правой ручкой сведи тангаж и рыскание к нулю. Убери крен кнопками ↶ и ↷.`)
    else if(rate>.5) this.fail('Корабль ещё вращался',`При касании ${fmt(rate,2)}°/с. Отпусти правую ручку раньше и дождись остановки вращения.`)
    else if(drift>.03) this.fail('Боковой снос',`Снос ${fmt(drift,3)} м/с. Дай встречную тягу левой ручкой и снизь снос до 0,03 м/с или меньше.`)
    else {
      this.phase='capture'
      this.capturePosition.copy(this.position)
      this.captureAttitude.copy(this.attitude)
      this.velocity.setScalar(0)
      this.angular.setScalar(0)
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
  attitude = new Quaternion().setFromEuler(new Euler(.245,.19,-.12,'YXZ'))
  angular = new Vector3()
  rud = new Vector3()
  ruo = new Vector3()
  stop = ''
  private elapsed = 0
  private axis = new Vector3()
  private rotation = new Quaternion()
  private residual = new Vector3()
  private coastSteps = new Vector3()

  // Ориентир из SoyCOM для аналогового контура, не калибровка МС.
  private rate(input:number){
    const u=Math.abs(input)
    const degrees=u<.06 ? 0 : u<.7 ? .8*(u-.06)/.64 : .8+1.6*(u-.7)/.3
    return MathUtils.degToRad(Math.sign(input)*degrees)
  }

  private rotateAxis(key:'x'|'y'|'z',dt:number){
    const command=this.rate(this.ruo[key])
    const limit=angularAcceleration*dt
    let target=command
    if(command===0 && this.coastSteps[key]>0){
      target=this.residual[key]
      // Отсчёт свободного хода начинается после основного торможения.
      if(this.angular[key]===target) this.coastSteps[key]--
    }
    const delta=target-this.angular[key]
    this.angular[key]=Math.abs(delta)<=limit ? target : this.angular[key]+Math.sign(delta)*limit
    if(command!==0){
      // Новая команда сразу заменяет прежнюю. Берём фактическую скорость, а не ход ручки.
      const rate=MathUtils.clamp(this.angular[key]*residualFraction,-residualLimit,residualLimit)
      this.residual[key]=rate
      this.coastSteps[key]=Math.round(maxCoastSeconds*Math.abs(rate)/residualLimit/dt)
    }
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
      for(const key of ['x','y','z'] as const) this.rotateAxis(key,dt)
      const speed=this.angular.length()
      if(speed>0){
        this.axis.copy(this.angular).normalize()
        this.rotation.setFromAxisAngle(this.axis,speed*dt)
        this.attitude.multiply(this.rotation).normalize()
      }
      const acceleration=this.axis.copy(this.rud).multiplyScalar(.04).applyQuaternion(this.attitude)
      this.position.addScaledVector(this.velocity,dt).addScaledVector(acceleration,.5*dt*dt)
      this.velocity.addScaledVector(acceleration,dt)
      this.measure()
      if(this.tip.z<=0 && this.tipSpeed.z<0) this.contact()
      else if(this.position.length()>300) this.fail('Корабль удалился от МКС','До станции больше 300 м. Начни заново и проверь направление тяги.')
    }
  }
}
