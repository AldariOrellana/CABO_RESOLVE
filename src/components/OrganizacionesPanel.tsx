import { AppButton } from '@/components/ui/Custom/AppButton';
import { AppInput } from '@/components/ui/Custom/AppInput';
import { AppSelect } from '@/components/ui/Custom/AppSelect';
import { useAppTheme } from '@/hooks/useAppTheme';
import {
    actualizarDepartamentoRegional,
    actualizarEmpresa,
    actualizarRolRegional,
    asignarUsuarioEmpresa,
    buscarUsuario,
    cambiarEstadoMiembro,
    cambiarPermisoRolRegional,
    cambiarPermisoUsuario,
    crearDepartamentoRegional,
    crearEmpresa,
    crearRolRegional,
    definirEmpresaOrigen,
    invitarUsuario,
    listarDepartamentosRegionales,
    listarEmpresas,
    listarEmpresasUsuario,
    listarPermisos,
    listarPermisosRolRegional,
    listarPermisosUsuario,
    listarRegiones,
    listarRolesRegionales,
    listarRolesUsuario,
    listarSolicitudes,
    listarUsuarios,
    origenDisponible,
    quitarRolUsuario,
    resolverSolicitud,
    type DepartamentoRegional,
    type EmpresaAdmin,
    type Permiso,
    type Region,
    type RolRegional,
    type RolUsuarioAsignado,
    type SolicitudAcceso,
    type UsuarioAdmin,
} from '@/services/organizacionesService';
import { useEffect, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    Platform,
    ScrollView,
    StyleSheet,
    Text,
    View,
} from 'react-native';
import { PermissionList } from './PermissionList';

type Seccion = 'usuarios' | 'empresas' | 'catalogo';
function mostrarError(error: unknown) {
  const mensaje =
    error instanceof Error
      ? error.message
      : error &&
          typeof error === 'object' &&
          'message' in error &&
          typeof error.message === 'string'
        ? error.message
        : 'No se pudo completar la operación.';
  if (Platform.OS === 'web') window.alert(mensaje);
  else Alert.alert('Operación no completada', mensaje);
}

