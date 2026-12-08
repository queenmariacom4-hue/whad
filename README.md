# Flood Rescue Command

# W.H.A.D Flood Rescue Command

A bilingual English/Arabic flood-monitoring dashboard for Taif rescue teams. The app includes a clearly marked simulation mode, an honest live-data state, an interactive map, environmental sensors, robot telemetry, risk assessment, detections, camera readiness, rescue operations, alerts, weather, and integration status.

> Simulation readings, locations, detections, and operations are demonstrations only. Each response is tagged `source: "simulation"` and the interface must keep that label visible. Live mode returns empty or unavailable values until a real adapter is configured; it does not reuse simulation values.

## Run

- Start the API: `pnpm --filter @workspace/api-server run dev`
- Start the web app using its managed workflow: `artifacts/flood-rescue: web`
- Run workspace checks: `pnpm run typecheck`
- Regenerate API hooks and validation schemas after editing `lib/api-spec/openapi.yaml`: `pnpm --filter @workspace/api-spec run codegen`
- Apply development DB schema changes: `pnpm --filter @workspace/db run push`

The API server uses the workspace PostgreSQL database for settings and alert acknowledgements. The web artifact is served at `/`; the API is served at `/api`.

## Project structure

- `artifacts/flood-rescue/` — React/Vite dashboard and all navigable modules.
- `artifacts/api-server/src/routes/flood-rescue.ts` — validated dashboard API routes.
- `artifacts/api-server/src/lib/flood-rescue/` — simulation data, weather provider, settings persistence, geospatial validation, and adapter contracts.
- `artifacts/api-server/src/lib/flood-rescue/adapters/` — normalized telemetry adapter interface and integration registry.
- `lib/api-spec/openapi.yaml` — API source of truth.
- `lib/api-client-react/` and `lib/api-zod/` — generated React Query hooks and Zod request/response validators.
- `lib/db/src/schema/flood-rescue.ts` — persisted system settings and alert acknowledgements.

## Data models and endpoints

The API validates incoming parameters and bodies and validates outgoing payloads with generated Zod schemas. Coordinates are constrained to latitude `-90..90` and longitude `-180..180`; battery is `0..100`; sensor kinds and units must agree; confidence is `0..1`; and timestamps must parse as dates. Telemetry models include `source`, timestamp, connection, and stale-state metadata where applicable. Missing live values are `null`; absent live collections are empty arrays—never substitute zero.

### Normalized adapter payload

Transport adapters validate their native payload, normalize it to this server-side shape, then call the `TelemetryEventSink` supplied to `TelemetryAdapter.connect`. This is an adapter contract example, not a public HTTP ingest endpoint:

```json
{
  "deviceId": "esp32-gateway-01",
  "observedAt": "2026-11-07T10:00:00.000Z",
  "sensors": [
    {
      "id": "sensor-water-01",
      "kind": "water-level",
      "unit": "cm",
      "value": 53.2,
      "latitude": 21.2703,
      "longitude": 40.4158
    }
  ],
  "robot": {
    "id": "rescue-robot-01",
    "name": "Rescue Unit 01",
    "batteryPercent": 82,
    "speedMps": 0.8,
    "headingDeg": 90,
    "latitude": 21.2703,
    "longitude": 40.4158
  },
  "detections": [
    {
      "id": "detection-01",
      "kind": "person",
      "label": "person",
      "confidence": 0.93,
      "latitude": 21.2703,
      "longitude": 40.4158,
      "detectedAt": "2026-11-07T10:00:00.000Z"
    }
  ]
}
```

The server rejects invalid coordinates, units, readings, battery levels, confidence values, duplicate IDs, and invalid timestamps before accepting an event.

| Endpoint | Purpose |
| --- | --- |
| `GET /api/healthz` | Service health |
| `GET /api/dashboard?source=simulation\|live` | Overview counts and risk level |
| `GET /api/sensors?source=...` | Four configured sensor readings |
| `GET /api/telemetry?source=...&range=1h\|6h\|24h\|7d` | Chart-ready history |
| `GET /api/robots?source=...` | Robot operating state and GPS |
| `GET /api/flood-risk?source=...` | Risk score, level, and factors |
| `GET /api/detections?source=...` | Person/object detections and GPS |
| `GET /api/cameras?source=...` | Camera source and real connection status |
| `GET /api/rescue-operations?source=...` | Rescue operation state |
| `GET /api/alerts?source=...` | Alert history |
| `POST /api/alerts/{id}/acknowledge` | Persist an alert acknowledgement |
| `GET /api/settings`, `PUT /api/settings` | Language, source, sensor slots, thresholds, map, and connection status |
| `POST /api/simulation/control` | Pause, resume, step, reset, or change simulation speed |
| `GET /api/weather?latitude=...&longitude=...` | Current weather snapshot |

