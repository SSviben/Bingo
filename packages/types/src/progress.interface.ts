import { AwardType } from './awards';

export interface ProgressAttributes {
  id: string;
  user_id: string;
  bingo_task_id: string;
  current_progress: string[];
  completion_date?: Date | null;
  points_earned: number;
  awards?: AwardType[];
  created_at?: Date;
  updated_at?: Date;
}

export interface ProgressCreationAttributes
  extends Omit<ProgressAttributes, 'id' | 'created_at' | 'updated_at'> { }

export interface ProgressUpdateAttributes
  extends Partial<
    Omit<
      ProgressAttributes,
      'id' | 'user_id' | 'bingo_task_id' | 'created_at' | 'updated_at'
    >
  > { }
