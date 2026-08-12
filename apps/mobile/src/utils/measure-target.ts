import type { RefObject } from 'react';
import { TooltipRect } from './tooltip-position';

interface Measurable {
  measureInWindow: (
    callback: (x: number, y: number, width: number, height: number) => void
  ) => void;
}

export const measureRefTarget =
  (ref: RefObject<Measurable | null> | undefined) =>
  (callback: (layout: TooltipRect) => void) => {
    ref?.current?.measureInWindow((x, y, width, height) => {
      callback({ x, y, width, height });
    });
  };
