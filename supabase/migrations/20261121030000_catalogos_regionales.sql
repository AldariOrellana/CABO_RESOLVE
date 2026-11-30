BEGIN;

CREATE TABLE public.regiones (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  codigo varchar(30) NOT NULL UNIQUE,
  nombre varchar(120) NOT NULL,
  activo boolean NOT NULL DEFAULT true
);
INSERT INTO public.regiones(codigo, nombre) VALUES ('CA', 'Centroamérica');

ALTER TABLE public.empresas ADD COLUMN region_id uuid REFERENCES public.regiones(id);
UPDATE public.empresas SET region_id = (SELECT id FROM public.regiones WHERE codigo = 'CA');
ALTER TABLE public.empresas ALTER COLUMN region_id SET NOT NULL;
ALTER TABLE public.empresas ALTER COLUMN region_id SET DEFAULT NULL;
CREATE INDEX empresas_region_idx ON public.empresas(region_id);

CREATE TABLE public.catalogo_departamentos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  region_id uuid NOT NULL REFERENCES public.regiones(id),
  codigo varchar(40) NOT NULL,
  nombre varchar(120) NOT NULL,
  activo boolean NOT NULL DEFAULT true,
  UNIQUE(region_id, codigo),
  UNIQUE(id, region_id)
);
INSERT INTO public.catalogo_departamentos(region_id, codigo, nombre)
SELECT r.id, d.codigo, d.nombre FROM public.regiones r CROSS JOIN (VALUES
  ('OPERACIONES','Operaciones'), ('CALIDAD','Calidad'), ('COMERCIAL','Comercial'),
  ('FINANZAS','Finanzas'), ('RRHH','Recursos Humanos'), ('TI','Tecnología'),
  ('LOGISTICA','Logística'), ('AUDITORIA','Auditoría')
) AS d(codigo,nombre) WHERE r.codigo = 'CA';

CREATE TABLE public.catalogo_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  region_id uuid NOT NULL REFERENCES public.regiones(id),
  codigo varchar(40) NOT NULL,
  nombre varchar(100) NOT NULL,
  activo boolean NOT NULL DEFAULT true,
  UNIQUE(region_id, codigo),
  UNIQUE(id, region_id)
);
INSERT INTO public.catalogo_roles(region_id, codigo, nombre)
SELECT r.id, v.codigo, v.nombre FROM public.regiones r CROSS JOIN (VALUES
  ('ADMIN','Administrador'), ('GESTOR','Gestor de casos'),
  ('RESPONSABLE','Responsable'), ('VERIFICADOR','Verificador'), ('CONSULTOR','Consultor')
) AS v(codigo,nombre) WHERE r.codigo = 'CA';

CREATE TABLE public.catalogo_roles_permisos (
  rol_id uuid NOT NULL REFERENCES public.catalogo_roles(id) ON DELETE CASCADE,
  permiso_codigo varchar(100) NOT NULL REFERENCES public.permisos(codigo),
  PRIMARY KEY(rol_id, permiso_codigo)
);
INSERT INTO public.catalogo_roles_permisos(rol_id, permiso_codigo)
SELECT cr.id, p.codigo FROM public.catalogo_roles cr CROSS JOIN public.permisos p
WHERE cr.codigo = 'ADMIN' OR
  (cr.codigo = 'GESTOR' AND p.codigo IN ('CASOS.VER','CASOS.CREAR','CASOS.EDITAR','CASOS.ASIGNAR','USUARIOS.VER')) OR
  (cr.codigo = 'RESPONSABLE' AND p.codigo IN ('CASOS.VER','CASOS.CREAR','CASOS.EDITAR')) OR
  (cr.codigo = 'VERIFICADOR' AND p.codigo IN ('CASOS.VER','CASOS.APROBAR','CASOS.CERRAR')) OR
  (cr.codigo = 'CONSULTOR' AND p.codigo = 'CASOS.VER');

