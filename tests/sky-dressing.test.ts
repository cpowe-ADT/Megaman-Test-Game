import test from 'node:test'
import assert from 'node:assert/strict'
import { GAME_WIDTH } from '../src/config/renderPolicy.ts'
import { CAMPAIGN_STAGES } from '../src/content/campaign.ts'
import { SKY_CLOUDS_MAX, SKY_DRESSING_BOTTOM, discRuns, skyCloudX, skyClouds, skyDressingFor, skyStars } from '../src/stage/skyDressing.ts'

test('every campaign stage has a sky, and all of it stays over the painted skyline', () => {
  for (const id of Object.keys(CAMPAIGN_STAGES)) {
    const sky = skyDressingFor(id)
    assert.ok(sky, id)
    if (sky.moon) assert.ok(sky.moon.y - sky.moon.radius >= 0 && sky.moon.y + sky.moon.radius <= SKY_DRESSING_BOTTOM, `${id} moon`)
    for (const star of skyStars(sky.stars)) assert.ok(star.y < SKY_DRESSING_BOTTOM && star.x < GAME_WIDTH)
    const clouds = skyClouds(sky.clouds)
    assert.ok(clouds.length <= SKY_CLOUDS_MAX)
    for (const cloud of clouds) assert.ok(cloud.y >= 0 && cloud.y + cloud.height <= SKY_DRESSING_BOTTOM, `${id} cloud at ${cloud.y}`)
    assert.ok(sky.cloudMix <= 0.2, `${id}: clouds stay behind the play layer`)
  }
  assert.equal(skyDressingFor('mechanics_lab'), null)
})

test('a cloud never pops: from one frame to the next it moves a pixel, or wraps with both ends off screen', () => {
  for (const cloud of skyClouds(SKY_CLOUDS_MAX)) {
    let last = skyCloudX(cloud, 12, 0, 0)
    for (let ms = 16; ms < 120000; ms += 16) {
      const x = skyCloudX(cloud, 12, ms, 0)
      if (Math.abs(x - last) > 1) assert.ok(last + cloud.width + 12 <= 0 && x - 9 >= GAME_WIDTH, `${last} to ${x}`)
      last = x
    }
  }
})

test('a disc is symmetric and no wider than its radius allows', () => {
  const runs = discRuns(12)
  assert.equal(runs.length, 24)
  for (const run of runs) assert.ok(run.x === -run.width / 2 && run.width <= 24)
})
