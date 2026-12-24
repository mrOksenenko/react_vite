// Вход в Фотостудию по секрету.
// Секрет лежит в привязке STUDIO_SECRET. Браузер секрет не хранит: после входа
// ему выдаётся cookie с подписью (HMAC от секрета), её видит только Worker.
// Поменяешь секрет, и все старые входы перестанут работать.

const COOKIE = 'studio'
const MAX_AGE = 60 * 60 * 24 * 30
const encoder = new TextEncoder()

function error(message: string, status: number) {
  return Response.json({ error: message }, { status })
}

async function sign(secret: string, message: string): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  return new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(message)))
}

const toHex = (bytes: Uint8Array) =>
  Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')

/** Значение cookie для этого секрета. */
function sessionToken(secret: string) {
  return sign(secret, 'photo-studio-session-v1').then(toHex)
}

/** Сравнение за одинаковое время, чтобы секрет нельзя было подобрать по задержке. */
function sameBytes(a: Uint8Array, b: Uint8Array) {
  return a.byteLength === b.byteLength && crypto.subtle.timingSafeEqual(a, b)
}

function cookieOf(request: Request, name: string) {
  for (const part of (request.headers.get('Cookie') ?? '').split(';')) {
    const [key, ...rest] = part.trim().split('=')
    if (key === name) return rest.join('=')
  }
  return null
}

function sessionCookie(request: Request, value: string, maxAge: number) {
  const secure = new URL(request.url).protocol === 'https:' ? '; Secure' : ''
  return `${COOKIE}=${value}; Path=/; Max-Age=${maxAge}; HttpOnly; SameSite=Strict${secure}`
}

/**
 * null — доступ есть. Иначе готовый ответ: 503, если секрет не задан
 * (закрыто наглухо), и 401, если нет входа.
 */
export async function authorize(request: Request, env: Env): Promise<Response | null> {
  const secret = env.STUDIO_SECRET
  if (!secret) return error('Вход в студию не настроен', 503)

  const given = cookieOf(request, COOKIE)
  if (given && sameBytes(encoder.encode(given), encoder.encode(await sessionToken(secret)))) {
    return null
  }
  return error('Нужен вход', 401)
}

export async function handleLogin(request: Request, env: Env): Promise<Response> {
  const secret = env.STUDIO_SECRET
  if (!secret) return error('Вход в студию не настроен', 503)

  let body: Record<string, unknown>
  try {
    body = Object(await request.json())
  } catch {
    return error('Некорректный запрос', 400)
  }

  const given = typeof body.secret === 'string' ? body.secret : ''
  // Сравниваем подписи, а не сами строки: у них всегда одинаковая длина
  const ok = sameBytes(
    await sign(secret, `login:${given}`),
    await sign(secret, `login:${secret}`),
  )
  if (!ok) return error('Неверный секрет', 401)

  return Response.json(
    { ok: true },
    { headers: { 'Set-Cookie': sessionCookie(request, await sessionToken(secret), MAX_AGE) } },
  )
}

export function handleLogout(request: Request): Response {
  return Response.json(
    { ok: true },
    { headers: { 'Set-Cookie': sessionCookie(request, '', 0) } },
  )
}

/**
 * Есть ли у браузера вход: страница спрашивает это при открытии.
 * Отвечаем 200 в обоих случаях, чтобы в консоли не копились красные 401.
 */
export async function handleSession(request: Request, env: Env): Promise<Response> {
  const denied = await authorize(request, env)
  return Response.json({ authenticated: denied === null })
}
