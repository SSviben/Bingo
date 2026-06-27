import { DataTypes, Model } from 'sequelize';
import { sequelize } from '..';
import {
  BingoTaskAttributes,
  BingoTaskCreationAttributes,
  BingoTaskStatus,
} from '../../interfaces/bingoTask.interface';

export class BingoTask
  extends Model<BingoTaskAttributes, BingoTaskCreationAttributes>
  implements BingoTaskAttributes
{
  public id!: string;
  public card_ids!: string[];
  public week_number!: number;
  public challenge_id!: string;
  public status!: BingoTaskStatus;
  public readonly created_at!: Date;
  public readonly updated_at!: Date;
}

BingoTask.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    card_ids: {
      type: DataTypes.ARRAY(DataTypes.UUID),
      allowNull: false,
      defaultValue: [],
    },
    week_number: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    challenge_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: {
        model: 'challenges',
        key: 'id',
      },
      onUpdate: 'CASCADE',
      onDelete: 'CASCADE',
    },
    status: {
      type: DataTypes.ENUM(...Object.values(BingoTaskStatus)),
      allowNull: false,
      defaultValue: BingoTaskStatus.NotReady,
    },
  },
  {
    sequelize,
    tableName: 'bingo_tasks',
    underscored: true,
  }
);

export default BingoTask;
