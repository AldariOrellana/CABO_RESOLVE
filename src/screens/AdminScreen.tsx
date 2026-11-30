import { OrganizacionesPanel } from '@/components/OrganizacionesPanel';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useIsFocused } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';

export default function EmpresasScreen() {
  const { colors } = useAppTheme();
  const isFocused = useIsFocused();
  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: colors.background }}
      edges={['top', 'left', 'right']}
    >
      {isFocused ? <OrganizacionesPanel /> : null}
    </SafeAreaView>
  );
}
