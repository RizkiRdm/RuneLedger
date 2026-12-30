/**
 * End-to-end spotlight onboarding tour definitions and localStorage persistence helper.
 */

export type TourTabTarget = 'builder' | 'scenario' | 'results' | 'compare';

export interface OnboardingTourStep {
  id: string;
  selector: string;
  tab: TourTabTarget;
  title: string;
  body: string;
  placement: 'bottom' | 'top' | 'left' | 'right';
}

export const ONBOARDING_STORAGE_KEY = 'runledger_onboarding_v2_seen';

export const ONBOARDING_TOUR_STEPS: OnboardingTourStep[] = [
  {
    id: 'workspace-header',
    selector: '[data-tour="header-project"]',
    tab: 'builder',
    title: 'Manage local projects & backups',
    body: 'Everything saves automatically in your browser with no account needed. Switch templates, save manually, or export a JSON backup anytime.',
    placement: 'bottom',
  },
  {
    id: 'builder-canvas',
    selector: '[data-tour="builder-canvas"]',
    tab: 'builder',
    title: 'Design your business flow',
    body: 'Drag nodes on the interactive graph, snap them to the grid, zoom/pan, and wire ports between steps. On mobile, you get a clean card-list view automatically.',
    placement: 'top',
  },
  {
    id: 'builder-rules',
    selector: '[data-tour="builder-inspector"]',
    tab: 'builder',
    title: 'Edit numbers, rules & safety checks',
    body: 'Click any step to adjust inventory, capacity, or payment failure risk. Switch to Rules or Invariants for dropdown rules with plain-English previews.',
    placement: 'left',
  },
  {
    id: 'scenario-controls',
    selector: '[data-tour="scenario-assumptions"]',
    tab: 'scenario',
    title: 'Test "what-if" scenarios safely',
    body: 'Duplicate your baseline to try higher stock, launch/flash-sale demand waves, or a different random seed without changing your original model.',
    placement: 'top',
  },
  {
    id: 'run-button',
    selector: '[data-tour="header-run"]',
    tab: 'scenario',
    title: 'Run & watch the live animation',
    body: 'Clicking Run calculates exact results and animates order pulses node by node from the start. Adjust speed (1x / 2x / 4x), pause, or click Skip to jump straight to Results.',
    placement: 'bottom',
  },
  {
    id: 'results-compare',
    selector: '[data-tour="workspace-tabs"]',
    tab: 'compare',
    title: 'Read takeaways & compare options',
    body: 'Review plain-English summaries, spot broken rules immediately in Results, and compare Scenario A vs. B side by side with visual charts.',
    placement: 'bottom',
  },
];

export function hasSeenOnboardingTour(): boolean {
  try {
    return window.localStorage.getItem(ONBOARDING_STORAGE_KEY) === 'true';
  } catch {
    return true;
  }
}

export function markOnboardingTourSeen(): void {
  try {
    window.localStorage.setItem(ONBOARDING_STORAGE_KEY, 'true');
  } catch {
    // Ignore storage quota/privacy mode failures cleanly
  }
}

export function resetOnboardingTourSeen(): void {
  try {
    window.localStorage.removeItem(ONBOARDING_STORAGE_KEY);
  } catch {
    // Ignore storage failures cleanly
  }
}
