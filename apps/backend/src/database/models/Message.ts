import { DataTypes, Model } from 'sequelize';
import { sequelize } from '..';
import {
  MessageAttributes,
  MessageCreationAttributes,
} from '../../interfaces/message.interface';

export class Message
  extends Model<MessageAttributes, MessageCreationAttributes>
  implements MessageAttributes
{
  public id!: string;
  public content!: string;
  public image_url?: string | null;
  public sent_by?: string;
  public challenge_id?: string;
  public sent_time!: Date;
  public readonly created_at!: Date;
  public readonly updated_at!: Date;
}

Message.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    content: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    image_url: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    sent_by: {
      type: DataTypes.UUID,
      allowNull: true,
      references: {
        model: 'users',
        key: 'id',
      },
    },
    challenge_id: {
      type: DataTypes.UUID,
      allowNull: true,
      references: {
        model: 'challenges',
        key: 'id',
      },
    },
    sent_time: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
    },
  },
  {
    sequelize,
    tableName: 'messages',
    underscored: true,
    indexes: [
      {
        fields: ['sent_by'],
      },
      {
        fields: ['sent_time'],
      },
      {
        fields: ['challenge_id'],
      },
    ],
  }
);

export default Message;
