import React, { useEffect, useRef } from 'react';
import { ClinicalFormProps, receiveClinicalMessage } from './clinicalFormBridge';

export function HospitalClinicalForm(props: ClinicalFormProps) {
  const frame = useRef<HTMLIFrameElement>(null);
  // Android's host alias is only meaningful inside the emulator. Relative signatures
  // let a local web preview use the same backend through its loopback hostname.
  const url = new URL(props.url);
  if (url.hostname === '10.0.2.2' && ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname)) {
    url.hostname = window.location.hostname;
  }
  const source = url.href;
  const origin = url.origin;
  const callbacks = useRef(props);
  callbacks.current = props;
  useEffect(() => {
    const receive = (event: MessageEvent) => {
      if (event.origin === origin && event.source === frame.current?.contentWindow) receiveClinicalMessage(event.data, callbacks.current);
    };
    window.addEventListener('message', receive);
    return () => window.removeEventListener('message', receive);
  }, [origin, source]);
  return <iframe ref={frame} title="Formulario clínico de solicitud de mezcla" src={source}
    sandbox="allow-forms allow-scripts allow-same-origin allow-downloads allow-modals"
    referrerPolicy="no-referrer" onError={() => props.onError('No se pudo cargar el formulario. Revisa tu conexión.')}
    style={{ width: '100%', height: '100%', border: 0, background: 'white', flex: 1 }} />;
}

