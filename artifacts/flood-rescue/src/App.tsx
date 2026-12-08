import { type ReactNode, useEffect, useMemo, useState } from 'react';
import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import {
  useAcknowledgeAlert, useControlSimulation, useGetAlerts, useGetCameras, useGetDashboard,
  useGetDetections, useGetFloodRisk, useGetMqttStatus, useGetRescueOperations, useGetRobots, useGetSensors,
  useGetSettings, useGetTelemetry, useGetWeather, useUpdateSettings, getGetAlertsQueryKey,
  getGetCamerasQueryKey, getGetDashboardQueryKey, getGetDetectionsQueryKey, getGetFloodRiskQueryKey,
  getGetRescueOperationsQueryKey, getGetRobotsQueryKey, getGetSensorsQueryKey, getGetSettingsQueryKey,
  getGetTelemetryQueryKey, getGetWeatherQueryKey, useUpdateRescueOperationAction,
} from '@workspace/api-client-react';
import type { RobotTelemetry, SensorSlot, SettingsUpdate, SystemSettings } from '@workspace/api-client-react';
import { ErrorBoundary } from '@/components/error-boundary';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import NotFound from '@/pages/not-found';
import {
  Activity, AlertTriangle, ArrowUpRight, Battery, Bell, Check, ChevronDown, ChevronRight,
  Circle, CloudRain, Crosshair, ExternalLink, Eye, Gauge, Globe2, Layers, LocateFixed, Map,
  Menu, Minus, Navigation, Pause, Play, Radio, RefreshCw, RotateCcw, Settings2, ShieldAlert, Signal,
  Siren, SlidersHorizontal, Waves, Wind, X, Zap,
} from 'lucide-react';
import { Link, Route, Switch, Router as WouterRouter, useLocation } from 'wouter';
import { CircleMarker, MapContainer, Marker, Polyline, Popup, TileLayer, useMap, ZoomControl } from 'react-leaflet';
import { divIcon } from 'leaflet';
import 'leaflet/dist/leaflet.css';
import './index.css';

const queryClient = new QueryClient();
const TAIF = { latitude: 21.2703, longitude: 40.4158 };

const copy = {
  en: {
    nav: ['Overview', 'Live map', 'Sensors', 'Robot telemetry', 'Flood risk', 'AI detection', 'Camera monitoring', 'Rescue operations', 'Alerts history', 'Settings'],
    title: ['Command overview', 'Live map', 'Environmental sensors', 'Robot telemetry', 'Flood risk assessment', 'AI detection', 'Camera monitoring', 'Rescue operations', 'Alerts history', 'System settings'],
    subtitle: ['Taif flood response · Operations desk', 'Field picture · Taif region', 'Configured environmental instruments', 'Fleet status and movement', 'Factors shaping the current assessment', 'Machine-vision events from the field', 'Camera network availability', 'Dispatch and team readiness', 'Operational event ledger', 'Language, data and field configuration'],
    systemStatus: 'SYSTEM STATUS', live: 'LIVE TELEMETRY', sim: 'SIMULATION', unavailable: 'UNAVAILABLE', connected: 'Connected', disconnected: 'Disconnected',
    weather: 'Current weather', update: 'Updated', risk: 'Flood risk', alerts: 'Active alerts', robots: 'Operational robots', devices: 'Connected devices',
    level: 'Water level', rainfall: 'Rainfall', temperature: 'Temperature', humidity: 'Humidity', source: 'Data source', active: 'Active', warning: 'Warning', critical: 'Critical', normal: 'Normal', stale: 'Stale',
    map: 'Open live map', viewAll: 'View all', latest: 'Latest alerts', factors: 'Risk drivers', fleet: 'Field units', noData: 'No readings available', noDataHint: 'The service has not returned data for this view yet.', retry: 'Retry', loading: 'Loading command data', operational: 'Operational picture',
    simWarning: 'SIMULATED DATA · NOT LIVE DEVICE TELEMETRY', liveUnavailable: 'LIVE MODE · NO HARDWARE TELEMETRY CONNECTED', openMeteo: 'Open-Meteo · live weather service', temperatureFeels: 'Taif · current conditions',
    pause: 'Pause', resume: 'Resume', step: 'Advance one step', reset: 'Reset', simSpeed: 'Simulation controls', simulationOnly: 'Simulation controls are unavailable in live mode.',
     all: 'All', robotsFilter: 'Robots', people: 'People', objects: 'Suspicious objects', sensorsFilter: 'Sensors', selected: 'Selected marker', selectMarker: 'Choose a marker from the map or list.', coordinates: 'Coordinates', gpsLocations: 'GPS locations', noMarkers: 'No markers returned by the service.', staleData: 'Stale data', headingUnavailable: 'Heading unavailable', robotsConnected: 'robots connected', noLiveRobots: 'No live robot GPS received.', mqtt: 'MQTT', connecting: 'Connecting', reconnecting: 'Reconnecting', mqttError: 'Connection error', waitingTelemetry: 'Connected · waiting for telemetry', receivingTelemetry: 'Receiving telemetry', noTelemetry: 'No valid telemetry received yet', fieldPaths: 'Detected payload fields', lastMessage: 'Last MQTT message', accepted: 'Accepted', rejected: 'Rejected',
    configure: 'Configure', slot: 'Sensor slot', enabled: 'Enabled', disabled: 'Disabled', save: 'Save settings', saving: 'Saving…', saved: 'Configuration saved', language: 'Interface language', english: 'English', arabic: 'العربية', dataMode: 'Telemetry source', simulationMode: 'Simulation', liveMode: 'Live devices', liveNotice: 'Live device telemetry remains unavailable until hardware is connected. The dashboard will not substitute simulated readings.',
    thresholds: 'Risk thresholds', mapSettings: 'Map center and zoom', integrations: 'Integration connections', statusReady: 'Ready', notConfigured: 'Not configured', edit: 'Edit configuration', cancel: 'Cancel', warningThreshold: 'Warning threshold', criticalThreshold: 'Critical threshold',
    view: 'View', mapLayers: 'Map layers', noCameras: 'No camera streams connected', noCamerasHint: 'Camera feeds will appear here when the video integration is configured.', dispatch: 'Dispatch readiness', team: 'Response team', status: 'Status', battery: 'Battery', speed: 'Speed', heading: 'Heading', lastSeen: 'Last seen', acknowledge: 'Acknowledge', acknowledged: 'Acknowledged', allClear: 'All clear', noAlerts: 'No alerts in this event ledger.', detected: 'Detected', confidence: 'Confidence', kind: 'Type', person: 'Person', object: 'Suspicious object', noDetections: 'No detections reported.', noRobots: 'No robot telemetry returned.', factorsTitle: 'Assessment factors', assessment: 'Assessment', score: 'Score', summary: 'Summary', sourceLabel: 'SOURCE', updatedAt: 'LAST UPDATED', deviceState: 'Device state', menu: 'Open navigation', close: 'Close', reconnect: 'Connection unavailable', units: 'units', north: 'N', sourceSimulation: 'Simulation data', sourceLive: 'Live device data', simBadge: 'SIMULATED', weatherProvider: 'REAL WEATHER', cameraStatus: 'No signal', mapBase: 'Taif operations grid', zoomIn: 'Zoom in', zoomOut: 'Zoom out', center: 'Center map', noFactors: 'No assessment factors returned.',
    envSection: 'ENVIRONMENT', explainSection: 'EXPLAINABILITY', fieldEventsSection: 'FIELD EVENTS', demoSection: 'DEMONSTRATION', fieldPicture: 'FIELD PICTURE', configuration: 'CONFIGURATION', whyLevel: 'WHY THIS LEVEL', systemConfig: 'SYSTEM CONFIGURATION', visionEvents: 'VISION SYSTEM / FIELD EVENTS', videoIntegration: 'VIDEO INTEGRATION', responsePriority: 'RESPONSE PRIORITY', eventLog: 'EVENT LOG', interfaceSection: 'INTERFACE', safetySection: 'SAFETY ENVELOPES', mapViewSection: 'MAP VIEW', linksSection: 'SYSTEM LINKS', fieldSlots: 'FOUR FIELD SLOTS', roboticResources: 'ROBOTIC RESOURCES', sourceTag: 'SOURCE', dispatchOperation: 'Dispatch unit', completeOperation: 'Mark complete', operationActionError: 'Operation status could not be updated.',
  },
  ar: {
    nav: ['نظرة عامة', 'الخريطة المباشرة', 'المستشعرات', 'قياسات الروبوتات', 'مخاطر السيول', 'الرصد بالذكاء الاصطناعي', 'مراقبة الكاميرات', 'عمليات الإنقاذ', 'سجل التنبيهات', 'الإعدادات'],
    title: ['مركز القيادة', 'الخريطة المباشرة', 'المستشعرات البيئية', 'قياسات الروبوتات', 'تقييم مخاطر السيول', 'الرصد بالذكاء الاصطناعي', 'مراقبة الكاميرات', 'عمليات الإنقاذ', 'سجل التنبيهات', 'إعدادات النظام'],
    subtitle: ['استجابة سيول الطائف · مركز العمليات', 'المشهد الميداني · منطقة الطائف', 'أجهزة القياس البيئية المضبوطة', 'حالة الأسطول وحركته', 'العوامل المؤثرة في التقييم الحالي', 'أحداث الرؤية الحاسوبية ميدانياً', 'توفر شبكة الكاميرات', 'الاستعداد للتوجيه والفرق', 'سجل الأحداث التشغيلية', 'اللغة والبيانات وإعدادات الميدان'],
    systemStatus: 'حالة النظام', live: 'قياسات مباشرة', sim: 'محاكاة', unavailable: 'غير متاح', connected: 'متصل', disconnected: 'غير متصل',
    weather: 'الطقس الحالي', update: 'آخر تحديث', risk: 'مخاطر السيول', alerts: 'التنبيهات النشطة', robots: 'الروبوتات الجاهزة', devices: 'الأجهزة المتصلة',
    level: 'منسوب المياه', rainfall: 'الأمطار', temperature: 'درجة الحرارة', humidity: 'الرطوبة', source: 'مصدر البيانات', active: 'نشط', warning: 'تحذير', critical: 'حرج', normal: 'طبيعي', stale: 'قديم',
    map: 'فتح الخريطة المباشرة', viewAll: 'عرض الكل', latest: 'أحدث التنبيهات', factors: 'محركات المخاطر', fleet: 'الوحدات الميدانية', noData: 'لا توجد قراءات متاحة', noDataHint: 'لم تُرجع الخدمة بيانات لهذا العرض بعد.', retry: 'إعادة المحاولة', loading: 'جارٍ تحميل بيانات القيادة', operational: 'الصورة التشغيلية',
    simWarning: 'بيانات محاكاة · ليست قياسات مباشرة من الأجهزة', liveUnavailable: 'الوضع المباشر · لا توجد قياسات أجهزة متصلة', openMeteo: 'Open-Meteo · خدمة الطقس المباشرة', temperatureFeels: 'الطائف · الظروف الحالية', pause: 'إيقاف مؤقت', resume: 'استئناف', step: 'تقديم خطوة واحدة', reset: 'إعادة الضبط', simSpeed: 'عناصر التحكم بالمحاكاة', simulationOnly: 'عناصر التحكم بالمحاكاة غير متاحة في الوضع المباشر.',
     all: 'الكل', robotsFilter: 'الروبوتات', people: 'الأشخاص', objects: 'الأجسام المشبوهة', sensorsFilter: 'المستشعرات', selected: 'العلامة المحددة', selectMarker: 'اختر علامة من الخريطة أو القائمة.', coordinates: 'الإحداثيات', gpsLocations: 'مواقع GPS', noMarkers: 'لم تُرجع الخدمة علامات.', staleData: 'بيانات قديمة', headingUnavailable: 'الاتجاه غير متاح', robotsConnected: 'روبوتات متصلة', noLiveRobots: 'لم تصل بيانات GPS مباشرة للروبوتات.', mqtt: 'MQTT', connecting: 'جارٍ الاتصال', reconnecting: 'إعادة الاتصال', mqttError: 'خطأ في الاتصال', waitingTelemetry: 'متصل · بانتظار القياسات', receivingTelemetry: 'تصل القياسات', noTelemetry: 'لم تصل قياسات صالحة بعد', fieldPaths: 'حقول الرسائل المكتشفة', lastMessage: 'آخر رسالة MQTT', accepted: 'مقبول', rejected: 'مرفوض',
    configure: 'إعداد', slot: 'فتحة المستشعر', enabled: 'مفعل', disabled: 'معطل', save: 'حفظ الإعدادات', saving: 'جارٍ الحفظ…', saved: 'تم حفظ الإعدادات', language: 'لغة الواجهة', english: 'English', arabic: 'العربية', dataMode: 'مصدر القياسات', simulationMode: 'محاكاة', liveMode: 'الأجهزة المباشرة', liveNotice: 'ستظل قياسات الأجهزة المباشرة غير متاحة حتى توصيل الأجهزة. لن تستبدل لوحة القيادة القراءات ببيانات محاكاة.',
    thresholds: 'حدود المخاطر', mapSettings: 'مركز الخريطة والتكبير', integrations: 'اتصالات التكامل', statusReady: 'جاهز', notConfigured: 'غير مهيأ', edit: 'تعديل الإعدادات', cancel: 'إلغاء', warningThreshold: 'حد التحذير', criticalThreshold: 'الحد الحرج',
    view: 'عرض', mapLayers: 'طبقات الخريطة', noCameras: 'لا توجد بثوث كاميرات متصلة', noCamerasHint: 'ستظهر بثوث الكاميرات عند إعداد تكامل الفيديو.', dispatch: 'جاهزية التوجيه', team: 'فريق الاستجابة', status: 'الحالة', battery: 'البطارية', speed: 'السرعة', heading: 'الاتجاه', lastSeen: 'آخر ظهور', acknowledge: 'تأكيد الاستلام', acknowledged: 'تم التأكيد', allClear: 'لا تنبيهات', noAlerts: 'لا توجد تنبيهات في السجل.', detected: 'وقت الرصد', confidence: 'الثقة', kind: 'النوع', person: 'شخص', object: 'جسم مشبوه', noDetections: 'لا توجد بلاغات رصد.', noRobots: 'لم تُرجع الخدمة قياسات روبوتات.', factorsTitle: 'عوامل التقييم', assessment: 'التقييم', score: 'الدرجة', summary: 'الملخص', sourceLabel: 'المصدر', updatedAt: 'آخر تحديث', deviceState: 'حالة الجهاز', menu: 'فتح التنقل', close: 'إغلاق', reconnect: 'الاتصال غير متاح', units: 'وحدات', north: 'ش', sourceSimulation: 'بيانات محاكاة', sourceLive: 'بيانات أجهزة مباشرة', simBadge: 'محاكاة', weatherProvider: 'طقس فعلي', cameraStatus: 'لا توجد إشارة', mapBase: 'شبكة عمليات الطائف', zoomIn: 'تكبير', zoomOut: 'تصغير', center: 'توسيط الخريطة', noFactors: 'لم تُرجع الخدمة عوامل تقييم.',
    envSection: 'البيئة', explainSection: 'قابلية التفسير', fieldEventsSection: 'أحداث الميدان', demoSection: 'عرض توضيحي', fieldPicture: 'المشهد الميداني', configuration: 'الإعدادات', whyLevel: 'أسباب مستوى الخطر', systemConfig: 'إعدادات النظام', visionEvents: 'الرؤية الحاسوبية / أحداث الميدان', videoIntegration: 'تكامل الفيديو', responsePriority: 'أولوية الاستجابة', eventLog: 'سجل الأحداث', interfaceSection: 'الواجهة', safetySection: 'حدود السلامة', mapViewSection: 'عرض الخريطة', linksSection: 'روابط النظام', fieldSlots: 'أربع فتحات ميدانية', roboticResources: 'موارد الروبوتات', sourceTag: 'المصدر', dispatchOperation: 'توجيه الوحدة', completeOperation: 'إنهاء المهمة', operationActionError: 'تعذر تحديث حالة المهمة.',
  },
} as const;

