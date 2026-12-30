import type { Config } from '@docusaurus/types';
import type * as Preset from '@docusaurus/preset-classic';

const config: Config = {
  title: 'Runledger Docs',
  tagline: 'Plain-English guides for local-first business simulation',
  url: 'https://docs.runledger.local',
  baseUrl: '/',
  onBrokenLinks: 'warn',
  markdown: {
    hooks: {
      onBrokenMarkdownLinks: 'warn',
    },
  },
  i18n: {
    defaultLocale: 'en',
    locales: ['en'],
  },
  presets: [
    [
      'classic',
      {
        docs: {
          routeBasePath: '/',
          sidebarPath: './sidebars.ts',
        },
        blog: false,
        theme: {
          customCss: './src/css/custom.css',
        },
      } satisfies Preset.Options,
    ],
  ],
  themeConfig: {
    navbar: {
      title: 'Runledger',
      items: [
        { type: 'docSidebar', sidebarId: 'docsSidebar', position: 'left', label: 'Guides' },
        { href: 'https://v2.tauri.app/', label: 'Tauri v2', position: 'right' },
      ],
    },
    footer: {
      style: 'light',
      copyright: 'Runledger v3.0 · Local-first documentation built with Docusaurus v3.',
    },
  } satisfies Preset.ThemeConfig,
};

export default config;