ALTER TABLE public.roles ADD COLUMN catalogo_id uuid REFERENCES public.catalogo_roles(id);
UPDATE public.roles rol SET catalogo_id = cr.id
FROM public.empresas e JOIN public.catalogo_roles cr ON cr.region_id = e.region_id
WHERE rol.empresa_id = e.id AND rol.codigo = cr.codigo;
CREATE INDEX roles_catalogo_idx ON public.roles(catalogo_id);
REVOKE INSERT, UPDATE, DELETE ON public.roles, public.roles_permisos FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.agregar_miembro_por_correo(uuid,text,uuid) FROM authenticated;

CREATE FUNCTION public.crear_empresa(p_codigo text, p_nombre text, p_region uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_usuario uuid := (SELECT auth.uid()); v_empresa uuid; v_rol uuid;
BEGIN
  IF v_usuario IS NULL OR NOT EXISTS (SELECT 1 FROM public.usuarios WHERE id = v_usuario AND activo) THEN
    RAISE EXCEPTION 'Perfil inactivo o no autenticado';
  END IF;
  IF NOT app_private.es_admin_plataforma(v_usuario) AND NOT EXISTS (
    SELECT 1 FROM public.usuarios_empresas ue
    JOIN public.usuarios_roles ur ON ur.usuario_id=ue.usuario_id AND ur.empresa_id=ue.empresa_id
    JOIN public.roles r ON r.id=ur.rol_id AND r.empresa_id=ue.empresa_id
    JOIN public.empresas e ON e.id=ue.empresa_id
    WHERE ue.usuario_id=v_usuario AND ue.activo AND e.activo AND r.activo AND r.codigo='ADMIN'
  ) THEN RAISE EXCEPTION 'Solo un administrador puede crear empresas'; END IF;
  IF length(btrim(p_codigo)) NOT BETWEEN 2 AND 30 OR length(btrim(p_nombre)) NOT BETWEEN 2 AND 160 OR
     NOT EXISTS (SELECT 1 FROM public.regiones WHERE id = p_region AND activo) THEN
    RAISE EXCEPTION 'Datos de empresa o región inválidos';
  END IF;
  INSERT INTO public.empresas(codigo,nombre,region_id) VALUES (upper(btrim(p_codigo)),btrim(p_nombre),p_region)
  RETURNING id INTO v_empresa;
  INSERT INTO public.usuarios_empresas(usuario_id,empresa_id) VALUES(v_usuario,v_empresa);
  INSERT INTO public.roles(empresa_id,codigo,nombre,catalogo_id)
  SELECT v_empresa,codigo,nombre,id FROM public.catalogo_roles WHERE region_id=p_region AND activo;
  SELECT id INTO v_rol FROM public.roles WHERE empresa_id=v_empresa AND codigo='ADMIN';
  IF v_rol IS NULL THEN RAISE EXCEPTION 'La región no tiene rol administrador'; END IF;
  INSERT INTO public.usuarios_roles(usuario_id,empresa_id,rol_id) VALUES(v_usuario,v_empresa,v_rol);
  RETURN v_empresa;
END;
$$;
REVOKE ALL ON FUNCTION public.crear_empresa(text,text,uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.crear_empresa(text,text,uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.crear_empresa(p_codigo text, p_nombre text)
RETURNS uuid LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
  SELECT public.crear_empresa(p_codigo,p_nombre,(SELECT id FROM public.regiones WHERE codigo='CA'));
$$;

CREATE OR REPLACE FUNCTION app_private.tiene_permiso(p_empresa uuid, p_codigo text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT app_private.es_admin_plataforma((SELECT auth.uid())) OR EXISTS (
    SELECT 1 FROM public.usuarios_empresas ue
    JOIN public.usuarios u ON u.id = ue.usuario_id
    JOIN public.empresas e ON e.id = ue.empresa_id
    JOIN public.usuarios_roles ur ON ur.usuario_id = ue.usuario_id AND ur.empresa_id = ue.empresa_id
    JOIN public.roles r ON r.id = ur.rol_id AND r.empresa_id = ur.empresa_id
    WHERE ue.usuario_id = (SELECT auth.uid()) AND ue.empresa_id = p_empresa
      AND ue.activo AND u.activo AND e.activo AND r.activo
      AND (EXISTS (SELECT 1 FROM public.catalogo_roles_permisos cp
                   WHERE cp.rol_id = r.catalogo_id AND cp.permiso_codigo = p_codigo)
        OR (r.catalogo_id IS NULL AND EXISTS (SELECT 1 FROM public.roles_permisos rp
                                             WHERE rp.rol_id = r.id AND rp.permiso_codigo = p_codigo)))
  );
$$;

ALTER TABLE public.casos ADD COLUMN departamento_catalogo_id uuid REFERENCES public.catalogo_departamentos(id);
INSERT INTO public.catalogo_departamentos(region_id,codigo,nombre)
SELECT DISTINCT ON (e.region_id, lower(btrim(d.nombre))) e.region_id,
  'MIG_' || substring(md5(lower(btrim(d.nombre))),1,32), d.nombre
FROM public.departamentos d JOIN public.empresas e ON e.id=d.empresa_id
ORDER BY e.region_id, lower(btrim(d.nombre)), d.id
ON CONFLICT (region_id,codigo) DO NOTHING;
UPDATE public.casos c SET departamento_catalogo_id=cd.id
FROM public.departamentos d JOIN public.empresas e ON e.id=d.empresa_id
JOIN public.catalogo_departamentos cd ON cd.region_id=e.region_id
  AND cd.codigo='MIG_' || substring(md5(lower(btrim(d.nombre))),1,32)
WHERE c.departamento_id=d.id AND c.empresa_id=e.id;
GRANT UPDATE (departamento_catalogo_id) ON public.casos TO authenticated;
CREATE FUNCTION app_private.validar_departamento_regional() RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF NEW.departamento_catalogo_id IS DISTINCT FROM OLD.departamento_catalogo_id THEN
    IF NOT app_private.tiene_permiso(OLD.empresa_id, 'CASOS.ASIGNAR') OR
       NOT EXISTS (SELECT 1 FROM public.catalogo_departamentos d
                   JOIN public.empresas e ON e.region_id = d.region_id
                   WHERE d.id = NEW.departamento_catalogo_id AND e.id = OLD.empresa_id AND d.activo) THEN
      RAISE EXCEPTION 'Departamento regional no autorizado';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER cabo_validar_departamento_regional BEFORE UPDATE ON public.casos
FOR EACH ROW EXECUTE FUNCTION app_private.validar_departamento_regional();

ALTER TABLE public.regiones ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.catalogo_departamentos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.catalogo_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.catalogo_roles_permisos ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.regiones, public.catalogo_departamentos, public.catalogo_roles, public.catalogo_roles_permisos FROM anon, authenticated;
GRANT SELECT ON public.regiones, public.catalogo_departamentos, public.catalogo_roles, public.catalogo_roles_permisos TO authenticated;
CREATE POLICY regiones_leer ON public.regiones FOR SELECT TO authenticated USING (true);
CREATE POLICY catalogo_departamentos_leer ON public.catalogo_departamentos FOR SELECT TO authenticated USING (true);
CREATE POLICY catalogo_roles_leer ON public.catalogo_roles FOR SELECT TO authenticated USING (true);
CREATE POLICY catalogo_roles_permisos_leer ON public.catalogo_roles_permisos FOR SELECT TO authenticated USING (true);

CREATE FUNCTION app_private.es_admin_regional(p_region uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.usuarios_empresas ue
    JOIN public.empresas e ON e.id=ue.empresa_id
    JOIN public.usuarios u ON u.id=ue.usuario_id
    JOIN public.usuarios_roles ur ON ur.usuario_id=ue.usuario_id AND ur.empresa_id=ue.empresa_id
    JOIN public.roles r ON r.id=ur.rol_id AND r.empresa_id=ue.empresa_id
    WHERE ue.usuario_id=(SELECT auth.uid()) AND e.region_id=p_region
      AND ue.activo AND e.activo AND u.activo AND r.activo AND r.codigo='ADMIN'
  );
$$;
REVOKE ALL ON FUNCTION app_private.es_admin_regional(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION app_private.es_admin_regional(uuid) TO authenticated;

GRANT INSERT, UPDATE (nombre,activo) ON public.catalogo_departamentos, public.catalogo_roles TO authenticated;
GRANT INSERT, DELETE ON public.catalogo_roles_permisos TO authenticated;
CREATE POLICY catalogo_departamentos_crear ON public.catalogo_departamentos FOR INSERT TO authenticated
WITH CHECK (app_private.es_admin_regional(region_id));
CREATE POLICY catalogo_departamentos_editar ON public.catalogo_departamentos FOR UPDATE TO authenticated
USING (app_private.es_admin_regional(region_id)) WITH CHECK (app_private.es_admin_regional(region_id));
CREATE POLICY catalogo_roles_crear ON public.catalogo_roles FOR INSERT TO authenticated
WITH CHECK (codigo <> 'ADMIN' AND app_private.es_admin_regional(region_id));
CREATE POLICY catalogo_roles_editar ON public.catalogo_roles FOR UPDATE TO authenticated
USING (codigo <> 'ADMIN' AND app_private.es_admin_regional(region_id))
WITH CHECK (codigo <> 'ADMIN' AND app_private.es_admin_regional(region_id));
CREATE POLICY catalogo_roles_permisos_crear ON public.catalogo_roles_permisos FOR INSERT TO authenticated
WITH CHECK (EXISTS (SELECT 1 FROM public.catalogo_roles r WHERE r.id=rol_id AND r.codigo <> 'ADMIN'
  AND app_private.es_admin_regional(r.region_id)));
CREATE POLICY catalogo_roles_permisos_quitar ON public.catalogo_roles_permisos FOR DELETE TO authenticated
USING (EXISTS (SELECT 1 FROM public.catalogo_roles r WHERE r.id=rol_id AND r.codigo <> 'ADMIN'
  AND app_private.es_admin_regional(r.region_id)));

CREATE FUNCTION app_private.crear_instancias_rol_regional() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  INSERT INTO public.roles(empresa_id,codigo,nombre,catalogo_id)
  SELECT e.id,NEW.codigo,NEW.nombre,NEW.id FROM public.empresas e WHERE e.region_id=NEW.region_id
  ON CONFLICT (empresa_id,codigo) DO UPDATE
    SET catalogo_id=EXCLUDED.catalogo_id, nombre=EXCLUDED.nombre;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION app_private.crear_instancias_rol_regional() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER cabo_instancias_rol_regional AFTER INSERT ON public.catalogo_roles
FOR EACH ROW EXECUTE FUNCTION app_private.crear_instancias_rol_regional();

CREATE FUNCTION app_private.actualizar_instancias_rol_regional() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  UPDATE public.roles SET nombre=NEW.nombre, activo=NEW.activo WHERE catalogo_id=NEW.id;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION app_private.actualizar_instancias_rol_regional() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER cabo_actualizar_instancias_rol_regional AFTER UPDATE OF nombre,activo ON public.catalogo_roles
FOR EACH ROW EXECUTE FUNCTION app_private.actualizar_instancias_rol_regional();

CREATE FUNCTION public.buscar_usuario_empresa(p_empresa uuid, p_correo text)
RETURNS TABLE(id uuid, nombre varchar) LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT app_private.tiene_permiso(p_empresa, 'USUARIOS.ASIGNAR') THEN
    RAISE EXCEPTION 'Sin permiso para buscar usuarios';
  END IF;
  RETURN QUERY SELECT u.id, u.nombre FROM auth.users a JOIN public.usuarios u ON u.id=a.id
  WHERE lower(a.email)=lower(btrim(p_correo)) AND a.email_confirmed_at IS NOT NULL AND u.activo;
END;
$$;
REVOKE ALL ON FUNCTION public.buscar_usuario_empresa(uuid,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.buscar_usuario_empresa(uuid,text) TO authenticated;

CREATE FUNCTION public.asignar_usuario_empresa(p_usuario uuid, p_empresa uuid, p_rol_catalogo uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_rol uuid;
BEGIN
  IF NOT app_private.tiene_permiso(p_empresa, 'USUARIOS.ASIGNAR') OR
     NOT app_private.tiene_permiso(p_empresa, 'ROLES.ASIGNAR') THEN
    RAISE EXCEPTION 'Sin permiso para asignar usuarios';
  END IF;
  SELECT r.id INTO v_rol FROM public.roles r JOIN public.catalogo_roles cr ON cr.id=r.catalogo_id
  JOIN public.empresas e ON e.id=r.empresa_id AND e.region_id=cr.region_id
  WHERE r.empresa_id=p_empresa AND cr.id=p_rol_catalogo AND cr.activo AND r.activo;
  IF v_rol IS NULL THEN RAISE EXCEPTION 'Rol regional no disponible en la empresa'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.usuarios WHERE id=p_usuario AND activo) THEN
    RAISE EXCEPTION 'Usuario no disponible';
  END IF;
  INSERT INTO public.usuarios_empresas(usuario_id,empresa_id,activo)
  VALUES(p_usuario,p_empresa,true) ON CONFLICT(usuario_id,empresa_id) DO UPDATE SET activo=true;
  INSERT INTO public.usuarios_roles(usuario_id,empresa_id,rol_id)
  VALUES(p_usuario,p_empresa,v_rol) ON CONFLICT DO NOTHING;
END;
$$;
REVOKE ALL ON FUNCTION public.asignar_usuario_empresa(uuid,uuid,uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.asignar_usuario_empresa(uuid,uuid,uuid) TO authenticated;

CREATE FUNCTION app_private.proteger_ultimo_admin() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM 1 FROM public.empresas WHERE id=OLD.empresa_id FOR UPDATE;
  IF EXISTS (SELECT 1 FROM public.roles r WHERE r.id=OLD.rol_id AND r.codigo='ADMIN') AND
     NOT EXISTS (
       SELECT 1 FROM public.usuarios_roles ur
       JOIN public.roles r ON r.id=ur.rol_id
       JOIN public.usuarios_empresas ue ON ue.usuario_id=ur.usuario_id AND ue.empresa_id=ur.empresa_id
       WHERE ur.empresa_id=OLD.empresa_id AND ur.usuario_id<>OLD.usuario_id
         AND r.codigo='ADMIN' AND ue.activo
     ) THEN RAISE EXCEPTION 'Debe quedar otro administrador activo en la empresa'; END IF;
  RETURN OLD;
END;
$$;
REVOKE ALL ON FUNCTION app_private.proteger_ultimo_admin() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER cabo_proteger_ultimo_admin BEFORE DELETE ON public.usuarios_roles
FOR EACH ROW EXECUTE FUNCTION app_private.proteger_ultimo_admin();

CREATE FUNCTION app_private.proteger_membresia_admin() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM 1 FROM public.empresas WHERE id=OLD.empresa_id FOR UPDATE;
  IF OLD.activo AND NOT NEW.activo AND EXISTS (
    SELECT 1 FROM public.usuarios_roles ur JOIN public.roles r ON r.id=ur.rol_id
    WHERE ur.usuario_id=OLD.usuario_id AND ur.empresa_id=OLD.empresa_id AND r.codigo='ADMIN'
  ) AND NOT EXISTS (
    SELECT 1 FROM public.usuarios_roles ur JOIN public.roles r ON r.id=ur.rol_id
    JOIN public.usuarios_empresas ue ON ue.usuario_id=ur.usuario_id AND ue.empresa_id=ur.empresa_id
    WHERE ur.empresa_id=OLD.empresa_id AND ur.usuario_id<>OLD.usuario_id
      AND r.codigo='ADMIN' AND ue.activo
  ) THEN RAISE EXCEPTION 'Debe quedar otro administrador activo en la empresa'; END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION app_private.proteger_membresia_admin() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER cabo_proteger_membresia_admin BEFORE UPDATE ON public.usuarios_empresas
FOR EACH ROW EXECUTE FUNCTION app_private.proteger_membresia_admin();

CREATE FUNCTION app_private.validar_rol_regional_asignado() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.roles r JOIN public.catalogo_roles cr ON cr.id=r.catalogo_id
    JOIN public.empresas e ON e.id=NEW.empresa_id AND e.region_id=cr.region_id
    WHERE r.id=NEW.rol_id AND r.empresa_id=NEW.empresa_id AND r.activo AND cr.activo
  ) THEN RAISE EXCEPTION 'El rol no pertenece al catálogo regional de la empresa'; END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION app_private.validar_rol_regional_asignado() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER cabo_validar_rol_regional BEFORE INSERT ON public.usuarios_roles
FOR EACH ROW EXECUTE FUNCTION app_private.validar_rol_regional_asignado();

COMMIT;