type Lang = 'en' | 'ar';
type Locale = { [K in keyof typeof copy.en]: (typeof copy.en)[K] extends readonly unknown[] ? readonly string[] : string };
const paths = ['/', '/live-map', '/sensors', '/robot-telemetry', '/flood-risk', '/ai-detection', '/camera-monitoring', '/rescue-operations', '/alerts-history', '/settings'];
const navIcons = [Activity, Map, Radio, Navigation, Waves, Eye, Layers, Siren, Bell, Settings2];

function useData() {
  const settingsQuery = useGetSettings();
  const settings = settingsQuery.data;
  const source = settings?.dataSource ?? 'simulation';
  const dashboard = useGetDashboard({ source }, { query: { queryKey: getGetDashboardQueryKey({ source }), refetchInterval: source === 'live' ? 2000 : false } });
  const sensors = useGetSensors({ source }, { query: { queryKey: getGetSensorsQueryKey({ source }), refetchInterval: source === 'live' ? 2000 : false } });
  const telemetry = useGetTelemetry({ source, range: '6h' }, { query: { queryKey: getGetTelemetryQueryKey({ source, range: '6h' }), refetchInterval: source === 'live' ? 2000 : false } });
  const robots = useGetRobots({ source }, { query: { queryKey: getGetRobotsQueryKey({ source }), refetchInterval: source === 'live' ? 2000 : false, refetchOnWindowFocus: true } });
  const mqttStatus = useGetMqttStatus({ query: { refetchInterval: 2000, refetchOnWindowFocus: true } });
  const floodRisk = useGetFloodRisk({ source }, { query: { queryKey: getGetFloodRiskQueryKey({ source }), refetchInterval: source === 'live' ? 2000 : false } });
  const detections = useGetDetections({ source });
  const alerts = useGetAlerts({ source });
  const cameras = useGetCameras({ source });
  const rescueOperations = useGetRescueOperations({ source });
  const weather = useGetWeather({ ...TAIF }, { query: { queryKey: getGetWeatherQueryKey(TAIF) } });
  const control = useControlSimulation();
  const ack = useAcknowledgeAlert();
  const update = useUpdateSettings();
  return { settingsQuery, settings, source, dashboard, sensors, telemetry, robots, mqttStatus, floodRisk, detections, alerts, cameras, rescueOperations, weather, control, ack, update };
}
type Data = ReturnType<typeof useData>;
function isLiveOk(data: Data) {
  return data.source === 'live' && ((data.dashboard.data?.connectedDevices ?? 0) > 0 || Boolean(data.mqttStatus.data?.lastTelemetryAt && !data.mqttStatus.data?.stale));
}

function App() {
  return <QueryClientProvider client={queryClient}><TooltipProvider><WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, '')}><Application /></WouterRouter><Toaster /></TooltipProvider></QueryClientProvider>;
}

