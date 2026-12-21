import {text} from './locale.ts'
import packedUrl from './station.bin?url'

const packed = typeof DecompressionStream !== 'undefined'
const url = packed ? packedUrl : `${import.meta.env.BASE_URL}station.glb`
let pending: ReturnType<typeof prepare> | undefined
const loading=text('Загрузка МКС…','Loading ISS…')
let message = loading
let listener: ((text:string)=>void) | undefined

function report(text:string){
  if(text===message) return
  message=text
  listener?.(text)
}

export function watchStationLoad(update?: (text:string)=>void){
  listener=update
  update?.(message)
}

async function download(){
  report(loading)
  const response=await fetch(url)
  if(!response.ok) throw new Error(`МКС: HTTP ${response.status}`)
  const size=packed?__STATION_BYTES__:Number(response.headers.get('content-length'))
  if(!response.body || !size || (!packed && response.headers.has('content-encoding'))) return response.blob()
  let received=0
  const stream=response.body.pipeThrough(new TransformStream<Uint8Array,Uint8Array>({
    transform(chunk,controller){
      received+=chunk.byteLength
      report(`${loading} ${Math.min(100,Math.floor(100*received/size))}%`)
      controller.enqueue(chunk)
    }
  }))
  return new Response(stream).blob()
}

async function prepare(){
  // В сборке Vite добавляет хеш содержимого к имени модели.
  let cache:Cache | undefined
  if(packed && import.meta.env.PROD){
    try {
      cache=await caches.open('soyuz-station')
      const hit=await cache.match(url)
      if(hit) return {data:await hit.blob(),cache,cached:true}
    } catch {
      // Запрет постоянного хранения не должен мешать полёту.
    }
  }
  return {data:await download(),cache,cached:false}
}

export function preloadStation(){
  pending ??= prepare()
  // Если фоновая загрузка не удалась, повторим её при старте.
  pending.catch(()=>{pending=undefined})
}

function extract(data:Blob){
  return new Response(data.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
}

export async function stationBytes(){
  const request=pending ?? prepare()
  pending=undefined
  const {data,cache,cached}=await request
  if(!packed) return data.arrayBuffer()
  if(cached){
    try {
      return await extract(data)
    } catch {
      // Повреждённую копию заменяем после успешной распаковки.
    }
  }
  const fresh=cached?await download():data
  const bytes=await extract(fresh)
  if(cache) void cache.put(url,new Response(fresh)).catch(()=>{})
  return bytes
}
