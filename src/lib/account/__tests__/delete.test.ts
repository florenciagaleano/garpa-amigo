import { beforeEach, describe, expect, it, vi } from 'vitest';
import { deleteBody, sameOrigin } from '../delete';

const state = vi.hoisted(() => ({
  user: { id: 'u-1' } as { id: string } | null,
  rpc: vi.fn(),
  signOut: vi.fn(),
  deleteUser: vi.fn(),
}));

vi.mock('server-only', () => ({}));
vi.mock('@/lib/supabase/server', () => ({
  supabaseServer: async () => ({
    auth: { getUser: async () => ({ data: { user: state.user } }), signOut: state.signOut },
    rpc: state.rpc,
  }),
  supabaseAdmin: () => ({ auth: { admin: { deleteUser: state.deleteUser } } }),
}));

const { POST } = await import('@/app/api/cuenta/borrar/route');

const req = (body: unknown, origin: string | null = 'https://garpa-amigo.netlify.app') =>
  new Request('https://garpa-amigo.netlify.app/api/cuenta/borrar', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(origin ? { Origin: origin } : {}) },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });

beforeEach(() => {
  state.user = { id: 'u-1' };
  state.rpc.mockReset().mockResolvedValue({ data: { grupos_borrados: 1, grupos_pasados: 2 }, error: null });
  state.signOut.mockReset().mockResolvedValue({});
  state.deleteUser.mockReset().mockResolvedValue({ error: null });
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'x');
});

describe('validaciones', () => {
  it('deleteBody exige la confirmación exacta', () => {
    expect(deleteBody.safeParse({ confirm: 'BORRAR' }).success).toBe(true);
    expect(deleteBody.safeParse({ confirm: 'borrar' }).success).toBe(false);
    expect(deleteBody.safeParse({}).success).toBe(false);
  });

  it('sameOrigin acepta el mismo sitio o sin Origin, y rechaza otros', () => {
    expect(sameOrigin(req({}, 'https://garpa-amigo.netlify.app'))).toBe(true);
    expect(sameOrigin(req({}, null))).toBe(true);
    expect(sameOrigin(req({}, 'https://malo.example'))).toBe(false);
    expect(sameOrigin(req({}, 'null'))).toBe(false);
    const cross = req({}, null);
    cross.headers.set('sec-fetch-site', 'cross-site');
    expect(sameOrigin(cross)).toBe(false);
  });
});

describe('POST /api/cuenta/borrar', () => {
  it('desde otro sitio: 403 y no borra nada', async () => {
    const res = await POST(req({ confirm: 'BORRAR' }, 'https://malo.example'));
    expect(res.status).toBe(403);
    expect(state.rpc).not.toHaveBeenCalled();
  });

  it('sin confirmación: 400', async () => {
    expect((await POST(req({}))).status).toBe(400);
    expect((await POST(req('no es json'))).status).toBe(400);
    expect(state.rpc).not.toHaveBeenCalled();
  });

  it('sin sesión: 401', async () => {
    state.user = null;
    expect((await POST(req({ confirm: 'BORRAR' }))).status).toBe(401);
    expect(state.rpc).not.toHaveBeenCalled();
  });

  it('borra los datos con la sesión de la persona y después su cuenta', async () => {
    const res = await POST(req({ confirm: 'BORRAR' }));
    expect(res.status).toBe(200);
    expect(state.rpc).toHaveBeenCalledWith('delete_my_data');
    expect(state.deleteUser).toHaveBeenCalledWith('u-1');
    expect(state.signOut).toHaveBeenCalled();
    expect(await res.json()).toEqual({ grupos_borrados: 1, grupos_pasados: 2, cuenta_borrada: true });
  });

  it('si falla la base no borra la cuenta', async () => {
    state.rpc.mockResolvedValue({ data: null, error: { code: 'XX000', message: 'boom' } });
    const res = await POST(req({ confirm: 'BORRAR' }));
    expect(res.status).toBe(500);
    expect((await res.json()).error).not.toMatch(/boom/);
    expect(state.deleteUser).not.toHaveBeenCalled();
  });

  it('límite de intentos: 429 con el mensaje de la base', async () => {
    state.rpc.mockResolvedValue({ data: null, error: { code: 'P0429', message: 'Demasiados intentos. Probá de nuevo en un rato.' } });
    const res = await POST(req({ confirm: 'BORRAR' }));
    expect(res.status).toBe(429);
    expect((await res.json()).error).toMatch(/Demasiados/);
  });

  it('sin la clave del servidor: borra los datos y avisa que la cuenta quedó (vacía)', async () => {
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', '');
    const res = await POST(req({ confirm: 'BORRAR' }));
    expect(res.status).toBe(200);
    expect(state.deleteUser).not.toHaveBeenCalled();
    expect((await res.json()).cuenta_borrada).toBe(false);
  });
});
