import { formatUpgradeResult, planUpgrade, validateSteps } from '~/data/utils/databaseUpgrade';
import { UPGRADE_STEPS } from '~/data/upgrades/steps';
import type { UpgradeStep } from '~/types/databaseUpgrades';

const step = (version: number, name = `step ${version}`): UpgradeStep => ({
  version,
  release: '2.1.0',
  name,
  run: async () => undefined,
});

describe('database upgrade steps (#879)', () => {
  it('ships steps numbered 1, 2, 3, ... starting with the 2.0 baseline', () => {
    expect(() => validateSteps(UPGRADE_STEPS)).not.toThrow();
    expect(UPGRADE_STEPS[0]).toMatchObject({
      version: 1,
      release: '2.0.0',
      name: 'Quote.Vote 2.0 baseline',
    });
  });

  it('refuses a gap or a repeated version', () => {
    expect(() => validateSteps([step(1), step(3)])).toThrow('has version 3; expected 2');
    expect(() => validateSteps([step(1), step(1)])).toThrow('has version 1; expected 2');
    expect(() => validateSteps([step(0)])).toThrow('expected 1');
  });

  it('plans only the steps after the current version', () => {
    const steps = [step(1), step(2), step(3)];
    expect(planUpgrade(0, steps).pending.map((s) => s.version)).toEqual([1, 2, 3]);
    expect(planUpgrade(2, steps).pending.map((s) => s.version)).toEqual([3]);
    expect(planUpgrade(3, steps).pending).toEqual([]);
  });

  it('refuses a database newer than the release', () => {
    expect(() => planUpgrade(2, [step(1)])).toThrow(
      'The database is at version 2, newer than this release knows (1).'
    );
  });

  it('describes a dry run, a finished upgrade and an up-to-date database', () => {
    const steps = [step(1, 'Baseline'), step(2, 'Solid links')];
    const plan = planUpgrade(0, steps);
    expect(formatUpgradeResult({ ...plan, applied: [], dryRun: true })).toEqual([
      'Database version: 0 (none recorded yet)',
      'This release: version 2',
      'Would run:',
      '  1. Baseline (2.1.0)',
      '  2. Solid links (2.1.0)',
      'Report only. Run with --apply to upgrade.',
    ]);
    expect(formatUpgradeResult({ ...plan, applied: steps, dryRun: false })).toEqual([
      'Database version: 0 before, 2 now',
      'This release: version 2',
      'Upgraded to version 2: 2 step(s) applied.',
    ]);
    expect(formatUpgradeResult({ ...planUpgrade(2, steps), applied: [], dryRun: false })).toContain(
      'Up to date. Nothing to run.'
    );
  });
});
