import React from 'react';
import {
  BoltIcon,
  CrosshairIcon,
  EyeOffIcon,
  FlameIcon,
  RotateCcwIcon,
  RotateCwIcon,
  ShieldIcon,
  SparklesIcon,
  SwordsIcon,
} from '../../../shared/icons';

export function renderTacticalActionIcon(
  action: string,
  className = 'w-3.5 h-3.5 shrink-0'
): React.ReactNode {
  switch (action) {
    case 'DESTROY_MONSTER':
    case 'DESTROY_LOWEST_ATK_MONSTER':
    case 'DESTROY_SPELL_TRAP':
      return <FlameIcon className={className} />;
    case 'BOOST_ATK_TRAP':
      return <SwordsIcon className={className} />;
    case 'BOOST_DEF_TRAP':
      return <ShieldIcon className={className} />;
    case 'RETURN_TO_HAND':
      return <RotateCcwIcon className={className} />;
    default:
      return <CrosshairIcon className={className} />;
  }
}

export function renderBadgeIcon(badge?: string): React.ReactNode {
  const upper = (badge || '').toUpperCase();
  if (upper.includes('OCULTA') || upper === 'SET') {
    return <EyeOffIcon className="w-3 h-3 text-stone-300 shrink-0" />;
  }
  if (upper.includes('INVOCAÇÃO') || upper.includes('SUMMON')) {
    return <SwordsIcon className="w-3 h-3 text-amber-300 shrink-0" />;
  }
  if (upper.includes('ARMADILHA') || upper.includes('TRAP')) {
    return <BoltIcon className="w-3 h-3 text-amber-400 shrink-0" />;
  }
  if (upper.includes('MAGIA') || upper.includes('SPELL')) {
    return <SparklesIcon className="w-3 h-3 text-emerald-400 shrink-0" />;
  }
  if (upper.includes('FLIP')) {
    return <RotateCwIcon className="w-3 h-3 text-amber-300 shrink-0" />;
  }
  return <BoltIcon className="w-3 h-3 text-amber-300 shrink-0" />;
}
