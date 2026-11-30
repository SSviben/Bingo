import { Message, User } from '../../database/models';
import { PRIVATE_USER_FIELDS } from '../../database/models/User';
import { MessageCreationAttributes } from '../../interfaces';

export const createMessage = async (message: MessageCreationAttributes) => {
  const newMessage = await Message.create(message);
  return newMessage.get();
};

export const getMessages = async (
  challenge_id: string,
  page: number,
  limit: number
) => {
  const messages = await Message.findAndCountAll({
    where: { challenge_id },
    include: [
      {
        model: User,
        as: 'sender',
        attributes: { exclude: PRIVATE_USER_FIELDS },
      },
    ],
    limit: Number(limit),
    offset: (Number(page) - 1) * Number(limit),
    order: [['sent_time', 'DESC']],
    raw: true,
    nest: true,
  });
  return messages;
};
