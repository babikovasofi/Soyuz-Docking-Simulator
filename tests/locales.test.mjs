import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,readdirSync} from 'node:fs'

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8')
test('Обе страницы имеют общий набор органов управления и отдельные адреса для поиска',()=>{
  const ids=html=>[...html.matchAll(/\sid="([^"]+)"/g)].map(m=>m[1]).sort()
  const ru=read('index.html')
  for(const [lang,path] of [['ru',''],['en','en/']]){
    const html=read(path+'index.html')
    const url='https://soyuzdock.ru/'+path
    assert.deepEqual(ids(html),ids(ru))
    assert.ok(html.includes('rel="canonical" href="'+url+'"'))
    assert.ok(read('public/sitemap.xml').includes('<loc>'+url+'</loc>'))
    const game=JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1])
    assert.equal(game.inLanguage,lang)
    assert.equal(game.url,url)
    for(const code of ['ru','en','x-default']) assert.ok(html.includes('hreflang="'+code+'"'))
  }
})
test('Каждому русскому докладу соответствует английская запись',()=>{
  const dir=new URL('../public/audio/',import.meta.url)
  const speech=readdirSync(dir).filter(f=>f.endsWith('.mp3')&&!['orbit.mp3','jets.mp3','cabin.mp3','latch.mp3'].includes(f))
  assert.deepEqual(readdirSync(new URL('en/',dir)).filter(f=>f.endsWith('.mp3')).sort(),speech.sort())
})
