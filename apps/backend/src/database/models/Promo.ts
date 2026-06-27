import { DataTypes, Model } from 'sequelize';
import { sequelize } from '..';
import {
  PromoAttributes,
  PromoCreationAttributes,
} from '../../interfaces/promo.interface';

export class Promo
  extends Model<PromoAttributes, PromoCreationAttributes>
  implements PromoAttributes
{
  public id!: string;
  public code!: string;
  public expiration_date?: Date;
  public usage_limit!: number;
  public deleted!: boolean;
  public readonly created_at!: Date;
  public readonly updated_at!: Date;
}

Promo.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    code: {
      type: DataTypes.STRING,
      allowNull: false,
      unique: true,
    },
    expiration_date: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: null,
    },
    usage_limit: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
    },
    deleted: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },
  },
  { sequelize, tableName: 'promos', underscored: true }
);

export default Promo;
