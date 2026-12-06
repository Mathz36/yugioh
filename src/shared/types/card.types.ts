export type CardEffectType =
  | 'CONTINUOUS'
  | 'FLIP'
  | 'HAND_TRIGGER'
  | 'IGNITION'
  | 'TRIGGER'
  | 'QUICK'
  | 'NORMAL';

export interface CardEffectDefinition {
  trigger?: CardEffectType;
  action: string;
  value?: number;
  condition?: Record<string, any> | string;
  cost?: string;
  activation_timing?: string;
  target?: {
    scope: string;
    minTargets?: number;
    maxTargets?: number;
  };
  target_count?: number;
  target_max_count?: number;
  target_scope?: string;
  usage_per_turn?: number;
  success_outcome?: Record<string, any>;
  failure_outcome?: Record<string, any>;
  description_pt?: string;
  [key: string]: any;
}

export interface CardData {
  id: string;
  name: string;
  type: string;
  level: number;
  attack: number;
  defense: number;
  description: string;
  namePt?: string;
  descriptionPt?: string;
  imageUrl?: string;
  race?: string;
  attribute?: string;
  effectType?: CardEffectType;
  effectDefinition?: CardEffectDefinition;
}
