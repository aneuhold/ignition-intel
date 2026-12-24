import { describe, expect, it } from 'vitest';
import navigationService from './Navigation.service';

describe('NavigationService', () => {
  describe('isCurrent', () => {
    it('matches the page itself, with or without the built .html extension', () => {
      expect(navigationService.isCurrent('/about', '/about')).toBe(true);
      expect(navigationService.isCurrent('/about', '/about.html')).toBe(true);
    });

    it('matches pages nested under it', () => {
      expect(navigationService.isCurrent('/courses', '/courses/scene-documentation')).toBe(true);
    });

    it('does not match a page that only shares a prefix', () => {
      expect(navigationService.isCurrent('/courses', '/courses-archive')).toBe(false);
    });
  });
});
