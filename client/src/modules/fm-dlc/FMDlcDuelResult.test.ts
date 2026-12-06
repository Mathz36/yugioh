import { describe, expect, it } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { findFMCardByName } from '../../../../src/modules/fm-dlc/fm-database';
import { computeDuelRank, createDuelStats } from '../../../../src/modules/fm-dlc/rank';
import { FMDuelResult } from './FMDlcDuel';

const rank = computeDuelRank({ ...createDuelStats(), turns: 3, remainingCards: 20, remainingLifePoints: 5000, victory: 'LIFE_POINTS' });
const render = (reward: React.ComponentProps<typeof FMDuelResult>['reward']) =>
  renderToStaticMarkup(React.createElement(FMDuelResult, {
    playerWon: true, winReason: 'LIFE_POINTS', opponentName: 'Teana', rank, reward, totalStarchips: 10,
    onRematch: () => {}, onChooseRival: () => {}, onMenu: () => {},
  }));

describe('FMDuelResult', () => {
  it('shows the card won at the end of the duel', () => {
    const html = render({ starchips: rank.starchips, card: findFMCardByName('Mystical Elf')!, ownDeck: true });
    expect(html).toContain('Você ganhou uma carta!');
    expect(html).toContain('Mystical Elf');
  });

  it('explains why no card was won with a borrowed deck', () => {
    const html = render({ starchips: 0, card: null, ownDeck: false });
    expect(html).toContain('Nenhuma carta ganha');
    expect(html).not.toContain('Você ganhou uma carta!');
  });
});
