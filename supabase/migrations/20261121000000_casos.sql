BEGIN;

CREATE TABLE public.casos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL REFERENCES public.empresas(id),
  tipo varchar(30) NOT NULL CHECK (tipo IN ('incidencia','reclamo','devolucion','no_conformidad','auditoria')),
  titulo varchar(180) NOT NULL CHECK (length(btrim(titulo)) > 0),
  descripcion text NOT NULL CHECK (length(btrim(descripcion)) > 0),
  politica_referencia text,
  estado varchar(24) NOT NULL DEFAULT 'abierto' CHECK (estado IN ('abierto','investigacion','accion','verificacion','cerrado')),
  prioridad varchar(12) NOT NULL DEFAULT 'media' CHECK (prioridad IN ('baja','media','alta','critica')),
  creado_por uuid NOT NULL REFERENCES public.usuarios(id),
  responsable_id uuid,
  fecha_limite date,
  causa_raiz text,
  solucion text,
  prevencion text,
  verificado_por uuid REFERENCES public.usuarios(id),
  verificado_en timestamptz,
  cerrado_por uuid REFERENCES public.usuarios(id),
  cerrado_en timestamptz,
  creado_en timestamptz NOT NULL DEFAULT now(),
  actualizado_en timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, empresa_id),
  FOREIGN KEY (responsable_id, empresa_id) REFERENCES public.usuarios_empresas(usuario_id, empresa_id)
);
CREATE INDEX casos_empresa_estado_idx ON public.casos(empresa_id, estado, creado_en DESC);
CREATE INDEX casos_responsable_idx ON public.casos(responsable_id, estado) WHERE responsable_id IS NOT NULL;
CREATE INDEX casos_vencidos_idx ON public.casos(empresa_id, fecha_limite) WHERE estado <> 'cerrado';
CREATE TRIGGER cabo_casos_fecha BEFORE UPDATE ON public.casos FOR EACH ROW EXECUTE FUNCTION app_private.actualizar_fecha();

CREATE TABLE public.casos_actividades (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  caso_id uuid NOT NULL,
  empresa_id uuid NOT NULL,
  autor_id uuid NOT NULL REFERENCES public.usuarios(id),
  tipo varchar(24) NOT NULL CHECK (tipo IN ('comentario','cambio_estado','asignacion','accion','verificacion','cierre')),
  detalle text NOT NULL CHECK (length(btrim(detalle)) > 0),
  creado_en timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (caso_id, empresa_id) REFERENCES public.casos(id, empresa_id) ON DELETE CASCADE
);
CREATE INDEX casos_actividades_caso_idx ON public.casos_actividades(caso_id, creado_en DESC);

CREATE TABLE public.casos_evidencias (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  caso_id uuid NOT NULL,
  empresa_id uuid NOT NULL,
  autor_id uuid NOT NULL REFERENCES public.usuarios(id),
  nombre varchar(255) NOT NULL,
  ruta text NOT NULL,
  tipo_mime varchar(120) NOT NULL,
  creado_en timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (caso_id, empresa_id) REFERENCES public.casos(id, empresa_id) ON DELETE CASCADE,
  UNIQUE (ruta)
);
CREATE INDEX casos_evidencias_caso_idx ON public.casos_evidencias(caso_id);

CREATE FUNCTION app_private.registrar_actividad_caso() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.casos_actividades(caso_id, empresa_id, autor_id, tipo, detalle)
    VALUES (NEW.id, NEW.empresa_id, (SELECT auth.uid()), 'comentario', 'Caso registrado');
  ELSIF OLD.estado IS DISTINCT FROM NEW.estado THEN
    INSERT INTO public.casos_actividades(caso_id, empresa_id, autor_id, tipo, detalle)
    VALUES (NEW.id, NEW.empresa_id, (SELECT auth.uid()), 'cambio_estado', 'Estado: ' || OLD.estado || ' → ' || NEW.estado);
  ELSIF OLD.responsable_id IS DISTINCT FROM NEW.responsable_id THEN
    INSERT INTO public.casos_actividades(caso_id, empresa_id, autor_id, tipo, detalle)
    VALUES (NEW.id, NEW.empresa_id, (SELECT auth.uid()), 'asignacion', 'Responsable actualizado');
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION app_private.registrar_actividad_caso() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER cabo_casos_actividad AFTER INSERT OR UPDATE ON public.casos
FOR EACH ROW EXECUTE FUNCTION app_private.registrar_actividad_caso();

ALTER TABLE public.casos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.casos_actividades ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.casos_evidencias ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.casos, public.casos_actividades, public.casos_evidencias FROM anon, authenticated;
GRANT SELECT, INSERT ON public.casos TO authenticated;
GRANT UPDATE (estado, prioridad, responsable_id, fecha_limite, causa_raiz, solucion, prevencion, verificado_por, verificado_en, cerrado_por, cerrado_en) ON public.casos TO authenticated;
GRANT SELECT, INSERT ON public.casos_actividades, public.casos_evidencias TO authenticated;

CREATE POLICY casos_ver ON public.casos FOR SELECT TO authenticated
USING (app_private.tiene_permiso(empresa_id, 'CASOS.VER'));
CREATE POLICY casos_crear ON public.casos FOR INSERT TO authenticated
WITH CHECK (creado_por = (SELECT auth.uid()) AND estado = 'abierto' AND responsable_id IS NULL
  AND verificado_por IS NULL AND cerrado_por IS NULL AND app_private.tiene_permiso(empresa_id, 'CASOS.CREAR'));
