import { VerificationCode } from '../../database/models';
import {
  VerificationCodeCreationAttributes,
  VerificationCodeType,
} from '../../interfaces';
import { generateCode } from '../../utils/random';

const CODE_LENGTH = 6;
const EXPIRATION_MINUTES = 15;

export const generateVerificationCode = async (
  email: string,
  type: VerificationCodeType,
  userId?: string
) => {
  const code = generateCode(CODE_LENGTH);
  const expiresAt = new Date();
  expiresAt.setMinutes(expiresAt.getMinutes() + EXPIRATION_MINUTES);

  const verificationCodeData: VerificationCodeCreationAttributes = {
    email,
    code,
    type,
    expires_at: expiresAt,
    used: false,
    ...(userId && { user_id: userId }),
  };

  // Check if there is an existing code for the user
  const existingCode = await VerificationCode.findOne({
    where: {
      email,
      type,
      user_id: userId,
    },
  });

  if (existingCode) {
    await existingCode.destroy();
  }

  const verificationCode = await VerificationCode.create(verificationCodeData);

  return verificationCode;
};

export const verifyCode = async (
  code: string,
  type: VerificationCodeType,
  email: string
) => {
  const existingCode = await VerificationCode.findOne({
    where: {
      code,
      type,
      email,
      used: false,
    },
  });

  if (!existingCode) {
    return false;
  }

  if (existingCode.expires_at < new Date()) {
    return false;
  }

  await existingCode.update({ used: true });
  return true;
};
