import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Pressable, RefreshControl, ScrollView, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { brand, brandStyles } from './brand';
import { hospitalRequest } from './mobileApi';

export type HospitalQuoteListItem = {
  source: 'quotation' | 'request';
  id: number;
  folio: string;
  category: string;
  status: string;
  status_code?: string;
  description?: string;
  total?: string | number;
  seller?: string;
  created_at?: string;
  request_id?: number;
  items?: { id: number; name: string; presentation: string; unit: string; quantity: number }[];
  patient_name?: string;
  observations?: string;
  quotation_id?: number;
  quotation_folio?: string;
  has_attachment?: boolean;
};

type Tab = 'received' | 'all';
type Feed = { data: HospitalQuoteListItem[]; current_page: number; last_page: number; total?: number };

function stateLabel(item: HospitalQuoteListItem): string {
  if (item.source === 'request') return item.status || 'En revisión';
  if (item.status_code === 'enviada' || item.status.toLocaleLowerCase('es-MX') === 'enviada') return 'Recibida';
  return item.status || 'Recibida';
}

/** List body; the hospital shell owns the branded header and bottom navigation. */
export function HospitalQuotationsScreen({ token, onOpen, initialTab = 'received', onTabChange }: {
  token: string;
  onOpen: (item: HospitalQuoteListItem) => void;
  initialTab?: Tab;
  onTabChange?: (tab: Tab) => void;
}) {
  const [tab, setTab] = useState<Tab>(initialTab);
  const [search, setSearch] = useState('');
  const [pageNumber, setPageNumber] = useState(1);
  const [feed, setFeed] = useState<Feed | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const revision = useRef(0);
  const refresh = useRef<(() => void) | null>(null);
  const { width } = useWindowDimensions();
  const compact = width < 380;

  useEffect(() => {
    const version = revision.current;
    let disposed = false;
    let fetching = false;
    setLoading(true);
    setRefreshing(false);
    setError('');
    setFeed(null);

    async function load(reason: 'initial' | 'refresh' | 'poll') {
      if (disposed || fetching || revision.current !== version) return;
      fetching = true;
      if (reason === 'refresh') setRefreshing(true);
      try {
        const params = new URLSearchParams({ tab, search: search.trim(), page: String(pageNumber) });
        const result = await hospitalRequest<Feed>(`/quotations?${params.toString()}`, token);
        if (disposed || revision.current !== version) return;
        if (!Array.isArray(result.data)) throw new Error('No se pudo leer la lista de cotizaciones.');
        if (result.last_page >= 1 && pageNumber > result.last_page) {
          setPageNumber(result.last_page);
          return;
        }
        setFeed(result);
        setError('');
      } catch (failure) {
        if (!disposed && revision.current === version) setError(failure instanceof Error ? failure.message : 'No se pudieron cargar las cotizaciones.');
      } finally {
        fetching = false;
        if (!disposed && revision.current === version) { setLoading(false); setRefreshing(false); }
      }
    }

    const reload = () => { void load('refresh'); };
    refresh.current = reload;
    const debounce = setTimeout(() => { void load('initial'); }, search.trim() ? 300 : 0);
    const subscription = AppState.addEventListener('change', state => { if (state === 'active') void load('poll'); });
    const poll = setInterval(() => { if (AppState.currentState === 'active') void load('poll'); }, 15000);
    return () => {
      disposed = true;
      clearTimeout(debounce);
      clearInterval(poll);
      subscription.remove();
      if (refresh.current === reload) refresh.current = null;
    };
  }, [token, tab, search, pageNumber]);

  function chooseTab(value: Tab) {
    if (value === tab) return;
    revision.current++;
    setFeed(null); setLoading(true); setPageNumber(1); setError(''); setTab(value);
    onTabChange?.(value);
  }
  function changeSearch(value: string) {
    revision.current++;
    setFeed(null); setLoading(true); setPageNumber(1); setError(''); setSearch(value);
  }
  function changePage(value: number) {
    revision.current++;
    setFeed(null); setLoading(true); setError(''); setPageNumber(value);
  }

  return <View style={s.root}>
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.content} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => refresh.current?.()} tintColor={brand.teal} colors={[brand.teal]} />}>
      <View style={s.tabs} accessibilityRole="tablist">
        {([['received', 'Recibidas'], ['all', 'Todas']] as const).map(([value, label]) => <Pressable key={value} accessibilityRole="tab" accessibilityLabel={label} accessibilityState={{ selected: tab === value }} aria-selected={tab === value} onPress={() => chooseTab(value)} style={[s.tab, tab === value && s.tabSelected]}>
          <Text style={[s.tabLabel, tab === value && s.tabLabelSelected]}>{label}</Text>
        </Pressable>)}
      </View>
      <View style={s.search}>
        <Feather name="search" size={23} color={brand.teal} accessible={false} />
        <TextInput accessibilityLabel="Buscar cotización" placeholder="Buscar cotización" placeholderTextColor="#7B8390" autoCapitalize="none" autoCorrect={false} value={search} onChangeText={changeSearch} style={s.searchInput} maxLength={200} returnKeyType="search" />
        {!!search && <Pressable accessibilityRole="button" accessibilityLabel="Limpiar búsqueda" hitSlop={8} onPress={() => changeSearch('')}><Feather name="x" size={17} color={brand.muted} /></Pressable>}
      </View>

      {!!error && <View style={s.errorBox}><Text accessibilityRole="alert" style={s.error}>{error}</Text><Pressable accessibilityRole="button" accessibilityLabel="Reintentar cotizaciones" onPress={() => refresh.current?.()} style={s.retry}><Text style={s.actionText}>Reintentar</Text></Pressable></View>}
      {loading && <View style={s.loading}><ActivityIndicator accessibilityLabel="Cargando cotizaciones" color={brand.teal} /></View>}
      {!loading && feed?.data.map(item => {
        const isRequest = item.source === 'request';
        const action = isRequest ? 'Ver solicitud' : 'Ver cotización';
        return <Pressable key={`${item.source || 'quotation'}-${item.id}`} accessibilityRole="button" accessibilityLabel={`${action} ${item.folio}`} onPress={() => onOpen(item)} style={[s.card, compact && s.compactCard]}>
          <Feather name="file-text" size={compact ? 27 : 32} color={brand.teal} accessible={false} />
          <View style={s.cardCopy}>
            <View style={s.folioRow}><Text style={s.folio}>{item.folio}</Text><View style={[s.status, isRequest && s.requestStatus]}><Text style={[s.statusText, isRequest && s.requestStatusText]}>{stateLabel(item)}</Text></View></View>
            <Text style={s.description}>{item.description || (isRequest ? 'Solicitud de cotización' : 'Cotización recibida')}</Text>
            {compact && <Text style={s.compactAction}>{action}</Text>}
          </View>
          {!compact && <Text style={s.cardAction}>{action}</Text>}
          <Feather name="chevron-right" size={21} color={brand.teal} accessible={false} />
        </Pressable>;
      })}
      {!loading && !error && feed?.data.length === 0 && <View style={s.empty}><Feather name="file-text" size={35} color={brand.teal} /><Text style={s.emptyTitle}>{search.trim() ? 'Sin coincidencias' : tab === 'received' ? 'Aún no hay cotizaciones recibidas' : 'Aún no hay cotizaciones'}</Text><Text style={s.emptyCopy}>{search.trim() ? 'Prueba con otro folio o término de búsqueda.' : tab === 'received' ? 'Aquí aparecerán las cotizaciones que Ventas envíe a tu hospital.' : 'Tus solicitudes y cotizaciones aparecerán aquí.'}</Text></View>}
      {!loading && feed && <View style={s.listFooter}>
        <Text style={s.count}>{feed.total ?? feed.data.length} {(feed.total ?? feed.data.length) === 1 ? 'registro' : 'registros'}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Actualizar cotizaciones" disabled={refreshing} onPress={() => refresh.current?.()} style={s.refresh}><Feather name="refresh-cw" size={15} color={brand.teal} /><Text style={s.actionText}>{refreshing ? 'Actualizando…' : 'Actualizar'}</Text></Pressable>
      </View>}
      {!loading && feed && feed.last_page > 1 && <View style={s.pagination}>
        <Pressable accessibilityRole="button" accessibilityLabel="Página anterior de cotizaciones" disabled={feed.current_page <= 1} accessibilityState={{ disabled: feed.current_page <= 1 }} onPress={() => changePage(feed.current_page - 1)} style={[s.pageButton, feed.current_page <= 1 && s.disabled]}><Feather name="chevron-left" size={18} color={brand.teal} /><Text style={s.actionText}>Anterior</Text></Pressable>
        <Text style={s.pageCount}>{feed.current_page} / {feed.last_page}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Página siguiente de cotizaciones" disabled={feed.current_page >= feed.last_page} accessibilityState={{ disabled: feed.current_page >= feed.last_page }} onPress={() => changePage(feed.current_page + 1)} style={[s.pageButton, feed.current_page >= feed.last_page && s.disabled]}><Text style={s.actionText}>Siguiente</Text><Feather name="chevron-right" size={18} color={brand.teal} /></Pressable>
      </View>}
    </ScrollView>
  </View>;
}

