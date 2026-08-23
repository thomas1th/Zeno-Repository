'use client';

import { useLocale } from '@/lib/LocaleContext';

interface FeedbackSheetProps {
  isOpen: boolean;
  rating: number;
  comment: string;
  status: 'idle' | 'submitting' | 'submitted' | 'error';
  onRatingChange: (rating: number) => void;
  onCommentChange: (comment: string) => void;
  onSubmit: () => void;
  onClose: () => void;
}

export default function FeedbackSheet({
  isOpen,
  rating,
  comment,
  status,
  onRatingChange,
  onCommentChange,
  onSubmit,
  onClose,
}: FeedbackSheetProps) {
  const { t } = useLocale();
  const { feedback } = t;

  if (!isOpen) return null;

  const handleBackdropClick = (e: React.MouseEvent) => {
    if (e.target === e.currentTarget) onClose();
  };

  const isSubmitting = status === 'submitting';
  const isSubmitted = status === 'submitted';

  return (
    <div className="sheet-backdrop" onClick={handleBackdropClick} role="presentation">
      <div className="sheet" role="dialog" aria-modal="true" aria-labelledby="feedbackSheetTitle">
        <button className="sheet-handle" aria-label={feedback.dismiss} type="button" onClick={onClose}></button>
        <h2 id="feedbackSheetTitle" className="sheet-title">
          {feedback.title}
        </h2>

        {isSubmitted ? (
          <p className="feedback-submitted">{feedback.submitted}</p>
        ) : (
          <>
            <div className="feedback-stars" role="radiogroup" aria-label={feedback.ratingLabel}>
              {[1, 2, 3, 4, 5].map((value) => (
                <button
                  key={value}
                  type="button"
                  className={`feedback-star${value <= rating ? ' feedback-star--active' : ''}`}
                  role="radio"
                  aria-checked={value === rating}
                  aria-label={`${value}/5`}
                  onClick={() => onRatingChange(value)}
                >
                  <svg width="28" height="28" viewBox="0 0 24 24" fill={value <= rating ? 'currentColor' : 'none'} xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
                    <path d="M12 2.5l2.9 6 6.6.9-4.8 4.7 1.1 6.6L12 17.6 6.2 20.7l1.1-6.6-4.8-4.7 6.6-.9L12 2.5z" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
                  </svg>
                </button>
              ))}
            </div>

            <textarea
              className="feedback-textarea"
              placeholder={feedback.commentPlaceholder}
              value={comment}
              onChange={(e) => onCommentChange(e.target.value)}
              maxLength={1000}
              rows={3}
            />

            {status === 'error' && <p className="feedback-error">{feedback.failed}</p>}

            <button
              className="btn btn-primary sheet-close"
              type="button"
              onClick={onSubmit}
              disabled={rating < 1 || isSubmitting}
            >
              {isSubmitting ? feedback.submitting : feedback.submit}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
