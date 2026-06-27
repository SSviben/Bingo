import { DataTypes, Model } from 'sequelize';
import { sequelize } from '..';
import {
  MeasureAttributes,
  MeasureCreationAttributes,
} from '../../interfaces/measure.interface';

export class Measure
  extends Model<MeasureAttributes, MeasureCreationAttributes>
  implements MeasureAttributes
{
  public id!: string;
  public user_id!: string;
  public challenge_id!: string;
  public week_number!: number;
  public type!: string;
  public value!: number;
  public readonly created_at!: Date;
  public readonly updated_at!: Date;
}

Measure.init(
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
    week_number: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    type: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    value: {
      type: DataTypes.FLOAT,
      allowNull: false,
    },
  },
  {
    sequelize,
    tableName: 'measures',
    underscored: true,
    indexes: [
      {
        unique: true,
        fields: ['user_id', 'challenge_id', 'week_number', 'type'],
        name: 'measures_user_challenge_week_type_unique',
      },
      { fields: ['user_id'] },
      { fields: ['challenge_id'] },
      { fields: ['week_number'] },
    ],
  }
);

export default Measure;
