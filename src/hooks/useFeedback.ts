'use client';

import { useCallback, useState } from 'react';
import { getPlatform } from '@/lib/pwa';
import type { Locale } from '@/lib/content';

type Status = 'idle' | 'submitting' | 'submitted' | 'error';

export function useFeedback(locale: Locale, page: string) {
  const [isOpen, setIsOpen] = useState(false);
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [status, setStatus] = useState<Status>('idle');

  const open = useCallback(() => {
    setStatus('idle');
    setRating(0);
    setComment('');
    setIsOpen(true);
  }, []);

  const close = useCallback(() => {
    setIsOpen(false);
  }, []);

  const submit = useCallback(async () => {
    if (rating < 1) return;
    setStatus('submitting');
    try {
      const res = await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rating,
          comment,
          locale,
          platform: getPlatform(),
          page,
        }),
      });
      if (!res.ok) throw new Error('request failed');
      setStatus('submitted');
      setTimeout(() => setIsOpen(false), 1200);
    } catch {
      setStatus('error');
    }
  }, [rating, comment, locale, page]);

  return {
    isOpen,
    rating,
    setRating,
    comment,
    setComment,
    status,
    open,
    close,
    submit,
  };
}
