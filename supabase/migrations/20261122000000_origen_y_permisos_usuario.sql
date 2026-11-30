BEGIN;

-- La empresa de origen es una membresía activa del usuario.
ALTER TABLE public.usuarios
  ADD COLUMN empresa_origen_id uuid REFERENCES public.empresas(id);

UPDATE public.usuarios u SET empresa_origen_id = (
  SELECT ue.empresa_id FROM public.usuarios_empresas ue
  JOIN public.empresas e ON e.id = ue.empresa_id
  WHERE ue.usuario_id = u.id AND ue.activo AND e.activo
  ORDER BY ue.creado_en, ue.empresa_id LIMIT 1
)
WHERE EXISTS (SELECT 1 FROM public.usuarios_empresas ue
              JOIN public.empresas e ON e.id = ue.empresa_id
              WHERE ue.usuario_id = u.id AND ue.activo AND e.activo);

CREATE INDEX usuarios_empresa_origen_idx ON public.usuarios(empresa_origen_id)
  WHERE empresa_origen_id IS NOT NULL;

CREATE FUNCTION app_private.mantener_empresa_origen() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF EXISTS (SELECT 1 FROM public.usuarios u
               WHERE u.id = OLD.usuario_id AND u.empresa_origen_id = OLD.empresa_id) THEN
      RAISE EXCEPTION 'Seleccione otra empresa de origen antes de quitar esta membresía';
    END IF;
    RETURN OLD;
  END IF;
  IF NOT NEW.activo AND EXISTS (SELECT 1 FROM public.usuarios u
                                WHERE u.id = NEW.usuario_id AND u.empresa_origen_id = NEW.empresa_id) THEN
    RAISE EXCEPTION 'Seleccione otra empresa de origen antes de desactivar esta membresía';
  END IF;
  IF NEW.activo THEN
    UPDATE public.usuarios SET empresa_origen_id = NEW.empresa_id
    WHERE id = NEW.usuario_id AND empresa_origen_id IS NULL;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION app_private.mantener_empresa_origen() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER cabo_origen_membresia AFTER INSERT OR UPDATE OF activo ON public.usuarios_empresas
  FOR EACH ROW EXECUTE FUNCTION app_private.mantener_empresa_origen();
CREATE TRIGGER cabo_origen_membresia_borrado BEFORE DELETE ON public.usuarios_empresas
  FOR EACH ROW EXECUTE FUNCTION app_private.mantener_empresa_origen();

CREATE FUNCTION public.definir_empresa_origen(p_usuario uuid, p_empresa uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_origen uuid;
BEGIN
  SELECT empresa_origen_id INTO v_origen FROM public.usuarios WHERE id = p_usuario FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Usuario no disponible'; END IF;
  IF NOT app_private.tiene_permiso(p_empresa, 'USUARIOS.ASIGNAR') OR
     (v_origen IS NOT NULL AND v_origen <> p_empresa AND
      NOT app_private.tiene_permiso(v_origen, 'USUARIOS.ASIGNAR')) THEN
    RAISE EXCEPTION 'Sin permiso para cambiar la empresa de origen';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.usuarios_empresas ue
                 JOIN public.empresas e ON e.id = ue.empresa_id
                 WHERE ue.usuario_id = p_usuario AND ue.empresa_id = p_empresa
                   AND ue.activo AND e.activo) THEN
    RAISE EXCEPTION 'La empresa de origen debe ser una empresa activa del usuario';
  END IF;
  UPDATE public.usuarios SET empresa_origen_id = p_empresa WHERE id = p_usuario;
