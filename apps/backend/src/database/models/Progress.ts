import { DataTypes, Model } from 'sequelize';
import { sequelize } from '..';
import { AwardType } from '../../constants/awards';
import {
  ProgressAttributes,
  ProgressCreationAttributes,
} from '../../interfaces/progress.interface';

export class Progress
  extends Model<ProgressAttributes, ProgressCreationAttributes>
  implements ProgressAttributes
{
  public id!: string;
  public user_id!: string;
  public bingo_task_id!: string;
  public current_progress!: string[];
  public completion_date?: Date | null;
  public points_earned!: number;
  public awards?: AwardType[];
  public readonly created_at!: Date;
  public readonly updated_at!: Date;
}

Progress.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    user_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: {
        model: 'users',
        key: 'id',
      },
      onUpdate: 'CASCADE',
      onDelete: 'CASCADE',
    },
    bingo_task_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: {
        model: 'bingo_tasks',
        key: 'id',
      },
      onUpdate: 'CASCADE',
      onDelete: 'CASCADE',
    },
    current_progress: {
      type: DataTypes.ARRAY(DataTypes.STRING),
      allowNull: false,
      defaultValue: [],
    },
    completion_date: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    points_earned: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
    },
    awards: {
      type: DataTypes.ARRAY(DataTypes.STRING),
      allowNull: true,
      defaultValue: [],
    },
  },
  {
    sequelize,
    tableName: 'progress',
    underscored: true,
    indexes: [
      {
        unique: true,
        fields: ['user_id', 'bingo_task_id'],
      },
    ],
  }
);

export default Progress;
