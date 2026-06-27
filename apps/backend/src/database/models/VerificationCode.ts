import { DataTypes, Model } from 'sequelize';
import { sequelize } from '..';
import {
  VerificationCodeAttributes,
  VerificationCodeCreationAttributes,
  VerificationCodeType,
} from '../../interfaces/verificationCode.interface';

export class VerificationCode
  extends Model<VerificationCodeAttributes, VerificationCodeCreationAttributes>
  implements VerificationCodeAttributes
{
  public id!: string;
  public user_id?: string;
  public email!: string;
  public code!: string;
  public type!: VerificationCodeType;
  public expires_at!: Date;
  public used!: boolean;
  public readonly created_at!: Date;
  public readonly updated_at!: Date;
}

VerificationCode.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    user_id: {
      type: DataTypes.UUID,
      allowNull: true,
      references: {
        model: 'users',
        key: 'id',
      },
      onUpdate: 'CASCADE',
      onDelete: 'CASCADE',
    },
    email: {
      type: DataTypes.STRING,
      allowNull: false,
      validate: {
        isEmail: true,
      },
    },
    code: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    type: {
      type: DataTypes.ENUM(...Object.values(VerificationCodeType)),
      allowNull: false,
    },
    expires_at: {
      type: DataTypes.DATE,
      allowNull: false,
    },
    used: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },
  },
  {
    sequelize,
    tableName: 'verification_codes',
    underscored: true,
    indexes: [
      {
        fields: ['user_id'],
      },
      {
        fields: ['email'],
      },
      {
        fields: ['code'],
      },
      {
        fields: ['type'],
      },
    ],
  }
);

export default VerificationCode;
