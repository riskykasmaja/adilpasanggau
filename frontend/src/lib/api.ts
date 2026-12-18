import type {
  AuditLogRow,
  ConnectionHealthResponse,
  DisplayBoardResponse,
  GpsReading,
  LitigantStatusResponse,
  QueueMetaResponse,
  StaffBoardResponse,
  StaffMeResponse,
  StaffSettings,
  StaffUser,
  UpdateApplyResponse,
  UpdateCheckResponse,
  UpdaterDiagnostics,
  ZiReportResponse,
} from '../types/queue';

const TOKEN_STORAGE_KEY = 'pasgu_queue_daily_token';
const etagCache = new Map<string, string>();

export class ApiError extends Error {
  public readonly status: number;
  public readonly code: string;

  public constructor(message: string, status: number, code: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

interface ErrorEnvelope {
  ok?: boolean;
  error?: {
    code?: string;
    message?: string;
  };
}

function getStoredQueueToken(): string {
  try {
    return window.sessionStorage.getItem(TOKEN_STORAGE_KEY) ?? '';
  } catch {
    return '';
  }
}

export function setStoredQueueToken(token: string): void {
  try {
    if (token === '') {
      window.sessionStorage.removeItem(TOKEN_STORAGE_KEY);
    } else {
      window.sessionStorage.setItem(TOKEN_STORAGE_KEY, token);
    }
  } catch {
    // Abaikan bila mode privat browser membatasi sessionStorage; cookie HttpOnly tetap menjadi primer.
  }
}

async function requestJson<T>(url: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body !== undefined && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const queueToken = getStoredQueueToken();
  if (queueToken !== '' && !headers.has('X-Queue-Token')) {
    headers.set('X-Queue-Token', queueToken);
  }
  const method = (init.method ?? 'GET').toUpperCase();
  if (method === 'GET' && !headers.has('If-None-Match')) {
    const cachedTag = etagCache.get(url);
    if (cachedTag !== undefined) {
      headers.set('If-None-Match', cachedTag);
    }
  }

  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 9000);
  const externalSignal = init.signal;
  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  let res: Response;
  try {
    res = await fetch(url, {
      ...init,
      credentials: 'same-origin',
      headers,
      signal: controller.signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new ApiError('Koneksi ke server melebihi batas waktu. Mencoba ulang...', 408, 'REQUEST_TIMEOUT');
    }
    throw err;
  } finally {
    window.clearTimeout(timeoutId);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }

  if (res.status === 304) {
    throw new ApiError('NOT_MODIFIED', 304, 'NOT_MODIFIED');
  }

  if (method === 'GET' && res.ok) {
    const nextTag = res.headers.get('ETag');
    if (nextTag !== null && nextTag !== '') {
      etagCache.set(url, nextTag);
    }
  }

  const rawText = await res.text();
  let parsed: unknown = null;
  try {
    parsed = rawText !== '' ? (JSON.parse(rawText) as unknown) : {};
  } catch {
    throw new ApiError('Respons server tidak valid.', res.status, 'INVALID_RESPONSE');
  }

  if (!res.ok) {
    const errObj = parsed as ErrorEnvelope;
    throw new ApiError(
      errObj.error?.message ?? 'Permintaan gagal diproses.',
      res.status,
      errObj.error?.code ?? 'HTTP_ERROR',
    );
  }

  return parsed as T;
}

export const queueApi = {
  getMeta(isPwaStandalone: boolean): Promise<QueueMetaResponse> {
    const pwa = isPwaStandalone ? '1' : '0';
    return requestJson<QueueMetaResponse>(`/api/v1/queue.php?action=meta&pwa=${pwa}`);
  },

  getStatus(): Promise<LitigantStatusResponse> {
    return requestJson<LitigantStatusResponse>('/api/v1/queue.php?action=status');
  },

  register(payload: {
    nama: string;
    nik: string;
    lat: number;
    lng: number;
    accuracy_m: number;
    is_pwa_standalone: boolean;
    turnstile_token?: string;
  }): Promise<LitigantStatusResponse> {
    return requestJson<LitigantStatusResponse>('/api/v1/queue.php?action=register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateLocation(reading: GpsReading): Promise<LitigantStatusResponse> {
    return requestJson<LitigantStatusResponse>('/api/v1/queue.php?action=update_location', {
      method: 'POST',
      body: JSON.stringify(reading),
    });
  },

  checkInQr(reading: GpsReading, qrCode: string): Promise<LitigantStatusResponse> {
    return requestJson<LitigantStatusResponse>('/api/v1/queue.php?action=checkin_qr', {
      method: 'POST',
      body: JSON.stringify({ ...reading, qr_code: qrCode }),
    });
  },

  requestStaffAcc(): Promise<LitigantStatusResponse> {
    return requestJson<LitigantStatusResponse>('/api/v1/queue.php?action=request_acc', {
      method: 'POST',
      body: JSON.stringify({}),
    });
  },

  submitSurvey(
    rating: number,
    comment: string,
  ): Promise<{ ok: true; message: string; rating: number }> {
    return requestJson<{ ok: true; message: string; rating: number }>(
      '/api/v1/queue.php?action=survey',
      {
        method: 'POST',
        body: JSON.stringify({ rating, comment }),
      },
    );
  },

  logoutSession(): Promise<{ ok: true }> {
    setStoredQueueToken('');
    etagCache.clear();
    return requestJson<{ ok: true }>('/api/v1/queue.php?action=logout_session', {
      method: 'POST',
      body: JSON.stringify({}),
    });
  },
};

export const displayApi = {
  getBoard(): Promise<DisplayBoardResponse> {
    return requestJson<DisplayBoardResponse>('/api/v1/display.php');
  },
};

export const staffApi = {
  me(): Promise<StaffMeResponse> {
    return requestJson<StaffMeResponse>('/api/v1/staff.php?action=me');
  },

  captcha(): Promise<{ ok: true; question: string }> {
    return requestJson('/api/v1/staff.php?action=captcha');
  },

  login(
    username: string,
    password: string,
    turnstileToken = '',
    totpCode = '',
    captchaAnswer = '',
  ): Promise<{ ok: true; user: StaffUser; csrf_token: string }> {
    return requestJson('/api/v1/staff.php?action=login', {
      method: 'POST',
      body: JSON.stringify({
        username,
        password,
        ...(turnstileToken !== '' ? { turnstile_token: turnstileToken } : {}),
        ...(totpCode !== '' ? { totp_code: totpCode } : {}),
        ...(captchaAnswer !== '' ? { captcha_answer: captchaAnswer } : {}),
      }),
    });
  },

  logout(csrfToken: string): Promise<{ ok: true }> {
    etagCache.clear();
    return requestJson('/api/v1/staff.php?action=logout', {
      method: 'POST',
      headers: { 'X-CSRF-Token': csrfToken },
      body: JSON.stringify({}),
    });
  },

  getBoard(): Promise<StaffBoardResponse> {
    return requestJson<StaffBoardResponse>('/api/v1/staff.php?action=board');
  },

  transition(
    entryId: number,
    transition: string,
    csrfToken: string,
  ): Promise<{ ok: true; entry_id: number; action: string }> {
    return requestJson('/api/v1/staff.php?action=transition', {
      method: 'POST',
      headers: { 'X-CSRF-Token': csrfToken },
      body: JSON.stringify({ entry_id: entryId, transition }),
    });
  },

  updateSettings(
    settings: StaffSettings,
    csrfToken: string,
  ): Promise<{ ok: true; settings: StaffSettings }> {
    return requestJson('/api/v1/staff.php?action=settings', {
      method: 'POST',
      headers: { 'X-CSRF-Token': csrfToken },
      body: JSON.stringify(settings),
    });
  },

  getZiReport(start: string, end: string): Promise<ZiReportResponse> {
    return requestJson<ZiReportResponse>(
      `/api/v1/staff.php?action=zi_report&start=${encodeURIComponent(start)}&end=${encodeURIComponent(end)}`,
    );
  },

  getAuditLogs(): Promise<{ ok: true; logs: AuditLogRow[] }> {
    return requestJson<{ ok: true; logs: AuditLogRow[] }>('/api/v1/staff.php?action=audit_logs');
  },

  getUpdateStatus(): Promise<{ ok: true; diagnostics: UpdaterDiagnostics }> {
    return requestJson<{ ok: true; diagnostics: UpdaterDiagnostics }>(
      '/api/v1/staff.php?action=update_status',
    );
  },

  checkGithubUpdate(): Promise<UpdateCheckResponse> {
    return requestJson<UpdateCheckResponse>('/api/v1/staff.php?action=update_check');
  },

  applyGithubUpdate(csrfToken: string): Promise<UpdateApplyResponse> {
    return requestJson<UpdateApplyResponse>('/api/v1/staff.php?action=update_apply', {
      method: 'POST',
      headers: { 'X-CSRF-Token': csrfToken },
      body: JSON.stringify({}),
    });
  },

  checkConnections(): Promise<ConnectionHealthResponse> {
    return requestJson<ConnectionHealthResponse>('/api/v1/staff.php?action=check_connections');
  },
};
