/** Shows the save store's pending line (a failed write, a restored copy) as a toast, once, when a menu opens. */
import type Phaser from 'phaser'
import { showToast } from '../../core/navigation'
import { Save } from '../../systems/Save'

export function showSaveNotice(scene: Phaser.Scene): string | null {
  const line = Save.takeNotice()
  if (line) showToast(scene, line, 3600)
  return line
}
