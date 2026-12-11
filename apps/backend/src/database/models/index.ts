import AppleToken from './AppleToken';
import BingoCard from './BingoCard';
import BingoTask from './BingoTask';
import BlogPost from './BlogPost';
import Challenge from './Challenge';
import ChallengeCategory from './ChallengeCategory';
import Measure from './Measure';
import Message from './Message';
import Participant from './Participant';
import Payment from './Payment';
import Progress from './Progress';
import PricingTierGrant from './PricingTierGrant';
import PricingTierGrantUser from './PricingTierGrantUser';
import User from './User';
import VerificationCode from './VerificationCode';

// User associations
User.hasMany(Challenge, {
  as: 'organizedChallenges',
  foreignKey: 'organizer_id',
});
User.hasMany(Participant, { as: 'participants', foreignKey: 'user_id' });
User.hasMany(BingoCard, { as: 'createdBingoCards', foreignKey: 'created_by' });
User.hasMany(Payment, { as: 'payments', foreignKey: 'user_id' });
User.hasMany(Message, { as: 'messages', foreignKey: 'sent_by' });
User.hasMany(Measure, { as: 'measures', foreignKey: 'user_id' });
User.hasMany(Progress, { as: 'progress', foreignKey: 'user_id' });
User.hasMany(VerificationCode, {
  as: 'verificationCodes',
  foreignKey: 'user_id',
});

// ChallengeCategory associations
ChallengeCategory.hasMany(Challenge, {
  as: 'challenges',
  foreignKey: 'category_id',
});

// Challenge associations
Challenge.belongsTo(User, { as: 'organizer', foreignKey: 'organizer_id' });
Challenge.belongsTo(ChallengeCategory, {
  as: 'category',
  foreignKey: 'category_id',
});
Challenge.hasMany(Participant, {
  as: 'participants',
  foreignKey: 'challenge_id',
});
Challenge.hasMany(BingoTask, { as: 'bingoTasks', foreignKey: 'challenge_id' });
Challenge.hasMany(Message, { as: 'messages', foreignKey: 'challenge_id' });

// BingoTask associations
BingoTask.belongsTo(Challenge, { as: 'challenge', foreignKey: 'challenge_id' });
BingoTask.hasMany(Progress, {
  as: 'progress',
  foreignKey: 'bingo_task_id',
});

// Participant associations
Participant.belongsTo(User, { as: 'user', foreignKey: 'user_id' });
Participant.belongsTo(Challenge, {
  as: 'challenge',
  foreignKey: 'challenge_id',
});

// BingoCard associations
BingoCard.belongsTo(User, { as: 'creator', foreignKey: 'created_by' });
BingoCard.belongsToMany(ChallengeCategory, {
  through: 'BingoCardChallengeCategory',
  foreignKey: 'bingo_card_id',
  otherKey: 'challenge_category_id',
});

// Progress associations
Progress.belongsTo(User, { as: 'user', foreignKey: 'user_id' });
Progress.belongsTo(BingoTask, {
  as: 'bingoTask',
  foreignKey: 'bingo_task_id',
});

// Payment associations
Payment.belongsTo(User, { as: 'user', foreignKey: 'user_id' });

// Message associations
Message.belongsTo(User, { as: 'sender', foreignKey: 'sent_by' });
Message.belongsTo(Challenge, { as: 'challenge', foreignKey: 'challenge_id' });

// Measure associations
Measure.belongsTo(User, { as: 'user', foreignKey: 'user_id' });
Measure.belongsTo(Challenge, { as: 'challenge', foreignKey: 'challenge_id' });

// PricingTierGrant associations
PricingTierGrant.belongsToMany(User, {
  as: 'users',
  through: PricingTierGrantUser,
  foreignKey: 'grant_id',
  otherKey: 'user_id',
});

// VerificationCode associations
VerificationCode.belongsTo(User, { as: 'user', foreignKey: 'user_id' });

export {
  AppleToken,
  BingoCard,
  BingoTask,
  BlogPost,
  Challenge,
  ChallengeCategory,
  Measure,
  Message,
  Participant,
  Payment,
  Progress,
  PricingTierGrant,
  PricingTierGrantUser,
  User,
  VerificationCode
};

