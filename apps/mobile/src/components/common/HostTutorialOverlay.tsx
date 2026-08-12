import React, { useEffect, useRef, useState } from 'react';
import {
  BackHandler,
  LayoutChangeEvent,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COLORS } from '../../theme/colors';
import {
  resolveTooltipPosition,
  TooltipPlacement,
  TooltipRect,
} from '../../utils/tooltip-position';
import {
  TUTORIAL_TOOLTIP_WIDTH,
  TutorialTooltipCard,
} from './TutorialTooltipCard';

const ESTIMATED_TOOLTIP_HEIGHT = 200;
const SPOTLIGHT_PADDING = 8;
const MEASURE_TIMEOUT = 400;

export interface TutorialStep {
  id: string;
  title: string;
  description: string;
  measureTarget: (callback: (layout: TooltipRect) => void) => void;
  tooltipPosition?: TooltipPlacement;
}

interface HostTutorialOverlayProps {
  visible: boolean;
  steps: TutorialStep[];
  currentStep: number;
  onNext: () => void;
  onSkip: () => void;
  onComplete: () => void;
}

export const HostTutorialOverlay: React.FC<HostTutorialOverlayProps> = ({
  visible,
  steps,
  currentStep,
  onNext,
  onSkip,
  onComplete,
}) => {
  const [targetLayout, setTargetLayout] = useState<TooltipRect | null>(null);
  const [tooltipHeight, setTooltipHeight] = useState<number | null>(null);
  const [frame, setFrame] = useState<TooltipRect | null>(null);
  const [measureTimedOut, setMeasureTimedOut] = useState(false);

  const window = useWindowDimensions();
  const insets = useSafeAreaInsets();

  const rootRef = useRef<View>(null);
  const step = steps[currentStep];
  const stepRef = useRef(step);
  stepRef.current = step;
  const onSkipRef = useRef(onSkip);
  onSkipRef.current = onSkip;

  const isLastStep = currentStep === steps.length - 1;

  useEffect(() => {
    const activeStep = stepRef.current;
    if (!visible || !activeStep) {
      return;
    }

    let cancelled = false;
    setTargetLayout(null);
    setMeasureTimedOut(false);

    activeStep.measureTarget(layout => {
      if (!cancelled && layout.width > 0 && layout.height > 0) {
        setTargetLayout(layout);
      }
    });

    const timer = setTimeout(() => {
      if (!cancelled) {
        setMeasureTimedOut(true);
      }
    }, MEASURE_TIMEOUT);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [visible, currentStep, window.width, window.height]);

  useEffect(() => {
    if (!visible) {
      return;
    }
    const subscription = BackHandler.addEventListener(
      'hardwareBackPress',
      () => {
        onSkipRef.current();
        return true;
      }
    );
    return () => subscription.remove();
  }, [visible]);

  if (!visible || !step) {
    return null;
  }

  const handleRootLayout = () => {
    rootRef.current?.measureInWindow((x, y, width, height) => {
      if (width > 0 && height > 0) {
        setFrame(current =>
          current?.x === x &&
          current?.y === y &&
          current?.width === width &&
          current?.height === height
            ? current
            : { x, y, width, height }
        );
      }
    });
  };

  const handleTooltipLayout = (event: LayoutChangeEvent) => {
    const measured = Math.round(event.nativeEvent.layout.height);
    if (measured > 0 && measured !== tooltipHeight) {
      setTooltipHeight(measured);
    }
  };

  const originX = frame?.x ?? 0;
  const originY = frame?.y ?? 0;
  const boxWidth = frame?.width ?? window.width;
  const boxHeight = frame?.height ?? window.height;

  const localTarget = targetLayout && {
    ...targetLayout,
    x: targetLayout.x - originX,
    y: targetLayout.y - originY,
  };

  const position = resolveTooltipPosition({
    target: localTarget ?? null,
    tooltip: {
      width: TUTORIAL_TOOLTIP_WIDTH,
      height: tooltipHeight ?? ESTIMATED_TOOLTIP_HEIGHT,
    },
    screen: { width: boxWidth, height: boxHeight },
    insets: {
      top: Math.max(0, insets.top - originY),
      bottom: Math.max(
        0,
        originY + boxHeight - (window.height - insets.bottom)
      ),
      left: Math.max(0, insets.left - originX),
      right: Math.max(0, originX + boxWidth - (window.width - insets.right)),
    },
    placement: step.tooltipPosition,
  });

  const positioned =
    frame !== null &&
    tooltipHeight !== null &&
    (!!targetLayout || measureTimedOut);

  return (
    <View
      ref={rootRef}
      collapsable={false}
      style={styles.overlay}
      pointerEvents="box-none"
      onLayout={handleRootLayout}
    >
      <View style={styles.dimmedBackground} pointerEvents="auto" />

      {localTarget && positioned && (
        <View
          pointerEvents="none"
          style={[
            styles.spotlight,
            {
              left: localTarget.x - SPOTLIGHT_PADDING,
              top: localTarget.y - SPOTLIGHT_PADDING,
              width: localTarget.width + SPOTLIGHT_PADDING * 2,
              height: localTarget.height + SPOTLIGHT_PADDING * 2,
            },
          ]}
        />
      )}

      <TutorialTooltipCard
        title={step.title}
        description={step.description}
        primaryLabel={isLastStep ? 'Got it' : 'Next'}
        hidden={!positioned}
        style={{ left: position.x, top: position.y }}
        onLayout={handleTooltipLayout}
        onSkip={onSkip}
        onPrimary={isLastStep ? onComplete : onNext}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 1000,
    elevation: 30,
  },
  dimmedBackground: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
  },
  spotlight: {
    position: 'absolute',
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    borderWidth: 3,
    borderColor: COLORS.primary.white,
    borderRadius: 16,
  },
});
