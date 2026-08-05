import { NextFunction, Response } from 'express';
import {
  AuthRequest,
  ParticipantCreationAttributes,
  ParticipantStatus,
  Role,
} from '../interfaces';
import {
  createParticipants as createParticipantsService,
  getChallengeById,
  getParticipantById,
  getParticipants as getParticipantsService,
  getUserByEmailAndRole,
  removeParticipantById,
} from '../services/database.service';
import { checkPlanCapacity } from '../services/challengePlan.service';
import { emailService } from '../services/email.service';
import { getPresignedUrl, isS3Key } from '../services/s3.service';
import { AppError } from '../utils/error';

export const getParticipants = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const challenge_id = req.params['challenge_id'] || '';

    const participants = await getParticipantsService(undefined, challenge_id);

    const participantsWithProfileImages = await Promise.all(
      participants.map(async (participant: any) => {
        const profileImage = participant.user?.image || null;
        let profileImageUrl = null;

        if (profileImage && isS3Key(profileImage)) {
          profileImageUrl = await getPresignedUrl(profileImage);
        } else {
          profileImageUrl = profileImage;
        }

        return {
          ...participant,
          user: {
            ...participant.user,
            image: profileImageUrl,
          }
        };
      })
    );

    res.status(200).json({
      message: 'Participants fetched successfully',
      data: participantsWithProfileImages,
    });
  } catch (error) {
    next(new AppError(error as Error, 500));
  }
};

export const createParticipants = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const challenge_id = req.params['challenge_id'] || '';
    const { emails } = req.body;
    const challenge = await getChallengeById(challenge_id);
    if (!challenge) {
      return next(new AppError(new Error('Challenge not found'), 404));
    }

    const existingParticipants = await getParticipantsService(
      undefined,
      challenge_id
    );

    const capacityError = checkPlanCapacity(
      challenge.plan,
      existingParticipants.length + emails.length
    );
    if (capacityError) {
      return next(capacityError);
    }

    const participantRecords: ParticipantCreationAttributes[] = [];
    for (const email of emails) {
      try {
        await emailService.sendInvitationEmail(email, {
          challengeTitle: challenge.title,
          organizerName: `${challenge.organizer?.first_name} ${challenge.organizer?.last_name}`,
          invitationCode: challenge.invitation_code || '',
        });
      } catch (error) {
        console.error(`Failed to send invitation email to ${email}:`, error);
      }

      const userRecord = await getUserByEmailAndRole(email, Role.USER);

      participantRecords.push({
        user_id: userRecord?.id,
        email,
        challenge_id: challenge.id,
        is_organizer: false,
        status: ParticipantStatus.PENDING,
        locked: false,
        points: 0,
        wild_cards: 0,
      } as ParticipantCreationAttributes);
    }
    const participants = await createParticipantsService(participantRecords);

    res.status(201).json({
      message: 'Participants created successfully',
      data: participants,
    });
  } catch (error) {
    next(new AppError(error as Error, 500));
  }
};

export const removeParticipant = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const challenge_id = req.params['challenge_id'] || '';
    const participant_id = req.params['id'] || '';
    const participant = await getParticipantById(participant_id);
    if (!participant || participant.challenge_id !== challenge_id) {
      return next(new AppError(new Error('Participant not found'), 404));
    }

    await removeParticipantById(participant_id);
    res.status(200).json({
      message: 'Participant removed successfully',
    });
  }
  catch (error) {
    next(new AppError(error as Error, 500));
  }
};
