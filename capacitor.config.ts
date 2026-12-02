import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.juv4uk.naturaltuner',
  appName: 'Natural Tuner',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
};

export default config;
