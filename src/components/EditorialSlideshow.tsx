'use client';

import React, { useEffect, useState } from 'react';
import Image from 'next/image';

export interface EditorialSlide {
  src: string;
  alt: string;
}

export function EditorialSlideshow({
  slides,
  intervalMs = 4500,
  className = '',
  style,
}: {
  slides: EditorialSlide[];
  intervalMs?: number;
  className?: string;
  style?: React.CSSProperties;
}) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (slides.length <= 1 || paused) return;
    const timer = setInterval(() => {
      setIndex((prev) => (prev + 1) % slides.length);
    }, intervalMs);
    return () => clearInterval(timer);
  }, [slides.length, intervalMs, paused]);

  if (slides.length === 0) return null;

  return (
    <div
      className={className}
      style={{
        position: 'relative',
        overflow: 'hidden',
        padding: 0,
        ...style,
      }}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      {slides.map((slide, idx) => (
        <Image
          key={slide.src}
          src={slide.src}
          alt={slide.alt}
          fill
          sizes="(max-width: 980px) 100vw, 50vw"
          priority={idx === 0}
          style={{
            objectFit: 'cover',
            opacity: index === idx ? 1 : 0,
            transition: 'opacity 0.75s cubic-bezier(0.22, 1, 0.36, 1)',
            pointerEvents: 'none',
          }}
        />
      ))}

      {slides.length > 1 && (
        <div
          style={{
            position: 'absolute',
            left: '50%',
            bottom: 14,
            transform: 'translateX(-50%)',
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            padding: '6px 10px',
            borderRadius: 99,
            background: 'rgba(24, 19, 16, 0.42)',
            backdropFilter: 'blur(4px)',
            zIndex: 2,
          }}
        >
          {slides.map((s, idx) => (
            <button
              key={s.src}
              type="button"
              aria-label={`Show slide ${idx + 1}`}
              onClick={() => setIndex(idx)}
              style={{
                width: index === idx ? 20 : 7,
                height: 7,
                borderRadius: 99,
                border: 0,
                padding: 0,
                cursor: 'pointer',
                background: index === idx ? '#faf7f3' : 'rgba(250, 247, 243, 0.45)',
                transition: 'width 0.25s ease, background 0.25s ease',
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
}
