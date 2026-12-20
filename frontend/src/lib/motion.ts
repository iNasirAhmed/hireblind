import { useEffect, useRef, useState } from 'react';

const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** True once the element has scrolled into view. It stays true, so an entrance plays only once. */
export function useInView<T extends Element>(threshold = 0.25) {
  const ref = useRef<T>(null);
  // Without the observer there is nothing to wait for, so content counts as visible from the start.
  const [inView, setInView] = useState(() => typeof IntersectionObserver === 'undefined');

  useEffect(() => {
    const element = ref.current;
    if (!element || inView) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) setInView(true);
      },
      { threshold },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [inView, threshold]);

  return [ref, inView] as const;
}

/**
 * Counts from zero up to a number when `active` turns true, easing out at the end.
 * People who ask for reduced motion get the final number straight away.
 */
export function useCountUp(target: number | null | undefined, active = true, duration = 900) {
  const [value, setValue] = useState(0);
  const [reduced] = useState(prefersReducedMotion);

  useEffect(() => {
    if (target == null || !active || reduced) return;
    let frame = 0;
    const started = performance.now();
    const step = (now: number) => {
      const progress = Math.min(1, (now - started) / duration);
      setValue(target * (1 - (1 - progress) ** 3));
      if (progress < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [target, active, duration, reduced]);

  if (target == null) return null;
  return reduced && active ? target : value;
}
