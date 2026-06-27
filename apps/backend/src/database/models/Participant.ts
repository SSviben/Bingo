import { DataTypes, Model } from 'sequelize';
import { sequelize } from '..';
import {
  ChallengeAttributes,
  ParticipantAttributes,
  ParticipantCreationAttributes,
  ParticipantStatus,
} from '../../interfaces';

export class Participant
  extends Model<ParticipantAttributes, ParticipantCreationAttributes>
  implements ParticipantAttributes
{
  public id!: string;
  public user_id?: string;
  public email!: string;
  public challenge_id!: string;
  public joined_at?: Date;
  public is_organizer!: boolean;
  public status!: ParticipantStatus;
  public locked!: boolean;
  public points!: number;
  public wild_cards!: number;
  public created_at!: Date;
  public updated_at!: Date;
  public challenge?: ChallengeAttributes;
}

Participant.init(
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
    joined_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    is_organizer: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },
    status: {
      type: DataTypes.ENUM(...Object.values(ParticipantStatus)),
      allowNull: false,
    },
    locked: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },
    points: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
    },
    wild_cards: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
    },
  },
  {
    sequelize,
    tableName: 'participants',
    underscored: true,
    indexes: [
      {
        unique: true,
        fields: ['email', 'challenge_id'],
      },
    ],
  }
);

export default Participant;
