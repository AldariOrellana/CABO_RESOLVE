import { AppButton } from '@/components/ui/Custom/AppButton';
import { AppInput } from '@/components/ui/Custom/AppInput';
import { useAppTheme } from '@/hooks/useAppTheme';
import { supabase } from '@/lib/supabase';
import { RootStackParamList } from '@/navigation/types';

import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useState } from 'react';
import {
    Image,
    KeyboardAvoidingView,
    Platform,
    ScrollView,
    StyleSheet,
    Text,
    View,
} from 'react-native';
import * as Yup from 'yup';

const esquema = Yup.object({
  nombre: Yup.string()
    .trim()
    .min(2, 'Ingresa al menos 2 caracteres')
    .max(160)
    .required('Ingresa tu nombre'),
  telefono: Yup.string()
    .trim()
    .matches(/^\+?[0-9]{8,15}$/, {
      message: 'Ingresa entre 8 y 15 dígitos, con + opcional',
      excludeEmptyString: true,
    }),
  correo: Yup.string().trim().email('Correo inválido').required('Ingresa tu correo'),
  empresaCodigo: Yup.string().trim().required('Ingresa el código de la empresa'),
  clave: Yup.string()
    .min(8, 'La contraseña debe tener al menos 8 caracteres')
    .required('Ingresa una contraseña'),
  confirmar: Yup.string()
    .oneOf([Yup.ref('clave')], 'Las contraseñas no coinciden')
    .required('Confirma la contraseña'),
});

export default function RegisterScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { colors } = useAppTheme();
  const [nombre, setNombre] = useState('');
  const [telefono, setTelefono] = useState('');
  const [correo, setCorreo] = useState('');
  const [empresaCodigo, setEmpresaCodigo] = useState('');
  const [clave, setClave] = useState('');
  const [confirmar, setConfirmar] = useState('');
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [errorGeneral, setErrorGeneral] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [completado, setCompletado] = useState(false);

  const registrar = async () => {
    try {
      setEnviando(true);
      setErrores({});
      setErrorGeneral('');
      const datos = await esquema.validate(
        { nombre, telefono, correo, empresaCodigo, clave, confirmar },
        { abortEarly: false },
      );
      const { data: codigoValido, error: codigoError } = await supabase.rpc(
        'empresa_codigo_valido',
        { p_codigo: datos.empresaCodigo },
      );
      if (codigoError) throw codigoError;
      if (!codigoValido) {
        setErrores({ empresaCodigo: 'No encontramos una empresa activa con ese código.' });
        return;
      }
      const { error } = await supabase.auth.signUp({
        email: datos.correo.trim().toLowerCase(),
        password: datos.clave,
        options: {
          data: {
            nombre: datos.nombre.trim(),
            telefono: datos.telefono?.trim() ?? '',
            empresa_codigo: datos.empresaCodigo.trim().toUpperCase(),
          },
        },
      });
      if (error) throw error;
      setCompletado(true);
    } catch (error) {
      if (error instanceof Yup.ValidationError) {
        const nuevos: Record<string, string> = {};
        error.inner.forEach((item) => {
          if (item.path && !nuevos[item.path]) nuevos[item.path] = item.message;
        });
        setErrores(nuevos);
      } else
        setErrorGeneral(error instanceof Error ? error.message : 'No se pudo crear la cuenta.');
    } finally {
      setEnviando(false);
    }
  };

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <View style={[styles.header, { backgroundColor: colors.primary }]}>
        <Image
          source={require('@/assets/images/logotext.png')}
          style={styles.logo}
          resizeMode="contain"
        />
        <Text style={styles.headerTitle}>Crear cuenta</Text>
      </View>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {completado ? (
            <>
              <Text style={[styles.title, { color: colors.text }]}>Revisa tu correo</Text>
              <Text style={{ color: colors.textSecondary }}>
                Si el registro fue aceptado, recibirás un mensaje para confirmar tu cuenta. Tu
                solicitud de acceso quedará pendiente de aprobación por un administrador de la
                empresa.
              </Text>
              <AppButton
                title="Volver al inicio de sesión"
                onPress={() => navigation.replace('Login')}
              />
            </>
          ) : (
            <>
              <Text style={[styles.title, { color: colors.text }]}>Registro de usuario</Text>
              <AppInput
                label="Nombre completo"
                required
                value={nombre}
                onChangeText={setNombre}
                error={errores.nombre}
                autoComplete="name"
              />
              <AppInput
                label="Teléfono"
                value={telefono}
                onChangeText={setTelefono}
                error={errores.telefono}
                keyboardType="phone-pad"
                autoComplete="tel"
                placeholder="Ej. +50499999999"
              />
              <AppInput
                label="Correo electrónico"
                required
                value={correo}
                onChangeText={setCorreo}
                error={errores.correo}
                keyboardType="email-address"
                autoCapitalize="none"
                autoComplete="email"
              />
              <AppInput
                label="Código de empresa"
                required
                value={empresaCodigo}
                onChangeText={setEmpresaCodigo}
                error={errores.empresaCodigo}
                autoCapitalize="characters"
              />
              <AppInput
                label="Contraseña"
                required
                value={clave}
                onChangeText={setClave}
                error={errores.clave}
                isPassword
                autoComplete="new-password"
              />
              <AppInput
                label="Confirmar contraseña"
                required
                value={confirmar}
                onChangeText={setConfirmar}
                error={errores.confirmar}
                isPassword
                autoComplete="new-password"
              />
              {!!errorGeneral && (
                <Text accessibilityRole="alert" style={{ color: colors.danger }}>
                  {errorGeneral}
                </Text>
              )}
              <AppButton title="Crear cuenta" loading={enviando} onPress={() => void registrar()} />
              <AppButton
                title="Ya tengo cuenta"
                variant="ghost"
                onPress={() => navigation.navigate('Login')}
              />
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}
const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  header: {
    minHeight: 220,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingTop: 24,
  },
  logo: { width: 160, height: 105 },
  headerTitle: { color: '#FFFFFF', fontSize: 25, fontWeight: '600' },
  content: { width: '100%', maxWidth: 440, alignSelf: 'center', padding: 25, gap: 18 },
  title: { fontSize: 24, fontWeight: '700' },
});
