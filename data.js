// Starting setup for a brand-new install: projects and categories only.
// Your own parts come from a backup file (Backup -> Restore from file)
// or are added in the app. Changing this file never touches a phone's saved data.
window.BENCH_SEED = {
  version: 1,
  projects: [
    { id: 'dog', name: 'Robot dog', goal: 'Print the first leg' },
    { id: 'duck', name: 'Duck', goal: '' },
    { id: 'inno', name: 'Inno', goal: '' }
  ],
  categories: ['Actuators', 'Electronics', 'Power', 'Fasteners', 'Filament', 'Tools'],
  items: []
};
