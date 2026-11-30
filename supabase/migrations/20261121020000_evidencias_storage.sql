BEGIN;

INSERT INTO storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
VALUES ('casos-evidencias', 'casos-evidencias', false, 10485760,
  ARRAY['image/jpeg','image/png','image/webp','application/pdf'])
ON CONFLICT (id) DO NOTHING;

CREATE POLICY casos_storage_leer ON storage.objects FOR SELECT TO authenticated
USING (bucket_id = 'casos-evidencias' AND EXISTS (
  SELECT 1 FROM public.casos c
  WHERE c.empresa_id::text = (storage.foldername(name))[1]
    AND c.id::text = (storage.foldername(name))[2]
    AND app_private.tiene_permiso(c.empresa_id, 'CASOS.VER')
));
CREATE POLICY casos_storage_subir ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'casos-evidencias' AND EXISTS (
  SELECT 1 FROM public.casos c
  WHERE c.empresa_id::text = (storage.foldername(name))[1]
    AND c.id::text = (storage.foldername(name))[2]
    AND app_private.tiene_permiso(c.empresa_id, 'CASOS.EDITAR')
));

CREATE FUNCTION app_private.validar_evidencia() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF split_part(NEW.ruta, '/', 1) <> NEW.empresa_id::text OR
     split_part(NEW.ruta, '/', 2) <> NEW.caso_id::text OR
     NEW.tipo_mime NOT IN ('image/jpeg','image/png','image/webp','application/pdf') THEN
    RAISE EXCEPTION 'Ruta o tipo de evidencia inválido';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER cabo_validar_evidencia BEFORE INSERT ON public.casos_evidencias
FOR EACH ROW EXECUTE FUNCTION app_private.validar_evidencia();

COMMIT;
