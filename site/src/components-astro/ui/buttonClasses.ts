const base =
  'group inline-flex items-center justify-center gap-3 px-5 py-3.5 font-display text-sm font-bold tracking-[0.1em] uppercase transition-colors duration-(--duration-snap) ease-soft focus-visible:outline-2 focus-visible:outline-offset-4';

/**
 * Classes for anything that looks like a button. `primary` is the gold fill for the main
 * action on a page, `secondary` a gold hairline outline, and `ink` the main action on paper.
 */
export const buttonClasses = {
  primary: `${base} bg-primary text-primary-foreground hover:bg-foreground focus-visible:outline-primary`,
  secondary: `${base} border border-primary/70 bg-background text-primary hover:border-foreground hover:text-foreground focus-visible:outline-primary`,
  ink: `${base} bg-primary-foreground text-foreground hover:bg-primary-foreground/85 focus-visible:outline-primary-foreground`
};
