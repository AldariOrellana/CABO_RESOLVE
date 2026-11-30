import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAuth } from '@/contexts/AuthContext';
import { useAppTheme } from '@/hooks/useAppTheme';

export default function ProfileScreen() {
  const { usuario } = useAuth();
  const { colors } = useAppTheme();

  return (
    <SafeAreaView
      style={[styles.root, { backgroundColor: colors.background }]}
      edges={['top', 'left', 'right']}
    >
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={[styles.title, { color: colors.text }]}>Mi perfil</Text>
        <Text style={[styles.description, { color: colors.textSecondary }]}>
          Datos de tu cuenta
        </Text>
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.label, { color: colors.textSecondary }]}>Nombre</Text>
          <Text style={[styles.value, { color: colors.text }]}>{usuario?.nombre ?? 'Usuario'}</Text>
          <Text style={[styles.label, { color: colors.textSecondary }]}>Correo electrónico</Text>
          <Text style={[styles.value, { color: colors.text }]}>
            {usuario?.correo ?? 'Sin correo'}
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { padding: 24, gap: 12 },
  title: { fontSize: 28, fontWeight: '700' },
  description: { fontSize: 15, marginBottom: 12 },
  card: { borderWidth: 1, borderRadius: 16, padding: 20, gap: 8 },
  label: { fontSize: 13, fontWeight: '600', marginTop: 8 },
  value: { fontSize: 16 },
});
