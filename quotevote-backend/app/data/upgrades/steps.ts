import type { UpgradeStep } from '~/types/databaseUpgrades';

/**
 * Every database upgrade step, in version order (#879). See docs/backend/database-upgrades.md.
 *
 * To add one for a release: append `{ version: <last + 1>, release, name, run }`. Never edit,
 * reorder or remove a step once it has shipped; instances may have run it already.
 */
export const UPGRADE_STEPS: readonly UpgradeStep[] = [
  {
    version: 1,
    release: '2.0.0',
    name: 'Quote.Vote 2.0 baseline',
    // Marks the database as following the 2.0 schema, for upgraded and new instances alike. It
    // changes no data: indexes are built by `setup indexes`, and 2.0 reads data written by the
    // first version as it is. Later steps start from here.
    run: async ({ log }) => {
      log('  The database follows the Quote.Vote 2.0 schema. No data changes.');
    },
  },
];
