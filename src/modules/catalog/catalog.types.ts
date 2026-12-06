export interface DuelistKingdomFilter {
  type?: string;
  level?: number;
  attribute?: string;
  search?: string;
  limit?: number;
  offset?: number;
}

export interface SupabaseCardRow {
  id: number;
  name: string;
  namePt?: string;
  type: string;
  level: number | null;
  atk: number | null;
  def: number | null;
  attribute: string | null;
  race: string | null;
  description: string;
  descriptionPt?: string;
  image_url: string;
  storage_image_path: string | null;
  is_duelist_kingdom?: boolean;
  era?: string;
  effect_type?: string | null;
  effect_definition?: any | null;
}
