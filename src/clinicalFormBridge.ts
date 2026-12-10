import { API_BASE_URL } from './mobileApi';

export type ClinicalFormProps = {
  url: string;
  onReady: () => void;
  onSaved: () => void;
  onBusy: (busy: boolean) => void;
  onError: (message: string) => void;
};

export function clinicalAccessUrl(value: string): string {
  const url = new URL(value);
  if (url.origin !== new URL(API_BASE_URL).origin || url.username || url.password || url.hash
    || !/^\/mobile\/hospital\/mixture-request\/[A-Za-z0-9]{64}$/.test(url.pathname)) {
    throw new Error('No se pudo validar el acceso al formulario. Intenta nuevamente.');
  }
  return url.href;
}

export function isClinicalNavigation(value: string, accessUrl: string): boolean {
  try {
    const url = new URL(value);
    return url.origin === new URL(accessUrl).origin && !url.username && !url.password
      && (/^\/mobile\/hospital\/mixture-request\/[A-Za-z0-9]{64}$/.test(url.pathname)
        || /^\/admin\/(nutricionales|oncologicos)\/solicitudes(\/|$)/.test(url.pathname));
  } catch { return false; }
}

export function isClinicalOrigin(value: string, accessUrl: string): boolean {
  try {
    const url = new URL(value);
    return url.origin === new URL(accessUrl).origin && !url.username && !url.password;
  } catch { return false; }
}

export function receiveClinicalMessage(raw: unknown, props: ClinicalFormProps) {
  let message: unknown = raw;
  if (typeof raw === 'string') {
    try { message = JSON.parse(raw); } catch { return; }
  }
  if (!message || typeof message !== 'object') return;
  const data = message as { type?: unknown; action?: unknown; busy?: unknown };
  if (data.type !== 'mezclaspro:workflow-modal') return;
  if (data.action === 'ready') props.onReady();
  else if (data.action === 'saved') props.onSaved();
  else if (data.action === 'busy' && typeof data.busy === 'boolean') props.onBusy(data.busy);
}
