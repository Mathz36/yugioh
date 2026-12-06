import { describe, expect, it } from 'vitest';
import { findFMCardByName, getFMCardCount, getFMFusionCount, lookupFusion } from './fm-database.js';
import { resolveFusion, type FusionSuccess } from './fusion.js';
import { FM_DUELISTS } from './duelist-decks.js';

const m = (name: string) => ({ data: { name } });
const id = (name: string): number => {
  const card = findFMCardByName(name);
  if (!card) throw new Error(`missing test card ${name}`);
  return card.id;
};
const success = (result: ReturnType<typeof resolveFusion>): FusionSuccess => {
  if (!result.ok) throw new Error(`expected success, got ${result.reason}`);
  return result;
};

describe('Forbidden Memories card database', () => {
  it('contains the full original card list and fusion table', () => {
    expect(getFMCardCount()).toBe(722);
    expect(getFMFusionCount()).toBe(25146);
  });

  it('knows every card used by Teana, Jono and Seto', () => {
    const missing = FM_DUELISTS.flatMap((duelist) => duelist.deck).filter((entry) => !findFMCardByName(entry.name));
    expect(missing).toEqual([]);
  });

  it('matches stats and Guardian Stars of known cards', () => {
    expect(findFMCardByName('Blue-eyes White Dragon')).toMatchObject({ attack: 3000, defense: 2500, level: 8, guardianStars: ['Sun', 'Mars'] });
    expect(findFMCardByName('Hinotama')?.guardianStars).toEqual([]);
  });

  // Cross-check with an independent source: FM Castell Mods /pt/guia/fusoes/ "As 30 fusões mais fortes".
  it.each([
    ['Red-eyes B. Dragon', 'Meteor Dragon', 'Meteor B. Dragon'],
    ['Summoned Skull', 'Red-eyes B. Dragon', 'B. Skull Dragon'],
    ['Gaia the Fierce Knight', 'Curse of Dragon', 'Gaia the Dragon Champion'],
    ['Battle Ox', 'Mystic Horseman', 'Rabid Horseman'],
    ['Harpie Lady', 'Elegant Egotist', 'Harpie Lady Sisters'],
  ])('table agrees with FM Castell: %s + %s = %s', (a, b, result) => {
    expect(lookupFusion(id(a), id(b))?.name).toBe(result);
  });
});

describe('resolveFusion', () => {
  it('resolves a common two-card fusion and consumes both materials', () => {
    const result = success(resolveFusion([m('Baby Dragon'), m('Bolt Penguin')]));

    expect(result.fused).toBe(true);
    expect(result.final).toMatchObject({ source: 'RESULT', card: { name: 'Thunder Dragon', attack: 1600 } });
    expect(result.fusedMaterialIndices).toEqual([0, 1]);
    expect(result.discardedMaterialIndices).toEqual([]);
  });

  it('gives the same result for ordered and inverted inputs', () => {
    const ordered = success(resolveFusion([m('Kuriboh'), m('Skull Servant')]));
    const inverted = success(resolveFusion([m('Skull Servant'), m('Kuriboh')]));

    expect(ordered.final.card.name).toBe('Shadow Specter');
    expect(inverted.final.card.name).toBe('Shadow Specter');
  });

  it('on a failed pair discards the first card and keeps the second', () => {
    const result = success(resolveFusion([m('Dancing Elf'), m('Zone Eater')]));

    expect(result.fused).toBe(false);
    expect(result.discardedMaterialIndices).toEqual([0]);
    expect(result.final).toMatchObject({ source: 'MATERIAL', materialIndex: 1, card: { name: 'Zone Eater' } });
  });

  it('material order decides which card survives a failed pair', () => {
    const result = success(resolveFusion([m('Zone Eater'), m('Dancing Elf')]));

    expect(result.discardedMaterialIndices).toEqual([0]);
    expect(result.final.card.name).toBe('Dancing Elf');
  });

  it('chains a fusion result with the next card in sequence', () => {
    const result = success(resolveFusion([m('Baby Dragon'), m('Bolt Penguin'), m('Baby Dragon')]));

    expect(result.steps.map((step) => step.kind)).toEqual(['FUSED', 'FUSED']);
    expect(result.final.card.name).toBe('Twin-headed Thunder Dragon');
    expect(result.fusedMaterialIndices).toEqual([0, 1, 2]);
  });

  it('continues with the second card after a failure in the middle of a sequence', () => {
    const result = success(resolveFusion([m('Dancing Elf'), m('Kuriboh'), m('Skull Servant')]));

    expect(result.steps.map((step) => step.kind)).toEqual(['FAILED', 'FUSED']);
    expect(result.discardedMaterialIndices).toEqual([0]);
    expect(result.fusedMaterialIndices).toEqual([1, 2]);
    expect(result.final.card.name).toBe('Shadow Specter');
  });

  it('discards an intermediate fusion result when the next pair fails', () => {
    const result = success(resolveFusion([m('Kuriboh'), m('Skull Servant'), m('Blue-eyes White Dragon')]));

    expect(result.steps.map((step) => step.kind)).toEqual(['FUSED', 'FAILED']);
    expect(result.discardedResults.map((card) => card.name)).toEqual(['Shadow Specter']);
    expect(result.final.card.name).toBe('Blue-eyes White Dragon');
  });

  it('resolves non-monster materials that are listed in the fusion table', () => {
    const result = success(resolveFusion([m('Elegant Egotist'), m('Harpie Lady')]));
    expect(result.final.card.name).toBe('Harpie Lady Sisters');
  });

  it('keeps the lone monster and discards the other card when a monster + magic pair fails', () => {
    const result = resolveFusion([m('Kuriboh'), m('Hinotama')]);
    expect(result).toMatchObject({ ok: true, fused: false, discardedMaterialIndices: [1], final: { source: 'MATERIAL', materialIndex: 0 } });
  });

  it('equips a fitting equip card: the monster stays with +500 and the equip is used up', () => {
    // Legendary Sword fits warriors such as Celtic Guardian.
    const result = resolveFusion([m('Celtic Guardian'), m('Legendary Sword')]);
    expect(result).toMatchObject({ ok: true, fused: false, equipMaterialIndices: [1], equipBonus: 500, final: { materialIndex: 0 } });
    expect(result.ok && result.steps[0].kind).toBe('EQUIPPED');
  });

  it('equips in either order and Megamorph gives +1000', () => {
    const result = resolveFusion([m('Megamorph'), m('Celtic Guardian')]);
    expect(result).toMatchObject({ ok: true, equipMaterialIndices: [0], equipBonus: 1000, final: { materialIndex: 1 } });
  });

  it('a fusion after an equip drops the raise (the result is a new card)', () => {
    const result = resolveFusion([m('Celtic Guardian'), m('Legendary Sword'), m('Baby Dragon')]);
    expect(result).toMatchObject({ ok: true, fused: true, equipBonus: 0, equipMaterialIndices: [1] });
    expect(result.ok && result.final.card.name).toBe('Sword Arm of Dragon');
  });

  it('reports cards that are not in the Forbidden Memories database', () => {
    const result = resolveFusion([m('Kuriboh'), m('Mirror Force')]);
    expect(result).toMatchObject({ ok: false, reason: 'UNKNOWN_CARD', materialIndex: 1 });
  });

  it('needs at least two materials', () => {
    expect(resolveFusion([m('Kuriboh')])).toMatchObject({ ok: false, reason: 'NOT_ENOUGH_MATERIALS' });
  });
});
