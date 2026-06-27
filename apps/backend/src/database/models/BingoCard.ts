import { DataTypes, Model } from 'sequelize';
import { sequelize } from '..';
import {
  BingoCardAttributes,
  BingoCardCreationAttributes,
  BingoCardType,
} from '../../interfaces/bingoCard.interface';

export class BingoCard
  extends Model<BingoCardAttributes, BingoCardCreationAttributes>
  implements BingoCardAttributes
{
  public id!: string;
  public name!: string;
  public color!: string;
  public type!: BingoCardType;
  public category_ids!: string[];
  public created_by!: string;
  public font_color!: string;
  public font_name!: string;
  public readonly created_at!: Date;
  public readonly updated_at!: Date;
}

BingoCard.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    name: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    color: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    type: {
      type: DataTypes.ENUM(...Object.values(BingoCardType)),
      allowNull: false,
    },
    category_ids: {
      type: DataTypes.ARRAY(DataTypes.STRING),
      allowNull: false,
      defaultValue: [],
    },
    created_by: {
      type: DataTypes.UUID,
      allowNull: false,
      references: {
        model: 'users',
        key: 'id',
      },
      onUpdate: 'CASCADE',
      onDelete: 'CASCADE',
    },
    font_color: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    font_name: {
      type: DataTypes.STRING,
      allowNull: false,
    },
  },
  {
    sequelize,
    tableName: 'bingo_cards',
    underscored: true,
  }
);

export default BingoCard;