END;
$$;
REVOKE ALL ON FUNCTION public.definir_empresa_origen(uuid,uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.definir_empresa_origen(uuid,uuid) TO authenticated;

-- Los permisos directos siempre tienen alcance de empresa.
CREATE TABLE public.usuarios_permisos (
  usuario_id uuid NOT NULL,
  empresa_id uuid NOT NULL,
  permiso_codigo varchar(100) NOT NULL REFERENCES public.permisos(codigo),
  creado_en timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(usuario_id, empresa_id, permiso_codigo),
  FOREIGN KEY(usuario_id, empresa_id)
    REFERENCES public.usuarios_empresas(usuario_id, empresa_id) ON DELETE CASCADE
);
CREATE INDEX usuarios_permisos_empresa_idx ON public.usuarios_permisos(empresa_id, permiso_codigo);
ALTER TABLE public.usuarios_permisos ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.usuarios_permisos FROM anon, authenticated;
GRANT SELECT ON public.usuarios_permisos TO authenticated;
CREATE POLICY usuarios_permisos_lectura ON public.usuarios_permisos FOR SELECT TO authenticated
USING (app_private.es_admin_plataforma((SELECT auth.uid())) OR
       (usuario_id = (SELECT auth.uid()) AND app_private.es_miembro(empresa_id)) OR
       app_private.tiene_permiso(empresa_id, 'USUARIOS.VER'));

CREATE OR REPLACE FUNCTION app_private.tiene_permiso(p_empresa uuid, p_codigo text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT app_private.es_admin_plataforma((SELECT auth.uid())) OR EXISTS (
    SELECT 1 FROM public.usuarios_empresas ue
    JOIN public.usuarios u ON u.id = ue.usuario_id
    JOIN public.empresas e ON e.id = ue.empresa_id
    WHERE ue.usuario_id = (SELECT auth.uid()) AND ue.empresa_id = p_empresa
      AND ue.activo AND u.activo AND e.activo AND (
        EXISTS (SELECT 1 FROM public.usuarios_permisos up
                WHERE up.usuario_id = ue.usuario_id AND up.empresa_id = ue.empresa_id
                  AND up.permiso_codigo = p_codigo) OR
        EXISTS (SELECT 1 FROM public.usuarios_roles ur
                JOIN public.roles r ON r.id = ur.rol_id AND r.empresa_id = ur.empresa_id
                WHERE ur.usuario_id = ue.usuario_id AND ur.empresa_id = ue.empresa_id
                  AND r.activo AND (
                    EXISTS (SELECT 1 FROM public.catalogo_roles_permisos cp
                            WHERE cp.rol_id = r.catalogo_id AND cp.permiso_codigo = p_codigo) OR
                    (r.catalogo_id IS NULL AND EXISTS (SELECT 1 FROM public.roles_permisos rp
                                                        WHERE rp.rol_id = r.id AND rp.permiso_codigo = p_codigo))
                  ))
      )
  );
$$;

CREATE FUNCTION public.cambiar_permiso_usuario(p_usuario uuid, p_empresa uuid,
  p_permiso varchar, p_otorgar boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT app_private.tiene_permiso(p_empresa, 'USUARIOS.ASIGNAR') OR
     NOT app_private.tiene_permiso(p_empresa, 'ROLES.GESTIONAR') THEN
    RAISE EXCEPTION 'Sin permiso para gestionar permisos de usuarios';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.usuarios_empresas ue
                 JOIN public.empresas e ON e.id = ue.empresa_id
                 WHERE ue.usuario_id = p_usuario AND ue.empresa_id = p_empresa
                   AND ue.activo AND e.activo) THEN
    RAISE EXCEPTION 'El usuario no tiene acceso activo a la empresa';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.permisos WHERE codigo = p_permiso) THEN
    RAISE EXCEPTION 'Permiso no disponible';
  END IF;
  IF p_otorgar THEN
    INSERT INTO public.usuarios_permisos(usuario_id, empresa_id, permiso_codigo)
    VALUES (p_usuario, p_empresa, p_permiso) ON CONFLICT DO NOTHING;
  ELSE
    DELETE FROM public.usuarios_permisos
    WHERE usuario_id = p_usuario AND empresa_id = p_empresa AND permiso_codigo = p_permiso;
  END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.cambiar_permiso_usuario(uuid,uuid,varchar,boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cambiar_permiso_usuario(uuid,uuid,varchar,boolean) TO authenticated;

CREATE FUNCTION public.mis_permisos(p_empresa uuid) RETURNS TABLE(codigo varchar)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT p.codigo FROM public.permisos p
  WHERE app_private.tiene_permiso(p_empresa, p.codigo);
$$;
REVOKE ALL ON FUNCTION public.mis_permisos(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mis_permisos(uuid) TO authenticated;

COMMIT;
