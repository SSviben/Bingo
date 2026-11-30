import { DataTypes, Model } from 'sequelize';
import { sequelize } from '..';

export interface AppleTokenAttributes {
  user_id: string;
  refresh_token: string;
  client_id: string;
}

export class AppleToken
  extends Model<AppleTokenAttributes>
  implements AppleTokenAttributes
{
  public user_id!: string;
  public refresh_token!: string;
  public client_id!: string;
}

AppleToken.init(
  {
    user_id: {
      type: DataTypes.UUID,
      allowNull: false,
      primaryKey: true,
      references: { model: 'users', key: 'id' },
      onUpdate: 'CASCADE',
      onDelete: 'CASCADE',
    },
    refresh_token: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    client_id: {
      type: DataTypes.STRING,
      allowNull: false,
    },
  },
  { sequelize, tableName: 'apple_tokens', underscored: true }
);

export default AppleToken;
