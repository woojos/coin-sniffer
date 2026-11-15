import type { GameObjects, Scene } from 'phaser';

export interface MenuOption {
  readonly label: string;
  readonly choose: () => void;
}

export interface MenuLayout {
  readonly x: number;
  readonly y: number;
  /** Vertical distance between options, in pixels. */
  readonly gap?: number;
}

const SELECTED = '#ffffff';
const UNSELECTED = '#8a8a8a';

/**
 * A keyboard-only menu: Up/Down or W/S moves the highlight, Enter chooses it, and Esc
 * goes back when the screen has somewhere to go back to.
 */
export function addKeyboardMenu(
  scene: Scene,
  layout: MenuLayout,
  options: readonly MenuOption[],
  onBack?: () => void,
): void {
  const { x, y, gap = 48 } = layout;
  const labels: GameObjects.Text[] = Array.from({ length: options.length }, (_, index) =>
    scene.add
      .text(x, y + index * gap, '', {
        fontFamily: 'monospace',
        fontSize: '28px',
        color: UNSELECTED,
      })
      .setOrigin(0.5),
  );
  let selected = 0;

  const highlight = (): void => {
    labels.forEach((label, index) => {
      const chosen = index === selected;
      // Keep the same two-character prefix on every option, so nothing shifts sideways.
      label.setText(`${chosen ? '> ' : '  '}${options[index]!.label}`).setColor(chosen ? SELECTED : UNSELECTED);
    });
  };
  highlight();

  const keyboard = scene.input.keyboard!;
  keyboard.addCapture('UP,DOWN,W,S,ENTER,ESC');
  const onDown = (event: KeyboardEvent): void => {
    if (event.code === 'ArrowUp' || event.code === 'KeyW') {
      selected = (selected + options.length - 1) % options.length;
      highlight();
    } else if (event.code === 'ArrowDown' || event.code === 'KeyS') {
      selected = (selected + 1) % options.length;
      highlight();
    } else if (event.code === 'Enter' || event.code === 'NumpadEnter') {
      if (event.repeat) return;
      options[selected]!.choose();
    } else if (event.code === 'Escape') {
      if (event.repeat) return;
      onBack?.();
    }
  };
  keyboard.on('keydown', onDown);
  scene.events.once('shutdown', () => keyboard.off('keydown', onDown));
}
