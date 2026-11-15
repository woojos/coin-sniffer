import { type GameObjects, Scene } from 'phaser';
import { createHighScores, type HighScoreEntry } from '../core/high-scores';
import { addKeyboardMenu } from './menu';
import { highScoresStorage } from './high-scores-storage';

const ROW_TOP = 190;
const ROW_GAP = 30;
const HEADER_Y = 140;
const HEADER_COLOUR = '#f2c14e';
const ROW_COLOUR = '#ffffff';

interface Column {
  /** Horizontal offset from the screen's centre. */
  readonly x: number;
  readonly label: string;
  /** 0 lines the cell up on its left edge, 1 on its right edge. */
  readonly align: 0 | 1;
  readonly value: (entry: HighScoreEntry) => string;
}

const COLUMNS: readonly Column[] = [
  { x: -300, label: 'Initials', align: 0, value: (entry) => entry.initials },
  { x: -40, label: 'Score', align: 1, value: (entry) => String(entry.score) },
  { x: 100, label: 'Level', align: 1, value: (entry) => String(entry.levelNumber) },
  { x: 300, label: 'Date', align: 1, value: (entry) => entry.date },
];

/** Lists the ten best Runs; Esc goes back to the title. */
export class HighScoresScene extends Scene {
  constructor() {
    super('HighScores');
  }

  create(): void {
    const { width, height } = this.scale;
    const entries = createHighScores(highScoresStorage()).list();

    this.heading(width / 2, 70, 'High Scores', 56, HEADER_COLOUR).setOrigin(0.5);

    if (entries.length === 0) {
      this.heading(width / 2, height / 2, 'No High Scores yet.', 28, ROW_COLOUR).setOrigin(0.5);
    } else {
      for (const column of COLUMNS) this.cell(column, HEADER_Y, column.label, HEADER_COLOUR);
      entries.forEach((entry, index) => this.drawRow(entry, index));
    }

    const back = (): void => {
      this.scene.start('Title');
    };
    addKeyboardMenu(this, { x: width / 2, y: height - 60 }, [{ label: 'Back', choose: back }], back);
  }

  private drawRow(entry: HighScoreEntry, index: number): void {
    const y = ROW_TOP + index * ROW_GAP;
    for (const column of COLUMNS) this.cell(column, y, column.value(entry), ROW_COLOUR);
  }

  private cell(column: Column, y: number, content: string, color: string): GameObjects.Text {
    return this.add
      .text(this.scale.width / 2 + column.x, y, content, { fontFamily: 'monospace', fontSize: '22px', color })
      .setOrigin(column.align, 0.5);
  }

  private heading(x: number, y: number, content: string, size: number, color: string): GameObjects.Text {
    return this.add.text(x, y, content, { fontFamily: 'monospace', fontSize: `${size}px`, color });
  }
}