Settings are persisted in PostgreSQL. Sensor configuration requires exactly four unique sensor IDs. Warning thresholds must remain below critical thresholds. Simulation controls return `409` while live data is selected.

## Weather API

Weather uses the public Open-Meteo forecast endpoint from the API server, with no API key. The dashboard requests weather for the configured Taif map center. If the provider is unreachable, returns an invalid response, or has no valid reading, the API reports `status: "unavailable"` with null values. Old weather timestamps are marked stale.

## Hardware and service integration readiness

The backend normalizes incoming device events through `NormalizedTelemetryEvent` and `TelemetryAdapter`. Implement a transport adapter, validate its raw payload, normalize coordinates and timestamps, then send the resulting event to the shared telemetry sink. Adapter status must only change to connected after a successful handshake.

- **ESP32:** use an authenticated HTTP bridge or MQTT publisher; map device ID, sensor type, unit, captured timestamp, and GPS into the normalized event.
- **MQTT:** configure a broker, topic allowlist, authentication, reconnect behavior, and a payload-to-domain mapping. Do not expose broker credentials to the browser.
- **WebSocket:** use the telemetry adapter boundary for server-side connection and reconnect handling. Add the socket route to the artifact's proxy paths before exposing a browser-facing WebSocket.
- **YOLOv8:** connect a model/inference service that emits typed detection events with confidence, capture time, and validated GPS. Live detections remain empty until this service is configured.
- **CoppeliaSim with Python ZMQ:** run a Python bridge beside the simulator, map robot state and sensor outputs into normalized events, and connect it through a configured server adapter. Do not mark the robot online based only on a configured host.
- **Node-RED:** use a webhook or MQTT flow to transform automation outputs into the same normalized event model.
- **Cameras:** a camera is not considered streaming unless a real stream adapter supplies a valid stream URL and fresh frame timestamp. Demo camera entries have no stream or frame.

These integrations are listed as `not-configured` until there is a real endpoint, credentials where required, and a successful connection. No device credentials are included in the repository.

## Switching from demo to live

1. In **Settings**, set the data source to **Live** and save.
2. Configure and connect a real device or integration adapter on the server side.
3. Verify incoming payload schema, timestamps, sensor units, and GPS bounds.
4. Confirm the adapter reports connected and that API responses identify the source as `live`.
5. Keep simulation controls disabled in live mode. If data stops, expose the reading as disconnected or stale; never fall back to simulated readings.

Selecting Live mode does not create hardware connectivity. Until an adapter is connected, readings and GPS are unavailable by design.

## الدليل بالعربية

### نظرة عامة

لوحة **W.H.A.D لقيادة الإنقاذ من الفيضانات** مخصصة لمتابعة فرق الإنقاذ في الطائف. تدعم العربية باتجاه RTL والإنجليزية باتجاه LTR، وتضم خريطة تفاعلية، وأربعة مستشعرات بيئية، وقياسات الروبوتات، وتقييم مخاطر السيول، ورصد الأشخاص والأجسام المشبوهة، ومتابعة الكاميرات وعمليات الإنقاذ والتنبيهات والطقس.

> بيانات المحاكاة للعرض والاختبار فقط. تظهر بعلامة واضحة ولا تُعرض على أنها قياسات أجهزة فعلية. عند اختيار الوضع المباشر، تبقى القيم المفقودة غير متاحة ولا تُستبدل بأصفار أو ببيانات المحاكاة.

### بنية المشروع

- `artifacts/flood-rescue/`: واجهة React وVite، التنقل، الصفحات، الرسوم البيانية، الخريطة، دعم العربية والإنجليزية.
- `artifacts/api-server/src/routes/flood-rescue.ts`: مسارات API مع التحقق من الطلبات والاستجابات.
- `artifacts/api-server/src/lib/flood-rescue/`: بيانات المحاكاة، الطقس، الإعدادات، التحقق الجغرافي، ومركز القياسات المباشرة.
- `artifacts/api-server/src/lib/flood-rescue/adapters/`: عقود موحدة وسجل تكاملات ESP32 وMQTT وWebSocket وYOLOv8 وCoppeliaSim ZMQ وNode-RED.
- `lib/api-spec/openapi.yaml`: مصدر تعريف API؛ والأنواع وعمليات التحقق في `lib/api-zod/` وعميل React في `lib/api-client-react/`.
- `lib/db/src/schema/flood-rescue.ts`: إعدادات النظام وإقرارات التنبيهات وسجل أحداث القياسات.

