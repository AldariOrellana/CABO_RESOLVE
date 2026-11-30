import * as SplashScreen from 'expo-splash-screen';

import { AnimatedSplashOverlay } from '@/components/animated-icon';
import { AppThemeProvider } from '@/contexts/AppThemeContext';
import { AuthProvider } from '@/contexts/AuthContext';
import StackNavigator from '@/navigation/StackNavigator';

SplashScreen.preventAutoHideAsync();

export default function App() {
  return (
    <AppThemeProvider>
      <AuthProvider>
        <StackNavigator />
        <AnimatedSplashOverlay />
      </AuthProvider>
    </AppThemeProvider>
  );
}
