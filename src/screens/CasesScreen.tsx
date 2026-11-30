import { AppButton } from '@/components/ui/Custom/AppButton';
import { AppDatePicker } from '@/components/ui/Custom/AppDatePicker';
import { AppInput } from '@/components/ui/Custom/AppInput';
import { AppSelect } from '@/components/ui/Custom/AppSelect';
import { BottomTabInset } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import { useAppTheme } from '@/hooks/useAppTheme';
import {
    actualizarCaso,
    comentarCaso,
    crearCaso,
    obtenerActividades,
    obtenerCasos,
    obtenerEmpresaOrigen,
    obtenerEmpresas,
    obtenerEvidencias,
    obtenerMiembros,
    obtenerMisPermisos,
    obtenerRegionEmpresa,
    subirEvidencia,
    urlEvidencia,
    type Actividad,
    type ArchivoEvidencia,
    type Caso,
    type Empresa,
    type EstadoCaso,
    type Evidencia,
    type Miembro,
    type PrioridadCaso,
    type TipoCaso,
} from '@/services/casosService';
import {
    listarDepartamentosRegionales,
    listarRegiones,
    type DepartamentoRegional,
    type Region,
} from '@/services/organizacionesService';
import { Ionicons } from '@expo/vector-icons';
import { useIsFocused } from '@react-navigation/native';
import { decode } from 'base64-arraybuffer';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as ImagePicker from 'expo-image-picker';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    Linking,
    Platform,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const tipos: { label: string; value: TipoCaso }[] = [
  { label: 'Incidencia', value: 'incidencia' },
  { label: 'Reclamo', value: 'reclamo' },
  { label: 'Devolución', value: 'devolucion' },
  { label: 'No conformidad', value: 'no_conformidad' },
  { label: 'Hallazgo de auditoría', value: 'auditoria' },
];
const prioridades: { label: string; value: PrioridadCaso }[] = [
  { label: 'Baja', value: 'baja' },
  { label: 'Media', value: 'media' },
  { label: 'Alta', value: 'alta' },
  { label: 'Crítica', value: 'critica' },
];
const estados: { label: string; value: EstadoCaso }[] = [
  { label: 'Abierto', value: 'abierto' },
  { label: 'Investigación', value: 'investigacion' },
  { label: 'Acción correctiva', value: 'accion' },
  { label: 'Verificación', value: 'verificacion' },
  { label: 'Cerrado', value: 'cerrado' },
];

function mensaje(error: unknown) {
  if (error instanceof Error) return error.message;
  if (error && typeof error === 'object' && 'message' in error && typeof error.message === 'string')
    return error.message;
  return 'Ocurrió un error inesperado.';
}
function aviso(title: string, message: string) {
  if (Platform.OS === 'web') window.alert(`${title}: ${message}`);
  else Alert.alert(title, message);
}

