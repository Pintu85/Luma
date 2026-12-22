import { useEffect, useRef, type RefObject } from 'react';

/** Calls the handler when a pointer press lands outside the returned element. */
export function useClickOutside<T extends HTMLElement>(onOutside: () => void): RefObject<T | null> {
  const ref = useRef<T | null>(null);

  useEffect(() => {
    const handlePointer = (event: PointerEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) {
        onOutside();
      }
    };
    document.addEventListener('pointerdown', handlePointer);
    return () => document.removeEventListener('pointerdown', handlePointer);
  }, [onOutside]);

  return ref;
}