function Application() {
  const data = useData();
  const [location] = useLocation();
  const lang: Lang = data.settings?.language === 'en' ? 'en' : 'ar';
  const text: Locale = copy[lang];
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  }, [lang]);
  const routeIndex = Math.max(0, paths.indexOf(location));
  const [mobileOpen, setMobileOpen] = useState(false);
  const [toast, setToast] = useState('');
  const queryClient = useQueryClient();
  const invalidateAll = () => {
    void queryClient.invalidateQueries({ queryKey: getGetDashboardQueryKey({ source: data.source }) });
    void queryClient.invalidateQueries({ queryKey: getGetSensorsQueryKey({ source: data.source }) });
    void queryClient.invalidateQueries({ queryKey: getGetTelemetryQueryKey({ source: data.source, range: '6h' }) });
    void queryClient.invalidateQueries({ queryKey: getGetRobotsQueryKey({ source: data.source }) });
    void queryClient.invalidateQueries({ queryKey: getGetFloodRiskQueryKey({ source: data.source }) });
    void queryClient.invalidateQueries({ queryKey: getGetDetectionsQueryKey({ source: data.source }) });
    void queryClient.invalidateQueries({ queryKey: getGetAlertsQueryKey({ source: data.source }) });
    void queryClient.invalidateQueries({ queryKey: getGetCamerasQueryKey({ source: data.source }) });
    void queryClient.invalidateQueries({ queryKey: getGetRescueOperationsQueryKey({ source: data.source }) });
    void queryClient.invalidateQueries({ queryKey: getGetSettingsQueryKey() });
  };
  const saveSettings = (settings: SystemSettings) => {
    const payload: SettingsUpdate = { language: settings.language, dataSource: settings.dataSource, sensorSlots: settings.sensorSlots, thresholds: settings.thresholds, map: settings.map };
    data.update.mutate({ data: payload }, { onSuccess: () => { invalidateAll(); setToast(text.saved); window.setTimeout(() => setToast(''), 2800); } });
  };
  const sourceIsSim = data.source === 'simulation';
  const liveOk = isLiveOk(data);
  const busy = data.dashboard.isLoading && data.settingsQuery.isLoading;

  return <div className={`app-shell ${lang === 'ar' ? 'is-rtl' : ''}`} dir={lang === 'ar' ? 'rtl' : 'ltr'}>
    <aside className={`sidebar ${mobileOpen ? 'sidebar-open' : ''}`}>
      <div className="brand"><div className="brand-mark"><Waves size={19} strokeWidth={2.4} /></div><div><b>W.H.A.D</b><span>{lang === 'ar' ? 'قيادة الإنقاذ من الفيضانات' : 'FLOOD RESCUE COMMAND'}</span></div><button className="mobile-close icon-btn" onClick={() => setMobileOpen(false)} aria-label={text.close}><X size={18} /></button></div>
      <div className="region-tag"><span className="region-dot" />{lang === 'ar' ? 'منطقة الطائف' : 'TAIF REGION'}<span className="region-code">21.27° N</span></div>
      <div className="nav-label">{text.operational}</div>
      <nav className="main-nav">{paths.map((path, i) => {
        const Icon = navIcons[i]; const active = location === path;
        return <Link key={path} href={path} data-testid={`link-nav-${i}`} className={`nav-link ${active ? 'nav-active' : ''}`} onClick={() => setMobileOpen(false)}><Icon size={17} strokeWidth={1.8} /><span>{text.nav[i]}</span>{i === 8 && (data.dashboard.data?.activeAlerts ?? 0) > 0 && <i className="nav-count">{data.dashboard.data?.activeAlerts}</i>}</Link>;
      })}</nav>
      <div className="sidebar-foot">
        <div className="sidebar-status"><div className="status-led" /><div><b>{sourceIsSim ? text.sim : liveOk ? text.live : text.disconnected}</b><small>{sourceIsSim ? text.simWarning : liveOk ? text.receivingTelemetry : text.liveUnavailable}</small></div></div>
        <div className="operator"><div className="operator-avatar">TC</div><div><b>{lang === 'ar' ? 'مركز عمليات الطائف' : 'Taif Command'}</b><small>{lang === 'ar' ? 'مشغل النظام' : 'Command operator'}</small></div><ChevronDown size={15} /></div>
      </div>
    </aside>
    {mobileOpen && <button className="scrim" aria-label={text.close} onClick={() => setMobileOpen(false)} />}
    <main className="main-area">
      <header className="topbar"><div className="topbar-left"><button className="icon-btn mobile-menu" aria-label={text.menu} onClick={() => setMobileOpen(true)}><Menu size={19} /></button><div className="crumb"><span>{lang === 'ar' ? 'القيادة' : 'COMMAND'}</span><ChevronRight size={13} /><b>{text.title[routeIndex]}</b></div></div>
        <div className="topbar-right"><button className="icon-btn refresh-button" aria-label={text.retry} title={text.retry} onClick={invalidateAll} data-testid="button-refresh-data"><RefreshCw size={15} /></button><span className={`data-chip ${sourceIsSim || liveOk ? 'chip-sim' : 'chip-live-off'}`}><i />{sourceIsSim ? text.simBadge : liveOk ? text.live : text.unavailable}</span><span className="top-time">{new Intl.DateTimeFormat(lang === 'ar' ? 'ar-SA' : 'en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Riyadh' }).format(new Date())} <small>AST</small></span><div className="top-separator" /><div className="connection-dot"><Signal size={15} /><span>{sourceIsSim || liveOk ? text.connected : text.disconnected}</span></div></div>
      </header>
      <ErrorBoundary resetKey={location}><Switch>
        <Route path="/"><PageFrame index={0} data={data} lang={lang} text={text} toast={toast} onSave={saveSettings} onInvalidate={invalidateAll} /></Route>
        <Route path="/live-map"><PageFrame index={1} data={data} lang={lang} text={text} toast={toast} onSave={saveSettings} onInvalidate={invalidateAll} /></Route>
        <Route path="/sensors"><PageFrame index={2} data={data} lang={lang} text={text} toast={toast} onSave={saveSettings} onInvalidate={invalidateAll} /></Route>
        <Route path="/robot-telemetry"><PageFrame index={3} data={data} lang={lang} text={text} toast={toast} onSave={saveSettings} onInvalidate={invalidateAll} /></Route>
        <Route path="/flood-risk"><PageFrame index={4} data={data} lang={lang} text={text} toast={toast} onSave={saveSettings} onInvalidate={invalidateAll} /></Route>
        <Route path="/ai-detection"><PageFrame index={5} data={data} lang={lang} text={text} toast={toast} onSave={saveSettings} onInvalidate={invalidateAll} /></Route>
        <Route path="/camera-monitoring"><PageFrame index={6} data={data} lang={lang} text={text} toast={toast} onSave={saveSettings} onInvalidate={invalidateAll} /></Route>
        <Route path="/rescue-operations"><PageFrame index={7} data={data} lang={lang} text={text} toast={toast} onSave={saveSettings} onInvalidate={invalidateAll} /></Route>
        <Route path="/alerts-history"><PageFrame index={8} data={data} lang={lang} text={text} toast={toast} onSave={saveSettings} onInvalidate={invalidateAll} /></Route>
        <Route path="/settings"><PageFrame index={9} data={data} lang={lang} text={text} toast={toast} onSave={saveSettings} onInvalidate={invalidateAll} /></Route>
        <Route component={NotFound} />
      </Switch></ErrorBoundary>
      <footer className="page-footer"><span>W.H.A.D / {lang === 'ar' ? 'قيادة الميدان · الطائف' : 'TAIF FIELD COMMAND'}</span><span>{sourceIsSim ? text.simWarning : liveOk ? text.receivingTelemetry : text.liveUnavailable}</span><span>21°16′ N · 40°25′ E</span></footer>
    </main>
    {toast && <div className="toast-message"><Check size={16} />{toast}</div>}
  </div>;
}

function PageFrame({ index, data, lang, text, toast, onSave, onInvalidate }: { index: number; data: Data; lang: Lang; text: Locale; toast: string; onSave: (s: SystemSettings) => void; onInvalidate: () => void }) {
  const routeIndex = index;
  const busy = [data.dashboard, data.sensors, data.telemetry, data.robots, data.floodRisk, data.detections, data.alerts, data.cameras, data.rescueOperations, data.weather].some((q) => q.isLoading);
  return <div className="page-content">
    <div className="page-heading"><div><div className="eyebrow"><span className="eyebrow-line" />{text.subtitle[routeIndex]}</div><h1>{text.title[routeIndex]}</h1></div><div className="heading-meta"><span className={`data-chip ${data.source === 'simulation' || isLiveOk(data) ? 'chip-sim' : 'chip-live-off'}`}><i />{data.source === 'simulation' ? text.simBadge : isLiveOk(data) ? text.live : text.unavailable}</span><span>{text.updatedAt}: {formatTime(data.dashboard.data?.updatedAt ?? null, lang)}</span></div></div>
    {busy && <div className="loading-strip"><span /><span /><span />{text.loading}</div>}
    <DataSourceBanner source={data.source} liveOk={isLiveOk(data)} text={text} />
    {index === 0 && <Overview data={data} lang={lang} text={text} onInvalidate={onInvalidate} />}
    {index === 1 && <MapPage data={data} lang={lang} text={text} />}
    {index === 2 && <SensorsPage data={data} lang={lang} text={text} onSave={onSave} />}
    {index === 3 && <RobotsPage data={data} lang={lang} text={text} />}
    {index === 4 && <RiskPage data={data} lang={lang} text={text} />}
    {index === 5 && <DetectionPage data={data} lang={lang} text={text} />}
    {index === 6 && <CameraPage data={data} lang={lang} text={text} />}
    {index === 7 && <RescuePage data={data} lang={lang} text={text} onInvalidate={onInvalidate} />}
    {index === 8 && <AlertsPage data={data} lang={lang} text={text} onInvalidate={onInvalidate} />}
    {index === 9 && <SettingsPage data={data} lang={lang} text={text} onSave={onSave} />}
  </div>;
}

