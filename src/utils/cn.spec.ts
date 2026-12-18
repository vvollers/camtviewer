import { describe, expect, it } from 'vitest';
import { cn } from './cn';

describe('cn', () => {
  it('merges conditional classes and resolves conflicting Tailwind utilities', () => {
    expect(cn('px-3 py-2 text-sm', false && 'hidden', 'px-4')).toBe('py-2 text-sm px-4');
  });
});
