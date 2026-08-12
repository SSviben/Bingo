export type TooltipPlacement = 'top' | 'bottom' | 'left' | 'right';

export interface TooltipRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface TooltipSize {
  width: number;
  height: number;
}

export interface TooltipInsets {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

interface ResolveTooltipPositionArgs {
  target: TooltipRect | null;
  tooltip: TooltipSize;
  screen: TooltipSize;
  insets: TooltipInsets;
  placement?: TooltipPlacement;
  padding?: number;
  gap?: number;
}

export interface ResolvedTooltipPosition {
  x: number;
  y: number;
  placement: TooltipPlacement;
}

export const TOOLTIP_EDGE_PADDING = 16;
export const TOOLTIP_TARGET_GAP = 20;

const clamp = (value: number, min: number, max: number) =>
  min > max ? min : Math.min(Math.max(value, min), max);

export const resolveTooltipPosition = ({
  target,
  tooltip,
  screen,
  insets,
  placement = 'bottom',
  padding = TOOLTIP_EDGE_PADDING,
  gap = TOOLTIP_TARGET_GAP,
}: ResolveTooltipPositionArgs): ResolvedTooltipPosition => {
  const minX = insets.left + padding;
  const maxX = screen.width - insets.right - padding - tooltip.width;
  const minY = insets.top + padding;
  const maxY = screen.height - insets.bottom - padding - tooltip.height;

  if (!target) {
    return {
      x: clamp((screen.width - tooltip.width) / 2, minX, maxX),
      y: clamp((screen.height - tooltip.height) / 2, minY, maxY),
      placement,
    };
  }

  const below = target.y + target.height + gap;
  const above = target.y - tooltip.height - gap;
  const after = target.x + target.width + gap;
  const before = target.x - tooltip.width - gap;

  const vertical = (side: TooltipPlacement): ResolvedTooltipPosition => ({
    x: clamp(target.x + target.width / 2 - tooltip.width / 2, minX, maxX),
    y: clamp(side === 'bottom' ? below : above, minY, maxY),
    placement: side,
  });

  const horizontal = (side: TooltipPlacement): ResolvedTooltipPosition => ({
    x: clamp(side === 'right' ? after : before, minX, maxX),
    y: clamp(target.y + target.height / 2 - tooltip.height / 2, minY, maxY),
    placement: side,
  });

  const fits: Record<TooltipPlacement, boolean> = {
    bottom: below <= maxY,
    top: above >= minY,
    right: after <= maxX,
    left: before >= minX,
  };

  if (placement === 'bottom' || placement === 'top') {
    if (fits[placement]) {
      return vertical(placement);
    }
    const flippedSide = placement === 'bottom' ? 'top' : 'bottom';
    return vertical(fits[flippedSide] ? flippedSide : placement);
  }

  if (fits[placement]) {
    return horizontal(placement);
  }
  const flipped = placement === 'right' ? 'left' : 'right';
  if (fits[flipped]) {
    return horizontal(flipped);
  }
  return vertical(fits.bottom ? 'bottom' : 'top');
};