function DataSourceBanner({ source, liveOk, text }: { source: string; liveOk: boolean; text: Locale }) {
  return <div className={`source-banner ${source === 'simulation' || liveOk ? 'source-simulation' : 'source-disconnected'}`}>
    {source === 'simulation' ? <Zap size={15} /> : <Radio size={15} />}
    <div><b>{source === 'simulation' ? text.simWarning : liveOk ? `${text.live} · ${text.receivingTelemetry}` : text.liveUnavailable}</b><span>{source === 'simulation' ? text.sourceSimulation : text.sourceLive} · {source === 'simulation' ? 'Simulation service' : liveOk ? text.connected : text.reconnect}</span></div>
    <span className="banner-tag">{source === 'simulation' ? 'SIM' : 'LIVE'}</span>
  </div>;
}

function Overview({ data, lang, text, onInvalidate }: { data: Data; lang: Lang; text: Locale; onInvalidate: () => void }) {
  const dash = data.dashboard.data; const weather = data.weather.data; const risk = data.floodRisk.data;
  const [range, setRange] = useState<'1h' | '6h' | '24h' | '7d'>('6h');
  const rangeQuery = useGetTelemetry({ source: data.source, range }, { query: { queryKey: getGetTelemetryQueryKey({ source: data.source, range }) } });
  const controlAction = (action: 'pause' | 'resume' | 'step' | 'reset') => data.control.mutate({ data: { action } }, { onSuccess: onInvalidate });
  return <>
    <section className="hero-row">
      <div className="risk-hero">
        <div className="hero-kicker"><ShieldAlert size={16} />{text.assessment}<span className="hero-source">{text.sourceLabel} / {data.source.toUpperCase()}</span></div>
        <div className="risk-main"><div><div className={`risk-level risk-${risk?.level ?? dash?.floodRisk ?? 'unavailable'}`}>{labelRisk(risk?.level ?? dash?.floodRisk ?? 'unavailable', lang)}</div><h2>{risk?.score ?? '—'}<small>{risk?.score != null ? '/100' : ''}</small></h2></div><div className="risk-gauge"><Gauge size={26} /><span>{risk?.level ? labelRisk(risk.level, lang) : text.unavailable}</span></div></div>
        <p>{risk?.summary || text.noDataHint}</p>
        <div className="risk-bottom"><span><Circle size={7} fill="currentColor" /> {data.source === 'simulation' ? text.simBadge : isLiveOk(data) ? text.live : text.unavailable}</span><Link href="/flood-risk" className="text-link">{text.viewAll}<ChevronRight size={14} /></Link></div>
      </div>
      <div className="weather-card">
        <div className="card-topline"><span>{text.weather}</span><span className="weather-live"><span className="live-pulse" />{text.weatherProvider}</span></div>
        <div className="weather-location">{text.temperatureFeels}<span>21.27° N / 40.42° E</span></div>
        <div className="weather-temp">{weather?.temperatureC ?? '—'}<small>°C</small><CloudRain size={29} /></div>
        <div className="weather-stats"><span><CloudRain size={15} />{text.rainfall}<b>{weather?.rainfallMm ?? '—'} mm</b></span><span><Wind size={15} />{text.speed}<b>{weather?.windSpeedKph ?? '—'} km/h</b></span></div>
        <div className="weather-footer"><span>{weather?.provider ?? 'Open-Meteo'} · {weather?.status === 'fresh' ? text.connected : text.unavailable}</span><span>{formatTime(weather?.updatedAt ?? null, lang)}</span></div>
      </div>
    </section>
    <section className="metric-grid">
      <MetricCard icon={<Radio />} label={text.devices} value={dash?.connectedDevices ?? '—'} note={data.source === 'simulation' ? text.simBadge : isLiveOk(data) ? text.connected : text.disconnected} variant="teal" />
      <MetricCard icon={<Bell />} label={text.alerts} value={dash?.activeAlerts ?? '—'} note={text.active} variant="amber" />
      <MetricCard icon={<Navigation />} label={text.robots} value={dash?.operationalRobots ?? '—'} note={data.source === 'simulation' ? text.simBadge : isLiveOk(data) ? text.live : text.unavailable} variant="blue" />
      <MetricCard icon={<Waves />} label={text.risk} value={risk?.level ? labelRisk(risk.level, lang) : (dash?.floodRisk ? labelRisk(dash.floodRisk, lang) : '—')} note={risk?.score != null ? `${text.score} ${risk.score}/100` : text.unavailable} variant="coral" />
    </section>
    <div className="overview-grid">
      <section className="panel telemetry-panel"><div className="panel-head"><div><span className="section-index">01 / {text.envSection}</span><h3>{text.operational}</h3></div><div className="range-switch">{(['1h', '6h', '24h', '7d'] as const).map((r) => <button key={r} onClick={() => setRange(r)} className={range === r ? 'range-active' : ''} data-testid={`button-range-${r}`}>{r}</button>)}</div></div><TelemetryChart points={rangeQuery.data?.points ?? []} lang={lang} /><div className="chart-legend"><span><i className="legend-water" />{text.level}</span><span><i className="legend-rain" />{text.rainfall}</span><span className="chart-source">{rangeQuery.data?.source === 'simulation' ? text.simBadge : isLiveOk(data) ? text.live : text.unavailable}</span></div></section>
      <section className="panel factor-panel"><div className="panel-head"><div><span className="section-index">02 / {text.explainSection}</span><h3>{text.factors}</h3></div><Link href="/flood-risk" className="icon-link"><ExternalLink size={16} /></Link></div><div className="factor-list">{risk?.factors?.length ? risk.factors.slice(0, 5).map((f, i) => <div className="factor-row" key={`${f}-${i}`}><span className="factor-number">0{i + 1}</span><span>{f}</span><span className="factor-mark" /></div>) : <Empty text={text.noFactors} />}</div><Link href="/flood-risk" className="panel-bottom-link">{text.viewAll}<ArrowUpRight size={14} /></Link></section>
      <section className="panel alerts-panel"><div className="panel-head"><div><span className="section-index">03 / {text.fieldEventsSection}</span><h3>{text.latest}</h3></div><Link href="/alerts-history" className="text-link">{text.viewAll}<ChevronRight size={14} /></Link></div><AlertsCompact alerts={data.alerts.data ?? []} lang={lang} text={text} /></section>
      <section className="panel simulation-panel"><div className="panel-head"><div><span className="section-index">04 / {text.demoSection}</span><h3>{text.simSpeed}</h3></div><span className="small-tag">SIMULATION / {text.simBadge}</span></div>{data.source === 'simulation' ? <><p className="simulation-copy">{text.simWarning}</p><div className="sim-controls"><button onClick={() => controlAction('pause')} disabled={data.control.isPending}><Pause size={15} />{text.pause}</button><button onClick={() => controlAction('resume')} disabled={data.control.isPending}><Play size={15} />{text.resume}</button><button aria-label={text.step} onClick={() => controlAction('step')} disabled={data.control.isPending}><ChevronRight size={16} />{text.step}</button><button aria-label={text.reset} onClick={() => controlAction('reset')} disabled={data.control.isPending}><RotateCcw size={15} />{text.reset}</button></div></> : <div className="sim-disabled"><Radio size={19} />{text.simulationOnly}</div>}</section>
    </div>
  </>;
}

function MetricCard({ icon, label, value, note, variant }: { icon: ReactNode; label: string; value: ReactNode; note: string; variant: string }) {
  return <article className={`metric-card metric-${variant}`}><div className="metric-top"><span className="metric-icon">{icon}</span><span className="metric-note"><Circle size={6} fill="currentColor" />{note}</span></div><div className="metric-value">{value}</div><div className="metric-label">{label}</div></article>;
}

function TelemetryChart({ points, lang }: { points: Array<{timestamp: string; waterLevelCm: number | null; rainfallMm: number | null}>; lang: Lang }) {
  const water = points.map((p) => p.waterLevelCm).filter((v): v is number => v !== null);
  if (points.length < 2 || !water.length) return <div className="chart-empty"><Waves size={24} /><span>{copy[lang].noData}</span><small>{copy[lang].noDataHint}</small></div>;
  const width = 720; const height = 208; const max = Math.max(...water, 1) * 1.18; const min = Math.min(...water, 0);
  const coords = points.map((p, i) => `${(i / (points.length - 1)) * width},${height - (((p.waterLevelCm ?? min) - min) / (max - min || 1)) * (height - 20)}`).join(' ');
  const area = `0,${height} ${coords} ${width},${height}`;
  return <div className="chart-wrap"><svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" role="img" aria-label={copy[lang].level}><defs><linearGradient id="water-fill" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#327d79" stopOpacity=".24" /><stop offset="1" stopColor="#327d79" stopOpacity="0" /></linearGradient></defs>{[0,1,2,3].map((n) => <line key={n} x1="0" x2={width} y1={n * 60 + 5} y2={n * 60 + 5} className="chart-grid" />)}<polygon points={area} fill="url(#water-fill)" /><polyline points={coords} className="chart-line" fill="none" /></svg><div className="chart-ticks"><span>{formatTime(points[0]?.timestamp ?? null, lang)}</span><span>{formatTime(points[Math.floor(points.length / 2)]?.timestamp ?? null, lang)}</span><span>{formatTime(points[points.length - 1]?.timestamp ?? null, lang)}</span></div></div>;
}

