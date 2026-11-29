import { describe, expect, it } from 'vitest';
import {
  formatBytes,
  formatCurrency,
  formatDurationMs,
  formatPercent,
} from './formatters';

describe('formatters', () => {
  it('formats byte sizes across units', () => {
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(1536)).toBe('1.5 KB');
    expect(formatBytes(10 * 1024 * 1024)).toBe('10 MB');
  });

  it('formats currencies and missing amounts cleanly', () => {
    expect(formatCurrency(1250.5, 'USD')).toBe('1,250.50 USD');
    expect(formatCurrency(null, 'USD')).toBe('—');
  });

  it('formats durations and confidence percentages', () => {
    expect(formatDurationMs(450)).toBe('450 ms');
    expect(formatDurationMs(2350)).toBe('2.35 s');
    expect(formatDurationMs(null)).toBe('—');
    expect(formatPercent(0.944)).toBe('94%');
  });
});
