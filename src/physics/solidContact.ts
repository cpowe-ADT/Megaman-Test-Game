/**
 * Wall contact with a solid that is not a static body (a boss's pillar). Phaser sets `blocked` only for static bodies
 * and the world's edge; `touching` it sets for every overlap, a passing shot included, so the hero's wall slide and
 * wall kick read `blocked` alone and a moving solid marks it here, from its collider's callback.
 */
export interface ContactBody {
  left: number
  right: number
  top: number
  bottom: number
  touching: { left: boolean; right: boolean }
  blocked: { none: boolean; left: boolean; right: boolean }
}

export function markWallContact(hero: ContactBody, solid: Pick<ContactBody, 'left' | 'right' | 'top' | 'bottom'>): void {
  // Standing on it, or under it, is not wall contact.
  if (hero.bottom <= solid.top + 1 || hero.top >= solid.bottom - 1) return
  const solidIsRight = solid.left + solid.right > hero.left + hero.right
  if (solidIsRight && hero.touching.right) hero.blocked.right = true
  else if (!solidIsRight && hero.touching.left) hero.blocked.left = true
  else return
  hero.blocked.none = false
}