function MapPage({ data, lang, text }: { data: Data; lang: Lang; text: Locale }) {
  type Marker = { name: string; lat: number; lon: number; type: 'robot' | 'person' | 'object' | 'sensor'; source: string; updatedAt: string | null; stale: boolean; connection: string };
  const [filter, setFilter] = useState('all');
  const [selected, setSelected] = useState<Marker | null>(null);
  const [staleClock, setStaleClock] = useState(Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setStaleClock(Date.now()), 5000);
    return () => window.clearInterval(timer);
  }, []);
  const robots = data.robots.data ?? [];
  const markers = useMemo<Marker[]>(() => [
    ...robots.filter((r) => r.latitude != null && r.longitude != null).map((r) => ({ name: r.name, lat: r.latitude as number, lon: r.longitude as number, type: 'robot' as const, source: r.metadata.source, updatedAt: r.lastSeen, stale: robotIsStale(r, staleClock), connection: r.metadata.connection })),
    ...(data.detections.data ?? []).filter((d) => d.latitude != null && d.longitude != null).map((d) => ({ name: d.label, lat: d.latitude as number, lon: d.longitude as number, type: d.kind === 'person' ? 'person' as const : 'object' as const, source: d.metadata.source, updatedAt: d.detectedAt, stale: d.metadata.stale, connection: d.metadata.connection })),
    ...(data.sensors.data ?? []).filter((s) => s.latitude != null && s.longitude != null).map((s) => ({ name: s.name, lat: s.latitude as number, lon: s.longitude as number, type: 'sensor' as const, source: s.metadata.source, updatedAt: s.metadata.updatedAt, stale: s.metadata.stale, connection: s.metadata.connection })),
  ], [robots, data.detections.data, data.sensors.data, staleClock]);
  const visible = markers.filter((m) => filter === 'all' || m.type === filter);
  const selectedMarker = visible.find((marker) => marker.name === selected?.name && marker.type === selected.type);
  const settingsMap = data.settings?.map;
  const center: [number, number] = [settingsMap?.latitude ?? TAIF.latitude, settingsMap?.longitude ?? TAIF.longitude];
  const zoomLevel = settingsMap?.zoom ?? 12;
  const colorFor = (type: Marker['type']) => type === 'person' ? '#c99043' : type === 'object' ? '#b95b49' : type === 'sensor' ? '#607c96' : '#347d78';
  const visibleRobots = filter === 'all' || filter === 'robot' ? robots.filter((robot) => robot.latitude != null && robot.longitude != null) : [];
  const connectedRobots = visibleRobots.filter((robot) => robot.metadata.connection === 'connected' && !robotIsStale(robot, staleClock)).length;
  const mqtt = data.mqttStatus.data;
  const mqttStateLabel = mqtt?.state === 'connected' ? text.connected : mqtt?.state === 'reconnecting' ? text.reconnecting : mqtt?.state === 'connecting' ? text.connecting : mqtt?.state === 'error' ? text.mqttError : text.disconnected;
  const mqttMessage = mqtt?.state === 'connected'
    ? !mqtt.lastTelemetryAt ? text.waitingTelemetry : mqtt.stale ? text.staleData : text.receivingTelemetry
    : mqtt?.detail ?? text.connecting;
  const mqttClass = mqtt?.state === 'connected' ? 'is-connected' : mqtt?.state === 'connecting' || mqtt?.state === 'reconnecting' ? 'is-pending' : 'is-offline';
  const selectMarker = (marker: Marker) => setSelected(marker);
  return <div className="map-page-layout"><section className="map-stage panel"><div className="map-toolbar"><div className="map-base"><Map size={15} />{text.mapBase}<span>· {data.source === 'simulation' ? text.simBadge : text.sourceLive}</span></div><span className={`map-robot-status ${data.source === 'simulation' ? 'is-sim' : connectedRobots ? 'is-connected' : 'is-offline'}`} data-testid="status-map-robot-connection">{data.source === 'simulation' ? text.simBadge : `${connectedRobots}/${visibleRobots.length} ${text.robotsConnected}`}</span><span className={`map-mqtt-status ${mqttClass}`} data-testid="status-mqtt" title={mqtt?.detail ?? text.connecting}><Radio size={12} />{text.mqtt}: {mqttStateLabel}{mqtt?.state === 'connected' && ` · ${mqttMessage}`}</span><span className="map-coordinate-label">{center[0].toFixed(4)}° N · {center[1].toFixed(4)}° E</span></div>
    <div className="map-canvas" data-testid="map-canvas"><MapContainer center={center} zoom={zoomLevel} scrollWheelZoom zoomControl={false} style={{ height: '100%', width: '100%' }}>
      <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" />
      <ZoomControl position="bottomright" />
      <MapViewSync center={center} zoom={zoomLevel} />
      {visible.filter((marker) => marker.type !== 'robot').map((marker) => <CircleMarker key={`${marker.type}-${marker.name}`} center={[marker.lat, marker.lon]} radius={8} pathOptions={{ color: '#fff', weight: 3, fillColor: colorFor(marker.type), fillOpacity: 1 }} eventHandlers={{ click: () => selectMarker(marker) }}>
        <Popup><b>{marker.name}</b><br />{marker.type}<br />{marker.lat.toFixed(5)}, {marker.lon.toFixed(5)}<br />{marker.source === 'simulation' ? text.simBadge : text.sourceLive}<br />{text.updatedAt}: {formatTime(marker.updatedAt, lang)}</Popup>
      </CircleMarker>)}
      {visibleRobots.map((robot) => <RobotGpsMarker key={robot.id} robot={robot} text={text} lang={lang} stale={robotIsStale(robot, staleClock)} onSelect={() => selectMarker({ name: robot.name, lat: robot.latitude as number, lon: robot.longitude as number, type: 'robot', source: robot.metadata.source, updatedAt: robot.lastSeen, stale: robotIsStale(robot, staleClock), connection: robot.metadata.connection })} />)}
    </MapContainer>
    <div className="map-center-control"><button aria-label={text.center} data-testid="button-center-map" onClick={() => document.dispatchEvent(new CustomEvent('taif-map-center'))}><LocateFixed size={15} /></button></div></div>
    <div className="map-legend"><span><i className="legend-robot" />{text.robotsFilter}</span><span><i className="legend-person" />{text.people}</span><span><i className="legend-object" />{text.objects}</span><span><i className="legend-sensor" />{text.sensorsFilter}</span><span className="map-attribution-note">{text.gpsLocations} · {data.source === 'simulation' ? text.simBadge : text.sourceLive}</span></div>
  </section><aside className="map-side"><section className="panel map-filter-panel"><div className="panel-head"><div><span className="section-index">FIELD PICTURE</span><h3>{text.mapLayers}</h3></div><SlidersHorizontal size={16} /></div><div className="map-filter-list">{[['all', text.all], ['robot', text.robotsFilter], ['person', text.people], ['object', text.objects], ['sensor', text.sensorsFilter]].map(([id, label]) => <button key={id} onClick={() => setFilter(id)} className={filter === id ? 'filter-active' : ''}><span className={`filter-dot dot-${id}`} />{label}<span className="filter-count">{id === 'all' ? markers.length : markers.filter((m) => m.type === id).length}</span></button>)}</div>
      <div className="map-target-list">{visible.map((marker) => <button key={`${marker.type}-${marker.name}`} onClick={() => selectMarker(marker)} className={selectedMarker?.name === marker.name && selectedMarker.type === marker.type ? 'target-selected' : ''} data-testid={`map-target-${marker.type}-${marker.name.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}`}><span className={`filter-dot dot-${marker.type}`} /><span>{marker.name}{marker.stale && <small className="map-stale-label">{text.staleData}</small>}</span><small>{marker.lat.toFixed(3)}, {marker.lon.toFixed(3)}</small></button>)}</div>
    </section><section className="panel mqtt-detail-panel"><div className="panel-head"><div><span className="section-index">{text.mqtt}</span><h3>{mqttStateLabel}</h3></div><Radio size={16} /></div><p className={`mqtt-detail-copy ${mqtt?.lastTelemetryAt && mqtt.stale ? 'map-stale-label' : ''}`}>{mqtt?.lastTelemetryAt ? mqtt.stale ? text.staleData : text.receivingTelemetry : text.noTelemetry}</p><div className="mqtt-detail-counts"><span>{text.accepted}<b>{mqtt?.acceptedMessages ?? 0}</b></span><span>{text.rejected}<b>{mqtt?.rejectedMessages ?? 0}</b></span></div><div className="mqtt-topic mono">{mqtt?.topic ?? '—'}</div><div className="mqtt-fields"><b>{text.fieldPaths}</b>{mqtt?.fieldPaths.length ? <div>{mqtt.fieldPaths.map((field) => <code key={field}>{field}</code>)}</div> : <small>{mqtt?.receivedMessages ? text.noTelemetry : text.waitingTelemetry}</small>}</div></section><section className="panel selected-panel"><div className="panel-head"><div><span className="section-index">{text.selected}</span><h3>{selectedMarker?.name ?? (visible.length ? text.selectMarker : (data.source === 'live' ? text.noLiveRobots : text.noMarkers))}</h3></div><Crosshair size={16} /></div>{selectedMarker ? <div className="selected-detail"><div><span>{text.kind}</span><b>{selectedMarker.type}</b></div><div><span>{text.coordinates}</span><b className="mono">{selectedMarker.lat.toFixed(5)}, {selectedMarker.lon.toFixed(5)}</b></div>{selectedMarker.type === 'robot' && <div><span>{text.status}</span><b className={selectedMarker.stale ? 'map-stale-label' : ''}>{selectedMarker.stale ? text.staleData : selectedMarker.connection}</b></div>}<div><span>{text.sourceLabel}</span><b>{selectedMarker.source === 'simulation' ? text.simBadge : text.sourceLive}</b></div><div><span>{text.updatedAt}</span><b>{formatTime(selectedMarker.updatedAt, lang)}</b></div><Link href={selectedMarker.type === 'robot' ? '/robot-telemetry' : selectedMarker.type === 'sensor' ? '/sensors' : '/ai-detection'} className="text-link">{text.viewAll}<ArrowUpRight size={14} /></Link></div> : <div className="map-hint"><LocateFixed size={18} /><span>{visible.length ? text.selectMarker : (data.source === 'live' ? text.noLiveRobots : text.noMarkers)}</span></div>}</section></aside></div>;
}

