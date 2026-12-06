import { describe, it, expect } from 'vitest';
import React from 'react';
import fs from 'node:fs';
import path from 'node:path';
import {
  SettingsIcon,
  SurrenderIcon,
  InfoIcon,
  LogIcon,
  SwordsIcon,
  DeckCardsIcon,
  PvPIcon,
  LogoutIcon,
  ChevronRightIcon,
  ArrowLeftIcon,
  CloseIcon,
  PlusIcon,
  MinusIcon,
  StarIcon,
  TrashIcon,
  SaveIcon,
  VolumeIcon,
  VolumeMuteIcon,
  GlobeIcon,
  CheckIcon,
  MillenniumEyeIcon,
  AlertTriangleIcon,
  ShieldIcon,
  BoltIcon,
  FlameIcon,
  SparklesIcon,
  LockIcon,
  SearchIcon,
  CrosshairIcon,
  RotateCwIcon,
  RotateCcwIcon,
  ClockIcon,
  TrophyIcon,
  SkullIcon,
  EyeOffIcon,
  ArrowUpIcon,
  BotIcon,
  CloudCheckIcon,
  UserIcon,
  LogInIcon,
  RotatePhoneIcon,
  LoaderIcon,
  ExpandIcon,
  LayersIcon,
} from './HudIcons';

function renderIconElement(node: React.ReactNode): React.ReactElement<Record<string, unknown>> {
  expect(React.isValidElement(node)).toBe(true);
  return node as React.ReactElement<Record<string, unknown>>;
}

