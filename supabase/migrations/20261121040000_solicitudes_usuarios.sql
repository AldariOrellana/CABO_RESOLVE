BEGIN;

DO $$
DECLARE v_usuario uuid;
BEGIN
  SELECT id INTO v_usuario FROM auth.users
  WHERE lower(email)='carlosbueso1999@gmail.com' AND email_confirmed_at IS NOT NULL;
  IF v_usuario IS NULL THEN RAISE EXCEPTION 'Administrador de plataforma no encontrado o no confirmado'; END IF;
  INSERT INTO app_private.administradores_plataforma(usuario_id) VALUES(v_usuario)
  ON CONFLICT(usuario_id) DO NOTHING;
END;
$$;

CREATE TABLE public.solicitudes_acceso (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_id uuid NOT NULL REFERENCES public.usuarios(id) ON DELETE CASCADE,
  empresa_id uuid NOT NULL REFERENCES public.empresas(id) ON DELETE CASCADE,
  estado varchar(15) NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente','aprobada','rechazada')),
  creado_en timestamptz NOT NULL DEFAULT now(),
  resuelto_por uuid REFERENCES public.usuarios(id),
  resuelto_en timestamptz,
  UNIQUE(usuario_id, empresa_id)
);
CREATE INDEX solicitudes_acceso_empresa_estado_idx ON public.solicitudes_acceso(empresa_id,estado,creado_en DESC);
ALTER TABLE public.solicitudes_acceso ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.solicitudes_acceso FROM anon, authenticated;
GRANT SELECT ON public.solicitudes_acceso TO authenticated;
CREATE POLICY solicitudes_propias ON public.solicitudes_acceso FOR SELECT TO authenticated
USING (usuario_id=(SELECT auth.uid()) OR app_private.tiene_permiso(empresa_id,'USUARIOS.ASIGNAR'));
CREATE POLICY usuarios_solicitantes_lectura ON public.usuarios FOR SELECT TO authenticated
USING (EXISTS (SELECT 1 FROM public.solicitudes_acceso s
  WHERE s.usuario_id=usuarios.id AND s.estado='pendiente'
    AND app_private.tiene_permiso(s.empresa_id,'USUARIOS.ASIGNAR')));

CREATE FUNCTION app_private.registrar_solicitud_alta() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_empresa uuid; v_codigo text;
BEGIN
  v_codigo := NULLIF(btrim(NEW.raw_user_meta_data ->> 'empresa_codigo'), '');
  IF v_codigo IS NULL THEN RETURN NEW; END IF;
  SELECT id INTO v_empresa FROM public.empresas WHERE upper(codigo)=upper(v_codigo) AND activo;
  IF v_empresa IS NULL THEN RETURN NEW; END IF;
  INSERT INTO public.solicitudes_acceso(usuario_id,empresa_id) VALUES(NEW.id,v_empresa)
  ON CONFLICT (usuario_id,empresa_id) DO NOTHING;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION app_private.registrar_solicitud_alta() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER cabo_registrar_solicitud_alta AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION app_private.registrar_solicitud_alta();

CREATE FUNCTION public.empresa_codigo_valido(p_codigo text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS(SELECT 1 FROM public.empresas WHERE upper(codigo)=upper(btrim(p_codigo)) AND activo);
$$;
REVOKE ALL ON FUNCTION public.empresa_codigo_valido(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.empresa_codigo_valido(text) TO anon, authenticated;

CREATE FUNCTION public.tengo_acceso() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT app_private.es_admin_plataforma((SELECT auth.uid())) OR EXISTS (
    SELECT 1 FROM public.usuarios_empresas ue
    JOIN public.usuarios u ON u.id=ue.usuario_id
    JOIN public.empresas e ON e.id=ue.empresa_id
    WHERE ue.usuario_id=(SELECT auth.uid()) AND ue.activo AND u.activo AND e.activo
  );
$$;
REVOKE ALL ON FUNCTION public.tengo_acceso() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.tengo_acceso() TO authenticated;

CREATE FUNCTION public.autorizar_invitacion(p_empresa uuid, p_rol_catalogo uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT app_private.tiene_permiso(p_empresa,'USUARIOS.ASIGNAR')
     AND app_private.tiene_permiso(p_empresa,'ROLES.ASIGNAR')
     AND EXISTS(SELECT 1 FROM public.empresas e
       JOIN public.catalogo_roles cr ON cr.region_id=e.region_id AND cr.id=p_rol_catalogo
       JOIN public.roles r ON r.empresa_id=e.id AND r.catalogo_id=cr.id
       WHERE e.id=p_empresa AND e.activo AND cr.activo AND r.activo);
$$;
REVOKE ALL ON FUNCTION public.autorizar_invitacion(uuid,uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.autorizar_invitacion(uuid,uuid) TO authenticated;

CREATE FUNCTION public.resolver_solicitud(p_solicitud uuid, p_rol_catalogo uuid, p_aprobar boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_solicitud public.solicitudes_acceso%ROWTYPE;
BEGIN
  SELECT * INTO v_solicitud FROM public.solicitudes_acceso WHERE id=p_solicitud FOR UPDATE;
  IF NOT FOUND OR v_solicitud.estado <> 'pendiente' THEN RAISE EXCEPTION 'Solicitud no disponible'; END IF;
  IF NOT app_private.tiene_permiso(v_solicitud.empresa_id,'USUARIOS.ASIGNAR') THEN
    RAISE EXCEPTION 'Sin permiso para resolver la solicitud';
  END IF;
  IF p_aprobar THEN
    IF NOT public.autorizar_invitacion(v_solicitud.empresa_id,p_rol_catalogo) THEN
      RAISE EXCEPTION 'Rol o empresa no autorizado';
    END IF;
    PERFORM public.asignar_usuario_empresa(v_solicitud.usuario_id,v_solicitud.empresa_id,p_rol_catalogo);
  END IF;
  UPDATE public.solicitudes_acceso SET estado=CASE WHEN p_aprobar THEN 'aprobada' ELSE 'rechazada' END,
    resuelto_por=(SELECT auth.uid()),resuelto_en=now() WHERE id=p_solicitud;
END;
$$;
REVOKE ALL ON FUNCTION public.resolver_solicitud(uuid,uuid,boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.resolver_solicitud(uuid,uuid,boolean) TO authenticated;

COMMIT;