CREATE POLICY casos_editar ON public.casos FOR UPDATE TO authenticated
USING (app_private.tiene_permiso(empresa_id, 'CASOS.EDITAR') OR app_private.tiene_permiso(empresa_id, 'CASOS.ASIGNAR')
  OR app_private.tiene_permiso(empresa_id, 'CASOS.APROBAR') OR app_private.tiene_permiso(empresa_id, 'CASOS.CERRAR'))
WITH CHECK (app_private.es_miembro(empresa_id));

CREATE FUNCTION app_private.validar_cambio_caso() RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF NEW.id <> OLD.id OR NEW.empresa_id <> OLD.empresa_id OR NEW.creado_por <> OLD.creado_por OR
     NEW.tipo <> OLD.tipo OR NEW.titulo <> OLD.titulo OR NEW.descripcion <> OLD.descripcion OR
     NEW.politica_referencia IS DISTINCT FROM OLD.politica_referencia THEN
    RAISE EXCEPTION 'Los datos iniciales del caso son inmutables';
  END IF;
  IF OLD.estado = 'cerrado' THEN RAISE EXCEPTION 'El caso está cerrado'; END IF;
  IF (NEW.responsable_id, NEW.fecha_limite) IS DISTINCT FROM (OLD.responsable_id, OLD.fecha_limite)
     AND NOT app_private.tiene_permiso(OLD.empresa_id, 'CASOS.ASIGNAR') THEN
    RAISE EXCEPTION 'Sin permiso para asignar';
  END IF;
  IF (NEW.causa_raiz, NEW.solucion, NEW.prevencion, NEW.prioridad) IS DISTINCT FROM
     (OLD.causa_raiz, OLD.solucion, OLD.prevencion, OLD.prioridad)
     AND NOT app_private.tiene_permiso(OLD.empresa_id, 'CASOS.EDITAR') THEN
    RAISE EXCEPTION 'Sin permiso para editar';
  END IF;
  IF NEW.estado IS DISTINCT FROM OLD.estado AND NOT (
    (OLD.estado = 'abierto' AND NEW.estado = 'investigacion' AND app_private.tiene_permiso(OLD.empresa_id, 'CASOS.EDITAR')) OR
    (OLD.estado = 'investigacion' AND NEW.estado = 'accion' AND app_private.tiene_permiso(OLD.empresa_id, 'CASOS.EDITAR')) OR
    (OLD.estado = 'accion' AND NEW.estado = 'verificacion' AND app_private.tiene_permiso(OLD.empresa_id, 'CASOS.EDITAR')) OR
    (NEW.estado = 'cerrado' AND OLD.estado = 'verificacion' AND app_private.tiene_permiso(OLD.empresa_id, 'CASOS.CERRAR'))
  ) THEN RAISE EXCEPTION 'Cambio de estado no autorizado'; END IF;
  IF NEW.estado IN ('verificacion','cerrado') AND
     (NULLIF(btrim(COALESCE(NEW.causa_raiz,'')), '') IS NULL OR NULLIF(btrim(COALESCE(NEW.solucion,'')), '') IS NULL OR
      NULLIF(btrim(COALESCE(NEW.prevencion,'')), '') IS NULL) THEN
    RAISE EXCEPTION 'Complete las acciones correctivas';
  END IF;
  IF (NEW.verificado_por, NEW.verificado_en) IS DISTINCT FROM (OLD.verificado_por, OLD.verificado_en) THEN
    IF NOT app_private.tiene_permiso(OLD.empresa_id, 'CASOS.APROBAR') OR NEW.verificado_por <> (SELECT auth.uid()) OR
       NEW.estado <> 'verificacion' OR NEW.verificado_en IS NULL THEN RAISE EXCEPTION 'Verificación no autorizada'; END IF;
  END IF;
  IF NEW.estado = 'cerrado' THEN
    IF OLD.verificado_por IS NULL OR NEW.cerrado_por <> (SELECT auth.uid()) OR NEW.cerrado_en IS NULL THEN
      RAISE EXCEPTION 'Se requiere verificación previa';
    END IF;
  ELSIF NEW.cerrado_por IS NOT NULL OR NEW.cerrado_en IS NOT NULL THEN RAISE EXCEPTION 'Cierre inválido'; END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER cabo_validar_caso BEFORE UPDATE ON public.casos FOR EACH ROW EXECUTE FUNCTION app_private.validar_cambio_caso();

CREATE POLICY actividades_ver ON public.casos_actividades FOR SELECT TO authenticated
USING (app_private.tiene_permiso(empresa_id, 'CASOS.VER'));
CREATE POLICY actividades_crear ON public.casos_actividades FOR INSERT TO authenticated
WITH CHECK (autor_id = (SELECT auth.uid()) AND tipo = 'comentario' AND app_private.tiene_permiso(empresa_id, 'CASOS.EDITAR'));
CREATE POLICY evidencias_ver ON public.casos_evidencias FOR SELECT TO authenticated
USING (app_private.tiene_permiso(empresa_id, 'CASOS.VER'));
CREATE POLICY evidencias_crear ON public.casos_evidencias FOR INSERT TO authenticated
WITH CHECK (autor_id = (SELECT auth.uid()) AND app_private.tiene_permiso(empresa_id, 'CASOS.EDITAR'));

COMMIT;
