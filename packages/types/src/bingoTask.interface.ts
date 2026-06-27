export enum BingoTaskStatus {
  Finished = 'finished',
  InProgress = 'in_progress',
  Ready = 'ready',
  NotReady = 'not_ready',
}

export interface BingoTaskAttributes {
  id: string;
  card_ids: string[]; // Array of UUID strings
  week_number: number;
  challenge_id: string;
  status: BingoTaskStatus;
  created_at?: Date;
  updated_at?: Date;
}

export interface BingoTaskCreationAttributes
  extends Omit<BingoTaskAttributes, 'id' | 'created_at' | 'updated_at'> {}

export interface BingoTaskUpdateAttributes
  extends Partial<BingoTaskCreationAttributes> {}