function RobotGpsMarker({ robot, text, lang, stale, onSelect }: { robot: RobotTelemetry; text: Locale; lang: Lang; stale: boolean; onSelect: () => void }) {
  const [trail, setTrail] = useState<[number, number][]>([]);
  useEffect(() => {
    if (robot.latitude == null || robot.longitude == null) return;
    const point: [number, number] = [robot.latitude, robot.longitude];
    setTrail((previous) => {
      const last = previous[previous.length - 1];
      if (last?.[0] === point[0] && last?.[1] === point[1]) return previous;
      return [...previous, point].slice(-100);
    });
  }, [robot.latitude, robot.longitude]);
  const derivedHeading = trail.length > 1 ? bearingDegrees(trail[trail.length - 2], trail[trail.length - 1]) : null;
  const heading = robot.headingDeg ?? derivedHeading;
  const icon = useMemo(() => divIcon({
    className: 'robot-map-div-icon',
    html: heading == null
      ? '<span class="robot-map-dot"></span>'
      : `<svg class="robot-map-arrow" style="transform:rotate(${heading}deg)" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2 21 22 12 17 3 22Z" /></svg>`,
    iconSize: [30, 30],
    iconAnchor: [15, 15],
  }), [heading]);
  if (robot.latitude == null || robot.longitude == null) return null;
  return <>
    {trail.length > 1 && <Polyline positions={trail} pathOptions={{ color: stale ? '#9b6c61' : '#347d78', weight: 3, opacity: stale ? 0.45 : 0.8 }} />}
    <Marker position={[robot.latitude, robot.longitude]} icon={icon} opacity={stale ? 0.55 : 1} title={robot.name} eventHandlers={{ click: onSelect }}>
      <Popup><b>{robot.name}</b><br />{statusLabel(robot.status, lang)} · {stale ? text.staleData : robot.metadata.connection}<br />{robot.latitude.toFixed(5)}, {robot.longitude.toFixed(5)}<br />{text.heading}: {heading == null ? text.headingUnavailable : `${Math.round(heading)}°`}<br />{robot.metadata.source === 'simulation' ? text.simBadge : text.sourceLive}<br />{text.updatedAt}: {formatTime(robot.lastSeen, lang)}</Popup>
    </Marker>
  </>;
}

function robotIsStale(robot: RobotTelemetry, now = Date.now()) {
  const lastSeen = robot.lastSeen ? Date.parse(robot.lastSeen) : Number.NaN;
  return robot.metadata.stale || !Number.isFinite(lastSeen) || now - lastSeen > 30_000;
}

function bearingDegrees(from: [number, number], to: [number, number]) {
  const radians = Math.PI / 180;
  const deltaLongitude = (to[1] - from[1]) * radians;
  const y = Math.sin(deltaLongitude) * Math.cos(to[0] * radians);
  const x = Math.cos(from[0] * radians) * Math.sin(to[0] * radians) - Math.sin(from[0] * radians) * Math.cos(to[0] * radians) * Math.cos(deltaLongitude);
  return (Math.atan2(y, x) / radians + 360) % 360;
}

function MapViewSync({ center, zoom }: { center: [number, number]; zoom: number }) {
  const map = useMap();
  useEffect(() => {
    map.setView(center, zoom);
  }, [map, center[0], center[1], zoom]);
  useEffect(() => {
    const recenter = () => map.setView(center, zoom);
    document.addEventListener('taif-map-center', recenter);
    return () => document.removeEventListener('taif-map-center', recenter);
  }, [map, center[0], center[1], zoom]);
  return null;
}

function SensorsPage({ data, lang, text, onSave }: { data: Data; lang: Lang; text: Locale; onSave: (s: SystemSettings) => void }) {
  const settings = data.settings;
  if (!settings) return <Empty text={data.settingsQuery.isError ? text.reconnect : text.loading} />;
  const kindText = (kind: string) => kind === 'water-level' ? text.level : kind === 'rainfall' ? text.rainfall : kind === 'temperature' ? text.temperature : text.humidity;
  return <><div className="sensor-topline"><div><span className="section-index">4 / CONFIGURED SLOTS</span><p>{text.configure}</p></div><div className="sensor-source-note"><Radio size={15} />{data.source === 'simulation' ? text.simBadge : isLiveOk(data) ? text.live : text.unavailable}</div></div>
    <div className="sensor-grid">{settings.sensorSlots.map((slot, i) => {
      const reading = data.sensors.data?.find((r) => r.id === slot.id);
      const status = reading?.status ?? (data.source === 'live' ? 'disconnected' : 'stale');
      return <article className={`sensor-card sensor-card-${status}`} key={slot.id}><div className="sensor-card-head"><span className="sensor-serial">0{i + 1} / {slot.id.toUpperCase()}</span><span className={`status-pill status-${status}`}>{statusLabel(status, lang)}</span></div><h2>{slot.name}</h2><div className="sensor-kind">{kindText(slot.kind)}</div><div className="sensor-reading">{reading?.value ?? '—'}<small>{reading?.unit ?? slot.unit}</small></div><div className="sensor-meter"><span style={{ width: reading?.value != null ? `${Math.max(3, Math.min(100, (reading.value / Math.max(slot.criticalThreshold, 1)) * 100))}%` : '0%' }} /></div><div className="sensor-threshold"><span>{text.warningThreshold}<b>{slot.warningThreshold} {slot.unit}</b></span><span>{text.criticalThreshold}<b>{slot.criticalThreshold} {slot.unit}</b></span></div><div className="sensor-card-foot"><span>{reading?.metadata.connection === 'connected' ? text.connected : text.disconnected}</span><span>{formatTime(reading?.metadata.updatedAt ?? null, lang)}</span></div></article>;
    })}</div>
    <div className="panel sensor-config"><div className="panel-head"><div><span className="section-index">CONFIGURATION</span><h3>{text.configure}</h3></div><Settings2 size={17} /></div><div className="config-table"><div className="config-header"><span>{text.slot}</span><span>{text.kind}</span><span>{text.warningThreshold}</span><span>{text.criticalThreshold}</span><span>{text.enabled}</span></div>{settings.sensorSlots.map((s, i) => <div className="config-row" key={s.id}><label><small>0{i + 1}</small><input defaultValue={s.name} aria-label={s.name} id={`name-${s.id}`} /></label><select defaultValue={s.kind} id={`kind-${s.id}`} aria-label={text.kind}><option value="water-level">{text.level}</option><option value="rainfall">{text.rainfall}</option><option value="temperature">{text.temperature}</option><option value="humidity">{text.humidity}</option></select><input type="number" defaultValue={s.warningThreshold} id={`warning-${s.id}`} aria-label={text.warningThreshold} /><input type="number" defaultValue={s.criticalThreshold} id={`critical-${s.id}`} aria-label={text.criticalThreshold} /><input type="checkbox" defaultChecked={s.enabled} id={`enabled-${s.id}`} aria-label={text.enabled} /></div>)}</div><button className="primary-button" onClick={() => {
      const slots = settings.sensorSlots.map((s) => ({ ...s, name: (document.getElementById(`name-${s.id}`) as HTMLInputElement).value, kind: (document.getElementById(`kind-${s.id}`) as HTMLSelectElement).value as SensorSlot['kind'], warningThreshold: Number((document.getElementById(`warning-${s.id}`) as HTMLInputElement).value), criticalThreshold: Number((document.getElementById(`critical-${s.id}`) as HTMLInputElement).value), enabled: (document.getElementById(`enabled-${s.id}`) as HTMLInputElement).checked }));
      onSave({ ...settings, sensorSlots: slots });
    }} disabled={data.update.isPending}>{data.update.isPending ? text.saving : text.save}<ChevronRight size={15} /></button></div>
  </>;
}

function RobotsPage({ data, lang, text }: { data: Data; lang: Lang; text: Locale }) {
  const robots = data.robots.data ?? [];
  return <><div className="robots-summary"><span><b>{robots.filter((r) => r.status === 'active').length}</b>{text.active}</span><span><b>{robots.filter((r) => r.status === 'standby').length}</b>{text.status}</span><span><b>{data.source === 'simulation' ? text.simBadge : isLiveOk(data) ? text.live : text.unavailable}</b>{text.source}</span></div><section className="panel table-panel"><div className="panel-head"><div><span className="section-index">FLEET TELEMETRY</span><h3>{text.fleet}</h3></div><span className="table-caption">{robots.length} {text.units}</span></div>{robots.length ? <div className="responsive-table"><table><thead><tr><th>{text.team}</th><th>{text.status}</th><th>{text.battery}</th><th>{text.speed}</th><th>{text.heading}</th><th>{text.coordinates}</th><th>{text.lastSeen}</th><th>{text.source}</th></tr></thead><tbody>{robots.map((r) => <tr key={r.id}><td><div className="robot-name"><span className={`robot-led led-${r.status}`} /><b>{r.name}</b><small>{r.id}</small></div></td><td><span className={`status-pill status-${r.status}`}>{statusLabel(r.status, lang)}</span></td><td><span className="battery-cell"><Battery size={15} />{r.batteryPercent != null ? `${r.batteryPercent}%` : '—'}</span></td><td>{r.speedMps != null ? `${r.speedMps} m/s` : '—'}</td><td>{r.headingDeg != null ? `${r.headingDeg}°` : '—'}</td><td className="mono">{r.latitude?.toFixed(4) ?? '—'}, {r.longitude?.toFixed(4) ?? '—'}</td><td>{formatTime(r.lastSeen, lang)}</td><td><span className={`data-chip tiny ${r.metadata.source === 'simulation' ? 'chip-sim' : 'chip-live-off'}`}>{r.metadata.source === 'simulation' ? text.simBadge : isLiveOk(data) ? text.live : text.unavailable}</span></td></tr>)}</tbody></table></div> : <Empty text={data.robots.isError ? text.reconnect : text.noRobots} />}</section><section className="robot-cards">{robots.map((r, i) => <div className="panel robot-card" key={r.id}><span className="section-index">UNIT 0{i + 1} / {r.id}</span><div className="robot-card-title"><Navigation size={17} /><h3>{r.name}</h3></div><div className="robot-card-values"><span><Battery size={14} />{r.batteryPercent != null ? `${r.batteryPercent}%` : '—'}</span><span><Gauge size={14} />{r.speedMps != null ? `${r.speedMps} m/s` : '—'}</span></div><div className="robot-card-foot">{statusLabel(r.status, lang)} · {formatTime(r.lastSeen, lang)}</div></div>)}</section></>;
}