### المستشعرات والإعدادات

تبدأ المنظومة بأربع فتحات: منسوب المياه (`cm`)، ومعدل هطول الأمطار (`mm/h`)، ودرجة الحرارة (`°C`)، والرطوبة (`%`). من صفحة الإعدادات يمكن تغيير الاسم والمعرّف والوحدة والحدين التحذيري والحرج. يجب أن تكون المعرّفات فريدة، وأن يكون الحد الحرج أعلى من التحذيري. استبدال مستشعر يعني تحديث الفتحة المقابلة مع الحفاظ على أربعة معرّفات فريدة.

### الخرائط وGPS

تستخدم الخريطة إحداثيات GPS الفعلية كما تصل من API، وخريطة OpenStreetMap مع الإسناد المطلوب. مركز العرض الافتراضي للطائف هو `21.2703, 40.4158`، ويمكن تعديل خط العرض والطول والتكبير من الإعدادات. تُعرض مواقع الروبوتات والأشخاص والأجسام المشبوهة والمستشعرات بطبقات مميزة؛ وتظهر الإحداثيات والمصدر ووقت آخر تحديث عند اختيار علامة.

### التحقق والموثوقية

يتحقق الخادم من خط العرض `-90..90` وخط الطول `-180..180`، ونسبة البطارية `0..100`، ونوع ووحدة القراءة، وصلاحية القيم والطوابع الزمنية، وثقة الرصد `0..1`. القيم المفقودة تظل `null` أو غير متاحة ولا تتحول إلى صفر. يجب إظهار مصدر القياس ووقته، وتمييز القياسات القديمة أو المنقطعة.

### ربط الأجهزة والخدمات

1. **ESP32:** أرسل القياسات إلى جسر خادمي موثوق أو وسيط MQTT. طبّع معرّف الجهاز والنوع والوحدة والقيمة والوقت وGPS.
2. **MQTT:** اضبط عنوان الوسيط والموضوعات المسموح بها والمصادقة وإعادة الاتصال على الخادم فقط؛ لا تضع بيانات الدخول في المتصفح.
3. **WebSocket:** نفّذ الاتصال وإعادة الاتصال في محول خادمي، وأضف مسار البروكسي عند الحاجة.
4. **CoppeliaSim وPython ZMQ:** شغّل جسراً جانبياً يقرأ المحاكاة ويحوّل حالة الروبوت والمستشعرات إلى صيغة القياس الموحدة.
5. **YOLOv8:** اربط خدمة استدلال ترسل نوع الرصد والثقة والوقت وGPS صالحاً. تبقى الرصود المباشرة فارغة حتى نجاح الربط.
6. **Node-RED:** استخدم Webhook أو MQTT لتحويل مخرجات التدفقات إلى صيغة القياس الموحدة.
7. **الطقس:** يجلب الخادم بيانات Open-Meteo الفعلية للطائف دون مفتاح API. عند تعذر المصدر تظهر الحالة غير متاحة.
8. **الكاميرات:** لا تُعرض الكاميرا كمتصلة إلا عند توفير رابط بث حقيقي ووقت إطار حديث.

صيغة الحدث الموحدة موضحة أعلاه في قسم `Normalized adapter payload`. يمرر المحول الخادمي الحدث إلى `TelemetryEventSink` بعد التحقق منه. الاتصالات غير مهيأة افتراضياً؛ لا يكفي إدخال عنوان خادم لاعتبار الجهاز متصلاً.

### التحويل إلى القياسات الحقيقية

من **الإعدادات** اختر مصدر البيانات «الأجهزة المباشرة» واحفظ، ثم جهّز محولاً خادمياً واختبر المصافحة وتحقق من قيم الحمولة. لا تظهر القياسات كمتصلة إلا بعد وصول بيانات صالحة. عند انقطاع البيانات تظهر القيم غير متاحة أو قديمة، وتبقى أدوات المحاكاة معطلة.
