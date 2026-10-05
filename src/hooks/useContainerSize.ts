/**
 * Observa o tamanho real de um container no DOM, para que os canvas do Konva
 * (que exigem width/height em pixels) acompanhem o layout responsivo.
 */
import { useEffect, useRef, useState } from 'react';

export interface ContainerSize {
  width: number;
  height: number;
}

export function useContainerSize<T extends HTMLElement>(
  fallback: ContainerSize = { width: 800, height: 520 },
) {
  const ref = useRef<T | null>(null);
  const [size, setSize] = useState<ContainerSize>(fallback);

  useEffect(() => {
    const element = ref.current;
    if (!element) return undefined;

    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const { width, height } = entry.contentRect;
      setSize({ width: Math.max(width, 320), height: Math.max(height, 360) });
    });

    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return { ref, size };
}
