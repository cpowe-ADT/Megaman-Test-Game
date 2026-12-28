import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { chromium } from 'playwright'

export async function runInputFocusLossScenario(name, { outputDir, titleUrl, readState, waitForState, advanceFrames, tapKey }) {
  const dir=path.join(outputDir,name);fs.rmSync(dir,{recursive:true,force:true});fs.mkdirSync(dir,{recursive:true})
  const browser=await chromium.launch({headless:true,args:['--use-gl=angle','--use-angle=swiftshader']})
  const page=await browser.newPage({viewport:{width:448,height:252}});const errors=[];const evidence={}
  page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  await page.addInitScript(()=>localStorage.setItem('save.v1',JSON.stringify({tutorialCleared:true,progressionWorld:{progressionMode:'classic'}})))
  const capture=async label=>{await page.locator('canvas').screenshot({path:path.join(dir,`shot-${label}.png`)});fs.writeFileSync(path.join(dir,`state-${label}.json`),JSON.stringify(await readState(page),null,2))}
  const blur=()=>page.evaluate(()=>{window.dispatchEvent(new Event('blur'));window.dispatchEvent(new Event('focus'))})
  try {
    await page.goto(`${titleUrl}&startScene=StageSelect&touchControls=1`)
    await waitForState(page,s=>s.scene==='StageSelect');await tapKey(page,'Enter')
    await waitForState(page,s=>s.scene==='Game'&&s.newPlayer?.locomotion?.grounded)
    await page.evaluate(()=>window.__phaserGame.scene.getScene('Game').newPlayerRuntime.resetForRespawn(30000))
    await page.evaluate(()=>{
      window.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyX',key:'x'}))
      window.dispatchEvent(new Event('blur'));window.dispatchEvent(new Event('focus'))
    })
    await advanceFrames(page,3);evidence.unsampled=await readState(page);await capture('unsampled-blur')
    assert.equal(evidence.unsampled.newPlayer.combat.charging,false,'focus loss must discard an unsampled charge press')
    assert.equal(evidence.unsampled.combatDebug.player.shotsFiredTotal,0)
    await page.keyboard.down('x');await waitForState(page,s=>s.newPlayer?.combat?.charging)
    evidence.activeBefore=await readState(page);await blur();await page.keyboard.up('x');await advanceFrames(page,2)
    evidence.activeAfter=await readState(page);await capture('active-blur')
    assert.equal(evidence.activeAfter.newPlayer.combat.charging,false)
    assert.equal(evidence.activeAfter.combatDebug.player.shotsFiredTotal,1,'the press fired its pellet; blur then release must not add a charge shot')
    assert.equal(evidence.activeAfter.playerState.hp,evidence.activeBefore.playerState.hp)
    // The DOM touch overlay: a finger down when focus goes (a call, a notification) never gets its pointerup.
    // The button must let go, and the next press must reach the game: it used to count as a second finger and do nothing.
    const finger=type=>page.evaluate(type=>{
      const button=document.querySelector('.touch-overlay-root [data-action="shoot"]')
      button.dispatchEvent(new PointerEvent(type,{bubbles:true,cancelable:true,pointerId:71,pointerType:'touch',isPrimary:true}))
      return button.classList.contains('pressed')
    },type)
    const lit=()=>page.evaluate(()=>document.querySelector('.touch-overlay-root [data-action="shoot"]').classList.contains('pressed'))
    const shots=evidence.activeAfter.combatDebug.player.shotsFiredTotal
    // Past the fire-rate gap: a press inside it is only queued, and losing focus rightly drops a queued shot.
    await advanceFrames(page,20)
    assert.equal(await finger('pointerdown'),true)
    await waitForState(page,s=>s.newPlayer?.combat?.charging);await blur();await advanceFrames(page,3)
    evidence.touchBlur={lit:await lit(),state:await readState(page)}
    assert.equal(evidence.touchBlur.lit,false,'the touch button lets go when focus is lost')
    assert.equal(evidence.touchBlur.state.newPlayer.combat.charging,false,'focus loss drops the touch charge')
    assert.equal(evidence.touchBlur.state.combatDebug.player.shotsFiredTotal,shots+1,'the press fired its pellet; losing focus fires nothing')
    // Past the Buster's fire-rate gap and three-pellet limit, so a refused shot can only mean a lost press.
    await advanceFrames(page,20);await waitForState(page,s=>s.projectiles?.playerActive===0)
    assert.equal(await finger('pointerdown'),true)
    await waitForState(page,s=>s.newPlayer?.combat?.charging)
    assert.equal(await finger('pointerup'),false,'one release lets go of a fresh press')
    await waitForState(page,s=>s.combatDebug?.player?.shotsFiredTotal===shots+2)
    await advanceFrames(page,30);await waitForState(page,s=>s.projectiles?.playerActive===0);evidence.beforeTap=await readState(page);await tapKey(page,'x',4);evidence.afterTap=await readState(page)
    await waitForState(page,s=>s.combatDebug?.player?.shotsFiredTotal===shots+3)
    await capture('fresh-input');evidence.final=await readState(page)
    assert.deepEqual(errors,[])
    fs.writeFileSync(path.join(dir,'evidence.json'),JSON.stringify(evidence,null,2));return evidence.final
  } catch(error) {await capture('failure');fs.writeFileSync(path.join(dir,'evidence-failure.json'),JSON.stringify({evidence,errors},null,2));throw error}
  finally {await browser.close()}
}
