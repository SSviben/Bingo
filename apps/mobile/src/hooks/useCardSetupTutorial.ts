import { RefObject, useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import type { TutorialStep } from '../components/common/HostTutorialOverlay';
import { useHostTutorialStore } from '../store';
import { measureRefTarget } from '../utils/measure-target';

const SHOW_DELAY = 500;

interface UseCardSetupTutorialProps {
  ready: boolean;
  boardContainerRef: RefObject<View | null>;
  firstCardRef: RefObject<View | null>;
  progressSectionRef: RefObject<View | null>;
  resetButtonRef: RefObject<View | null>;
}

export const useCardSetupTutorial = ({
  ready,
  boardContainerRef,
  firstCardRef,
  progressSectionRef,
  resetButtonRef,
}: UseCardSetupTutorialProps) => {
  const { completedCardSetupTutorial, setCardSetupTutorialCompleted, hasHydrated } =
    useHostTutorialStore();
  const [showTutorial, setShowTutorial] = useState(false);
  const [tutorialStep, setTutorialStep] = useState(0);

  useEffect(() => {
    if (!hasHydrated || completedCardSetupTutorial || !ready) {
      return;
    }
    const timer = setTimeout(() => setShowTutorial(true), SHOW_DELAY);
    return () => clearTimeout(timer);
  }, [hasHydrated, completedCardSetupTutorial, ready]);

  const tutorialSteps: TutorialStep[] = useMemo(
    () => [
      {
        id: 'card-selection',
        title: 'Build your Bingo board your way',
        description:
          'Choose from our ready-made cards or add your own with Custom Cards (Premium and Pro only).',
        measureTarget: measureRefTarget(boardContainerRef),
        tooltipPosition: 'bottom',
      },
      {
        id: 'add-cards',
        title: 'Tap to add cards',
        description:
          'Tap a card to add it to your board.\n\nWant the same card more than once? Just tap it again.',
        measureTarget: measureRefTarget(firstCardRef),
        tooltipPosition: 'right',
      },
      {
        id: 'card-counter',
        title: "You're building your board",
        description:
          "This counter shows how many cards you've added.\n\nYour board is ready when it's full.",
        measureTarget: measureRefTarget(progressSectionRef),
        tooltipPosition: 'bottom',
      },
      {
        id: 'reset',
        title: 'Need a fresh start?',
        description: 'Tap Reset to clear your board and rebuild it anytime.',
        measureTarget: measureRefTarget(resetButtonRef),
        tooltipPosition: 'top',
      },
    ],
    [boardContainerRef, firstCardRef, progressSectionRef, resetButtonRef]
  );

  const handleNext = () => {
    if (tutorialStep < tutorialSteps.length - 1) {
      setTutorialStep(tutorialStep + 1);
    }
  };

  const dismiss = () => {
    setShowTutorial(false);
    setCardSetupTutorialCompleted(true);
  };

  return {
    showTutorial,
    tutorialStep,
    tutorialSteps,
    handleNext,
    handleSkip: dismiss,
    handleComplete: dismiss,
  };
};
