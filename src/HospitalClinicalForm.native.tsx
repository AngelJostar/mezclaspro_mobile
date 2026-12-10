import React, { useRef } from 'react';
import { WebView } from 'react-native-webview';
import { ClinicalFormProps, isClinicalNavigation, isClinicalOrigin, receiveClinicalMessage } from './clinicalFormBridge';

export function HospitalClinicalForm(props: ClinicalFormProps) {
  const trustedPage = useRef(true);
  return <WebView
    source={{ uri: props.url }}
    style={{ flex: 1, backgroundColor: 'white' }}
    originWhitelist={['*']}
    onShouldStartLoadWithRequest={request => {
      const allowed = isClinicalNavigation(request.url, props.url);
      if (!allowed && /\/login(?:[?#]|$)/.test(request.url)) props.onError('La sesión del formulario venció. Abre una nueva solicitud.');
      return allowed;
    }}
    onNavigationStateChange={state => {
      trustedPage.current = isClinicalNavigation(state.url, props.url);
      if (!trustedPage.current) props.onError('No se pudo mantener la sesión del formulario. Abre una nueva solicitud.');
    }}
    onMessage={event => {
      // Android's message channel reports the sender's origin without its path.
      // Navigation is checked separately against the clinical route allowlist.
      if (trustedPage.current && isClinicalOrigin(event.nativeEvent.url, props.url)) receiveClinicalMessage(event.nativeEvent.data, props);
    }}
    onError={() => props.onError('No se pudo cargar el formulario. Revisa tu conexión e intenta nuevamente.')}
    onHttpError={event => {
      if (isClinicalNavigation(event.nativeEvent.url, props.url) && event.nativeEvent.statusCode >= 400) {
        props.onError('No se pudo abrir la solicitud. El acceso puede haber vencido o cambiado.');
      }
    }}
    javaScriptEnabled
    domStorageEnabled
    sharedCookiesEnabled={false}
    thirdPartyCookiesEnabled={false}
    cacheEnabled={false}
    mixedContentMode="never"
    allowFileAccess={false}
    allowFileAccessFromFileURLs={false}
    allowUniversalAccessFromFileURLs={false}
    javaScriptCanOpenWindowsAutomatically={false}
    onOpenWindow={() => {}}
    onRenderProcessGone={() => props.onError('El formulario se cerró inesperadamente. Abre una nueva solicitud.')}
    onContentProcessDidTerminate={() => props.onError('El formulario se cerró inesperadamente. Abre una nueva solicitud.')}
  />;
}

