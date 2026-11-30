import { useState } from 'react';
import { updateProgress } from '../services';
import { playCompleteCardSound } from '../services/sound.service';
import { useChallengesStore } from '../store';
import { BingoCard } from '../types';
import { useToast } from './useToast';

interface UseBingoProgressProps {
  bingoCardsData: BingoCard[];
  setBingoCardsData: React.Dispatch<React.SetStateAction<BingoCard[]>>;
  isSetupMode: boolean;
  selectedWeek: number;
  currentWeek: number;
}

export const useBingoProgress = ({
  bingoCardsData,
  setBingoCardsData,
  isSetupMode,
  selectedWeek,
  currentWeek,
}: UseBingoProgressProps) => {
  const { selectedChallenge } = useChallengesStore();
  const { showToast } = useToast();
  const [showConfirmationModal, setShowConfirmationModal] = useState(false);
  const [showCelebrationModal, setShowCelebrationModal] = useState(false);
  const [showCardFullModal, setShowCardFullModal] = useState(false);
  const [pendingCardUpdate, setPendingCardUpdate] = useState<{
    cardId: number;
    status: string;
    previousStatus: 'mark' | 'unmark' | 'check' | undefined;
  } | null>(null);

  const handleClick = async (cardId: number, status?: string) => {
    if (!isSetupMode && selectedWeek < currentWeek) {
      return;
    }

    if (isSetupMode) {
      const currentTotal = bingoCardsData.reduce(
        (acc, card) => acc + card.count,
        0
      );
      const maxCount = selectedChallenge?.card_size || 24;

      if (currentTotal >= maxCount) {
        return;
      }

      const selectedCard = bingoCardsData[cardId];
      selectedCard.count++;
      const newTotal = currentTotal + 1;

      setBingoCardsData(prev =>
        prev.map(card => (card.id === selectedCard.id ? selectedCard : card))
      );

      if (newTotal >= maxCount) {
        setShowCardFullModal(true);
      }
    } else {
      const action = status || 'mark';
      const currentCardStatus = bingoCardsData[cardId]?.status;

      if (action === 'check' && currentCardStatus !== 'check') {
        const updatedCardData: BingoCard[] = bingoCardsData.map(
          (card, index) => {
            if (index === cardId) {
              return {
                ...card,
                status: 'check' as const,
              };
            }
            return card;
          }
        );

        const allCardsWillBeChecked = updatedCardData.every(
          card => card.status === 'check'
        );

        if (allCardsWillBeChecked) {
          setBingoCardsData(updatedCardData);
          setPendingCardUpdate({
            cardId,
            status: action,
            previousStatus: currentCardStatus,
          });
          setShowConfirmationModal(true);
          return;
        }
      }

      let current_progress: any;
      try {
        ({ current_progress } = await updateProgress(
          selectedChallenge?.id as string,
          cardId,
          action
        ));
      } catch (error) {
        showToast(
          error instanceof Error ? error.message : 'Could not update the card',
          'error'
        );
        return;
      }
      const _cardData = bingoCardsData.map((card, index) => {
        return {
          ...card,
          status:
            current_progress[index] === 'unmark' ||
            current_progress[index] === 'mark'
              ? current_progress[index]
              : Date.parse(current_progress[index])
              ? 'check'
              : 'unmark',
        };
      });
      setBingoCardsData(_cardData);
    }
  };

  const handleConfirmCompletion = async () => {
    if (!pendingCardUpdate) return;
    if (!isSetupMode && selectedWeek < currentWeek) return;

    try {
      const { current_progress } = await updateProgress(
        selectedChallenge?.id as string,
        pendingCardUpdate.cardId,
        pendingCardUpdate.status
      );
      const _cardData = bingoCardsData.map((card, index) => {
        return {
          ...card,
          status:
            current_progress[index] === 'unmark' ||
            current_progress[index] === 'mark'
              ? current_progress[index]
              : Date.parse(current_progress[index])
              ? 'check'
              : 'unmark',
        };
      });
      setBingoCardsData(_cardData);
      setPendingCardUpdate(null);
      setShowConfirmationModal(false);
      playCompleteCardSound();
      setShowCelebrationModal(true);
    } catch (error) {
      const _cardData: BingoCard[] = bingoCardsData.map((card, index) => {
        if (index === pendingCardUpdate.cardId) {
          return {
            ...card,
            status: pendingCardUpdate.previousStatus,
          };
        }
        return card;
      });
      setBingoCardsData(_cardData);
      setPendingCardUpdate(null);
      setShowConfirmationModal(false);
    }
  };

  const handleCancelCompletion = () => {
    if (!pendingCardUpdate) return;

    const _cardData: BingoCard[] = bingoCardsData.map((card, index) => {
      if (index === pendingCardUpdate.cardId) {
        return {
          ...card,
          status: pendingCardUpdate.previousStatus,
        };
      }
      return card;
    });
    setBingoCardsData(_cardData);
    setPendingCardUpdate(null);
    setShowConfirmationModal(false);
  };

  return {
    handleClick,
    showConfirmationModal,
    setShowConfirmationModal,
    showCelebrationModal,
    setShowCelebrationModal,
    showCardFullModal,
    setShowCardFullModal,
    handleConfirmCompletion,
    handleCancelCompletion,
  };
};
