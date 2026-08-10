import { Router } from 'express';
import {
  refreshToken,
  resendVerificationCode,
  signin,
  signinWithApple,
  signinWithGoogle,
  signup,
  verifyCode,
} from '../controllers/auth.controller';
import { getFirebaseToken } from '../controllers/firebaseAuth.controller';
import { authMiddleware, validateRefreshToken } from '../middleware/auth';
import requestValidator from '../middleware/requestValidator';
import {
  appleLoginSchema,
  resendVerificationCodeSchema,
  signinSchema,
  signupSchema,
  socialLoginSchema,
  verifyCodeSchema,
} from '../schemas';

const router = Router();

router.post('/signup', requestValidator.body(signupSchema), signup);
router.post('/signin', requestValidator.body(signinSchema), signin);
router.post(
  '/google',
  requestValidator.body(socialLoginSchema),
  signinWithGoogle
);
router.post(
  '/apple',
  requestValidator.body(appleLoginSchema),
  signinWithApple
);
router.post(
  '/send-verification-code',
  requestValidator.body(resendVerificationCodeSchema),
  resendVerificationCode
);
router.post(
  '/verify-code',
  requestValidator.body(verifyCodeSchema),
  verifyCode
);
router.post('/refresh-token', validateRefreshToken, refreshToken);
router.get('/firebase-token', authMiddleware, getFirebaseToken);

export default router;
