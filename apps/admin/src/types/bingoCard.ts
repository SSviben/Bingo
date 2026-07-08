export type BingoCardType = 'default' | 'custom';

export interface BingoCard {
  id: string;
  name: string;
  color: string;
  type: BingoCardType;
  category_ids: string[];
  created_by: string;
  font_color: string;
  font_name: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreateBingoCardRequest {
  name: string;
  color: string;
  category_ids: string[];
  font_color: string;
  font_name: string;
}

export interface UpdateBingoCardRequest {
  name?: string;
  color?: string;
  category_ids?: string[];
  font_color?: string;
  font_name?: string;
}