function RiskPage({ data, lang, text }: { data: Data; lang: Lang; text: Locale }) {
  const r = data.floodRisk.data;
  return <div className="risk-page-grid"><section className="panel risk-detail"><div className="panel-head"><div><span className="section-index">{text.assessment} / {data.source === 'simulation' ? text.simBadge : isLiveOk(data) ? text.live : text.unavailable}</span><h3>{text.assessment}</h3></div><ShieldAlert size={18} /></div><div className="risk-detail-value"><div className={`risk-level risk-${r?.level ?? 'unavailable'}`}>{labelRisk(r?.level ?? 'unavailable', lang)}</div><div className="risk-score">{r?.score ?? '—'}<small>{r?.score != null ? '/100' : ''}</small></div><div className="risk-score-bar"><span style={{ width: `${r?.score ?? 0}%` }} /></div><p>{r?.summary ?? text.noDataHint}</p><div className="risk-detail-foot"><span>{text.sourceLabel}: <b>{r?.metadata.source === 'simulation' ? text.simBadge : r?.metadata.source === 'live' ? text.unavailable : '—'}</b></span><span>{text.updatedAt}: {formatTime(r?.metadata.updatedAt ?? null, lang)}</span></div></div></section><section className="panel risk-factors"><div className="panel-head"><div><span className="section-index">{text.whyLevel}</span><h3>{text.factorsTitle}</h3></div><Activity size={18} /></div>{r?.factors?.length ? r.factors.map((factor, i) => <div className="risk-factor-row" key={`${factor}-${i}`}><div className="factor-index">{String(i + 1).padStart(2, '0')}</div><div className="factor-copy"><b>{factor}</b><span>{lang === 'ar' ? 'عامل ضمن التقييم الحالي' : 'Included in the current assessment'}</span></div><div className="factor-chevron"><ChevronRight size={15} /></div></div>) : <Empty text={text.noFactors} />}</section><section className="panel thresholds-card"><div className="panel-head"><div><span className="section-index">{text.systemConfig}</span><h3>{text.thresholds}</h3></div><Link href="/settings" className="icon-link"><Settings2 size={16} /></Link></div><div className="threshold-values">{[['waterLevelCm', text.level, 'cm'], ['rainfallMmPerHour', text.rainfall, 'mm/h'], ['windSpeedKph', text.speed, 'km/h']].map(([key, label, unit]) => <div key={key}><span>{label}</span><b>{data.settings?.thresholds[key as keyof SystemSettings['thresholds']] ?? '—'} <small>{unit}</small></b></div>)}</div></section></div>;
}

function DetectionPage({ data, lang, text }: { data: Data; lang: Lang; text: Locale }) {
  const detections = data.detections.data ?? [];
  return <section className="panel detections-panel"><div className="panel-head"><div><span className="section-index">{text.visionEvents}</span><h3>{text.detected}</h3></div><span className="data-chip chip-neutral"><Eye size={13} />{detections.length} {text.units}</span></div>{detections.length ? <div className="detection-list">{detections.map((d, i) => <article className="detection-item" key={d.id}><div className={`detection-symbol ${d.kind === 'person' ? 'symbol-person' : 'symbol-object'}`}>{d.kind === 'person' ? <Circle size={15} /> : <AlertTriangle size={15} />}</div><div className="detection-main"><div className="detection-title"><b>{d.label}</b><span className={`status-pill ${d.kind === 'person' ? 'status-warning' : 'status-critical'}`}>{d.kind === 'person' ? text.person : text.object}</span></div><div className="detection-meta"><span>{text.detected}: {formatTime(d.detectedAt, lang)}</span><span>{text.coordinates}: {d.latitude?.toFixed(4) ?? '—'}, {d.longitude?.toFixed(4) ?? '—'}</span><span>{d.metadata.source === 'simulation' ? text.simBadge : isLiveOk(data) ? text.live : text.unavailable}</span></div></div><div className="confidence-box"><span>{text.confidence}</span><b>{d.confidence != null ? `${(d.confidence * 100).toFixed(1)}%` : '—'}</b><div><i style={{ width: `${(d.confidence ?? 0) * 100}%` }} /></div></div><Link href="/live-map" className="icon-link"><ArrowUpRight size={16} /></Link></article>)}</div> : <Empty text={data.detections.isError ? text.reconnect : text.noDetections} />}</section>;
}

function CameraPage({ data, lang, text }: { data: Data; lang: Lang; text: Locale }) {
  const cameras = data.cameras.data ?? [];
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = cameras.find((camera) => camera.id === selectedId) ?? cameras[0];
  const cameraStatus = (status: string) => status === 'connected' ? text.connected : status === 'simulation' ? text.simBadge : status === 'not-configured' ? text.notConfigured : text.disconnected;
  return <div className="camera-layout"><section className="camera-screen"><div className="camera-screen-top"><span><span className={`camera-dot ${selected?.status === 'connected' ? 'camera-connected' : ''}`} />{selected?.name ?? text.noCameras}</span><span>{selected ? `${selected.source === 'simulation' ? text.sourceSimulation : text.sourceLive} / ${cameraStatus(selected.status)}` : text.cameraStatus}</span></div><div className="camera-screen-center">{selected?.streamUrl ? <video className="camera-video" src={selected.streamUrl} controls autoPlay muted playsInline aria-label={selected.name} /> : <div className="camera-no-signal"><Eye size={29} /><span>{selected ? cameraStatus(selected.status) : text.noCameras}</span><small>{selected ? text.noCamerasHint : data.cameras.isError ? text.reconnect : text.noCamerasHint}</small></div>}</div><div className="camera-screen-bottom"><span>{selected ? selected.source === 'simulation' ? text.sourceSimulation : text.sourceLive : text.unavailable}</span><span>{selected ? `${selected.id} · ${cameraStatus(selected.status)}` : text.cameraStatus}</span><span>{text.updatedAt}: {formatTime(selected?.lastFrameAt ?? null, lang)}</span></div></section><aside className="camera-list panel"><div className="panel-head"><div><span className="section-index">{text.videoIntegration} / {data.source === 'simulation' ? text.simBadge : isLiveOk(data) ? text.live : text.unavailable}</span><h3>{text.mapLayers}</h3></div><Layers size={16} /></div>{cameras.length ? cameras.map((camera) => <button className={`camera-row camera-row-button ${selected?.id === camera.id ? 'camera-row-selected' : ''}`} key={camera.id} onClick={() => setSelectedId(camera.id)}><div className="camera-thumb"><Eye size={17} /></div><div><b>{camera.name}</b><span>{cameraStatus(camera.status)} · {camera.source === 'simulation' ? text.sourceSimulation : text.sourceLive}</span></div><span className="camera-index">{cameraStatus(camera.status)}</span></button>) : <Empty text={data.cameras.isError ? text.reconnect : text.noCameras} />}<div className="camera-integration-note"><Radio size={15} />{selected?.streamUrl ? text.connected : text.noCamerasHint}</div></aside></div>;
}

function RescuePage({ data, lang, text, onInvalidate }: { data: Data; lang: Lang; text: Locale; onInvalidate: () => void }) {
  const manageOperation = useUpdateRescueOperationAction();
  const operations = data.rescueOperations.data ?? [];
  return <><div className="dispatch-banner"><div className="dispatch-icon"><Siren size={22} /></div><div><span className="section-index">{text.dispatch}</span><b>{operations.length} {text.units}</b><small>{data.source === 'simulation' ? text.simWarning : text.liveUnavailable}</small></div><Link href="/live-map" className="primary-button">{text.map}<ArrowUpRight size={15} /></Link></div>{manageOperation.isError && <div className="settings-notice"><AlertTriangle size={16} />{text.operationActionError}</div>}<div className="dispatch-grid"><section className="panel dispatch-units"><div className="panel-head"><div><span className="section-index">RESCUE OPERATIONS / {data.source.toUpperCase()}</span><h3>{text.team}</h3></div><span className="table-caption">{operations.length} {text.units}</span></div>{operations.length ? operations.map((op, i) => <article className="operation-row" key={op.id}><div className="dispatch-unit-num">{String(i + 1).padStart(2, '0')}</div><div className="operation-main"><div className="operation-title"><b>{op.title}</b><span className={`status-pill status-${op.status}`}>{statusLabel(op.status, lang)}</span></div><p>{op.description}</p><div className="operation-meta"><span>{text.team}: {op.team}</span><span>{op.source === 'simulation' ? text.simBadge : text.sourceLive}</span>{op.latitude != null && <span>{text.coordinates}: {op.latitude.toFixed(4)}, {op.longitude?.toFixed(4) ?? '—'}</span>}</div></div>{data.source === 'simulation' && op.status !== 'complete' && <button className="outline-button operation-action" data-testid={`operation-action-${op.id}`} disabled={manageOperation.isPending} onClick={() => manageOperation.mutate({ id: op.id, data: { action: op.status === 'staged' ? 'dispatch' : 'complete' } }, { onSuccess: onInvalidate })}>{op.status === 'staged' ? text.dispatchOperation : text.completeOperation}</button>}<Link href="/live-map" className="icon-link" aria-label={text.map}><ArrowUpRight size={15} /></Link></article>) : <Empty text={data.rescueOperations.isError ? text.reconnect : text.noData} />}</section><section className="panel dispatch-alerts"><div className="panel-head"><div><span className="section-index">RESPONSE PRIORITY</span><h3>{text.latest}</h3></div><Link href="/alerts-history" className="icon-link"><ArrowUpRight size={16} /></Link></div><AlertsCompact alerts={data.alerts.data ?? []} lang={lang} text={text} /></section></div></>;
}