const s = brandStyles({
  root: { flex: 1, backgroundColor: brand.paper },
  content: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 24, gap: 16, flexGrow: 1 },
  tabs: { height: 48, flexDirection: 'row', borderRadius: 26, borderWidth: 1, borderColor: '#E0E3DF', backgroundColor: 'white', overflow: 'hidden' },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', borderRadius: 26 },
  tabSelected: { backgroundColor: brand.ink },
  tabLabel: { fontSize: 17, fontWeight: '500', color: '#737B88' },
  tabLabelSelected: { color: 'white', fontWeight: '600' },
  search: { minHeight: 52, borderRadius: 28, borderWidth: 1, borderColor: '#EAEBE7', backgroundColor: 'white', flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 18, marginBottom: 2 },
  searchInput: { flex: 1, minWidth: 0, fontSize: 16, color: brand.ink, paddingVertical: 14 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 19, borderRadius: 25, borderWidth: 1, borderColor: '#E5E8E3', backgroundColor: 'white', minHeight: 102 },
  compactCard: { gap: 10, paddingHorizontal: 14, paddingVertical: 17 },
  cardCopy: { flex: 1, minWidth: 0, gap: 6 },
  folioRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  folio: { color: brand.ink, fontSize: 18, fontWeight: '600', letterSpacing: -0.35, flexShrink: 1 },
  status: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 14, backgroundColor: '#DCF3CF', maxWidth: '100%' },
  statusText: { color: brand.teal, fontSize: 10, fontWeight: '500' },
  requestStatus: { backgroundColor: '#ECF0E5' },
  requestStatusText: { color: '#5F6F42' },
  description: { fontSize: 12, lineHeight: 18, color: '#737B88' },
  cardAction: { color: brand.teal, fontSize: 12, lineHeight: 17, maxWidth: 65 },
  compactAction: { color: brand.teal, fontSize: 12, fontWeight: '500', marginTop: 2 },
  errorBox: { padding: 14, borderRadius: 16, backgroundColor: '#FFF1ED', gap: 8 },
  error: { color: '#A33225', fontSize: 13, lineHeight: 19 },
  retry: { alignSelf: 'flex-start', paddingVertical: 6 },
  actionText: { fontSize: 12, color: brand.teal, fontWeight: '600' },
  loading: { paddingVertical: 28, alignItems: 'center' },
  empty: { alignItems: 'center', paddingHorizontal: 20, paddingVertical: 42, gap: 12 },
  emptyTitle: { fontSize: 18, fontWeight: '600', textAlign: 'center', color: brand.ink },
  emptyCopy: { fontSize: 13, lineHeight: 20, textAlign: 'center', color: brand.muted },
  listFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12, paddingHorizontal: 3, marginTop: 1 },
  count: { fontSize: 11, color: '#7B8390' },
  refresh: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingVertical: 8 },
  pagination: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  pageButton: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 10 },
  pageCount: { color: brand.muted, fontSize: 12 },
  disabled: { opacity: 0.35 },
});
