import { DataTypes, Model } from 'sequelize';
import { sequelize } from '..';
import {
  GRANTABLE_PRICING_TIERS,
  PricingTier,
  PricingTierGrantAttributes,
  PricingTierGrantCreationAttributes,
  PricingTierGrantUser,
} from '../../interfaces';

export class PricingTierGrant
  extends Model<PricingTierGrantAttributes, PricingTierGrantCreationAttributes>
  implements PricingTierGrantAttributes
{
  public id!: string;
  public applies_to_all!: boolean;
  public tier!: PricingTier;
  public starts_at!: Date;
  public ends_at?: Date | null;
  public note?: string | null;
  public created_by?: string | null;
  public users?: PricingTierGrantUser[];
  public readonly created_at!: Date;
  public readonly updated_at!: Date;
}

PricingTierGrant.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    applies_to_all: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },
    tier: {
      type: DataTypes.ENUM(...GRANTABLE_PRICING_TIERS),
      allowNull: false,
    },
    starts_at: {
      type: DataTypes.DATE,
      allowNull: false,
    },
    ends_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    note: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    created_by: {
      type: DataTypes.UUID,
      allowNull: true,
      references: { model: 'users', key: 'id' },
      onUpdate: 'CASCADE',
      onDelete: 'SET NULL',
    },
  },
  { sequelize, tableName: 'pricing_tier_grants', underscored: true }
);

export default PricingTierGrant;
