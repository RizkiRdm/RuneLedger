import type { SidebarsConfig } from '@docusaurus/plugin-content-docs';

const sidebars: SidebarsConfig = {
  docsSidebar: [
    'intro',
    {
      type: 'category',
      label: 'Using Runledger',
      items: [
        'guided-flow',
        'model-builder',
        'animation-playback',
        'results-and-rule-breaks',
        'mobile-experience',
      ],
    },
    {
      type: 'category',
      label: 'Data, Desktop & Updates',
      items: [
        'storage-and-backups',
        'desktop-install',
        'auto-updates',
        'reproducibility-and-limits',
      ],
    },
  ],
};

export default sidebars;
