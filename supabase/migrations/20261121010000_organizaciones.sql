BEGIN;

CREATE TABLE public.departamentos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL REFERENCES public.empresas(id) ON DELETE CASCADE,
  nombre varchar(120) NOT NULL CHECK (length(btrim(nombre)) > 0),
  activo boolean NOT NULL DEFAULT true,
  UNIQUE (id, empresa_id),
  UNIQUE (empresa_id, nombre)
);
CREATE INDEX departamentos_empresa_idx ON public.departamentos(empresa_id);
ALTER TABLE public.departamentos ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.departamentos FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE (nombre, activo) ON public.departamentos TO authenticated;
CREATE POLICY departamentos_ver ON public.departamentos FOR SELECT TO authenticated
USING (app_private.es_miembro(empresa_id));
CREATE POLICY departamentos_crear ON public.departamentos FOR INSERT TO authenticated
WITH CHECK (app_private.tiene_permiso(empresa_id, 'EMPRESAS.EDITAR'));
CREATE POLICY departamentos_editar ON public.departamentos FOR UPDATE TO authenticated
USING (app_private.tiene_permiso(empresa_id, 'EMPRESAS.EDITAR'))
WITH CHECK (app_private.tiene_permiso(empresa_id, 'EMPRESAS.EDITAR'));

ALTER TABLE public.casos ADD COLUMN departamento_id uuid;
ALTER TABLE public.casos ADD COLUMN recurrencia_clave varchar(120);
ALTER TABLE public.casos ADD CONSTRAINT casos_departamento_empresa_fk
  FOREIGN KEY (departamento_id, empresa_id) REFERENCES public.departamentos(id, empresa_id);
CREATE INDEX casos_recurrencia_idx ON public.casos(empresa_id, recurrencia_clave)
  WHERE recurrencia_clave IS NOT NULL;
GRANT UPDATE (departamento_id, recurrencia_clave) ON public.casos TO authenticated;

CREATE FUNCTION app_private.validar_extension_caso() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF NEW.departamento_id IS DISTINCT FROM OLD.departamento_id AND
     NOT app_private.tiene_permiso(OLD.empresa_id, 'CASOS.ASIGNAR') THEN
    RAISE EXCEPTION 'Sin permiso para asignar departamento';
  END IF;
  IF NEW.recurrencia_clave IS DISTINCT FROM OLD.recurrencia_clave AND
     NOT app_private.tiene_permiso(OLD.empresa_id, 'CASOS.EDITAR') THEN
    RAISE EXCEPTION 'Sin permiso para clasificar recurrencia';
  END IF;
  IF NEW.verificado_por IS DISTINCT FROM OLD.verificado_por AND
     NEW.verificado_por = NEW.responsable_id THEN
    RAISE EXCEPTION 'El responsable no puede verificar su propio caso';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER cabo_validar_extension_caso BEFORE UPDATE ON public.casos
FOR EACH ROW EXECUTE FUNCTION app_private.validar_extension_caso();

CREATE FUNCTION public.crear_empresa(p_codigo text, p_nombre text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_usuario uuid := (SELECT auth.uid());
  v_empresa uuid;
  v_rol uuid;
BEGIN
  IF v_usuario IS NULL THEN RAISE EXCEPTION 'Autenticación requerida'; END IF;
  IF length(btrim(p_codigo)) NOT BETWEEN 2 AND 30 OR
     length(btrim(p_nombre)) NOT BETWEEN 2 AND 160 THEN
    RAISE EXCEPTION 'Código o nombre inválido';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.usuarios WHERE id = v_usuario AND activo) THEN
    RAISE EXCEPTION 'Perfil inactivo';
  END IF;
  INSERT INTO public.empresas(codigo, nombre) VALUES (upper(btrim(p_codigo)), btrim(p_nombre))
  RETURNING id INTO v_empresa;
  INSERT INTO public.usuarios_empresas(usuario_id, empresa_id) VALUES (v_usuario, v_empresa);
  INSERT INTO public.roles(empresa_id, codigo, nombre) VALUES (v_empresa, 'ADMIN', 'Administrador')
  RETURNING id INTO v_rol;
  INSERT INTO public.roles_permisos(rol_id, permiso_codigo)
  SELECT v_rol, codigo FROM public.permisos;
  INSERT INTO public.usuarios_roles(usuario_id, empresa_id, rol_id)
  VALUES (v_usuario, v_empresa, v_rol);
  INSERT INTO public.roles(empresa_id, codigo, nombre) VALUES
    (v_empresa, 'GESTOR', 'Gestor de casos'),
    (v_empresa, 'RESPONSABLE', 'Responsable'),
    (v_empresa, 'VERIFICADOR', 'Verificador'),
    (v_empresa, 'CONSULTOR', 'Consultor');
  INSERT INTO public.roles_permisos(rol_id, permiso_codigo)
  SELECT r.id, p.codigo FROM public.roles r
  JOIN public.permisos p ON
    (r.codigo = 'GESTOR' AND p.codigo IN ('CASOS.VER','CASOS.CREAR','CASOS.EDITAR','CASOS.ASIGNAR','USUARIOS.VER')) OR
    (r.codigo = 'RESPONSABLE' AND p.codigo IN ('CASOS.VER','CASOS.CREAR','CASOS.EDITAR')) OR
    (r.codigo = 'VERIFICADOR' AND p.codigo IN ('CASOS.VER','CASOS.APROBAR','CASOS.CERRAR')) OR
    (r.codigo = 'CONSULTOR' AND p.codigo = 'CASOS.VER')
  WHERE r.empresa_id = v_empresa AND r.codigo <> 'ADMIN';
  RETURN v_empresa;
END;
$$;
REVOKE ALL ON FUNCTION public.crear_empresa(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.crear_empresa(text, text) TO authenticated;

CREATE FUNCTION public.agregar_miembro_por_correo(p_empresa uuid, p_correo text, p_rol uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_usuario uuid;
BEGIN
  IF NOT app_private.tiene_permiso(p_empresa, 'USUARIOS.ASIGNAR') OR
     NOT app_private.tiene_permiso(p_empresa, 'ROLES.ASIGNAR') THEN
    RAISE EXCEPTION 'Sin permiso para asignar usuarios';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.roles WHERE id = p_rol AND empresa_id = p_empresa AND activo) THEN
    RAISE EXCEPTION 'Rol inválido para la empresa';
  END IF;
  SELECT id INTO v_usuario FROM auth.users
  WHERE lower(email) = lower(btrim(p_correo)) AND email_confirmed_at IS NOT NULL;
  IF v_usuario IS NULL THEN RAISE EXCEPTION 'El usuario no existe o no confirmó su correo'; END IF;
  INSERT INTO public.usuarios_empresas(usuario_id, empresa_id, activo)
  VALUES (v_usuario, p_empresa, true)
  ON CONFLICT (usuario_id, empresa_id) DO UPDATE SET activo = true;
  INSERT INTO public.usuarios_roles(usuario_id, empresa_id, rol_id)
  VALUES (v_usuario, p_empresa, p_rol)
  ON CONFLICT DO NOTHING;
  RETURN v_usuario;
END;
$$;
REVOKE ALL ON FUNCTION public.agregar_miembro_por_correo(uuid, text, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.agregar_miembro_por_correo(uuid, text, uuid) TO authenticated;

COMMIT;
