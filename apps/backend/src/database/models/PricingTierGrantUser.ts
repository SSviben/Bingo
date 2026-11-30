import { DataTypes, Model } from 'sequelize';
import { sequelize } from '..';
import { PricingTierGrantUserAttributes } from '../../interfaces';

export class PricingTierGrantUser
  extends Model<PricingTierGrantUserAttributes>
  implements PricingTierGrantUserAttributes
{
  public grant_id!: string;
  public user_id!: string;
}

PricingTierGrantUser.init(
  {
    grant_id: {
      type: DataTypes.UUID,
      allowNull: false,
      primaryKey: true,
      references: { model: 'pricing_tier_grants', key: 'id' },
      onUpdate: 'CASCADE',
      onDelete: 'CASCADE',
    },
    user_id: {
      type: DataTypes.UUID,
      allowNull: false,
      primaryKey: true,
      references: { model: 'users', key: 'id' },
      onUpdate: 'CASCADE',
      onDelete: 'CASCADE',
    },
  },
  {
    sequelize,
    tableName: 'pricing_tier_grant_users',
    underscored: true,
    timestamps: false,
  }
);

export default PricingTierGrantUser;
