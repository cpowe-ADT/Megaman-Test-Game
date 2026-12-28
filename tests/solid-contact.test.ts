import test from 'node:test'
import assert from 'node:assert/strict'
import { markWallContact } from '../src/physics/solidContact.ts'

const hero = (left: number, bottom: number, touching: { left?: boolean; right?: boolean }) => ({
  left, right: left + 16, top: bottom - 36, bottom,
  touching: { left: false, right: false, ...touching },
  blocked: { none: true, left: false, right: false }
})
const pillar = { left: 100, right: 132, top: 180, bottom: 236 }

test('a moving solid marks the side of the hero it stopped, and only that', () => {
  const west = hero(84, 230, { right: true })
  markWallContact(west, pillar)
  assert.deepEqual(west.blocked, { none: false, left: false, right: true })
  const east = hero(132, 230, { left: true })
  markWallContact(east, pillar)
  assert.deepEqual(east.blocked, { none: false, left: true, right: false })
})

test('a hero standing on a moving solid, or touched on the far side by something else, is not at a wall', () => {
  const above = hero(108, 180, { right: true })
  markWallContact(above, pillar)
  assert.equal(above.blocked.none, true)
  const far = hero(84, 230, { left: true })
  markWallContact(far, pillar)
  assert.equal(far.blocked.none, true)
})
