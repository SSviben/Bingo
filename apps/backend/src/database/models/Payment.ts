import { DataTypes, Model } from 'sequelize';
import { sequelize } from '..';
import {
  IBase,
  PaymentAttributes,
  PaymentCreationAttributes,
} from '../../interfaces';

export class Payment
  extends Model<PaymentAttributes, PaymentCreationAttributes>
  implements PaymentAttributes
{
  public id!: string;
  public user_id!: string;
  public challenge_id?: string;
  public stripe_payment_id!: string;
  public object!: string;
  public amount!: number;
  public currency!: string;
  public status!: string;
  public payment_intent?: string;
  public metadata!: IBase;
  public type!: string;
  public readonly created_at!: Date;
  public readonly updated_at!: Date;
}

Payment.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    stripe_payment_id: {
      type: DataTypes.STRING,
      allowNull: true,
      unique: 'payments_stripe_payment_id_type_unique',
    },
    user_id: {
      type: DataTypes.UUID,
      allowNull: true,
      references: {
        model: 'users',
        key: 'id',
      },
      onUpdate: 'CASCADE',
      onDelete: 'SET NULL',
    },
    amount: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    currency: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    status: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    challenge_id: {
      type: DataTypes.UUID,
      allowNull: true,
      references: {
        model: 'challenges',
        key: 'id',
      },
      onUpdate: 'CASCADE',
      onDelete: 'SET NULL',
    },
    payment_intent: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    object: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    metadata: {
      type: DataTypes.JSON,
      allowNull: true,
    },
    type: {
      type: DataTypes.STRING,
      allowNull: true,
      unique: 'payments_stripe_payment_id_type_unique',
    },
    created_at: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
    },
    updated_at: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
    },
  },
  {
    sequelize,
    tableName: 'payments',
    underscored: true,
    indexes: [
      {
        fields: ['user_id'],
      },
      {
        fields: ['stripe_payment_id'],
      },
      {
        fields: ['status'],
      },
      {
        fields: ['challenge_id'],
      },
    ],
  }
);

export default Payment;
