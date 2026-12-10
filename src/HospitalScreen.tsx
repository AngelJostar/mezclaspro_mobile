import { brandStyles, BrandLogo, brand } from './brand';
import { MenuIcon } from './MenuIcon';
import { HospitalQuotationsScreen, HospitalQuoteListItem } from './HospitalQuotationsScreen';
import { HospitalMixtureRequestScreen } from './HospitalMixtureRequestScreen';
import { BackButton } from './BackButton';
import { quotationWorkflow, QuotationWorkflow } from './mobileApi';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, AppState, Image, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { DeliveryScreen } from './DeliveryScreen';
import { QuotationWizard } from './QuotationWizard';
import { hospitalRequest, markAllMobileNotificationsRead, mobileNotifications, MobileNotification, MobileUser, uploadHospitalRequest } from './mobileApi';

type Screen = 'home' | 'mixturesMenu' | 'quotationsMenu' | 'mixtureRequest' | 'compose' | 'preview' | 'sent' | 'requests' | 'quotes' | 'orders' | 'detail' | 'deliveries' | 'notifications' | 'profile' | 'camera';
type Product = { id: number; name: string; presentation: string; unit: string; quantity?: string };
type RecordItem = { source?: 'quotation' | 'request'; description?: string; status_code?: string; id: number; folio: string; status: string; category: string; items?: (Omit<Product, 'quantity'> & { quantity: number })[]; seller?: string; total?: string | number; created_at?: string; observations?: string; quotation_id?: number; quotation_folio?: string; has_attachment?: boolean; patient_name?: string; mixtures?: { name: string; status: string }[]; delivery_at?: string; pricing_snapshot?: { lines: { description: string; quantity: number; unit: string; total: number }[]; total: number } };
type Page = { data: RecordItem[]; current_page: number; last_page: number };
const categories = [['oncologicos', 'Oncológicos'], ['nutricionales', 'Nutricionales'], ['antibioticos', 'Antibióticos']] as const;
const uuid = () => 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => { const r = Math.floor(Math.random() * 16); return (c === 'x' ? r : (r & 3) | 8).toString(16); });
const money = (n: number | string = 0) => `$${Number(n).toLocaleString('es-MX', { minimumFractionDigits: 2 })}`;