export function OrganizacionesPanel() {
  const { colors } = useAppTheme();
  const [seccion, setSeccion] = useState<Seccion>('usuarios');
  const [regiones, setRegiones] = useState<Region[]>([]);
  const [regionId, setRegionId] = useState<string | null>(null);
  const [empresas, setEmpresas] = useState<EmpresaAdmin[]>([]);
  const [empresaId, setEmpresaId] = useState<string | null>(null);
  const [usuarios, setUsuarios] = useState<UsuarioAdmin[]>([]);
  const [usuarioId, setUsuarioId] = useState<string | null>(null);
  const [correo, setCorreo] = useState('');
  const [correoInvitacion, setCorreoInvitacion] = useState('');
  const [membresias, setMembresias] = useState<{ empresa_id: string; activo: boolean }[]>([]);
  const [solicitudes, setSolicitudes] = useState<SolicitudAcceso[]>([]);
  const [rolesUsuario, setRolesUsuario] = useState<RolUsuarioAsignado[]>([]);
  const [permisosUsuario, setPermisosUsuario] = useState<string[]>([]);
  const [permisosPorRolUsuario, setPermisosPorRolUsuario] = useState<string[]>([]);
  const [permisosPorRolListos, setPermisosPorRolListos] = useState(false);
  const [mostrarPermisosAdicionales, setMostrarPermisosAdicionales] = useState(false);
  const [mostrarAsignaciones, setMostrarAsignaciones] = useState(false);
  const [mensajePermiso, setMensajePermiso] = useState('');
  const [roles, setRoles] = useState<RolRegional[]>([]);
  const [rolId, setRolId] = useState<string | null>(null);
  const [rolEditorId, setRolEditorId] = useState<string | null>(null);
  const [departamentoEditorId, setDepartamentoEditorId] = useState<string | null>(null);
  const [nombreDepartamentoEditor, setNombreDepartamentoEditor] = useState('');
  const [nombreRolEditor, setNombreRolEditor] = useState('');
  const [permisos, setPermisos] = useState<Permiso[]>([]);
  const [permisosRol, setPermisosRol] = useState<string[]>([]);
  const [departamentos, setDepartamentos] = useState<DepartamentoRegional[]>([]);
  const [codigoEmpresa, setCodigoEmpresa] = useState('');
  const [nombreEmpresa, setNombreEmpresa] = useState('');
  const [codigoNuevo, setCodigoNuevo] = useState('');
  const [nombreNuevo, setNombreNuevo] = useState('');
  const [codigoCatalogo, setCodigoCatalogo] = useState('');
  const [nombreCatalogo, setNombreCatalogo] = useState('');
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [esquemaActualizado, setEsquemaActualizado] = useState(false);

  const cargar = async () => {
    const [r, e, u, p, disponible] = await Promise.all([
      listarRegiones(),
      listarEmpresas(),
      listarUsuarios(),
      listarPermisos(),
      origenDisponible(),
    ]);
    setRegiones(r);
    setEmpresas(e);
    setUsuarios(u);
    setPermisos(p);
    setEsquemaActualizado(disponible);
    setRegionId((actual) => actual ?? e[0]?.region_id ?? r[0]?.id ?? null);
    setEmpresaId((actual) => actual ?? e[0]?.id ?? null);
    setUsuarioId((actual) => actual ?? u[0]?.id ?? null);
  };
  useEffect(() => {
    queueMicrotask(() => {
      void cargar()
        .catch(mostrarError)
        .finally(() => setCargando(false));
    });
  }, []);
  useEffect(() => {
    if (!regionId) return;
    let vigente = true;
    Promise.all([listarRolesRegionales(regionId), listarDepartamentosRegionales(regionId)])
      .then(([r, d]) => {
        if (vigente) {
          setRoles(r);
          setDepartamentos(d);
        }
      })
      .catch(mostrarError);
    return () => {
      vigente = false;
    };
  }, [regionId]);
  useEffect(() => {
    const empresa = empresas.find((e) => e.id === empresaId);
    if (empresa)
      queueMicrotask(() => {
        setCodigoEmpresa(empresa.codigo);
        setNombreEmpresa(empresa.nombre);
      });
  }, [empresas, empresaId]);
  useEffect(() => {
    if (!usuarioId) return;
    let vigente = true;
    void Promise.all([listarEmpresasUsuario(usuarioId), listarRolesUsuario(usuarioId)])
      .then(([lista, asignados]) => {
        if (vigente) {
          setMembresias(lista);
          setRolesUsuario(asignados);
        }
      })
      .catch(mostrarError);
    return () => {
      vigente = false;
    };
  }, [usuarioId]);
  useEffect(() => {
    if (!esquemaActualizado || !usuarioId || !empresaId) return;
    let vigente = true;
    void listarPermisosUsuario(usuarioId, empresaId)
      .then((lista) => {
        if (vigente) setPermisosUsuario(lista);
      })
      .catch(mostrarError);
    return () => {
      vigente = false;
    };
  }, [esquemaActualizado, usuarioId, empresaId]);
  useEffect(() => {
    const ids = rolesUsuario
      .filter((asignado) => asignado.empresa_id === empresaId)
      .map((asignado) => asignado.roles[0]?.catalogo_id)
      .filter((id): id is string => !!id);
    let vigente = true;
    if (ids.length === 0) {
      queueMicrotask(() => {
        if (vigente) {
          setPermisosPorRolUsuario([]);
          setPermisosPorRolListos(true);
        }
      });
      return () => {
        vigente = false;
      };
    }
    queueMicrotask(() => {
      if (vigente) setPermisosPorRolListos(false);
    });
    void Promise.all(ids.map(listarPermisosRolRegional))
      .then((listas) => {
        if (vigente) {
          setPermisosPorRolUsuario([...new Set(listas.flat())]);
          setPermisosPorRolListos(true);
        }
      })
      .catch(mostrarError);
    return () => {
      vigente = false;
    };
  }, [rolesUsuario, empresaId]);
  useEffect(() => {
    if (!empresaId) return;
    let vigente = true;
    void listarSolicitudes(empresaId)
      .then((lista) => {
        if (vigente) setSolicitudes(lista);
      })
      .catch(mostrarError);
    return () => {
      vigente = false;
    };
  }, [empresaId]);
  useEffect(() => {
    if (!rolEditorId) return;
    let vigente = true;
    void listarPermisosRolRegional(rolEditorId)
      .then((lista) => {
        if (vigente) setPermisosRol(lista);
      })
      .catch(mostrarError);
    return () => {
      vigente = false;
    };
  }, [rolEditorId]);
  const ejecutar = async (accion: () => Promise<void>) => {
    try {
      setGuardando(true);
      await accion();
    } catch (error) {
      mostrarError(error);
    } finally {
      setGuardando(false);
    }
  };
  const empresaSeleccionada = empresas.find((e) => e.id === empresaId);
  const usuarioSeleccionado = usuarios.find((u) => u.id === usuarioId);
  const membresiaSeleccionada = membresias.find((m) => m.empresa_id === empresaId);
  const rolesEmpresa = roles.filter(
    (r) => r.region_id === empresaSeleccionada?.region_id && r.activo,
  );
  const permisosAdicionales = permisos.filter((p) => !permisosPorRolUsuario.includes(p.codigo));
  const elegirEmpresa = (id: string) => {
    setEmpresaId(id);
    setRegionId(empresas.find((e) => e.id === id)?.region_id ?? regionId);
    setRolId(null);
    setPermisosUsuario([]);
    setPermisosPorRolUsuario([]);
    setPermisosPorRolListos(false);
    setMostrarPermisosAdicionales(false);
    setMensajePermiso('');
  };
  const elegirUsuario = (id: string) => {
    setUsuarioId(id);
    setRolId(null);
    setMembresias([]);
    setRolesUsuario([]);
    setPermisosUsuario([]);
    setPermisosPorRolUsuario([]);
    setPermisosPorRolListos(false);
    setMostrarPermisosAdicionales(false);
    setMostrarAsignaciones(false);
    setMensajePermiso('');
  };
  const elegirRegionCatalogo = (id: string) => {
    setRegionId(id);
    setRolEditorId(null);
    setDepartamentoEditorId(null);
    setPermisosRol([]);
  };
  const alternarPermisoUsuario = (codigo: string, otorgar: boolean) => {
    if (!usuarioId || !empresaId) return;
    void ejecutar(async () => {
      await cambiarPermisoUsuario(usuarioId, empresaId, codigo, otorgar);
      setPermisosUsuario(await listarPermisosUsuario(usuarioId, empresaId));
      setMensajePermiso('Permisos actualizados.');
    });
  };
  const buscar = () => {
    if (!empresaId || !correo.trim()) return;
    void ejecutar(async () => {
      const encontrado = await buscarUsuario(empresaId, correo);
      if (!encontrado) throw new Error('No existe una cuenta confirmada con ese correo.');
      setUsuarios((actual) =>
        actual.some((u) => u.id === encontrado.id) ? actual : [...actual, encontrado],
      );
      elegirUsuario(encontrado.id);
      setCorreo('');
    });
  };

  return (
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      <Text style={[styles.title, { color: colors.text }]}>Administración</Text>
      {!cargando && !esquemaActualizado && (
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={{ color: colors.text }}>Actualización de base de datos pendiente</Text>
          <Text style={{ color: colors.textSecondary }}>
            La empresa de origen y los permisos directos estarán disponibles cuando se aplique la
            migración pendiente.
          </Text>
        </View>
      )}
      <View style={styles.tabs}>
        {(['usuarios', 'empresas', 'catalogo'] as const).map((item) => (
          <AppButton
            key={item}
            title={{ usuarios: 'Usuarios', empresas: 'Empresas', catalogo: 'Catálogo' }[item]}
            variant={seccion === item ? 'primary' : 'outline'}
            size="sm"
            fullWidth={false}
            onPress={() => setSeccion(item)}
          />
        ))}
      </View>
      {cargando ? (
        <ActivityIndicator color={colors.primary} />
      ) : seccion === 'usuarios' ? (
        <>
          <Text style={[styles.heading, { color: colors.text }]}>Acceso del usuario</Text>
          <Text style={{ color: colors.textSecondary }}>
            Selecciona un usuario para gestionar su país de origen, las empresas a las que accede,
            sus roles y permisos.
          </Text>
          <AppSelect
            label="Usuario"
            value={usuarioId}
            options={usuarios.map((u) => ({ label: u.nombre, value: u.id }))}
            onChange={elegirUsuario}
          />
          {esquemaActualizado && usuarioId && (
            <Text style={{ color: colors.textSecondary }}>
              Empresa de origen:{' '}
              {empresas.find((e) => e.id === usuarioSeleccionado?.empresa_origen_id)?.nombre ??
                (usuarioSeleccionado?.empresa_origen_id
                  ? 'Fuera de tu alcance'
                  : 'Pendiente de asignar')}
            </Text>
          )}
          <AppInput
            label="Buscar otra cuenta por correo"
            value={correo}
            onChangeText={setCorreo}
            autoCapitalize="none"
            keyboardType="email-address"
          />
          <AppButton
            title="Buscar usuario"
            variant="outline"
            disabled={!empresaId || !correo.trim()}
            loading={guardando}
            onPress={buscar}
          />
          <AppSelect
            label="Empresa o país"
            value={empresaId}
            options={empresas
              .filter((e) => e.activo)
              .map((e) => ({ label: e.nombre, value: e.id }))}
            onChange={elegirEmpresa}
          />
          {usuarioId && empresaId && (
            <Text style={{ color: colors.textSecondary }}>
              Rol actual:{' '}
              {rolesUsuario
                .filter((asignado) => asignado.empresa_id === empresaId)
                .map((asignado) => asignado.roles[0]?.nombre)
                .filter(Boolean)
                .join(', ') || 'Sin rol en esta empresa'}
            </Text>
          )}
          <AppSelect
            label="Asignar rol en esta empresa"
            value={rolId}
            options={rolesEmpresa.map((r) => ({ label: r.nombre, value: r.id }))}
            onChange={setRolId}
          />
          <AppButton
            title="Asignar empresa y rol"
            disabled={!usuarioId || !empresaId || !rolId}
            loading={guardando}
            onPress={() => {
              if (usuarioId && empresaId && rolId)
                void ejecutar(async () => {
                  await asignarUsuarioEmpresa(usuarioId, empresaId, rolId);
                  setMembresias(await listarEmpresasUsuario(usuarioId));
                  setRolesUsuario(await listarRolesUsuario(usuarioId));
                  setUsuarios(await listarUsuarios());
                });
            }}
          />
          {usuarioId && (
            <AppButton
              title={
                mostrarAsignaciones
                  ? 'Ocultar empresas asignadas'
                  : `Ver empresas asignadas (${membresias.length})`
              }
              size="sm"
              variant="ghost"
              onPress={() => setMostrarAsignaciones((actual) => !actual)}
            />
          )}
          {usuarioId && mostrarAsignaciones && (
            <View
              style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}
            >
              <Text style={[styles.heading, { color: colors.text }]}>Empresas asignadas</Text>
              {membresias.length === 0 && (
                <Text style={{ color: colors.textSecondary }}>Sin empresas asignadas.</Text>
              )}
              {membresias.map((m) => (
                <View key={m.empresa_id} style={styles.row}>
                  <Text style={[styles.flex, { color: colors.text }]}>
                    {empresas.find((e) => e.id === m.empresa_id)?.nombre ?? m.empresa_id}
                    {m.activo ? '' : ' · Inactivo'}
                    {esquemaActualizado && m.empresa_id === usuarioSeleccionado?.empresa_origen_id
                      ? ' · Origen'
                      : ''}
                  </Text>
                  {esquemaActualizado &&
                    m.activo &&
                    m.empresa_id !== usuarioSeleccionado?.empresa_origen_id && (
                      <AppButton
                        title="Hacer origen"
                        size="sm"
                        variant="outline"
                        fullWidth={false}
                        loading={guardando}
                        onPress={() =>
                          void ejecutar(async () => {
                            await definirEmpresaOrigen(usuarioId, m.empresa_id);
                            setUsuarios(await listarUsuarios());
                          })
                        }
                      />
                    )}
                  <AppButton
                    title={m.activo ? 'Desactivar' : 'Activar'}
                    size="sm"
                    variant="outline"
                    fullWidth={false}
                    disabled={
                      esquemaActualizado &&
                      m.activo &&
                      m.empresa_id === usuarioSeleccionado?.empresa_origen_id
                    }
                    loading={guardando}
                    onPress={() =>
                      void ejecutar(async () => {
                        await cambiarEstadoMiembro(m.empresa_id, usuarioId, !m.activo);
                        setMembresias(await listarEmpresasUsuario(usuarioId));
                      })
                    }
                  />
                </View>
              ))}
              {rolesUsuario
                .filter((asignado) => asignado.empresa_id === empresaId)
                .map((asignado) => (
                  <View key={`${asignado.empresa_id}-${asignado.rol_id}`} style={styles.row}>
                    <Text style={[styles.flex, { color: colors.text }]}>
                      Rol en {empresaSeleccionada?.nombre}: {asignado.roles[0]?.nombre ?? 'Rol'}
                    </Text>
                    <AppButton
                      title="Quitar rol"
                      size="sm"
                      variant="outline"
                      fullWidth={false}
                      loading={guardando}
                      onPress={() => {
                        if (usuarioId)
                          void ejecutar(async () => {
                            await quitarRolUsuario(usuarioId, asignado.empresa_id, asignado.rol_id);
                            setRolesUsuario(await listarRolesUsuario(usuarioId));
                          });
                      }}
                    />
                  </View>
                ))}
            </View>
          )}
          {esquemaActualizado && usuarioId && empresaId && membresiaSeleccionada?.activo && (
            <View
              style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}
            >
              <Text style={[styles.heading, { color: colors.text }]}>
                Permisos en {empresaSeleccionada?.nombre}
              </Text>
              <Text style={{ color: colors.textSecondary }}>
                {permisosPorRolListos
                  ? `El rol ya concede ${permisosPorRolUsuario.length} permisos. Puedes agregar accesos puntuales a este usuario.`
                  : 'Cargando permisos del rol...'}
              </Text>
              {permisosAdicionales.length > 0 && (
                <AppButton
                  title={
                    mostrarPermisosAdicionales
                      ? 'Ocultar permisos adicionales'
                      : `Permisos adicionales (${permisosUsuario.filter((codigo) => !permisosPorRolUsuario.includes(codigo)).length})`
                  }
                  size="sm"
                  variant="outline"
                  disabled={!permisosPorRolListos}
                  onPress={() => setMostrarPermisosAdicionales((actual) => !actual)}
                />
              )}
              {mostrarPermisosAdicionales && permisosPorRolListos && (
                <>
                  <Text style={{ color: colors.textSecondary }}>
                    Marca un permiso para guardarlo al instante.
                  </Text>
                  <PermissionList
                    permisos={permisosAdicionales}
                    seleccionados={permisosUsuario}
                    disabled={guardando}
                    onToggle={alternarPermisoUsuario}
                  />
                </>
              )}
              {!!mensajePermiso && (
                <Text style={{ color: colors.textSecondary }}>{mensajePermiso}</Text>
              )}
            </View>
          )}
          <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.heading, { color: colors.text }]}>
              Registrar o invitar usuario
            </Text>
            <Text style={{ color: colors.textSecondary }}>
              La persona recibirá un correo para establecer su acceso. Solo puedes asignarla a una
              empresa que administras.
            </Text>
            <AppInput
              label="Correo del nuevo usuario"
              value={correoInvitacion}
              onChangeText={setCorreoInvitacion}
              autoCapitalize="none"
              keyboardType="email-address"
            />
            <AppButton
              title="Invitar y asignar rol"
              disabled={!correoInvitacion.trim() || !empresaId || !rolId}
              loading={guardando}
              onPress={() => {
                if (empresaId && rolId)
                  void ejecutar(async () => {
                    const resultado = await invitarUsuario(correoInvitacion, empresaId, rolId);
                    setCorreoInvitacion('');
                    await cargar();
                    setUsuarioId(resultado.usuarioId);
                  });
              }}
            />
          </View>
          <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.heading, { color: colors.text }]}>Solicitudes pendientes</Text>
            {solicitudes.length === 0 && (
              <Text style={{ color: colors.textSecondary }}>
                No hay solicitudes pendientes para esta empresa.
              </Text>
            )}
            {solicitudes.map((solicitud) => (
              <View key={solicitud.id} style={styles.row}>
                <Text style={[styles.flex, { color: colors.text }]}>
                  {solicitud.solicitante?.nombre ?? solicitud.usuario_id}
                </Text>
                <AppButton
                  title="Aprobar"
                  size="sm"
                  fullWidth={false}
                  disabled={!rolId}
                  loading={guardando}
                  onPress={() => {
                    if (rolId && empresaId)
                      void ejecutar(async () => {
                        await resolverSolicitud(solicitud.id, rolId, true);
                        setSolicitudes(await listarSolicitudes(empresaId));
                      });
                  }}
                />
                <AppButton
                  title="Rechazar"
                  size="sm"
                  variant="outline"
                  fullWidth={false}
                  loading={guardando}
                  onPress={() => {
                    if (empresaId)
                      void ejecutar(async () => {
                        await resolverSolicitud(solicitud.id, rolId ?? '', false);
                        setSolicitudes(await listarSolicitudes(empresaId));
                      });
                  }}
                />
              </View>
            ))}
          </View>
        </>
      ) : seccion === 'empresas' ? (
        <>
          <Text style={[styles.heading, { color: colors.text }]}>Empresas de la región</Text>
          <AppSelect
            label="Empresa"
            value={empresaId}
            options={empresas.map((e) => ({ label: e.nombre, value: e.id }))}
            onChange={elegirEmpresa}
          />
          {empresaId && (
            <View
              style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}
            >
              <AppInput label="Código" value={codigoEmpresa} onChangeText={setCodigoEmpresa} />
              <AppInput label="Nombre" value={nombreEmpresa} onChangeText={setNombreEmpresa} />
              <AppButton
                title="Guardar cambios"
                variant="outline"
                loading={guardando}
                disabled={!codigoEmpresa.trim() || !nombreEmpresa.trim()}
                onPress={() =>
                  void ejecutar(async () => {
                    await actualizarEmpresa(empresaId, codigoEmpresa, nombreEmpresa, true);
                    await cargar();
                  })
                }
              />
            </View>
          )}
          <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.heading, { color: colors.text }]}>Registrar empresa</Text>
            <AppSelect
              label="Región"
              value={regionId}
              options={regiones.map((r) => ({ label: r.nombre, value: r.id }))}
              onChange={setRegionId}
            />
            <AppInput
              label="Código"
              value={codigoNuevo}
              onChangeText={setCodigoNuevo}
              maxLength={30}
            />
            <AppInput
              label="Nombre"
              value={nombreNuevo}
              onChangeText={setNombreNuevo}
              maxLength={160}
            />
            <AppButton
              title="Crear empresa"
              loading={guardando}
              disabled={!regionId || !codigoNuevo.trim() || !nombreNuevo.trim()}
              onPress={() => {
                if (regionId)
                  void ejecutar(async () => {
                    const id = await crearEmpresa(codigoNuevo, nombreNuevo, regionId);
                    setCodigoNuevo('');
                    setNombreNuevo('');
                    await cargar();
                    setEmpresaId(id);
                  });
              }}
            />
          </View>
        </>
      ) : (
        <>
          <Text style={[styles.heading, { color: colors.text }]}>Catálogo regional</Text>
          <Text style={{ color: colors.textSecondary }}>
            Estos departamentos y roles son comunes para todas las empresas de la región. Sus casos
            y asignaciones siguen separados por empresa.
          </Text>
          <AppSelect
            label="Región"
            value={regionId}
            options={regiones.map((r) => ({ label: r.nombre, value: r.id }))}
            onChange={elegirRegionCatalogo}
          />
          {regionId && (
            <>
              <View
                style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}
              >
                <Text style={[styles.heading, { color: colors.text }]}>Departamentos</Text>
                <AppSelect
                  label="Departamento"
                  value={departamentoEditorId}
                  options={departamentos.map((d) => ({
                    label: `${d.nombre}${d.activo ? '' : ' (inactivo)'}`,
                    value: d.id,
                  }))}
                  onChange={(id) => {
                    setDepartamentoEditorId(id);
                    setNombreDepartamentoEditor(
                      departamentos.find((d) => d.id === id)?.nombre ?? '',
                    );
                  }}
                />
                {departamentoEditorId && (
                  <>
                    <AppInput
                      label="Nombre del departamento"
                      value={nombreDepartamentoEditor}
                      onChangeText={setNombreDepartamentoEditor}
                    />
                    <AppButton
                      title="Guardar departamento"
                      variant="outline"
                      disabled={!nombreDepartamentoEditor.trim()}
                      loading={guardando}
                      onPress={() =>
                        void ejecutar(async () => {
                          const actual = departamentos.find((d) => d.id === departamentoEditorId);
                          await actualizarDepartamentoRegional(
                            departamentoEditorId,
                            nombreDepartamentoEditor,
                            actual?.activo ?? true,
                          );
                          setDepartamentos(await listarDepartamentosRegionales(regionId));
                        })
                      }
                    />
                    <AppButton
                      title={
                        departamentos.find((d) => d.id === departamentoEditorId)?.activo
                          ? 'Desactivar departamento'
                          : 'Activar departamento'
                      }
                      variant="ghost"
                      loading={guardando}
                      onPress={() =>
                        void ejecutar(async () => {
                          const actual = departamentos.find((d) => d.id === departamentoEditorId);
                          await actualizarDepartamentoRegional(
                            departamentoEditorId,
                            nombreDepartamentoEditor,
                            !actual?.activo,
                          );
                          setDepartamentos(await listarDepartamentosRegionales(regionId));
                        })
                      }
                    />
                  </>
                )}
                <AppInput
                  label="Código nuevo"
                  value={codigoCatalogo}
                  onChangeText={setCodigoCatalogo}
                  maxLength={40}
                />
                <AppInput
                  label="Nombre nuevo"
                  value={nombreCatalogo}
                  onChangeText={setNombreCatalogo}
                  maxLength={120}
                />
                <AppButton
                  title="Crear departamento regional"
                  variant="outline"
                  disabled={!codigoCatalogo.trim() || !nombreCatalogo.trim()}
                  loading={guardando}
                  onPress={() =>
                    void ejecutar(async () => {
                      await crearDepartamentoRegional(regionId, codigoCatalogo, nombreCatalogo);
                      setCodigoCatalogo('');
                      setNombreCatalogo('');
                      setDepartamentos(await listarDepartamentosRegionales(regionId));
                    })
                  }
                />
              </View>
              <View
                style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}
              >
                <Text style={[styles.heading, { color: colors.text }]}>Roles y permisos</Text>
                <AppSelect
                  label="Rol"
                  value={rolEditorId}
                  options={roles.map((r) => ({
                    label: `${r.nombre}${r.activo ? '' : ' (inactivo)'}`,
                    value: r.id,
                  }))}
                  onChange={(id) => {
                    setRolEditorId(id);
                    setPermisosRol([]);
                    setNombreRolEditor(roles.find((r) => r.id === id)?.nombre ?? '');
                  }}
                />
                {rolEditorId && roles.find((r) => r.id === rolEditorId)?.codigo !== 'ADMIN' && (
                  <>
                    <AppInput
                      label="Nombre del rol"
                      value={nombreRolEditor}
                      onChangeText={setNombreRolEditor}
                    />
                    <AppButton
                      title="Guardar rol"
                      variant="outline"
                      disabled={!nombreRolEditor.trim()}
                      loading={guardando}
                      onPress={() =>
                        void ejecutar(async () => {
                          const actual = roles.find((r) => r.id === rolEditorId);
                          await actualizarRolRegional(
                            rolEditorId,
                            nombreRolEditor,
                            actual?.activo ?? true,
                          );
                          setRoles(await listarRolesRegionales(regionId));
                        })
                      }
                    />
                    <AppButton
                      title={
                        roles.find((r) => r.id === rolEditorId)?.activo
                          ? 'Desactivar rol'
                          : 'Activar rol'
                      }
                      variant="ghost"
                      loading={guardando}
                      onPress={() =>
                        void ejecutar(async () => {
                          const actual = roles.find((r) => r.id === rolEditorId);
                          await actualizarRolRegional(
                            rolEditorId,
                            nombreRolEditor,
                            !actual?.activo,
                          );
                          setRoles(await listarRolesRegionales(regionId));
                        })
                      }
                    />
                  </>
                )}
                {rolEditorId && roles.find((r) => r.id === rolEditorId)?.codigo !== 'ADMIN' && (
                  <>
                    <Text style={{ color: colors.textSecondary }}>
                      Los cambios se guardan al marcar cada permiso y aplican a toda la región.
                    </Text>
                    <PermissionList
                      permisos={permisos}
                      seleccionados={permisosRol}
                      disabled={guardando}
                      onToggle={(codigo, otorgar) =>
                        void ejecutar(async () => {
                          await cambiarPermisoRolRegional(rolEditorId, codigo, otorgar);
                          setPermisosRol(await listarPermisosRolRegional(rolEditorId));
                        })
                      }
                    />
                  </>
                )}
                {rolEditorId && roles.find((r) => r.id === rolEditorId)?.codigo === 'ADMIN' && (
                  <Text style={{ color: colors.textSecondary }}>
                    Los permisos del Administrador están protegidos.
                  </Text>
                )}
                <AppInput
                  label="Código del nuevo rol"
                  value={codigoCatalogo}
                  onChangeText={setCodigoCatalogo}
                  maxLength={40}
                />
                <AppInput
                  label="Nombre del nuevo rol"
                  value={nombreCatalogo}
                  onChangeText={setNombreCatalogo}
                  maxLength={100}
                />
                <AppButton
                  title="Crear rol regional"
                  variant="outline"
                  disabled={!codigoCatalogo.trim() || !nombreCatalogo.trim()}
                  loading={guardando}
                  onPress={() =>
                    void ejecutar(async () => {
                      await crearRolRegional(regionId, codigoCatalogo, nombreCatalogo);
                      setCodigoCatalogo('');
                      setNombreCatalogo('');
                      setRoles(await listarRolesRegionales(regionId));
                    })
                  }
                />
              </View>
            </>
          )}
        </>
      )}
    </ScrollView>
  );
}
const styles = StyleSheet.create({
  container: { padding: 20, paddingBottom: 48, gap: 16 },
  title: { fontSize: 27, fontWeight: '700' },
  heading: { fontSize: 17, fontWeight: '700' },
  tabs: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  card: { borderWidth: 1, borderRadius: 16, padding: 16, gap: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  flex: { flex: 1 },
});
