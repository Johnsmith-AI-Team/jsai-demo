import { describe, expect, it } from 'vitest';
import { cn } from './cn';

describe('cn', () => {
  it('joins conditional classes and merges Tailwind conflicts', () => {
    expect(cn('px-4', false && 'hidden', undefined, 'px-2', 'text-sm')).toBe('px-2 text-sm');
  });
});
