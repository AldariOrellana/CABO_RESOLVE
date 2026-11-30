import {
  DarkTheme,
  DefaultTheme,
  NavigationContainer,
  type LinkingOptions,
} from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { ActivityIndicator, View } from 'react-native';

import { AccessGate } from '@/components/access-gate';
import { useAuth } from '@/contexts/AuthContext';
import { useAppTheme } from '@/hooks/useAppTheme';
import AdminScreen from '@/screens/AdminScreen';
import CasesScreen from '@/screens/CasesScreen';
import DesignSystemScreen from '@/screens/DesignSystemScreen';
import LoginScreen from '@/screens/LoginScreen';
import RegisterScreen from '@/screens/RegisterScreen';
import TabsNavigator from './TabsNavigator';
import type { RootStackParamList } from './types';

const Stack = createNativeStackNavigator<RootStackParamList>();

const authenticatedLinking: LinkingOptions<RootStackParamList> = {
  prefixes: ['caboresolve://'],
  config: {
    screens: {
      Main: {
        screens: {
          Home: '',
          Profile: 'profile',
          Settings: 'settings',
        },
      },
      Cases: 'explore',
      Admin: 'empresas',
      DesignSystem: 'design-system',
    },
  },
};

const publicLinking: LinkingOptions<RootStackParamList> = {
  prefixes: ['caboresolve://'],
  config: { screens: { Login: '', Register: 'register' } },
};

function MainScreen() {
  return (
    <AccessGate>
      <TabsNavigator />
    </AccessGate>
  );
}

function ProtectedCasesScreen() {
  return (
    <AccessGate>
      <CasesScreen />
    </AccessGate>
  );
}

function ProtectedAdminScreen() {
  return (
    <AccessGate>
      <AdminScreen />
    </AccessGate>
  );
}

export default function StackNavigator() {
  const { isAuthenticated, loading } = useAuth();
  const { colors, resolvedTheme } = useAppTheme();
  const theme = resolvedTheme === 'dark' ? DarkTheme : DefaultTheme;

  if (loading) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', backgroundColor: colors.background }}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  return (
    <NavigationContainer
      key={isAuthenticated ? 'private' : 'public'}
      linking={isAuthenticated ? authenticatedLinking : publicLinking}
      theme={{
        ...theme,
        colors: {
          ...theme.colors,
          background: colors.background,
          card: colors.card,
          text: colors.text,
          border: colors.border,
          primary: colors.primary,
        },
      }}
    >
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        {isAuthenticated ? (
          <>
            <Stack.Screen name="Main" component={MainScreen} />
            <Stack.Screen name="Cases" component={ProtectedCasesScreen} />
            <Stack.Screen name="Admin" component={ProtectedAdminScreen} />
            <Stack.Screen name="DesignSystem" component={DesignSystemScreen} />
          </>
        ) : (
          <>
            <Stack.Screen name="Login" component={LoginScreen} />
            <Stack.Screen name="Register" component={RegisterScreen} />
          </>
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
}
