export interface AuthUser {
  id: number;
  username: string;
  display_name: string;
  role: "admin" | "user";
  created_at?: string;
}

export interface StoredUserSession {
  token: string;
  user: AuthUser;
}

const STORAGE_KEY = "mini_flood_user_session_v1";

export function loadUserSession(): StoredUserSession | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredUserSession>;
    if (
      typeof parsed.token !== "string" ||
      parsed.token.length === 0 ||
      !parsed.user ||
      typeof parsed.user.username !== "string" ||
      (parsed.user.role !== "admin" && parsed.user.role !== "user")
    ) {
      return null;
    }
    return { token: parsed.token, user: parsed.user as AuthUser };
  } catch {
    return null;
  }
}

export function saveUserSession(session: StoredUserSession | null): void {
  try {
    if (!session) {
      window.localStorage.removeItem(STORAGE_KEY);
      return;
    }
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
  } catch {
    // Ignore storage errors
  }
}

async function parseErrorMessage(res: Response, fallback: string): Promise<string> {
  try {
    const data = (await res.json()) as { detail?: string | Array<{ msg?: string }> };
    if (typeof data.detail === "string" && data.detail.trim()) return data.detail;
    if (Array.isArray(data.detail) && data.detail[0]?.msg) return data.detail[0].msg;
  } catch {
    // Ignore invalid JSON error bodies
  }
  return fallback;
}

async function authRequest<T>(
  path: string,
  options: { method?: string; token?: string; body?: unknown },
  fallbackError: string,
): Promise<T> {
  const headers: Record<string, string> = {};
  if (options.token) headers["X-Auth-Token"] = options.token;
  if (options.body !== undefined) headers["Content-Type"] = "application/json";

  const res = await fetch(path, {
    method: options.method ?? "GET",
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, fallbackError));
  }
  return (await res.json()) as T;
}

export function loginAccount(
  username: string,
  password: string,
): Promise<StoredUserSession> {
  return authRequest<StoredUserSession>(
    "/api/v2/auth/login",
    { method: "POST", body: { username: username.trim(), password } },
    "Đăng nhập thất bại.",
  );
}

export async function fetchCurrentAccount(token: string): Promise<AuthUser | null> {
  try {
    const data = await authRequest<{ user?: AuthUser }>(
      "/api/v2/auth/me",
      { token },
      "",
    );
    return data.user ?? null;
  } catch {
    return null;
  }
}

export async function logoutAccount(token: string): Promise<void> {
  try {
    await fetch("/api/v2/auth/logout", {
      method: "POST",
      headers: { "X-Auth-Token": token },
    });
  } catch {
    // Ignore network error on logout
  }
}

export async function listUserAccounts(token: string): Promise<AuthUser[]> {
  const data = await authRequest<{ items?: AuthUser[] }>(
    "/api/v2/auth/users",
    { token },
    "Không thể tải danh sách tài khoản.",
  );
  return data.items ?? [];
}

export async function createUserAccount(
  token: string,
  payload: {
    username: string;
    display_name: string;
    password: string;
    role: "user" | "admin";
  },
): Promise<AuthUser> {
  const data = await authRequest<{ user: AuthUser }>(
    "/api/v2/auth/users",
    {
      method: "POST",
      token,
      body: {
        username: payload.username.trim(),
        display_name: payload.display_name.trim(),
        password: payload.password,
        role: payload.role,
      },
    },
    "Không thể tạo tài khoản mới.",
  );
  return data.user;
}

export async function updateUserAccount(
  token: string,
  userId: number,
  payload: {
    display_name?: string;
    role?: "user" | "admin";
    password?: string;
  },
): Promise<AuthUser> {
  const body: Record<string, string> = {};
  if (payload.display_name !== undefined) body.display_name = payload.display_name.trim();
  if (payload.role !== undefined) body.role = payload.role;
  if (payload.password) body.password = payload.password;

  const data = await authRequest<{ user: AuthUser }>(
    `/api/v2/auth/users/${userId}`,
    { method: "PUT", token, body },
    "Không thể cập nhật tài khoản.",
  );
  return data.user;
}

export async function deleteUserAccount(
  token: string,
  userId: number,
): Promise<void> {
  await authRequest<{ ok: boolean }>(
    `/api/v2/auth/users/${userId}`,
    { method: "DELETE", token },
    "Không thể xoá tài khoản.",
  );
}