describe('HudIcons - Tactical SVG Icon Suite', () => {
  it('should render SettingsIcon as an SVG with default or custom classes', () => {
    // Arrange
    const defaultIcon = renderIconElement(SettingsIcon({}));
    const customIcon = renderIconElement(SettingsIcon({ className: 'w-6 h-6 custom-gear' }));

    // Act & Assert
    expect(defaultIcon.type).toBe('svg');
    expect(defaultIcon.props.className).toBe('w-4 h-4');
    expect(defaultIcon.props.viewBox).toBe('0 0 24 24');

    expect(customIcon.props.className).toBe('w-6 h-6 custom-gear');
  });

  it('should render SurrenderIcon with waving flag vector paths', () => {
    // Arrange
    const icon = renderIconElement(SurrenderIcon({ className: 'w-3.5 h-3.5 text-red-400' }));

    // Act & Assert
    expect(icon.type).toBe('svg');
    expect(icon.props.className).toContain('text-red-400');
    expect(icon.props['aria-hidden']).toBe('true');
  });

  it('should render InfoIcon and LogIcon with proper geometric attributes', () => {
    // Arrange
    const info = renderIconElement(InfoIcon({ className: 'w-4 h-4' }));
    const log = renderIconElement(LogIcon({ className: 'w-4 h-4' }));

    // Act & Assert
    expect(info.type).toBe('svg');
    expect(log.type).toBe('svg');
    expect(info.props.viewBox).toBe('0 0 24 24');
    expect(log.props.viewBox).toBe('0 0 24 24');
  });

  it('should render game mode icons (SwordsIcon, PvPIcon, DeckCardsIcon)', () => {
    // Arrange
    const swords = renderIconElement(SwordsIcon({ className: 'w-5 h-5' }));
    const pvp = renderIconElement(PvPIcon({ className: 'w-5 h-5' }));
    const deck = renderIconElement(DeckCardsIcon({ className: 'w-5 h-5' }));

    // Act & Assert
    expect(swords.type).toBe('svg');
    expect(pvp.type).toBe('svg');
    expect(deck.type).toBe('svg');
    expect(swords.props.className).toBe('w-5 h-5');
    expect(pvp.props.className).toBe('w-5 h-5');
    expect(deck.props.className).toBe('w-5 h-5');
  });

  it('should render navigation and control icons (ChevronRight, ArrowLeft, Close, Plus, Minus)', () => {
    // Arrange
    const chevron = renderIconElement(ChevronRightIcon({}));
    const arrow = renderIconElement(ArrowLeftIcon({}));
    const close = renderIconElement(CloseIcon({}));
    const plus = renderIconElement(PlusIcon({}));
    const minus = renderIconElement(MinusIcon({}));

    // Act & Assert
    expect(chevron.type).toBe('svg');
    expect(arrow.type).toBe('svg');
    expect(close.type).toBe('svg');
    expect(plus.type).toBe('svg');
    expect(minus.type).toBe('svg');
  });

  it('should render storage and state icons (Star, Trash, Save, Logout, Check)', () => {
    // Arrange
    const star = renderIconElement(StarIcon({ className: 'w-3.5 h-3.5 text-amber-400' }));
    const trash = renderIconElement(TrashIcon({}));
    const save = renderIconElement(SaveIcon({}));
    const logout = renderIconElement(LogoutIcon({}));
    const check = renderIconElement(CheckIcon({}));

    // Act & Assert
    expect(star.type).toBe('svg');
    expect(star.props.fill).toBe('currentColor');
    expect(trash.type).toBe('svg');
    expect(save.type).toBe('svg');
    expect(logout.type).toBe('svg');
    expect(check.type).toBe('svg');
  });

  it('should render audio and localization icons (Volume, VolumeMute, Globe)', () => {
    // Arrange
    const volume = renderIconElement(VolumeIcon({ className: 'w-5 h-5' }));
    const mute = renderIconElement(VolumeMuteIcon({ className: 'w-5 h-5' }));
    const globe = renderIconElement(GlobeIcon({ className: 'w-5 h-5' }));

    // Act & Assert
    expect(volume.type).toBe('svg');
    expect(mute.type).toBe('svg');
    expect(globe.type).toBe('svg');
    expect(volume.props.className).toBe('w-5 h-5');
    expect(mute.props.className).toBe('w-5 h-5');
    expect(globe.props.className).toBe('w-5 h-5');
  });

  it('should render all extended tactical, VFX, auth, and mobile orientation SVG icons with aria-hidden', () => {
    // Arrange
    const extendedIcons = [
      MillenniumEyeIcon,
      AlertTriangleIcon,
      ShieldIcon,
      BoltIcon,
      FlameIcon,
      SparklesIcon,
      LockIcon,
      SearchIcon,
      CrosshairIcon,
      RotateCwIcon,
      RotateCcwIcon,
      ClockIcon,
      TrophyIcon,
      SkullIcon,
      EyeOffIcon,
      ArrowUpIcon,
      BotIcon,
      CloudCheckIcon,
      UserIcon,
      LogInIcon,
      RotatePhoneIcon,
      LoaderIcon,
      ExpandIcon,
      LayersIcon,
    ];

    // Act
    const rendered = extendedIcons.map((IconFn) => IconFn({}));

    // Assert
    expect(rendered).toHaveLength(24);
    for (const el of rendered) {
      expect(el).toBeTruthy();
      expect((el as React.ReactElement).type).toBe('svg');
      expect((el as React.ReactElement).props['aria-hidden']).toBe('true');
      expect(typeof (el as React.ReactElement).props.viewBox).toBe('string');
    }
  });

  it('should contain zero raw emoji or non-SVG Unicode pictograph icons across all client UI components', () => {
    // Arrange
    const uiDir = path.resolve(__dirname, '..');
    const filesToAudit = [
      path.resolve(uiDir, '../App.tsx'),
      path.resolve(uiDir, 'AuthModal.tsx'),
      path.resolve(uiDir, 'GameMenu.tsx'),
      path.resolve(uiDir, 'DeckBuilder.tsx'),
      path.resolve(uiDir, 'SettingsModal.tsx'),
      path.resolve(uiDir, 'OrientationGuard.tsx'),
      path.resolve(uiDir, 'Playmat.tsx'),
      path.resolve(uiDir, 'duel3d/DuelArena3D.tsx'),
      path.resolve(uiDir, 'duel3d/cardTextureGenerator.ts'),
    ];
    const forbiddenIconRegex =
      /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{13000}-\u{1342F}\u{25B2}\u{25CF}\u{2B50}\u{2190}-\u{21FF}\u{2794}\u{2139}\uFE0F]/u;

    // Act
    const violations: string[] = [];
    for (const filePath of filesToAudit) {
      const lines = fs.readFileSync(filePath, 'utf8').split('\n');
      lines.forEach((line, idx) => {
        const trimmed = line.trim();
        if (trimmed.startsWith('//') || trimmed.startsWith('*') || line.includes('replace(/')) return;
        if (forbiddenIconRegex.test(line)) {
          violations.push(`${path.basename(filePath)}:${idx + 1}`);
        }
      });
    }

    // Assert
    expect(violations).toEqual([]);
  });
});
