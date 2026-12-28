/**
 * Which device the player is using right now (V11-16): the last of keyboard, gamepad or touch to give input.
 * Pure; `KeyboardHub` notes keys and pad presses, `TouchOverlay` notes its buttons (and wraps the key events it
 * synthesises, so those never read as the keyboard). Hints read `current` every frame and so follow a switch.
 */
export type InputDevice = 'keyboard' | 'gamepad' | 'touch'

export class InputDeviceTracker {
  private device: InputDevice = 'keyboard'
  private touching = false
  private heard = false

  get current(): InputDevice {
    return this.device
  }

  /** Real input from `device`. Keys that a touch button synthesises do not count as the keyboard. */
  note(device: InputDevice): void {
    if (device === 'keyboard' && this.touching) return
    this.heard = true
    this.device = device
  }

  /** A guess before any input arrives (a touch screen with the pad showing); real input overrides it, and it never overrides real input. */
  guess(device: InputDevice): void {
    if (!this.heard) this.device = device
  }

  /** Runs a touch button's synthetic key event. */
  touchDispatch(run: () => void): void {
    this.touching = true
    try {
      run()
    } finally {
      this.touching = false
    }
  }

  reset(): void {
    this.device = 'keyboard'
    this.touching = false
    this.heard = false
  }
}

export const inputDevice = new InputDeviceTracker()
