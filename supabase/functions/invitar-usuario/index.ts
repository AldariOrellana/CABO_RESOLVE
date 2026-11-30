import { withSupabase } from 'npm:@supabase/server@1';

interface Entrada { empresaId?: string; rolCatalogoId?: string; correo?: string }

export default {
  fetch: withSupabase({ auth: 'user' }, async (req, ctx) => {
    if (req.method !== 'POST') return Response.json({ error: 'Método no permitido' }, { status: 405 });
    let entrada: Entrada;
    try { entrada = await req.json() as Entrada; }
    catch { return Response.json({ error: 'Datos inválidos' }, { status: 400 }); }
    const empresaId = entrada.empresaId?.trim();
    const rolCatalogoId = entrada.rolCatalogoId?.trim();
    const correo = entrada.correo?.trim().toLowerCase();
    if (!empresaId || !rolCatalogoId || !correo || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) {
      return Response.json({ error: 'Empresa, rol o correo inválido' }, { status: 400 });
    }
    const { data: autorizado, error: permisoError } = await ctx.supabase.rpc('autorizar_invitacion', {
      p_empresa: empresaId, p_rol_catalogo: rolCatalogoId,
    });
    if (permisoError || !autorizado) return Response.json({ error: 'Sin permiso para registrar usuarios en esta empresa' }, { status: 403 });

    const { data: existentes, error: buscarError } = await ctx.supabase.rpc('buscar_usuario_empresa', {
      p_empresa: empresaId, p_correo: correo,
    });
    if (buscarError) return Response.json({ error: 'No se pudo buscar el usuario' }, { status: 500 });
    let usuarioId: string | undefined = existentes?.[0]?.id;
    let invitado = false;
    if (!usuarioId) {
      const { data, error } = await ctx.supabaseAdmin.auth.admin.inviteUserByEmail(correo);
      if (error || !data.user) return Response.json({ error: error?.message ?? 'No se pudo enviar la invitación' }, { status: 400 });
      usuarioId = data.user.id;
      invitado = true;
    }
    const { error: asignacionError } = await ctx.supabase.rpc('asignar_usuario_empresa', {
      p_usuario: usuarioId, p_empresa: empresaId, p_rol_catalogo: rolCatalogoId,
    });
    if (asignacionError) return Response.json({ error: 'El usuario fue creado o encontrado, pero no se pudo asignar a la empresa' }, { status: 500 });
    return Response.json({ usuarioId, invitado });
  }),
};
