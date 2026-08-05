import { DataTypes, Model } from 'sequelize';
import { sequelize } from '..';
import {
  ChallengeCategoryAttributes,
  ChallengeCategoryCreationAttributes,
} from '../../interfaces';

export class ChallengeCategory
  extends Model<
    ChallengeCategoryAttributes,
    ChallengeCategoryCreationAttributes
  >
  implements ChallengeCategoryAttributes
{
  public id!: string;
  public name!: string;
  public description!: string;
  public is_premium!: boolean;
  public tracks_weight!: boolean;
  public image?: string;
  public color?: string;
  public readonly created_at!: Date;
  public readonly updated_at!: Date;
}

ChallengeCategory.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    name: {
      type: DataTypes.STRING,
      allowNull: false,
      unique: true,
    },
    description: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    is_premium: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },
    tracks_weight: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },
    image: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    color: {
      type: DataTypes.STRING,
      allowNull: true,
    },
  },
  {
    sequelize,
    tableName: 'challenge_categories',
    underscored: true,
  }
);

export default ChallengeCategory;
