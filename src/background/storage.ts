import { mutateSettings } from './settingsCoordinator';

export const incrementScreenshotCount = async (amount = 1) => {
  try {
    await mutateSettings({ type: 'incrementScreenshotCount', amount });
  } catch (error) {
    console.error('Failed to increment screenshot count:', error);
  }
};
