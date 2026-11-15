import { Scene } from 'phaser';
import { createHighScores, typeInitials, type HighScores } from '../core/high-scores';
import { addKeyboardMenu } from './menu';
import { highScoresStorage } from './high-scores-storage';

export interface RunOverData {
  readonly score: number;
  readonly levelNumber: number;
}

/** Shown when the Miner's Life reaches zero; a qualifying Score asks for initials first. */
export class RunOverScene extends Scene {
  constructor() {
    super('RunOver');
  }

  create(data: RunOverData): void {
    const { width, height } = this.scale;
    const text = (y: number, content: string, size: number, color: string) =>
      this.add.text(width / 2, y, content, { fontFamily: 'monospace', fontSize: `${size}px`, color }).setOrigin(0.5);

    text(height / 3, 'Game Over', 56, '#d64545');
    text(height / 2, `Score: ${data.score}`, 32, '#f2c14e');
    text(height / 2 + 44, `Level reached: ${data.levelNumber}`, 24, '#ffffff');

    const scores = createHighScores(highScoresStorage());
    if (scores.qualifies(data.score)) this.askInitials(data, scores);
    else this.showMenu(height / 2 + 132);
  }

  /** Takes exactly three A–Z letters; Backspace corrects and Enter works only once they are all there. */
  private askInitials(data: RunOverData, scores: HighScores): void {
    const { width } = this.scale;
    const initials = this.add
      .text(width / 2, 404, '', { fontFamily: 'monospace', fontSize: '32px', color: '#f2c14e' })
      .setOrigin(0.5);
    const hint = this.add
      .text(width / 2, 442, 'Type three initials, Backspace to correct, Enter to confirm', {
        fontFamily: 'monospace',
        fontSize: '18px',
        color: '#aaaaaa',
      })
      .setOrigin(0.5);

    let letters = '';
    const show = (): void => {
      initials.setText(`Initials: ${letters.padEnd(3, '_')}`);
    };
    show();

    const keyboard = this.input.keyboard!;
    keyboard.addCapture('BACKSPACE,ENTER');
    const onDown = (event: KeyboardEvent): void => {
      const typed = typeInitials(letters, event.key);
      if (typed.letters !== letters) {
        letters = typed.letters;
        show();
      }
      if (!typed.confirmed || event.repeat) return;
      keyboard.off('keydown', onDown);
      const saved = scores.submit({ initials: letters, score: data.score, levelNumber: data.levelNumber });
      hint.setText(saved ? 'High Score saved.' : 'Could not save High Score.').setColor(saved ? '#8fbf7f' : '#d64545');
      this.showMenu(480);
    };
    keyboard.on('keydown', onDown);
    this.events.once('shutdown', () => keyboard.off('keydown', onDown));
  }

  private showMenu(y: number): void {
    addKeyboardMenu(
      this,
      { x: this.scale.width / 2, y },
      [
        { label: 'Play again', choose: () => this.scene.start('Play') },
        { label: 'Title', choose: () => this.scene.start('Title') },
      ],
      () => this.scene.start('Title'),
    );
  }
}
