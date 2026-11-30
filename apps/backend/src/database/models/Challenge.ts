import { DataTypes, Model } from 'sequelize';
import { sequelize } from '..';
import {
  CardSize,
  CategoryPlan,
  ChallengeAttributes,
  ChallengeCreationAttributes,
  ChallengeStatus,
  DayOfWeek,
  PricingTier,
  UserAttributes,
} from '../../interfaces';

export class Challenge
  extends Model<ChallengeAttributes, ChallengeCreationAttributes>
  implements ChallengeAttributes {
  public id!: string;
  public organizer_id!: string;
  public organizer?: UserAttributes;
  public title!: string;
  public plan!: CategoryPlan;
  public is_organizer_participant!: boolean;
  public duration!: number;
  public card_size!: CardSize;
  public status!: ChallengeStatus;
  public image?: string;
  public category_id!: string;
  public invitation_code?: string;
  public payment_intent_id?: string;
  public promo_code?: string;
  public pricing_tier?: PricingTier | null;
  public activated_at?: Date | null;
  public idle_weeks?: number;
  public starting_day_of_week!: DayOfWeek;
  public readonly created_at!: Date;
  public readonly updated_at!: Date;
}

Challenge.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    organizer_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: {
        model: 'users',
        key: 'id',
      },
      onUpdate: 'CASCADE',
      onDelete: 'CASCADE',
    },
    title: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    plan: {
      type: DataTypes.ENUM(...Object.values(CategoryPlan)),
      allowNull: false,
    },
    is_organizer_participant: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,
    },
    duration: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    card_size: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    status: {
      type: DataTypes.ENUM(...Object.values(ChallengeStatus)),
      allowNull: false,
    },
    image: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    category_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: {
        model: 'challenge_categories',
        key: 'id',
      },
      onUpdate: 'CASCADE',
      onDelete: 'CASCADE',
    },
    invitation_code: {
      type: DataTypes.STRING,
      allowNull: true,
      unique: true,
    },
    payment_intent_id: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    promo_code: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    pricing_tier: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    activated_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    idle_weeks: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
    },
    starting_day_of_week: {
      type: DataTypes.ENUM(...Object.values(DayOfWeek)),
      allowNull: false,
    },
  },
  {
    sequelize,
    tableName: 'challenges',
    underscored: true,
  }
);

export default Challenge;
