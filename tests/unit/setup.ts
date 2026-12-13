import { afterEach } from 'vitest';
import { cleanup } from '@testing-library/react';

// Polyfill SVGSVGElement.suspendRedraw / unsuspendRedraw for happy-dom so real JSXGraph SVG renderer runs unmodified
if (typeof SVGSVGElement !== 'undefined') {
  const proto = SVGSVGElement.prototype as unknown as {
    suspendRedraw?: (maxWaitMilliseconds: number) => number;
    unsuspendRedraw?: (suspendHandleID: number) => void;
    unsuspendRedrawAll?: () => void;
  };
  if (typeof proto.suspendRedraw !== 'function') {
    proto.suspendRedraw = () => 0;
  }
  if (typeof proto.unsuspendRedraw !== 'function') {
    proto.unsuspendRedraw = () => {};
  }
  if (typeof proto.unsuspendRedrawAll !== 'function') {
    proto.unsuspendRedrawAll = () => {};
  }
}

afterEach(() => {
  cleanup();
});
