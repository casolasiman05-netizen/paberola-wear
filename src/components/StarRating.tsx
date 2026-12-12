'use client';

import React, { useState } from 'react';

const RATING_LABELS: Record<number, string> = {
  1: '1 Star — Poor',
  2: '2 Stars — Fair',
  3: '3 Stars — Good',
  4: '4 Stars — Very Good',
  5: '5 Stars — Excellent',
};

/**
 * Interactive 1–5 star rating selector with hover preview and accessible labels.
 */
export function StarRating({
  value,
  onChange,
}: {
  value: number;
  onChange: (rating: number) => void;
}) {
  const [hoverValue, setHoverValue] = useState<number | null>(null);
  const activeValue = hoverValue ?? value;

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
      <div
        role="radiogroup"
        aria-label="Star rating"
        style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
        onMouseLeave={() => setHoverValue(null)}
      >
        {[1, 2, 3, 4, 5].map((star) => {
          const filled = star <= activeValue;
          return (
            <button
              key={star}
              type="button"
              role="radio"
              aria-checked={value === star}
              aria-label={`${star} ${star === 1 ? 'star' : 'stars'}`}
              onMouseEnter={() => setHoverValue(star)}
              onClick={() => onChange(star)}
              style={{
                background: 'none',
                border: 0,
                padding: 2,
                cursor: 'pointer',
                color: filled ? 'var(--gold)' : 'var(--line)',
                transition: 'transform 0.14s ease, color 0.14s ease',
                transform: hoverValue === star ? 'scale(1.16)' : 'scale(1)',
                display: 'inline-flex',
              }}
            >
              <svg
                width="24"
                height="24"
                viewBox="0 0 24 24"
                fill={filled ? 'currentColor' : 'none'}
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinejoin="round"
              >
                <path d="M12 2.5l2.9 5.88 6.49.94-4.7 4.58 1.11 6.46L12 17.3l-5.8 3.06 1.11-6.46-4.7-4.58 6.49-.94L12 2.5z" />
              </svg>
            </button>
          );
        })}
      </div>
      <span className="sm" style={{ fontSize: 12, fontWeight: 500, color: 'var(--ink)' }}>
        {RATING_LABELS[activeValue] || `${activeValue} Stars`}
      </span>
    </div>
  );
}
