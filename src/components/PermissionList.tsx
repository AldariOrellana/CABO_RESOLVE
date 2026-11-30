import { AppCheckbox } from '@/components/ui/Custom/AppCheckbox';
import { useAppTheme } from '@/hooks/useAppTheme';
import type { Permiso } from '@/services/organizacionesService';
import { StyleSheet, Text, View } from 'react-native';

const nombresGrupo: Record<string, string> = {
  CASOS: 'Casos',
  USUARIOS: 'Usuarios',
  EMPRESAS: 'Empresas',
  ROLES: 'Roles',
  TIPOS_CASO: 'Tipos de caso',
};

interface PermissionListProps {
  permisos: Permiso[];
  seleccionados: string[];
  onToggle: (codigo: string, otorgar: boolean) => void;
  disabled?: boolean;
}

export function PermissionList({
  permisos,
  seleccionados,
  onToggle,
  disabled = false,
}: PermissionListProps) {
  const { colors } = useAppTheme();
  const grupos = new Map<string, Permiso[]>();
  permisos.forEach((permiso) => {
    const grupo = permiso.codigo.split('.')[0];
    grupos.set(grupo, [...(grupos.get(grupo) ?? []), permiso]);
  });

  return (
    <View style={styles.list}>
      {[...grupos].map(([grupo, items]) => (
        <View key={grupo} style={styles.group}>
          <Text style={[styles.heading, { color: colors.textSecondary }]}>
            {nombresGrupo[grupo] ?? grupo}
          </Text>
          {items.map((permiso) => (
            <AppCheckbox
              key={permiso.codigo}
              label={permiso.descripcion}
              checked={seleccionados.includes(permiso.codigo)}
              disabled={disabled}
              onChange={(otorgar) => onToggle(permiso.codigo, otorgar)}
            />
          ))}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: 14 },
  group: { gap: 4 },
  heading: { fontSize: 13, fontWeight: '700', textTransform: 'uppercase' },
});
