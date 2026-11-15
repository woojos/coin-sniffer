import { Scene } from 'phaser';
import { addKeyboardMenu } from './menu';

export class TitleScene extends Scene {
  constructor() {
    super('Title');
  }

  create(): void {
    const { width, height } = this.scale;

    this.add
      .text(width / 2, height / 3, 'Coin Sniffer', {
        fontFamily: 'monospace',
        fontSize: '56px',
        color: '#f2c14e',
      })
      .setOrigin(0.5);

    addKeyboardMenu(this, { x: width / 2, y: height / 2 + 40 }, [
      { label: 'Play', choose: () => this.scene.start('Play') },
      { label: 'High Scores', choose: () => this.scene.start('HighScores') },
    ]);
  }
}
