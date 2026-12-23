import test from 'node:test'
import assert from 'node:assert/strict'
import {POWERUP_ART,POWERUP_INFO} from '../src/powerup-art.js'

test('every listed pickup has a distinct, self-contained glyph at texture size',()=>{
 assert.deepEqual(Object.keys(POWERUP_ART).sort(),Object.keys(POWERUP_INFO).sort())
 const shapes=new Set()
 for(const [kind,uri] of Object.entries(POWERUP_ART)){
  assert.ok(uri.startsWith('data:image/svg+xml,'))
  const svg=decodeURIComponent(uri.slice(uri.indexOf(',')+1))
  assert.ok(svg.includes('width="128" height="128"'))
  assert.ok(svg.includes(POWERUP_INFO[kind].color))
  assert.doesNotMatch(svg,/<script|href=|<image|undefined/)
  const glyph=svg.match(/paint-order="stroke" d="([^"]+)"/)?.[1]
  assert.ok(glyph,kind)
  assert.ok(!shapes.has(glyph),kind)
  shapes.add(glyph)
 }
})
