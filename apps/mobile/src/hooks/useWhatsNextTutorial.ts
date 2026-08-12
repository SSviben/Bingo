import { useEffect, useMemo, useState } from 'react';
import { TouchableOpacity, View } from 'react-native';
import type { TutorialStep } from '../components/common/HostTutorialOverlay';
import { useChallengesStore, useHostTutorialStore } from '../store';
import { measureRefTarget } from '../utils/measure-target';

type TabRef = React.RefObject<React.ComponentRef<
  typeof TouchableOpacity
> | null>;

interface UseWhatsNextTutorialProps {
  weekTabBarRef: React.RefObject<View | null>;
  invitePlayersTabRef?: TabRef;
  chatTabRef?: TabRef;
}

export const useWhatsNextTutorial = ({
  weekTabBarRef,
  invitePlayersTabRef,
  chatTabRef,
}: UseWhatsNextTutorialProps) => {
  const { selectedChallenge } = useChallengesStore();
  const {
    whatsNextTutorialVisible,
    setWhatsNextTutorialVisible,
    setWhatsNextTutorialCompleted,
  } = useHostTutorialStore();
  const [tutorialStep, setTutorialStep] = useState(0);

  useEffect(() => {
    if (whatsNextTutorialVisible) {
      setTutorialStep(0);
    }
  }, [whatsNextTutorialVisible]);

  const tutorialSteps: TutorialStep[] = useMemo(() => {
    if (!selectedChallenge) {
      return [];
    }

    return [
      {
        id: 'build-next-board',
        title: 'Build next board',
        description:
          'Use the week tabs at the top to build boards for future weeks.',
        measureTarget: measureRefTarget(weekTabBarRef),
        tooltipPosition: 'bottom',
      },
      {
        id: 'invite-players',
        title: 'Invite players',
        description:
          'Tap the person icon in the footer to add players to your challenge.',
        measureTarget: measureRefTarget(invitePlayersTabRef),
        tooltipPosition: 'top',
      },
      {
        id: 'send-message',
        title: 'Send a welcome message',
        description:
          'Use the chat tab to send a group message and get players excited!',
        measureTarget: measureRefTarget(chatTabRef),
        tooltipPosition: 'top',
      },
    ];
  }, [selectedChallenge, weekTabBarRef, invitePlayersTabRef, chatTabRef]);

  const handleNext = () => {
    if (tutorialStep < tutorialSteps.length - 1) {
      setTutorialStep(tutorialStep + 1);
    }
  };

  const dismiss = () => {
    setWhatsNextTutorialVisible(false);
    setWhatsNextTutorialCompleted(true);
  };

  return {
    showTutorial: whatsNextTutorialVisible,
    tutorialStep,
    tutorialSteps,
    handleNext,
    handleSkip: dismiss,
    handleComplete: dismiss,
  };
};
