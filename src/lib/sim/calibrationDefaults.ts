/**
 * The win model's calibration: its shape, and the defaults it starts from. Pure, so the model
 * (matchupOdds) and the swing engine (lib/live/swing) load under Node's own test runner; the fit
 * itself lives in calibration.ts.
 */

export interface Calibration {
  intercept: number;
  slope: number;
  sdBase: number;
  sdSlope: number;
  /** Multiplier on team variance, restoring same-game correlation. */
  inflation: number;
  /** Starter-weeks the fit rests on. Zero means the defaults are in use. */
  sample: number;
  /** Which season was measured, or null when defaulted. */
  season: string | null;
  source: 'league' | 'default';
}

/**
 * Defaults, fitted on 1,119 starter-weeks of a full PPR league.
 *
 * Deliberately conservative and only used until a league has a completed season
 * of its own. They encode two findings that hold broadly: projections are
 * compressed toward the middle, and their error grows far more slowly than the
 * projection itself, so spread is close to flat rather than proportional.
 */
export const DEFAULT_CALIBRATION: Calibration = {
  intercept: 2.035,
  slope: 0.799,
  sdBase: 4.81,
  sdSlope: 0.207,
  inflation: (25.9 / 24.6) ** 2,
  sample: 0,
  season: null,
  source: 'default',
};
