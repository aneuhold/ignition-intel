import { describe, expect, it } from 'vitest';
import courseNumberService from './CourseNumber.service';

describe('CourseNumberService', () => {
  it('pads the course number to two digits', () => {
    expect(courseNumberService.number(0)).toBe('01');
    expect(courseNumberService.number(11)).toBe('12');
  });

  it('builds an evidence number from the position and significant slug words', () => {
    expect(courseNumberService.evidence('cognitive-bias-in-fire-investigation', 2)).toBe(
      'II-03-CBFI'
    );
  });

  it('caps the initials and drops the suffix when there are none', () => {
    expect(courseNumberService.evidence('a-b-c-d-e-f', 0)).toBe('II-01-BCDE');
    expect(courseNumberService.evidence('the', 0)).toBe('II-01');
  });
});
