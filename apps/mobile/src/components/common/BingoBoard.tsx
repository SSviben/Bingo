import React, { useMemo, useState } from 'react';
import {
  LayoutChangeEvent,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { COLORS } from '../../theme/colors';
import { FONTS } from '../../theme/fonts';
import { BingoCard as BingoCardType } from '../../types/bingo.type';
import { BINGO_CARD_SIZE, BingoCard } from './BingoCard';

const COLUMNS = 4;
const COLUMN_GAP = 12;
const BOARD_PADDING = 12;
const BOARD_CHROME = BOARD_PADDING * 2 + COLUMN_GAP * (COLUMNS - 1);
const MAX_BOARD_WIDTH = BINGO_CARD_SIZE * COLUMNS + BOARD_CHROME;

const cardSizeFor = (boardWidth: number) =>
  Math.min(
    BINGO_CARD_SIZE,
    Math.floor((Math.min(boardWidth, MAX_BOARD_WIDTH) - BOARD_CHROME) / COLUMNS)
  );

interface BingoRowProps {
  mode: string;
  cards: BingoCardType[];
  rowIndex: number;
  cardSize: number;
  handleClick: (cardId: number, status?: string) => void;
  firstCardRef?: React.RefObject<View | null>;
  allCardsChecked?: boolean;
  onAllCardsCheckedClick?: () => void;
  disabled?: boolean;
}

const BingoRow = ({
  mode,
  cards,
  rowIndex,
  cardSize,
  handleClick,
  firstCardRef,
  allCardsChecked = false,
  onAllCardsCheckedClick,
  disabled = false,
}: BingoRowProps) => {
  const renderEmptySpace = (key: string) => (
    <View key={key} style={{ width: cardSize, height: cardSize }} />
  );

  const emptySpaces = COLUMNS - cards.length;
  const emptySpaceElements = Array.from({ length: emptySpaces }, (_, index) =>
    renderEmptySpace(`empty-${rowIndex}-${index}`)
  );

  return (
    <View key={`row-${rowIndex}`} style={styles.row}>
      {cards.map((card, index) => {
        const isFirstCard = rowIndex === 0 && index === 0;
        return (
          <View
            key={`${card.id}-${index}`}
            ref={isFirstCard ? firstCardRef : undefined}
            collapsable={isFirstCard ? false : undefined}
          >
            <BingoCard
              color={card.color}
              font_color={card.font_color}
              font_name={card.font_name}
              name={card.name}
              count={card.count}
              mode={mode === 'setup' ? 'setup' : card.status}
              handleClick={(status?: string) =>
                handleClick(rowIndex * COLUMNS + index, status)
              }
              allCardsChecked={allCardsChecked}
              onAllCardsCheckedClick={onAllCardsCheckedClick}
              disabled={disabled}
              size={cardSize}
            />
          </View>
        );
      })}
      {emptySpaceElements}
    </View>
  );
};

interface BingoBoardProps {
  bingoCardsData: BingoCardType[];
  mode: 'setup' | 'play';
  totalCount: number;
  handleClick: (cardId: number, status?: string) => void;
  progressSectionRef?: React.RefObject<View | null>;
  firstCardRef?: React.RefObject<View | null>;
  boardContainerRef?: React.RefObject<View | null>;
  allCardsChecked?: boolean;
  onAllCardsCheckedClick?: () => void;
  disabled?: boolean;
}

export const BingoBoard: React.FC<BingoBoardProps> = ({
  bingoCardsData,
  mode,
  totalCount,
  handleClick,
  progressSectionRef,
  firstCardRef,
  boardContainerRef,
  allCardsChecked = false,
  onAllCardsCheckedClick,
  disabled = false,
}) => {
  const selectedCount = useMemo(
    () =>
      mode === 'setup'
        ? bingoCardsData.reduce((acc, card) => acc + card.count, 0)
        : bingoCardsData.filter(card => card.status === 'check').length,
    [bingoCardsData, mode]
  );
  const progressPercentage = useMemo(
    () => (totalCount > 0 ? (selectedCount / totalCount) * 100 : 0),
    [selectedCount, totalCount]
  );

  const totalRows = useMemo(
    () => Math.ceil(bingoCardsData.length / COLUMNS),
    [bingoCardsData]
  );

  const { width: windowWidth } = useWindowDimensions();
  const [boardWidth, setBoardWidth] = useState<number | null>(null);
  const cardSize = cardSizeFor(boardWidth ?? windowWidth);
  const handleLayout = (event: LayoutChangeEvent) =>
    setBoardWidth(event.nativeEvent.layout.width);

  return (
    <View
      ref={boardContainerRef}
      collapsable={false}
      style={styles.gridContainer}
      onLayout={handleLayout}
    >
      <View
        ref={progressSectionRef}
        collapsable={false}
        style={styles.progressSection}
      >
        <Text style={styles.progressText}>
          {selectedCount} of {totalCount} tasks{' '}
          {mode === 'setup' ? 'selected' : 'done'}
        </Text>
        <View style={styles.progressBarBackground}>
          <View
            style={[
              styles.progressBarFill,
              { width: `${progressPercentage}%` },
            ]}
          />
        </View>
      </View>
      <View style={styles.gridContent}>
        {Array.from({ length: totalRows }, (_, rowIndex) => {
          const startIndex = rowIndex * COLUMNS;
          const endIndex = startIndex + COLUMNS;
          const rowCards = bingoCardsData.slice(startIndex, endIndex);
          return (
            <BingoRow
              key={rowIndex}
              mode={mode}
              cards={rowCards}
              rowIndex={rowIndex}
              cardSize={cardSize}
              handleClick={handleClick}
              firstCardRef={rowIndex === 0 ? firstCardRef : undefined}
              allCardsChecked={allCardsChecked}
              onAllCardsCheckedClick={onAllCardsCheckedClick}
              disabled={disabled}
            />
          );
        })}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  gridContainer: {
    backgroundColor: 'white',
    width: '100%',
    maxWidth: MAX_BOARD_WIDTH,
    padding: BOARD_PADDING,
    borderRadius: 16,
  },
  gridContent: {
    gap: 10,
  },
  progressSection: {
    marginBottom: 12,
  },
  progressText: {
    fontSize: 13,
    color: COLORS.primary.blue,
    fontFamily: FONTS.family.poppinsMedium,
    marginBottom: 8,
  },
  progressBarBackground: {
    width: '100%',
    height: 6,
    backgroundColor: COLORS.gray.lightMedium,
    borderRadius: 3,
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    backgroundColor: COLORS.primary.green,
    borderRadius: 3,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: COLUMN_GAP,
  },
});