function AlertsPage({ data, lang, text, onInvalidate }: { data: Data; lang: Lang; text: Locale; onInvalidate: () => void }) {
  const alerts = data.alerts.data ?? [];
  const [filter, setFilter] = useState('all');
  const visible = alerts.filter((a) => filter === 'all' || (filter === 'open' ? !a.acknowledged : a.acknowledged));
  return <section className="panel alerts-history"><div className="panel-head"><div><span className="section-index">EVENT LOG / {alerts.length} RECORDS</span><h3>{text.latest}</h3></div><div className="range-switch">{[['all', text.all], ['open', text.active], ['done', text.acknowledged]].map(([id, name]) => <button key={id} className={filter === id ? 'range-active' : ''} onClick={() => setFilter(id)}>{name}</button>)}</div></div>{visible.length ? <div className="alert-history-list">{visible.map((a) => <article className={`history-item severity-${a.severity}`} key={a.id}><div className="alert-severity-mark"><span /></div><div className="history-content"><div className="history-title"><b>{a.title}</b><span className={`status-pill status-${a.severity}`}>{statusLabel(a.severity, lang)}</span></div><p>{a.description}</p><div className="history-meta"><span>{formatTime(a.createdAt, lang)}</span><span>{a.source === 'simulation' ? text.simBadge : text.unavailable}</span>{a.latitude != null && <span>{a.latitude.toFixed(4)}, {a.longitude?.toFixed(4) ?? '—'}</span>}</div></div><div className="history-action">{a.acknowledged ? <span className="acknowledged-label"><Check size={14} />{text.acknowledged}</span> : <button className="outline-button" onClick={() => data.ack.mutate({ id: a.id }, { onSuccess: onInvalidate })} disabled={data.ack.isPending}><Check size={14} />{text.acknowledge}</button>}</div></article>)}</div> : <Empty text={alerts.length ? text.noAlerts : data.alerts.isError ? text.reconnect : text.noAlerts} />}</section>;
}

function SettingsPage({ data, lang, text, onSave }: { data: Data; lang: Lang; text: Locale; onSave: (s: SystemSettings) => void }) {
  const settings = data.settings;
  const [draft, setDraft] = useState<SystemSettings | null>(null);
  const current = draft ?? settings;
  if (!current) return <Empty text={data.settingsQuery.isError ? text.reconnect : text.loading} />;
  const update = <K extends keyof SystemSettings>(key: K, val: SystemSettings[K]) => setDraft((prev) => ({ ...(prev ?? current), [key]: val }));
  return <><div className="settings-columns"><section className="panel settings-panel"><div className="panel-head"><div><span className="section-index">01 / INTERFACE</span><h3>{text.language}</h3></div><Globe2 size={17} /></div><div className="setting-row"><div><b>{text.language}</b><small>{lang === 'ar' ? 'اختيار اللغة واتجاه القراءة' : 'Choose interface language and reading direction'}</small></div><select value={current.language} onChange={(e) => update('language', e.target.value as SystemSettings['language'])}><option value="en">{text.english}</option><option value="ar">{text.arabic}</option></select></div><div className="setting-row"><div><b>{text.dataMode}</b><small>{text.liveNotice}</small></div><select value={current.dataSource} onChange={(e) => update('dataSource', e.target.value as SystemSettings['dataSource'])}><option value="simulation">{text.simulationMode}</option><option value="live">{text.liveMode}</option></select></div>{current.dataSource === 'live' && <div className="settings-notice"><Radio size={16} />{text.liveNotice}</div>}</section>
    <section className="panel settings-panel"><div className="panel-head"><div><span className="section-index">02 / SAFETY ENVELOPES</span><h3>{text.thresholds}</h3></div><SlidersHorizontal size={17} /></div>{[['waterLevelCm', text.level, 'cm'], ['rainfallMmPerHour', text.rainfall, 'mm/h'], ['windSpeedKph', text.speed, 'km/h']].map(([key, label, unit]) => <label className="threshold-setting" key={key}><span>{label}</span><div><input type="number" value={current.thresholds[key as keyof SystemSettings['thresholds']]} onChange={(e) => update('thresholds', { ...current.thresholds, [key]: Number(e.target.value) })} /><small>{unit}</small></div></label>)}</section>
    <section className="panel settings-panel"><div className="panel-head"><div><span className="section-index">03 / MAP VIEW</span><h3>{text.mapSettings}</h3></div><Map size={17} /></div><div className="map-setting-grid"><label><span>{lang === 'ar' ? 'خط العرض' : 'Latitude'}</span><input type="number" step="0.0001" value={current.map.latitude} onChange={(e) => update('map', { ...current.map, latitude: Number(e.target.value) })} /></label><label><span>{lang === 'ar' ? 'خط الطول' : 'Longitude'}</span><input type="number" step="0.0001" value={current.map.longitude} onChange={(e) => update('map', { ...current.map, longitude: Number(e.target.value) })} /></label><label><span>{lang === 'ar' ? 'مستوى التكبير' : 'Zoom level'}</span><input type="number" min="1" max="20" value={current.map.zoom} onChange={(e) => update('map', { ...current.map, zoom: Number(e.target.value) })} /></label></div></section>
    <section className="panel settings-panel integration-panel"><div className="panel-head"><div><span className="section-index">04 / SYSTEM LINKS</span><h3>{text.integrations}</h3></div><ExternalLink size={17} /></div>{current.integrations.map((integration) => <div className="integration-row" key={integration.name}><div className="integration-mark"><Radio size={15} /></div><div><b>{integration.name}</b><small>{integration.detail}</small></div><span className={`status-pill status-${integration.status}`}>{integration.status === 'ready' ? text.statusReady : integration.status === 'not-configured' ? text.notConfigured : text.disconnected}</span></div>)}</section>
    <section className="panel settings-sensors"><div className="panel-head"><div><span className="section-index">05 / FOUR FIELD SLOTS</span><h3>{text.configure}</h3></div><Link href="/sensors" className="text-link">{text.viewAll}<ArrowUpRight size={14} /></Link></div>{current.sensorSlots.map((s, i) => <div className="settings-slot-row" key={s.id}><span className="slot-number">0{i + 1}</span><b>{s.name}</b><span>{s.kind}</span><span>{s.enabled ? text.enabled : text.disabled}</span></div>)}</section></div><div className="settings-save"><span>{data.update.isError ? text.reconnect : text.sourceLabel + ': ' + current.dataSource.toUpperCase()}</span><button className="primary-button" onClick={() => onSave(current)} disabled={data.update.isPending}>{data.update.isPending ? text.saving : text.save}<ChevronRight size={15} /></button></div></>;
}

function AlertsCompact({ alerts, lang, text }: { alerts: NonNullable<Data['alerts']['data']>; lang: Lang; text: Locale }) {
  const latest = alerts.filter((a) => !a.acknowledged).slice(0, 3);
  return latest.length ? <div className="compact-alert-list">{latest.map((a) => <div className="compact-alert" key={a.id}><span className={`compact-alert-mark mark-${a.severity}`} /><div><b>{a.title}</b><small>{formatTime(a.createdAt, lang)} · {a.source === 'simulation' ? text.simBadge : text.unavailable}</small></div><span className={`severity-label severity-text-${a.severity}`}>{statusLabel(a.severity, lang)}</span></div>)}</div> : <Empty text={text.allClear} />;
}
function Empty({ text }: { text: string }) { return <div className="empty-state"><div className="empty-mark"><Circle size={15} /></div><span>{text}</span></div>; }
function formatTime(value: string | null, lang: Lang) { if (!value) return '—'; const date = new Date(value); return Number.isNaN(date.getTime()) ? '—' : new Intl.DateTimeFormat(lang === 'ar' ? 'ar-SA' : 'en-GB', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: 'short', timeZone: 'Asia/Riyadh' }).format(date); }
function labelRisk(value: string, lang: Lang) { const dict: Record<string, string> = lang === 'ar' ? { low: 'منخفض', moderate: 'متوسط', high: 'مرتفع', critical: 'حرج', unavailable: 'غير متاح' } : { low: 'LOW', moderate: 'MODERATE', high: 'HIGH', critical: 'CRITICAL', unavailable: 'UNAVAILABLE' }; return dict[value] ?? value.toUpperCase(); }
function statusLabel(value: string, lang: Lang) { const dict: Record<string, string> = lang === 'ar' ? { active: 'نشط', staged: 'قيد التجهيز', complete: 'مكتمل', standby: 'استعداد', offline: 'غير متصل', disconnected: 'غير متصل', normal: 'طبيعي', warning: 'تحذير', critical: 'حرج', stale: 'قديم', disabled: 'معطل', info: 'معلومة', ready: 'جاهز', 'not-configured': 'غير مهيأ' } : { active: 'ACTIVE', staged: 'STAGED', complete: 'COMPLETE', standby: 'STANDBY', offline: 'OFFLINE', disconnected: 'DISCONNECTED', normal: 'NORMAL', warning: 'WARNING', critical: 'CRITICAL', stale: 'STALE', disabled: 'DISABLED', info: 'INFO', ready: 'READY', 'not-configured': 'NOT CONFIGURED' }; return dict[value] ?? value.toUpperCase(); }

export default App;