export default function ExploreScreen() {
  const isFocused = useIsFocused();
  const { colors } = useAppTheme();
  const { usuario } = useAuth();
  const usuarioId = usuario?.id;
  const insets = useSafeAreaInsets();
  const [empresas, setEmpresas] = useState<Empresa[]>([]);
  const [regiones, setRegiones] = useState<Region[]>([]);
  const [regionId, setRegionId] = useState<string | null>(null);
  const [empresaOrigenId, setEmpresaOrigenId] = useState<string | null>(null);
  const [empresaId, setEmpresaId] = useState<string | null>(null);
  const [casos, setCasos] = useState<Caso[]>([]);
  const [permisosActuales, setPermisosActuales] = useState<string[]>([]);
  const cargaActual = useRef(0);
  const [seleccionado, setSeleccionado] = useState<Caso | null>(null);
  const [creando, setCreando] = useState(false);
  const [seccionCaso, setSeccionCaso] = useState<
    'asignacion' | 'acciones' | 'flujo' | 'evidencias' | 'historial'
  >('asignacion');
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [filtro, setFiltro] = useState<EstadoCaso | 'todos'>('todos');
  const [tipo, setTipo] = useState<TipoCaso>('incidencia');
  const [prioridad, setPrioridad] = useState<PrioridadCaso>('media');
  const [titulo, setTitulo] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [politica, setPolitica] = useState('');
  const [causa, setCausa] = useState('');
  const [solucion, setSolucion] = useState('');
  const [prevencion, setPrevencion] = useState('');
  const [responsable, setResponsable] = useState<string | null>(null);
  const [fechaLimite, setFechaLimite] = useState('');
  const [miembros, setMiembros] = useState<Miembro[]>([]);
  const [departamentos, setDepartamentos] = useState<DepartamentoRegional[]>([]);
  const [departamentoId, setDepartamentoId] = useState<string | null>(null);
  const [recurrenciaClave, setRecurrenciaClave] = useState('');
  const [actividades, setActividades] = useState<Actividad[]>([]);
  const [evidencias, setEvidencias] = useState<Evidencia[]>([]);
  const [comentario, setComentario] = useState('');

  const cargarEmpresa = async (id: string) => {
    const solicitud = ++cargaActual.current;
    try {
      setCargando(true);
      setEmpresaId(id);
      setCasos([]);
      setPermisosActuales([]);
      const [lista, permisosEmpresa] = await Promise.all([
        obtenerCasos(id),
        obtenerMisPermisos(id),
      ]);
      if (solicitud === cargaActual.current) {
        setCasos(lista);
        setPermisosActuales(permisosEmpresa);
      }
    } catch (error) {
      if (solicitud === cargaActual.current)
        aviso('No se pudieron cargar los casos', mensaje(error));
    } finally {
      if (solicitud === cargaActual.current) setCargando(false);
    }
  };

  const cargar = useCallback(
    async (id?: string | null) => {
      const solicitud = ++cargaActual.current;
      try {
        setCargando(true);
        setCasos([]);
        setPermisosActuales([]);
        const [lista, regionesLista, origen] = await Promise.all([
          obtenerEmpresas(),
          listarRegiones(),
          usuarioId ? obtenerEmpresaOrigen(usuarioId) : Promise.resolve(null),
        ]);
        if (solicitud !== cargaActual.current) return;
        setEmpresas(lista);
        setRegiones(regionesLista);
        setEmpresaOrigenId(origen);
        const actual =
          id && lista.some((e) => e.id === id)
            ? id
            : origen && lista.some((e) => e.id === origen)
              ? origen
              : (lista[0]?.id ?? null);
        setEmpresaId(actual);
        setRegionId(lista.find((e) => e.id === actual)?.region_id ?? null);
        if (actual) {
          const [listaCasos, permisosEmpresa] = await Promise.all([
            obtenerCasos(actual),
            obtenerMisPermisos(actual),
          ]);
          if (solicitud === cargaActual.current) {
            setCasos(listaCasos);
            setPermisosActuales(permisosEmpresa);
          }
        } else {
          setCasos([]);
          setPermisosActuales([]);
        }
      } catch (error) {
        if (solicitud === cargaActual.current)
          aviso('No se pudieron cargar los casos', mensaje(error));
      } finally {
        if (solicitud === cargaActual.current) setCargando(false);
      }
    },
    [usuarioId],
  );

  useEffect(() => {
    if (isFocused)
      queueMicrotask(() => {
        void cargar();
      });
  }, [cargar, isFocused]);
  const regionesDisponibles = regiones.filter((r) => empresas.some((e) => e.region_id === r.id));
  const empresasRegion = empresas.filter((e) => e.region_id === regionId);
  const seleccionarRegion = (id: string) => {
    setRegionId(id);
    const siguienteEmpresa =
      empresas.find((e) => e.id === empresaOrigenId && e.region_id === id) ??
      empresas.find((e) => e.region_id === id);
    if (siguienteEmpresa) void cargarEmpresa(siguienteEmpresa.id);
  };
  const visibles = useMemo(
    () => casos.filter((c) => filtro === 'todos' || c.estado === filtro),
    [casos, filtro],
  );
  const puede = (permiso: string) => permisosActuales.includes(permiso);
  const conteos = useMemo(() => {
    const frecuencias = new Map<string, number>();
    casos.forEach((c) => {
      if (c.recurrencia_clave)
        frecuencias.set(c.recurrencia_clave, (frecuencias.get(c.recurrencia_clave) ?? 0) + 1);
    });
    return {
      abiertos: casos.filter((c) => c.estado !== 'cerrado').length,
      cerrados: casos.filter((c) => c.estado === 'cerrado').length,
      vencidos: casos.filter(
        (c) =>
          c.estado !== 'cerrado' &&
          c.fecha_limite &&
          c.fecha_limite < new Date().toISOString().slice(0, 10),
      ).length,
      recurrentes: casos.filter(
        (c) => c.recurrencia_clave && (frecuencias.get(c.recurrencia_clave) ?? 0) > 1,
      ).length,
    };
  }, [casos]);

  const abrir = async (caso: Caso) => {
    setSeccionCaso('asignacion');
    setSeleccionado(caso);
    setCausa(caso.causa_raiz ?? '');
    setSolucion(caso.solucion ?? '');
    setPrevencion(caso.prevencion ?? '');
    setResponsable(caso.responsable_id);
    setFechaLimite(caso.fecha_limite ?? '');
    setPrioridad(caso.prioridad);
    setDepartamentoId(caso.departamento_catalogo_id);
    setRecurrenciaClave(caso.recurrencia_clave ?? '');
    try {
      const regionId = await obtenerRegionEmpresa(caso.empresa_id);
      const [m, a, d, e] = await Promise.all([
        obtenerMiembros(caso.empresa_id),
        obtenerActividades(caso.id),
        regionId ? listarDepartamentosRegionales(regionId) : Promise.resolve([]),
        obtenerEvidencias(caso.id),
      ]);
      setMiembros(m);
      setActividades(a);
      setDepartamentos(d);
      setEvidencias(e);
    } catch (error) {
      aviso('No se pudo cargar el seguimiento', mensaje(error));
    }
  };
  const recargarCaso = async (caso: Caso) => {
    const lista = await obtenerCasos(caso.empresa_id);
    setCasos(lista);
    const actual = lista.find((item) => item.id === caso.id) ?? null;
    setSeleccionado(actual);
    setActividades(await obtenerActividades(caso.id));
  };
  const guardarNuevo = async () => {
    if (!empresaId || !usuario || !titulo.trim() || !descripcion.trim())
      return aviso('Datos requeridos', 'Completa el título y la descripción.');
    try {
      setGuardando(true);
      await crearCaso({
        empresa_id: empresaId,
        tipo,
        titulo: titulo.trim(),
        descripcion: descripcion.trim(),
        politica_referencia: politica.trim() || null,
        prioridad,
        creado_por: usuario.id,
        recurrencia_clave: recurrenciaClave.trim() || null,
      });
      setCreando(false);
      setTitulo('');
      setDescripcion('');
      setPolitica('');
      setRecurrenciaClave('');
      await cargar(empresaId);
      aviso('Caso registrado', 'El caso se guardó correctamente. Ya aparece en el listado.');
    } catch (error) {
      aviso('No se pudo crear el caso', mensaje(error));
    } finally {
      setGuardando(false);
    }
  };
  const cambiar = async (cambios: Parameters<typeof actualizarCaso>[2]) => {
    if (!seleccionado) return;
    try {
      setGuardando(true);
      await actualizarCaso(seleccionado.id, seleccionado.empresa_id, cambios);
      await recargarCaso(seleccionado);
      aviso('Caso actualizado', 'Los cambios se guardaron correctamente.');
    } catch (error) {
      aviso('No se pudo actualizar el caso', mensaje(error));
    } finally {
      setGuardando(false);
    }
  };
  const comentar = async () => {
    if (!seleccionado || !usuario || !comentario.trim()) return;
    try {
      setGuardando(true);
      await comentarCaso(seleccionado, usuario.id, comentario.trim());
      setComentario('');
      setActividades(await obtenerActividades(seleccionado.id));
    } catch (error) {
      aviso('No se pudo agregar el comentario', mensaje(error));
    } finally {
      setGuardando(false);
    }
  };
  const guardarEvidencia = async (archivo: ArchivoEvidencia) => {
    if (!seleccionado || !usuario) return;
    try {
      setGuardando(true);
      await subirEvidencia(seleccionado, usuario.id, archivo);
      setEvidencias(await obtenerEvidencias(seleccionado.id));
      aviso('Evidencia adjuntada', 'El archivo se guardó en el caso.');
    } finally {
      setGuardando(false);
    }
  };
  const elegirImagen = async (origen: 'camara' | 'galeria') => {
    try {
      if (origen === 'camara' && Platform.OS !== 'web') {
        const permiso = await ImagePicker.requestCameraPermissionsAsync();
        if (!permiso.granted)
          return aviso('Permiso de cámara', 'Permite el acceso a la cámara para tomar una foto.');
      }
      const opciones: ImagePicker.ImagePickerOptions = {
        mediaTypes: ['images'],
        base64: true,
        quality: 0.8,
      };
      const resultado =
        origen === 'camara'
          ? await ImagePicker.launchCameraAsync(opciones)
          : await ImagePicker.launchImageLibraryAsync(opciones);
      if (resultado.canceled) return;
      const imagen = resultado.assets[0];
      if (!imagen.base64) throw new Error('No se pudo leer la imagen seleccionada.');
      await guardarEvidencia({
        nombre: `${origen === 'camara' ? 'foto' : 'imagen'}-${Date.now()}.jpg`,
        tipoMime: 'image/jpeg',
        contenido: decode(imagen.base64),
      });
    } catch (error) {
      aviso('No se pudo adjuntar la imagen', mensaje(error));
    }
  };
  const elegirPdf = async () => {
    try {
      const resultado = await DocumentPicker.getDocumentAsync({
        type: 'application/pdf',
        copyToCacheDirectory: true,
      });
      if (resultado.canceled) return;
      const archivo = resultado.assets[0];
      if (archivo.size && archivo.size > 10 * 1024 * 1024)
        throw new Error('El PDF debe tener un tamaño máximo de 10 MB.');
      if (archivo.mimeType !== 'application/pdf' && !archivo.name.toLowerCase().endsWith('.pdf')) {
        throw new Error('Selecciona un archivo PDF.');
      }
      let contenido: ArrayBuffer;
      if (Platform.OS === 'web' && archivo.file) {
        contenido = await archivo.file.arrayBuffer();
      } else {
        let uri = archivo.uri;
        if (uri.startsWith('content://')) {
          if (!FileSystem.cacheDirectory)
            throw new Error('No se pudo preparar el archivo para leerlo.');
          const destino = `${FileSystem.cacheDirectory}cabo-pdf-${Date.now()}.pdf`;
          await FileSystem.copyAsync({ from: uri, to: destino });
          uri = destino;
        }
        contenido = decode(await FileSystem.readAsStringAsync(uri, { encoding: 'base64' }));
      }
      await guardarEvidencia({ nombre: archivo.name, tipoMime: 'application/pdf', contenido });
    } catch (error) {
      aviso('No se pudo adjuntar el PDF', mensaje(error));
    }
  };
  const siguiente: Record<EstadoCaso, EstadoCaso | null> = {
    abierto: 'investigacion',
    investigacion: 'accion',
    accion: 'verificacion',
    verificacion: 'cerrado',
    cerrado: null,
  };
  const fechaValida =
    !fechaLimite ||
    (/^\d{4}-\d{2}-\d{2}$/.test(fechaLimite) &&
      !Number.isNaN(Date.parse(`${fechaLimite}T00:00:00`)));

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingTop: insets.top + 20, paddingBottom: insets.bottom + BottomTabInset + 32 },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        {seleccionado ? (
          <>
            <Pressable
              accessibilityRole="button"
              onPress={() => setSeleccionado(null)}
              style={styles.back}
            >
              <Ionicons name="arrow-back" color={colors.primary} size={22} />
              <Text style={{ color: colors.primary }}>Volver a casos</Text>
            </Pressable>
            <Text style={[styles.title, { color: colors.text }]}>{seleccionado.titulo}</Text>
            <Text style={{ color: colors.textSecondary }}>
              {tipos.find((t) => t.value === seleccionado.tipo)?.label} ·{' '}
              {estados.find((e) => e.value === seleccionado.estado)?.label}
            </Text>
            <View
              style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}
            >
              <Text style={{ color: colors.text }}>{seleccionado.descripcion}</Text>
              {seleccionado.politica_referencia && (
                <Text style={{ color: colors.textSecondary }}>
                  Política: {seleccionado.politica_referencia}
                </Text>
              )}
            </View>
            <View style={styles.tabs}>
              {(
                [
                  ['asignacion', 'Asignación'],
                  ['acciones', 'Acciones'],
                  ['flujo', 'Estado'],
                  ['evidencias', 'Evidencias'],
                  ['historial', 'Historial'],
                ] as const
              ).map(([id, label]) => (
                <AppButton
                  key={id}
                  title={label}
                  size="sm"
                  fullWidth={false}
                  variant={seccionCaso === id ? 'primary' : 'outline'}
                  onPress={() => setSeccionCaso(id)}
                />
              ))}
            </View>
            {seccionCaso === 'asignacion' && (
              <>
                <Text style={[styles.heading, { color: colors.text }]}>Asignación y plazo</Text>
                <AppSelect
                  label="Responsable"
                  value={responsable}
                  options={miembros.map((m) => ({
                    value: m.usuario_id,
                    label: m.usuarios[0]?.nombre ?? m.usuario_id,
                  }))}
                  onChange={setResponsable}
                />
                <AppSelect
                  label="Departamento"
                  value={departamentoId}
                  options={departamentos
                    .filter((d) => d.activo)
                    .map((d) => ({ label: d.nombre, value: d.id }))}
                  onChange={setDepartamentoId}
                />
                <AppDatePicker
                  label="Fecha límite"
                  value={fechaLimite || null}
                  onChange={setFechaLimite}
                />
                {seleccionado.estado !== 'cerrado' && puede('CASOS.ASIGNAR') && (
                  <AppButton
                    title="Guardar asignación"
                    disabled={!fechaValida}
                    loading={guardando}
                    onPress={() =>
                      void cambiar({
                        responsable_id: responsable,
                        departamento_catalogo_id: departamentoId,
                        fecha_limite: fechaLimite || null,
                      })
                    }
                  />
                )}
              </>
            )}
            {seccionCaso === 'acciones' && (
              <>
                <Text style={[styles.heading, { color: colors.text }]}>Acciones correctivas</Text>
                <AppSelect
                  label="Prioridad"
                  value={prioridad}
                  options={prioridades}
                  onChange={setPrioridad}
                />
                <AppInput label="Causa raíz" multiline value={causa} onChangeText={setCausa} />
                <AppInput label="Solución" multiline value={solucion} onChangeText={setSolucion} />
                <AppInput
                  label="Prevención"
                  multiline
                  value={prevencion}
                  onChangeText={setPrevencion}
                />
                <AppInput
                  label="Clave de recurrencia"
                  value={recurrenciaClave}
                  onChangeText={setRecurrenciaClave}
                  hint="Usa la misma clave para incidencias relacionadas."
                />
                {seleccionado.estado !== 'cerrado' && puede('CASOS.EDITAR') && (
                  <AppButton
                    title="Guardar acciones"
                    loading={guardando}
                    onPress={() =>
                      void cambiar({
                        prioridad,
                        causa_raiz: causa.trim() || null,
                        solucion: solucion.trim() || null,
                        prevencion: prevencion.trim() || null,
                        recurrencia_clave: recurrenciaClave.trim() || null,
                      })
                    }
                  />
                )}
              </>
            )}
            {seccionCaso === 'flujo' && (
              <>
                <Text style={[styles.heading, { color: colors.text }]}>Estado del caso</Text>
                <Text style={{ color: colors.textSecondary }}>
                  Estado actual: {estados.find((e) => e.value === seleccionado.estado)?.label}
                </Text>
                {seleccionado.estado !== 'cerrado' &&
                  (seleccionado.estado !== 'verificacion' || seleccionado.verificado_por) &&
                  puede(
                    seleccionado.estado === 'verificacion' ? 'CASOS.CERRAR' : 'CASOS.EDITAR',
                  ) && (
                    <AppButton
                      title={`Pasar a ${estados.find((e) => e.value === siguiente[seleccionado.estado])?.label}`}
                      loading={guardando}
                      onPress={() => {
                        const estado = siguiente[seleccionado.estado];
                        if (estado)
                          void cambiar(
                            estado === 'cerrado'
                              ? {
                                  estado,
                                  cerrado_por: usuario?.id,
                                  cerrado_en: new Date().toISOString(),
                                }
                              : { estado },
                          );
                      }}
                    />
                  )}
                {seleccionado.estado === 'verificacion' &&
                  !seleccionado.verificado_por &&
                  puede('CASOS.APROBAR') && (
                    <AppButton
                      title="Aprobar verificación"
                      variant="success"
                      loading={guardando}
                      onPress={() =>
                        void cambiar({
                          verificado_por: usuario?.id,
                          verificado_en: new Date().toISOString(),
                        })
                      }
                    />
                  )}
              </>
            )}
            {seccionCaso === 'evidencias' && (
              <>
                <Text style={[styles.heading, { color: colors.text }]}>Evidencias</Text>
                {evidencias.map((e) => (
                  <Pressable
                    key={e.id}
                    accessibilityRole="link"
                    onPress={() =>
                      void urlEvidencia(e.ruta)
                        .then((url) => Linking.openURL(url))
                        .catch((error) => aviso('No se pudo abrir la evidencia', mensaje(error)))
                    }
                    style={[
                      styles.card,
                      { backgroundColor: colors.card, borderColor: colors.border },
                    ]}
                  >
                    <Text style={{ color: colors.primary }}>{e.nombre}</Text>
                  </Pressable>
                ))}
                {seleccionado.estado !== 'cerrado' && puede('CASOS.EDITAR') && (
                  <>
                    <AppButton
                      title="Tomar foto"
                      icon="camera-outline"
                      loading={guardando}
                      onPress={() => void elegirImagen('camara')}
                    />
                    <AppButton
                      title="Subir imagen"
                      icon="image-outline"
                      variant="outline"
                      loading={guardando}
                      onPress={() => void elegirImagen('galeria')}
                    />
                    <AppButton
                      title="Subir PDF"
                      icon="document-outline"
                      variant="outline"
                      loading={guardando}
                      onPress={() => void elegirPdf()}
                    />
                  </>
                )}
              </>
            )}
            {seccionCaso === 'historial' && (
              <>
                <Text style={[styles.heading, { color: colors.text }]}>Historial</Text>
                {actividades.map((a) => (
                  <View
                    key={a.id}
                    style={[
                      styles.card,
                      { backgroundColor: colors.card, borderColor: colors.border },
                    ]}
                  >
                    <Text style={{ color: colors.text }}>{a.detalle}</Text>
                    <Text style={{ color: colors.textSecondary, fontSize: 12 }}>
                      {new Date(a.creado_en).toLocaleString()}
                    </Text>
                  </View>
                ))}
                {puede('CASOS.EDITAR') && (
                  <>
                    <AppInput
                      label="Agregar comentario"
                      value={comentario}
                      onChangeText={setComentario}
                      multiline
                    />
                    <AppButton
                      title="Guardar comentario"
                      variant="outline"
                      disabled={!comentario.trim()}
                      loading={guardando}
                      onPress={() => void comentar()}
                    />
                  </>
                )}
              </>
            )}
          </>
        ) : creando ? (
          <>
            <Pressable
              accessibilityRole="button"
              onPress={() => setCreando(false)}
              style={styles.back}
            >
              <Ionicons name="arrow-back" color={colors.primary} size={22} />
              <Text style={{ color: colors.primary }}>Volver a casos</Text>
            </Pressable>
            <Text style={[styles.title, { color: colors.text }]}>Nuevo caso</Text>
            <AppSelect label="Tipo" required value={tipo} options={tipos} onChange={setTipo} />
            <AppInput
              label="Título"
              required
              value={titulo}
              onChangeText={setTitulo}
              maxLength={180}
            />
            <AppInput
              label="Descripción"
              required
              multiline
              value={descripcion}
              onChangeText={setDescripcion}
            />
            <AppInput
              label="Política o procedimiento relacionado"
              value={politica}
              onChangeText={setPolitica}
            />
            <AppInput
              label="Clave de recurrencia"
              value={recurrenciaClave}
              onChangeText={setRecurrenciaClave}
              hint="Opcional: identifica casos del mismo problema."
            />
            <AppSelect
              label="Prioridad"
              value={prioridad}
              options={prioridades}
              onChange={setPrioridad}
            />
            <AppButton
              title="Registrar caso"
              disabled={!puede('CASOS.CREAR')}
              loading={guardando}
              onPress={() => void guardarNuevo()}
            />
          </>
        ) : (
          <>
            <Text style={[styles.title, { color: colors.text }]}>Casos</Text>
            <Text style={{ color: colors.textSecondary }}>
              Incidencias, reclamos y no conformidades
            </Text>
            {regionesDisponibles.length > 1 && (
              <AppSelect
                label="Región"
                value={regionId}
                options={regionesDisponibles.map((r) => ({ label: r.nombre, value: r.id }))}
                onChange={seleccionarRegion}
              />
            )}
            {empresasRegion.length > 1 && (
              <AppSelect
                label="Empresa"
                value={empresaId}
                options={empresasRegion.map((e) => ({
                  label: e.id === empresaOrigenId ? `${e.nombre} · Origen` : e.nombre,
                  value: e.id,
                }))}
                onChange={(id) => void cargarEmpresa(id)}
              />
            )}
            {empresaId && (
              <Text style={{ color: colors.textSecondary }}>
                Empresa: {empresas.find((e) => e.id === empresaId)?.nombre}
                {empresaId === empresaOrigenId ? ' · Origen' : ''}
              </Text>
            )}
            {empresaId && (
              <>
                <View style={styles.metrics}>
                  {[
                    ['Abiertos', conteos.abiertos],
                    ['Cerrados', conteos.cerrados],
                    ['Vencidos', conteos.vencidos],
                    ['Recurrentes', conteos.recurrentes],
                  ].map(([label, count]) => (
                    <View
                      key={label}
                      style={[
                        styles.metric,
                        { backgroundColor: colors.card, borderColor: colors.border },
                      ]}
                    >
                      <Text style={[styles.metricNumber, { color: colors.primary }]}>{count}</Text>
                      <Text style={{ color: colors.textSecondary, fontSize: 12 }}>{label}</Text>
                    </View>
                  ))}
                </View>
                {puede('CASOS.CREAR') && (
                  <AppButton
                    title="Registrar caso"
                    icon="add-outline"
                    onPress={() => setCreando(true)}
                  />
                )}
                <AppSelect
                  label="Estado"
                  value={filtro}
                  options={[{ label: 'Todos', value: 'todos' }, ...estados]}
                  onChange={setFiltro}
                />
              </>
            )}
            {cargando ? (
              <ActivityIndicator color={colors.primary} />
            ) : !empresaId ? (
              <Text style={{ color: colors.textSecondary }}>No tienes empresas disponibles.</Text>
            ) : visibles.length === 0 ? (
              <Text style={{ color: colors.textSecondary }}>No hay casos en esta selección.</Text>
            ) : (
              visibles.map((caso) => (
                <Pressable
                  key={caso.id}
                  accessibilityRole="button"
                  onPress={() => void abrir(caso)}
                  style={[
                    styles.card,
                    { backgroundColor: colors.card, borderColor: colors.border },
                  ]}
                >
                  <Text style={{ color: colors.text, fontWeight: '700' }}>{caso.titulo}</Text>
                  <Text style={{ color: colors.textSecondary }}>
                    {tipos.find((t) => t.value === caso.tipo)?.label} ·{' '}
                    {estados.find((e) => e.value === caso.estado)?.label}
                  </Text>
                  <Text style={{ color: colors.textSecondary, fontSize: 12 }}>
                    {new Date(caso.creado_en).toLocaleDateString()}
                  </Text>
                </Pressable>
              ))
            )}
          </>
        )}
      </ScrollView>
    </View>
  );
}
const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { paddingHorizontal: 20, gap: 16, maxWidth: 700, width: '100%', alignSelf: 'center' },
  title: { fontSize: 27, fontWeight: '700' },
  heading: { fontSize: 18, fontWeight: '700', marginTop: 10 },
  back: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  tabs: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  card: { padding: 16, borderWidth: 1, borderRadius: 16, gap: 8 },
  metrics: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  metric: {
    minWidth: '47%',
    flexGrow: 1,
    borderWidth: 1,
    borderRadius: 14,
    alignItems: 'center',
    padding: 12,
  },
  metricNumber: { fontSize: 22, fontWeight: '700' },
});