export function HospitalScreen({ token, user, onLogout }: { token: string; user: MobileUser; onLogout: () => Promise<void> }) {
  const [screen, setScreen] = useState<Screen>('home');
  const [quotesInitialTab, setQuotesInitialTab] = useState<'received' | 'all'>('received');
  const [notificationReturn, setNotificationReturn] = useState<Screen>('home');
  const [category, setCategory] = useState('oncologicos');
  const [products, setProducts] = useState<Product[]>([]);
  const [items, setItems] = useState<Product[]>([]);
  const [search, setSearch] = useState('');
  const [patient, setPatient] = useState('');
  const [observations, setObservations] = useState('');
  const [photo, setPhoto] = useState<string | null>(null);
  const [page, setPage] = useState<Page | null>(null);
  const [record, setRecord] = useState<RecordItem | null>(null);
  const [workflow, setWorkflow] = useState<QuotationWorkflow | null>(null);
  const [origin, setOrigin] = useState<Screen>('orders');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notifications, setNotifications] = useState<MobileNotification[]>([]);
  const [unread, setUnread] = useState(0);
  const [permission, requestPermission] = useCameraPermissions();
  const camera = useRef<CameraView>(null);
  const [cameraReady, setCameraReady] = useState(false);
  const submission = useRef(uuid());
  const pending = useRef(false);
  const revision = useRef(0);
  async function action(work: () => Promise<void>) {
    if (pending.current) return;
    pending.current = true; setBusy(true); setError('');
    try { await work(); } catch (e) { setError(e instanceof Error ? e.message : 'No se pudo completar la operación.'); }
    finally { pending.current = false; setBusy(false); }
  }
  async function load(number = 1) {
    const version = ++revision.current; setBusy(true); setError('');
    try {
      const path = screen === 'requests' ? '/quotation-requests' : screen === 'quotes' ? '/quotations' : '/orders';
      const result = await hospitalRequest<Page>(`${path}?page=${number}`, token);
      if (version === revision.current) setPage(result);
    } catch (e) { if (version === revision.current) setError(e instanceof Error ? e.message : 'Error de conexión.'); }
    finally { if (version === revision.current) setBusy(false); }
  }
  async function loadNotifications() { const data = await mobileNotifications(token); setNotifications(data.notifications); setUnread(data.unread_count); }
  useEffect(() => {
    setError(''); setPage(null);
    if (['requests', 'orders'].includes(screen)) void load();
    if (screen === 'home' || screen === 'notifications') void action(loadNotifications);
    return () => { revision.current++; };
  }, [screen]);
  useEffect(() => {
    const subscription = AppState.addEventListener('change', state => { if (state === 'active' && ['requests', 'orders'].includes(screen)) void load(); });
    const timer = setInterval(() => { if (AppState.currentState === 'active' && ['requests', 'orders'].includes(screen)) void load(page?.current_page || 1); }, 15000);
    return () => { subscription.remove(); clearInterval(timer); };
  }, [screen, page?.current_page]);
  async function catalog(next: string) {
    await action(async () => { const result = await hospitalRequest<{ products: Product[] }>(`/catalog?category=${next}`, token); setProducts(result.products); setCategory(next); setItems([]); setSearch(''); });
  }
  async function compose() {
    await action(async () => { const data = await hospitalRequest<{ products: Product[] }>('/catalog?category=oncologicos', token); setProducts(data.products); setItems([]); setPhoto(null); setPatient(''); setObservations(''); setCategory('oncologicos'); setSearch(''); submission.current = uuid(); setScreen('compose'); });
  }
  async function send() {
    await action(async () => {
      const data = { submission_key: submission.current, category, patient_name: patient, observations,
        items: items.map(i => ({ presentation_id: i.id, quantity: Number((i.quantity || '').replace(',', '.')) })) };
      let result: RecordItem;
      if (photo) {
        const form = new FormData();
        Object.entries(data).forEach(([key, value]) => form.append(key, typeof value === 'string' ? value : JSON.stringify(value)));
        if (Platform.OS === 'web') form.append('attachment', await (await fetch(photo)).blob(), 'receta.jpg');
        else form.append('attachment', { uri: photo, name: 'receta.jpg', type: 'image/jpeg' } as unknown as Blob);
        result = await uploadHospitalRequest<RecordItem>(token, form);
      } else result = await hospitalRequest<RecordItem>('/quotation-requests', token, 'POST', data);
      setRecord(result); setScreen('sent');
    });
  }
  async function open(item: RecordItem) {
    await action(async () => {
      setOrigin(screen);
      if (screen === 'quotes' && item.source !== 'request') setRecord(await hospitalRequest<RecordItem>(`/quotations/${item.id}`, token));
      else if (screen === 'quotes') setRecord(item);
      else if (screen === 'orders') setRecord(await hospitalRequest<RecordItem>(`/orders/${item.category}/${item.id}`, token));
      else setRecord(item);
      setWorkflow(screen === 'quotes' && item.source !== 'request' ? await quotationWorkflow(token, item.id) : null);
      setScreen('detail');
    });
  }
  const button = (label: string, press: () => void, icon: React.ComponentProps<typeof Feather>['name'] = 'arrow-right') => <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={busy} style={[s.button, label === 'Nueva solicitud de cotización' && {backgroundColor:brand.ink}, busy && { opacity: 0.5 }]} onPress={press}><Feather accessible={false} name={icon} size={20} color={label === 'Nueva solicitud de cotización' ? brand.lime : brand.teal} /><Text style={[s.green, label === 'Nueva solicitud de cotización' && {color:'white'}]}>{label}</Text></Pressable>;
  const nav = <View style={s.nav}>{([
    ['home', 'Inicio', 'home'], ['mixturesMenu', 'Solicitudes', 'file-text'], ['deliveries', 'Entregas', 'truck'], ['profile', 'Perfil', 'user'],
  ] as const).map(([target, label, icon]) => { const active = screen === target || (target === 'mixturesMenu' && ['mixtureRequest', 'orders'].includes(screen)) || (target === 'home' && ['quotationsMenu', 'quotes', 'requests'].includes(screen)); return <Pressable key={target} accessibilityRole="button" disabled={busy} accessibilityState={{ selected: active }} style={s.navItem} onPress={() => setScreen(target)}><MenuIcon name={icon} active={active} /><Text style={[s.navLabel, active && { color: '#136559' }]}>{label}</Text></Pressable>; })}</View>;
  if (screen === 'deliveries') return <SafeAreaView style={s.root}><StatusBar style="dark" /><DeliveryScreen module="hospital" token={token} name={user.hospital?.name || user.name} onBack={() => setScreen('mixturesMenu')} />{nav}</SafeAreaView>;
  if (screen === 'compose') return <QuotationWizard token={token} name={user.name} mode="hospital" ownHospital={user.hospital ? { id: user.hospital.id, name: user.hospital.name } : undefined} onClose={() => setScreen('quotationsMenu')} onDone={() => { setQuotesInitialTab('all'); setScreen('quotes'); }} />;
  if (screen === 'camera') return <SafeAreaView style={s.root}>
    <View style={s.captureHeader}><BrandLogo width={150} /><Text style={s.captureTitle}>Adjuntar receta</Text></View>
    {permission?.granted ? <CameraView ref={camera} style={{ flex: 1 }} onCameraReady={() => setCameraReady(true)} facing="back" /> : <View style={s.content}>{button('Permitir cámara', () => void requestPermission(), 'camera')}<Text>Se requiere permiso para fotografiar la receta.</Text></View>}
    <View style={s.content}>{button('Tomar fotografía', () => void action(async () => { if (!cameraReady) return; const capture = await camera.current?.takePictureAsync({ quality: 0.6 }); if (capture) { setPhoto(capture.uri); setScreen('compose'); } }), 'camera')}{button('Cancelar', () => setScreen('compose'), 'x')}</View>
  </SafeAreaView>;
  const back = () => setScreen(screen === 'preview' ? 'compose' : screen === 'detail' ? origin : screen === 'orders' || screen === 'mixtureRequest' ? 'mixturesMenu' : screen === 'requests' ? 'quotationsMenu' : screen === 'notifications' ? notificationReturn : 'home');
  const title = screen === 'quotes' ? 'Mis cotizaciones' : screen === 'quotationsMenu' ? 'Cotizaciones' : screen === 'mixturesMenu' ? 'Solicitud de mezclas' : screen === 'orders' ? 'Seguimiento a pedidos' : screen === 'mixtureRequest' ? 'Solicitud de mezcla' : screen === 'detail' ? origin === 'orders' ? 'Detalle del pedido' : record?.source === 'request' ? 'Detalle de solicitud' : 'Detalle de cotización' : 'Hospital';
  const openQuotes = () => { setQuotesInitialTab('received'); setScreen('quotes'); };
  const menuCard = (label: string, description: string, icon: React.ComponentProps<typeof Feather>['name'], target: Screen) => <Pressable accessibilityRole="button" accessibilityLabel={label} style={s.menuCard} onPress={() => setScreen(target)}><View style={s.menuIcon}><Feather name={icon} size={26} color={brand.teal} /></View><View style={{flex:1,gap:7}}><Text style={s.menuTitle}>{label}</Text><Text style={s.menuDescription}>{description}</Text></View><Feather name="chevron-right" size={23} color={brand.teal} /></Pressable>;
  return <SafeAreaView style={s.root}>
    <StatusBar style="dark" />
    <View style={s.header}><BrandLogo width={176}/><View style={s.headerTitleRow}>{screen === 'home' || screen === 'quotes' ? <Pressable accessibilityRole="button" accessibilityLabel="Ir al inicio del hospital" onPress={() => setScreen('home')}><Feather name="home" size={27} color={brand.teal} /></Pressable> : <BackButton dark disabled={busy} onPress={back} />}<Text style={[s.title, title.length > 19 && {fontSize:21}]}>{title}</Text><Pressable disabled={busy} accessibilityRole="button" accessibilityLabel="Notificaciones" onPress={() => { setNotificationReturn(screen); setScreen('notifications'); }}><Feather name="bell" size={25} color={brand.teal} />{!!unread && <Text style={s.badge}>{unread}</Text>}</Pressable></View></View>
    {screen === 'quotes' && !!error && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}
    {screen === 'quotes' ? <HospitalQuotationsScreen token={token} initialTab={quotesInitialTab} onTabChange={setQuotesInitialTab} onOpen={(item: HospitalQuoteListItem) => void open(item)} /> : screen === 'mixtureRequest' ? <HospitalMixtureRequestScreen token={token} onCreated={() => setScreen('orders')} /> : <>
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.content}>
      {busy && <ActivityIndicator color="#136559" />}{!!error && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}
      {screen === 'home' && <><Text style={s.hero}>Todo, a la vista.</Text>{menuCard('Solicitud de mezclas', 'Solicita, sigue tus pedidos y consulta entregas.', 'layers', 'mixturesMenu')}{menuCard('Cotizaciones', 'Solicita y consulta tus cotizaciones.', 'file-text', 'quotationsMenu')}</>}
      {screen === 'mixturesMenu' && <>{button('Solicitud de mezcla', () => setScreen('mixtureRequest'), 'plus-circle')}{button('Seguimiento a pedidos', () => setScreen('orders'), 'package')}{button('Entregas a mi hospital', () => setScreen('deliveries'), 'truck')}</>}
      {screen === 'quotationsMenu' && <>{button('Nueva solicitud de cotización', () => setScreen('compose'), 'plus-circle')}{button('Mis cotizaciones', openQuotes, 'file-text')}</>}
      {screen === 'preview' && <><Text style={s.hero}>Previo de solicitud</Text><Text>{user.hospital?.name}</Text><Text>{patient}</Text>{items.map(i => <View style={s.card} key={i.id}><Text style={s.name}>{i.name}</Text><Text>{i.quantity} {i.unit} · {i.presentation}</Text></View>)}{photo && <Image source={{ uri: photo }} style={s.photo} resizeMode="contain" />}<Text>{observations}</Text>{button('Enviar a Ventas', () => void send(), 'send')}</>}
      {screen === 'sent' && <View style={s.card}><Feather name="check-circle" size={44} color="#136559" /><Text style={s.hero}>Solicitud enviada</Text><Text>{record?.folio}</Text><Text>Vendedor: {record?.seller}</Text>{button('Ver mis solicitudes', () => setScreen('requests'), 'file-text')}</View>}
      {['requests', 'orders'].includes(screen) && <><Text style={s.hero}>{screen === 'requests' ? 'Mis solicitudes de cotización' : 'Seguimiento a pedidos'}</Text>{button('Actualizar', () => void load(), 'refresh-cw')}{screen === 'requests' && button('Mis cotizaciones', openQuotes, 'inbox')}{page?.data.map(item => <Pressable key={`${item.category}-${item.id}`} disabled={busy} onPress={() => void open(item)} style={s.card}><Text style={s.name}>{item.folio}</Text><Text>{item.category} · {item.status || 'pendiente'}</Text>{!!item.seller && <Text>Ventas: {item.seller}</Text>}{item.total != null && <Text>Total: {money(item.total)}</Text>}</Pressable>)}{!busy && page?.data.length === 0 && <Text>No hay registros.</Text>}{page && <View style={s.inline}>{page.current_page > 1 && button('Anterior', () => void load(page.current_page - 1))}<Text>{page.current_page}/{page.last_page}</Text>{page.current_page < page.last_page && button('Siguiente', () => void load(page.current_page + 1))}</View>}</>}
      {screen === 'detail' && workflow && <View style={s.card}><Text style={s.name}>Seguimiento de cotización</Text><Text>Institución: {workflow.institution}</Text><Text>Hospital: {workflow.hospital}</Text><Text>Vendedor: {workflow.seller}</Text><Text>Central: {workflow.central || 'Pendiente de asignación'}</Text><Text>Estado: {workflow.status_label}</Text>{workflow.events.map((event, i) => <Text key={i}>{event.status} · {new Date(event.created_at).toLocaleString('es-MX')}</Text>)}</View>}
      {screen === 'detail' && record && <><Text style={s.hero}>{record.folio}</Text><Text>{record.category} · {record.status}</Text>{!!record.seller && <Text>Ventas: {record.seller}</Text>}{record.items?.map(i => <View style={s.card} key={i.id}><Text style={s.name}>{i.name}</Text><Text>{i.quantity} {i.unit}</Text></View>)}{record.mixtures?.map((m, i) => <View key={i} style={s.card}><Text>{m.name}</Text><Text>{m.status}</Text></View>)}{record.pricing_snapshot?.lines.map((line, i) => <View key={i} style={s.card}><Text>{line.description}</Text><Text>{line.quantity} {line.unit} · {money(line.total)}</Text></View>)}{record.total != null && <Text style={s.hero}>{record.source === 'request' ? 'Total estimado' : 'Total'}: {money(record.total)}</Text>}{record.has_attachment && <Text>Fotografía adjunta enviada a Ventas.</Text>}<Text>{record.observations}</Text>{record.quotation_id && record.status === 'Cotización disponible' && button(`Ver ${record.quotation_folio}`, () => void action(async () => { setRecord(await hospitalRequest<RecordItem>(`/quotations/${record.quotation_id}`, token)); }), 'file-text')}{origin === 'orders' && button('Consultar entregas del hospital', () => setScreen('deliveries'), 'truck')}</>}
      {screen === 'notifications' && <><Text style={s.hero}>Notificaciones</Text>{button('Marcar como leídas', () => void action(async () => { await markAllMobileNotificationsRead(token); await loadNotifications(); }), 'check')}{notifications.map(n => <View key={n.id} style={s.card}><Text style={s.name}>{n.title}</Text><Text>{n.message}</Text><Text>{n.relative_time}</Text></View>)}{!notifications.length && <Text>No hay notificaciones.</Text>}</>}
      {screen === 'profile' && <View style={s.card}><Text style={s.hero}>Mi perfil</Text><Text>{user.name}</Text><Text>Usuario: {user.username}</Text><Text>Hospital: {user.hospital?.name}</Text><Text>Usa las mismas credenciales de Mezclas Pro.</Text>{button('Cerrar sesión', () => void onLogout().catch(() => Alert.alert('Sesión', 'No fue posible cerrar la sesión.')), 'log-out')}</View>}
    </ScrollView></>}{nav}
  </SafeAreaView>;
}
const s = brandStyles({ menuCard: {padding:22,borderRadius:25,backgroundColor:'white',flexDirection:'row',alignItems:'center',gap:16,minHeight:130}, menuIcon:{width:52,height:52,borderRadius:18,backgroundColor:'#EDF3E7',alignItems:'center',justifyContent:'center'}, menuTitle:{fontSize:21,fontWeight:'600',color:brand.ink,letterSpacing:-0.5}, menuDescription:{fontSize:12,lineHeight:18,color:brand.muted}, headerTitleRow:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:12}, root: { flex: 1, backgroundColor: '#f6faf7' }, header: {padding:24,paddingTop:18,backgroundColor:brand.surface,gap:16,borderBottomWidth:1,borderBottomColor:brand.line}, captureHeader: {padding:18,gap:12,backgroundColor:brand.surface,borderBottomWidth:1,borderBottomColor:brand.line}, captureTitle: {fontSize:18,fontWeight:'600',color:brand.ink}, inline: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 }, title: {color:brand.ink,fontWeight:'600',fontSize:25,letterSpacing:-0.8,flex:1,textAlign:'center'}, badge: { position: 'absolute', right: -8, top: -9, color: 'white', backgroundColor: '#db3d31', borderRadius: 12, fontSize: 10, paddingHorizontal: 5 }, content: {padding:20,gap:12}, hero: {fontSize:29,fontWeight:'600',letterSpacing:-0.9,color:brand.ink,marginBottom:12}, name: { fontSize: 16, fontWeight: '600' }, card: {padding:20,backgroundColor:'white',borderRadius:24,gap:10}, button: {padding:18,backgroundColor:'white',borderRadius:19,flexDirection:'row',gap:12,alignItems:'center',minHeight:58}, green: {color:brand.teal,fontSize:14,fontWeight:'600'}, category: { padding: 9, borderWidth: 1, borderColor: '#dce7df', borderRadius: 6 }, active: { borderColor: '#136559', backgroundColor: '#e9f6ef' }, input: { padding: 12, borderWidth: 1, borderColor: '#bcd4c5', borderRadius: 8, backgroundColor: 'white' }, error: { padding: 12, color: '#a72821', backgroundColor: '#fff0ee' }, photo: { height: 280, width: '100%', borderRadius: 10 }, nav: {backgroundColor:'white',borderWidth:1,borderColor:'#E7EBE4',borderRadius:26,flexDirection:'row',height:70,paddingTop:10,marginHorizontal:16,marginBottom:8,marginTop:8}, navItem: { flex: 1, alignItems: 'center' }, navLabel: {color:brand.muted,fontSize:10,fontWeight:'500',marginTop:4} });


