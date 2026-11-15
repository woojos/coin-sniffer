import { Scene } from 'phaser';
import { addKeyboardMenu } from './menu';

/** Placeholder until the High Scores table lands; Esc goes back to the title. */
export class HighScoresScene extends Scene {
  constructor() {
    super('HighScores');
  }

  create(): void {
    const { width, height } = this.scale;
    const back = (): void => {
      this.scene.start('Title');
    };

    this.add
      .text(width / 2, height / 3, 'High Scores', {
        fontFamily: 'monospace',
        fontSize: '56px',
        color: '#f2c14e',
      })
      .setOrigin(0.5);
    this.add
      .text(width / 2, height / 2, 'No High Scores yet.', {
        fontFamily: 'monospace',
        fontSize: '28px',
        color: '#ffffff',
      })
      .setOrigin(0.5);

    addKeyboardMenu(this, { x: width / 2, y: height - 80 }, [{ label: 'Back', choose: back }], back);
  }
}
