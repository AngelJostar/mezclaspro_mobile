import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Feather } from '@expo/vector-icons';
import { brand, brandStyles } from './brand';
import { hospitalRequest } from './mobileApi';
import { BackButton } from './BackButton';
import { BrandLogo } from './brand';
import { HospitalClinicalForm } from './HospitalClinicalForm';
import { clinicalAccessUrl } from './clinicalFormBridge';

type Category = 'oncologicos' | 'antibioticos' | 'nutricionales';
type Options = { hospital: { id: number; name: string }; categories: { category: Category; label: string }[]; message?: string };
const icons = { oncologicos: 'activity', antibioticos: 'shield', nutricionales: 'droplet' } as const;

export function HospitalMixtureRequestScreen({ token, onCreated }: { token: string; onCreated: () => void }) {
  const [options, setOptions] = useState<Options | null>(null);
  const [loading, setLoading] = useState(true);
  const [opening, setOpening] = useState<Category | null>(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const pendingAccess = useRef(false);
  const mounted = useRef(true);
  const [form, setForm] = useState<{ url: string; label: string } | null>(null);
  const [formLoading, setFormLoading] = useState(true);
  const [formBusy, setFormBusy] = useState(false);
  const [formError, setFormError] = useState('');
  const completed = useRef(false);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => {
    if (!form || !formLoading || formError) return;
    const timeout = setTimeout(() => {
      setFormLoading(false);
      setFormError('El formulario tardó demasiado en responder. Revisa tu conexión y abre una nueva solicitud.');
    }, 30000);
    return () => clearTimeout(timeout);
  }, [form, formLoading, formError]);
  useEffect(() => {
    let active = true;
    setLoading(true); setError('');
    hospitalRequest<Options>('/mixture-request/options', token)
      .then(data => { if (active) setOptions(data); })
      .catch(e => { if (active) setError(e instanceof Error ? e.message : 'No se pudo cargar el formulario.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [token, attempt]);
  async function open(category: Category) {
    if (pendingAccess.current) return;
    pendingAccess.current = true;
    setOpening(category); setError('');
    try {
      const access = await hospitalRequest<{ url: string; expires_at: string }>('/mixture-request/access', token, 'POST', { category });
      const url = clinicalAccessUrl(access.url);
      if (mounted.current) {
        completed.current = false;
        setFormLoading(true); setFormBusy(false); setFormError('');
        setForm({ url, label: options?.categories.find(item => item.category === category)?.label || 'Mezcla' });
      }
    } catch (e) { if (mounted.current) setError(e instanceof Error ? e.message : 'No se pudo abrir Mezclas Pro.'); }
    finally { pendingAccess.current = false; if (mounted.current) setOpening(null); }
  }
  const closeForm = () => { if (!formBusy) setForm(null); };
  const formFailed = (message: string) => { setFormLoading(false); setFormBusy(false); setFormError(message); };
  return <><ScrollView contentContainerStyle={s.content}>
    <View style={s.intro}><Feather name="layers" size={30} color={brand.teal} /><Text style={s.heading}>Nueva solicitud</Text><Text style={s.description}>Elige el tipo de mezcla para capturar la solicitud clínica de tu hospital.</Text></View>
    {loading && <ActivityIndicator color={brand.teal} accessibilityLabel="Cargando tipos de mezcla" />}
    {!!error && <View style={s.error}><Text accessibilityRole="alert" style={s.errorText}>{error}</Text>{!options && <Pressable accessibilityRole="button" onPress={() => setAttempt(value => value + 1)}><Text style={s.link}>Reintentar</Text></Pressable>}</View>}
    {options?.categories.map(item => <Pressable accessibilityRole="button" accessibilityLabel={`Solicitar mezcla ${item.label}`} accessibilityState={{ disabled: !!opening, busy: opening === item.category }} disabled={!!opening} key={item.category} style={s.option} onPress={() => void open(item.category)}><Feather name={icons[item.category]} size={23} color={brand.teal} /><Text style={s.optionLabel}>{item.label}</Text>{opening === item.category ? <ActivityIndicator color={brand.teal} /> : <Feather name="chevron-right" size={19} color={brand.teal} />}</Pressable>)}
    {!loading && options && options.categories.length === 0 && <View style={s.intro}><Feather name="lock" size={24} color={brand.muted} /><Text style={s.description}>{options.message || 'Tu cuenta no tiene habilitada la creación de solicitudes de mezcla. Consulta al administrador de tu hospital.'}</Text></View>}
    <Text style={s.note}>El seguimiento de tus solicitudes está en “Seguimiento a pedidos”.</Text>
  </ScrollView><Modal visible={!!form} animationType="slide" onRequestClose={closeForm} presentationStyle="fullScreen">
    <SafeAreaView style={s.formRoot}>
      <StatusBar style="dark" />
      <View style={s.formHeader}><BackButton dark disabled={formBusy} onPress={closeForm} /><View style={s.formTitle}><BrandLogo width={150} /><Text style={s.formLabel}>Solicitud · {form?.label}</Text></View></View>
      <View style={s.formBody}>
        {form && !formError && <HospitalClinicalForm url={form.url}
          onReady={() => setFormLoading(false)} onBusy={setFormBusy} onError={formFailed}
          onSaved={() => { if (!completed.current) { completed.current = true; setForm(null); onCreated(); } }} />}
        {formLoading && !formError && <View style={s.formLoading}><ActivityIndicator color={brand.teal} /><Text style={s.description}>Preparando formulario clínico…</Text></View>}
        {!!formError && <View style={s.formFailure}><Feather name="alert-circle" size={34} color={brand.teal} /><Text accessibilityRole="alert" style={s.description}>{formError}</Text><Pressable accessibilityRole="button" style={s.option} onPress={closeForm}><Text style={s.link}>Volver a tipos de mezcla</Text></Pressable></View>}
      </View>
    </SafeAreaView>
  </Modal></>;
}
const s = brandStyles({
  formRoot: { flex: 1, backgroundColor: brand.paper },
  formHeader: { padding: 16, backgroundColor: brand.surface, flexDirection: 'row', alignItems: 'center', gap: 16, borderBottomWidth: 1, borderBottomColor: brand.line },
  formTitle: { flex: 1, gap: 8 },
  formLabel: { color: brand.ink, fontWeight: '600', fontSize: 15 },
  formBody: { flex: 1, backgroundColor: 'white' },
  formLoading: { position: 'absolute', top: 0, right: 0, left: 0, bottom: 0, backgroundColor: 'white', alignItems: 'center', justifyContent: 'center', gap: 16 },
  formFailure: { flex: 1, padding: 28, alignItems: 'center', justifyContent: 'center', gap: 20 },
  content: { padding: 20, gap: 14, paddingBottom: 28 },
  intro: { padding: 22, borderRadius: 24, backgroundColor: 'white', gap: 12 },
  heading: { fontSize: 25, fontWeight: '600', letterSpacing: -0.6, color: brand.ink },
  description: { fontSize: 14, lineHeight: 21, color: brand.muted },
  option: { flexDirection: 'row', alignItems: 'center', padding: 20, gap: 14, backgroundColor: 'white', borderRadius: 20, minHeight: 65 },
  optionLabel: { flex: 1, fontSize: 16, fontWeight: '600', color: brand.ink },
  note: { color: brand.muted, fontSize: 12, lineHeight: 19, paddingHorizontal: 5, marginTop: 8 },
  error: { padding: 15, backgroundColor: '#FFF0ED', borderRadius: 14, gap: 12 },
  errorText: { color: '#A52A22', fontSize: 13, lineHeight: 20 },
  link: { color: brand.teal, fontSize: 14, fontWeight: '600' },
});
