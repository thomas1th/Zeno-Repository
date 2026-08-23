'use client';

import { useLocale } from '@/lib/LocaleContext';
import type { GenderFilterValue } from '@/types';

interface GenderFilterProps {
  value: GenderFilterValue;
  onChange: (value: GenderFilterValue) => void;
  disabled?: boolean;
}

const OPTIONS: { value: GenderFilterValue; labelKey: 'all' | 'men' | 'women' }[] = [
  { value: 'all', labelKey: 'all' },
  { value: 'men', labelKey: 'men' },
  { value: 'women', labelKey: 'women' },
];

export default function GenderFilter({ value, onChange, disabled }: GenderFilterProps) {
  const { t } = useLocale();
  const { filters } = t;

  return (
    <div className="gender-filter" role="group" aria-label={filters.label}>
      <span className="gender-filter-label">{filters.label}</span>
      <div className="gender-filter-chips">
        {OPTIONS.map((opt) => (
          <button
            key={opt.value}
            type="button"
            className={`chip ${value === opt.value ? 'chip-active' : ''}`}
            onClick={() => onChange(opt.value)}
            disabled={disabled}
            aria-pressed={value === opt.value}
          >
            {filters[opt.labelKey]}
          </button>
        ))}
      </div>
    </div>
  );
}