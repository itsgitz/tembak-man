import type { ActionMap } from '../types.js';

export function createActionMap(): ActionMap {
  return { left: false, right: false, jump: false, shoot: false, grenade: false, up: false, down: false };
}

/** Reset one-shot edge flags after each simulation tick. Held actions (left, right, up, down, shoot) stay. */
export function consumeEdges(actions: ActionMap): void {
  actions.jump = false;
  actions.grenade = false;
}

/** Single letters compare in lower case, so Caps Lock and Shift still match. Named keys pass through. */
function normaliseKey(key: string): string {
  return key.length === 1 ? key.toLowerCase() : key;
}

export class KeyboardAdapter {
  private actions: ActionMap;

  constructor(actions: ActionMap) {
    this.actions = actions;
  }

  keydown(key: string): void {
    switch (normaliseKey(key)) {
      case 'ArrowLeft': case 'a': this.actions.left = true; break;
      case 'ArrowRight': case 'd': this.actions.right = true; break;
      case 'ArrowUp': case 'w': this.actions.up = true; break;
      case 'ArrowDown': case 's': this.actions.down = true; break;
      case ' ': this.actions.jump = true; break;
      case 'z': case 'x': this.actions.shoot = true; break;
      case 'c': this.actions.grenade = true; break;
    }
  }

  keyup(key: string): void {
    switch (normaliseKey(key)) {
      case 'ArrowLeft': case 'a': this.actions.left = false; break;
      case 'ArrowRight': case 'd': this.actions.right = false; break;
      case 'ArrowUp': case 'w': this.actions.up = false; break;
      case 'ArrowDown': case 's': this.actions.down = false; break;
      case 'z': case 'x': this.actions.shoot = false; break;
    }
  }

  /** Release every held action. Used on window blur so keys cannot stick. */
  releaseHeld(): void {
    this.actions.left = false;
    this.actions.right = false;
    this.actions.up = false;
    this.actions.down = false;
    this.actions.shoot = false;
  }

  attach(target: EventTarget): () => void {
    const down = (e: Event) => this.keydown((e as KeyboardEvent).key);
    const up = (e: Event) => this.keyup((e as KeyboardEvent).key);
    const blur = () => this.releaseHeld();
    target.addEventListener('keydown', down);
    target.addEventListener('keyup', up);
    target.addEventListener('blur', blur);
    return () => {
      target.removeEventListener('keydown', down);
      target.removeEventListener('keyup', up);
      target.removeEventListener('blur', blur);
    };
  }
}

export class TouchAdapter {
  private actions: ActionMap;
  private held = new Set<string>();

  constructor(actions: ActionMap) {
    this.actions = actions;
  }

  press(button: keyof ActionMap): void {
    this.held.add(button);
    this.actions[button] = true;
  }

  release(button: keyof ActionMap): void {
    this.held.delete(button);
    // jump and grenade are one-shot edges: consumeEdges clears them, so release leaves them alone
    if (button !== 'jump' && button !== 'grenade') {
      this.actions[button] = false;
    }
  }
}
