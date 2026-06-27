import { Response } from 'express';
import { AuthRequest } from '../interfaces/common.interface';
import { MessageCreationAttributes } from '../interfaces/message.interface';
import {
  createMessage,
  getMessages as getMessagesService,
} from '../services/database.service/message.service';
import { firebaseService } from '../services/firebase.service';
import { sendMessageNotification } from '../services/notification.service';
import {
  getPresignedUrl,
  isS3Key,
  uploadImageToS3,
} from '../services/s3.service';

export const sendMessage = async (req: AuthRequest, res: Response) => {
  try {
    const { content } = req.body;
    const { challenge_id } = req.params;
    const sent_by = req.user?.id || '';
    const imageFile = req.file;

    if (!content?.trim() && !imageFile) {
      return res.status(400).json({
        message: 'Message content or image is required',
      });
    }

    let imageUrl: string | null = null;
    if (imageFile) {
      const s3Key = await uploadImageToS3(
        imageFile,
        'chat',
        challenge_id || '',
        sent_by
      );
      imageUrl = s3Key;
    }

    const messageData: MessageCreationAttributes = {
      content: content || '',
      image_url: imageUrl,
      sent_by,
      challenge_id: challenge_id || '',
      sent_time: new Date(),
    };

    const message = await createMessage(messageData);

    let imagePresignedUrl: string | null = null;
    if (message.image_url) {
      imagePresignedUrl = await getPresignedUrl(message.image_url);
    }

    firebaseService.writeMessageNotification(
      challenge_id || '',
      message.id,
      {
        id: message.id,
        challenge_id: challenge_id || '',
        sent_by,
        sent_time: message.sent_time?.toISOString() || new Date().toISOString(),
      }
    );

    const notificationContent = content || (imageFile ? 'Image' : '');
    sendMessageNotification(
      challenge_id || '',
      message.id,
      sent_by,
      notificationContent
    ).catch(error => {
      console.error('Failed to send FCM notification:', error);
    });

    return res.status(201).json({
      message: 'Message created successfully',
      data: {
        ...message,
        image_url: imagePresignedUrl,
      },
    });
  } catch (error) {
    return res.status(500).json({
      message: 'Failed to create message',
      error: error instanceof Error ? error.message : 'Unknown error',
    });
  }
};

export const getMessages = async (req: AuthRequest, res: Response) => {
  try {
    const { page = 1, limit = 10 } = req.query;
    const { challenge_id } = req.params;

    const messages = await getMessagesService(
      challenge_id || '',
      Number(page),
      Number(limit)
    );

    const messagesWithPresignedUrls = await Promise.all(
      messages.rows.map(async (msg: any) => {
        let profileImageUrl = '';
        if (msg.sender.image && isS3Key(msg.sender.image)) {
          profileImageUrl = await getPresignedUrl(msg.sender.image || '');
        } else {
          profileImageUrl = msg.sender.image || '';
        }

        if (msg.image_url) {
          try {
            const presignedUrl = await getPresignedUrl(msg.image_url || '');
            return {
              ...msg,
              image_url: presignedUrl,
              sender: {
                ...msg.sender,
                image: presignedUrl,
                sender: {
                  ...msg.sender,
                  image: profileImageUrl,
                }
              },
            };
          } catch (error) {
            return {
              ...msg,
              sender: {
                ...msg.sender,
                image: profileImageUrl,
              },
            };
          }
        }
        return {
          ...msg,
          sender: {
            ...msg.sender,
            image: profileImageUrl,
          },
        };
      })
    );

    return res.json({
      message: 'Messages fetched successfully',
      data: messagesWithPresignedUrls,
      pagination: {
        total: messages.count,
        page: Number(page),
        limit: Number(limit),
        totalPages: Math.ceil(messages.count / Number(limit)),
      },
    });
  } catch (error) {
    return res.status(500).json({
      message: 'Failed to fetch messages',
      error: error instanceof Error ? error.message : 'Unknown error',
    });
  }
};
