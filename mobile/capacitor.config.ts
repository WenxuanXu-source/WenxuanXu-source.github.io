import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'uk.wenxuanxu.bnknpages',
  appName: 'BnKnPages',
  webDir: '../dist',
  server: {
    androidScheme: 'https',
    appStartPath: '/admin/index.html',
  },
};

export default config;
