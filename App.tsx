import React, {useState, useEffect, useRef} from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  PermissionsAndroid,
  Animated,
  StatusBar,
  Switch,
  ScrollView,
  Dimensions,
} from 'react-native';
import Geolocation from '@react-native-community/geolocation';
import {WebView} from 'react-native-webview';


// ─── Types ───────────────────────────────────────────────────
type Coords = {
  latitude: number;
  longitude: number;
  speed: number | null;
  accuracy: number;
};

type Screen = 'speed' | 'map' | 'settings';
type Unit = 'kmh' | 'mph';

// ─── Main App ────────────────────────────────────────────────
export default function App() {
  const [screen, setScreen] = useState<Screen>('speed');
  const [unit, setUnit] = useState<Unit>('kmh');
  const [location, setLocation] = useState<Coords | null>(null);
  const [watching, setWatching] = useState(false);
  const [watchId, setWatchId] = useState<number | null>(null);
  const [maxSpeed, setMaxSpeed] = useState(0);
  const [route, setRoute] = useState<{latitude: number; longitude: number}[]>([]);
  const pulseAnim = useRef(new Animated.Value(1)).current; 

  // ── Helpers ──────────────────────────────────────────────
  const toUnit = (ms: number | null) => {
    if (!ms || ms < 0) return 0;
    return unit === 'kmh' ? ms * 3.6 : ms * 2.237;
  };

  const unitLabel = unit === 'kmh' ? 'km/h' : 'mi/h';

  const getSpeedColor = (s: number) => {
    if (s < (unit === 'kmh' ? 30 : 20)) return '#00e676';
    if (s < (unit === 'kmh' ? 80 : 50)) return '#ffea00';
    return '#ff1744';
  };

  const speed = toUnit(location?.speed ?? null);
  const color = getSpeedColor(speed);

  // ── Pulse animation ──────────────────────────────────────
  const startPulse = () => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {toValue: 1.12, duration: 900, useNativeDriver: true}),
        Animated.timing(pulseAnim, {toValue: 1, duration: 900, useNativeDriver: true}),
      ]),
    ).start();
  };

  // ── Permissions ──────────────────────────────────────────
  const requestPermission = async () => {
    const granted = await PermissionsAndroid.requestMultiple([
      PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
      PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION,
    ]);
    return granted['android.permission.ACCESS_FINE_LOCATION'] === 'granted';
  };

  // ── Start / Stop ─────────────────────────────────────────
  const startWatching = async () => {
    const ok = await requestPermission();
    if (!ok) return;
    startPulse();

    Geolocation.getCurrentPosition(
      pos => setLocation(pos.coords as Coords),
      err => console.log(err),
      {enableHighAccuracy: false, timeout: 10000},
    );

    const id = Geolocation.watchPosition(
      pos => {
        const c = pos.coords as Coords;
        setLocation(c);
        const s = toUnit(c.speed);
        setMaxSpeed(prev => (s > prev ? s : prev));
        setRoute(prev => [...prev, {latitude: c.latitude, longitude: c.longitude}]);

        // Follow on map
        // mapRef.current?.animateToRegion({
        //   latitude: c.latitude,
        //   longitude: c.longitude,
        //   latitudeDelta: 0.002,
        //   longitudeDelta: 0.002,
        // }, 500);
      },
      err => console.log(err),
      {enableHighAccuracy: true, distanceFilter: 0, interval: 1000, timeout: 30000},
    );

    setWatchId(id);
    setWatching(true);
  };

  const stopWatching = () => {
    if (watchId !== null) Geolocation.clearWatch(watchId);
    pulseAnim.stopAnimation();
    pulseAnim.setValue(1);
    setWatchId(null);
    setWatching(false);
  };

  const reset = () => {
    setMaxSpeed(0);
    setRoute([]);
    setLocation(null);
  };

  useEffect(() => {
    return () => {
      if (watchId !== null) Geolocation.clearWatch(watchId);
    };
  }, [watchId]);

  // ─── Screens ─────────────────────────────────────────────

  const SpeedometerScreen = () => (
    <View style={styles.screen}>
      <Text style={styles.appTitle}>SPEEDOMETER</Text>
      <Text style={styles.appSubtitle}>GPS SPEED TRACKER</Text>

      {/* Live speed circle */}
      <Animated.View style={{transform: [{scale: pulseAnim}], marginBottom: 40}}>
        <View style={[styles.speedCircle, {borderColor: color}]}>
          {/* Glow ring */}
          <View style={[styles.glowRing, {borderColor: color, opacity: 0.2}]} />
          <Text style={[styles.speedValue, {color}]}>{speed.toFixed(1)}</Text>
          <Text style={styles.speedUnit}>{unitLabel}</Text>
          {watching && (
            <View style={styles.liveDot}>
              <Text style={styles.liveDotText}>● LIVE</Text>
            </View>
          )}
        </View>
      </Animated.View>

      {/* Stats */}
      <View style={styles.statsRow}>
        <View style={styles.statBox}>
          <Text style={styles.statLabel}>MAX</Text>
          <Text style={[styles.statValue, {color: '#ffea00'}]}>{maxSpeed.toFixed(1)}</Text>
          <Text style={styles.statUnit}>{unitLabel}</Text>
        </View>
        <View style={styles.statDivider} />
        <View style={styles.statBox}>
          <Text style={styles.statLabel}>ACCURACY</Text>
          <Text style={styles.statValue}>{location ? location.accuracy.toFixed(0) : '--'}</Text>
          <Text style={styles.statUnit}>meters</Text>
        </View>
        <View style={styles.statDivider} />
        <View style={styles.statBox}>
          <Text style={styles.statLabel}>GPS</Text>
          <Text style={[styles.statValue, {color: watching ? '#00e676' : '#555'}]}>
            {watching ? 'ON' : 'OFF'}
          </Text>
          <Text style={styles.statUnit}>status</Text>
        </View>
      </View>

      {/* Coordinates */}
      {location && (
        <Text style={styles.coordText}>
          📍 {location.latitude.toFixed(5)}, {location.longitude.toFixed(5)}
        </Text>
      )}

      {/* Buttons */}
      <View style={styles.buttonRow}>
        <TouchableOpacity
          style={[styles.mainBtn, watching ? styles.stopBtn : styles.startBtn]}
          onPress={watching ? stopWatching : startWatching}>
          <Text style={styles.mainBtnText}>{watching ? '⏹ STOP' : '▶ START'}</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.resetBtn} onPress={reset}>
          <Text style={styles.resetText}>↺</Text>
        </TouchableOpacity>
      </View>
    </View>
  );

  const MapScreen = () => {
    const lat = location?.latitude ?? 23.8103;
    const lng = location?.longitude ?? 90.4125;
    const routeCoords = route.map(r => `[${r.longitude},${r.latitude}]`).join(',');

    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"/>
        <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
        <style>
          * { margin: 0; padding: 0; }
          #map { width: 100vw; height: 100vh; }
        </style>
      </head>
      <body>
        <div id="map"></div>
        <script>
          var map = L.map('map').setView([${lat}, ${lng}], 16);
          L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png').addTo(map);

          // Current position marker
          var marker = L.circleMarker([${lat}, ${lng}], {
            radius: 10,
            fillColor: '#00e676',
            color: '#fff',
            weight: 2,
            fillOpacity: 1
          }).addTo(map).bindPopup('${speed.toFixed(1)} ${unitLabel}');

          // Route line
          var coords = [${routeCoords}];
          if (coords.length > 1) {
            var latLngs = coords.map(c => [c[1], c[0]]);
            L.polyline(latLngs, {color: '#00e676', weight: 4}).addTo(map);

            // Start marker
            L.marker(latLngs[0]).addTo(map).bindPopup('Start');
          }
        </script>
      </body>
      </html>
    `;

    return (
      <View style={{flex: 1}}>
        <WebView
          source={{html}}
          style={{flex: 1}}
          javaScriptEnabled
          originWhitelist={['*']}
        />
        {/* Speed overlay */}
        <View style={styles.mapOverlay}>
          <Text style={[styles.mapSpeed, {color}]}>{speed.toFixed(1)}</Text>
          <Text style={styles.mapSpeedUnit}>{unitLabel}</Text>
        </View>

        {!watching && (
          <View style={styles.mapStartOverlay}>
            <Text style={styles.mapStartText}>Start tracking to see your route</Text>
            <TouchableOpacity style={styles.startBtn} onPress={startWatching}>
              <Text style={styles.mainBtnText}>▶ START</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>
    );
  };

  const SettingsScreen = () => (
    <ScrollView style={{flex: 1, backgroundColor: '#050510'}} contentContainerStyle={{paddingBottom: 40, alignItems: 'center', paddingTop: 60, paddingHorizontal: 24}}>
      <Text style={styles.appTitle}>SETTINGS</Text>
      <Text style={styles.appSubtitle}>PREFERENCES</Text>

      <View style={styles.settingCard}>
        <View style={styles.settingRow}>
          <View>
            <Text style={styles.settingTitle}>Speed Unit</Text>
            <Text style={styles.settingDesc}>Switch between km/h and mi/h</Text>
          </View>
          <View style={styles.unitToggle}>
            <Text style={[styles.unitLabel, unit === 'kmh' && styles.unitActive]}>km/h</Text>
            <Switch
              value={unit === 'mph'}
              onValueChange={v => setUnit(v ? 'mph' : 'kmh')}
              trackColor={{false: '#1a1a2e', true: '#00e676'}}
              thumbColor="#fff"
            />
            <Text style={[styles.unitLabel, unit === 'mph' && styles.unitActive]}>mi/h</Text>
          </View>
        </View>
      </View>

      <View style={styles.settingCard}>
        <Text style={styles.settingTitle}>Current Session</Text>
        <View style={styles.settingStats}>
          <View style={styles.settingStatBox}>
            <Text style={styles.settingStatVal}>{maxSpeed.toFixed(1)}</Text>
            <Text style={styles.settingStatLabel}>Max Speed ({unitLabel})</Text>
          </View>
          <View style={styles.settingStatBox}>
            <Text style={styles.settingStatVal}>{route.length}</Text>
            <Text style={styles.settingStatLabel}>GPS Points</Text>
          </View>
          <View style={styles.settingStatBox}>
            <Text style={styles.settingStatVal}>{location ? location.accuracy.toFixed(0) : '--'}</Text>
            <Text style={styles.settingStatLabel}>Accuracy (m)</Text>
          </View>
        </View>
      </View>

      <TouchableOpacity style={styles.dangerBtn} onPress={reset}>
        <Text style={styles.dangerBtnText}>↺ Reset Session Data</Text>
      </TouchableOpacity>
    </ScrollView>
  );

  // ─── Bottom Tab Bar ───────────────────────────────────────
  const tabs: {key: Screen; icon: string; label: string}[] = [
    {key: 'speed', icon: '⚡', label: 'Speed'},
    {key: 'map', icon: '🗺️', label: 'Map'},
    {key: 'settings', icon: '⚙️', label: 'Settings'},
  ];

  return (
    <View style={styles.root}>
      <StatusBar barStyle="light-content" backgroundColor="#050510" />

      {/* Screen content */}
      <View style={{flex: 1}}>
        {screen === 'speed' && <SpeedometerScreen />}
        {screen === 'map' && <MapScreen />}
        {screen === 'settings' && <SettingsScreen />}
      </View>

      {/* Bottom tab bar */}
      <View style={styles.tabBar}>
        {tabs.map(tab => (
          <TouchableOpacity
            key={tab.key}
            style={styles.tabItem}
            onPress={() => setScreen(tab.key)}>
            <Text style={styles.tabIcon}>{tab.icon}</Text>
            <Text style={[styles.tabLabel, screen === tab.key && styles.tabLabelActive]}>
              {tab.label}
            </Text>
            {screen === tab.key && <View style={styles.tabIndicator} />}
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
}

// ─── Styles ───────────────────────────────────────────────────
const styles = StyleSheet.create({
  root: {flex: 1, backgroundColor: '#050510'},
  screen: {
    flex: 1,
    backgroundColor: '#050510',
    alignItems: 'center',
    paddingTop: 60,
    paddingHorizontal: 24,
  },
  appTitle: {
    fontSize: 20,
    fontWeight: '900',
    color: '#fff',
    letterSpacing: 8,
    marginBottom: 4,
  },
  appSubtitle: {
    fontSize: 10,
    color: '#333',
    letterSpacing: 5,
    marginBottom: 48,
  },

  // Speed circle
  speedCircle: {
    width: 230,
    height: 230,
    borderRadius: 115,
    borderWidth: 3,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#080818',
    elevation: 20,
  },
  glowRing: {
    position: 'absolute',
    width: 250,
    height: 250,
    borderRadius: 125,
    borderWidth: 12,
  },
  speedValue: {fontSize: 68, fontWeight: '900'},
  speedUnit: {fontSize: 13, color: '#444', letterSpacing: 3, marginTop: -6},
  liveDot: {marginTop: 8},
  liveDotText: {color: '#ff1744', fontSize: 10, fontWeight: '700', letterSpacing: 2},

  // Stats
  statsRow: {
    flexDirection: 'row',
    backgroundColor: '#0a0a1a',
    borderRadius: 20,
    paddingVertical: 20,
    paddingHorizontal: 12,
    width: '100%',
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#111128',
  },
  statBox: {flex: 1, alignItems: 'center'},
  statDivider: {width: 1, backgroundColor: '#111128'},
  statLabel: {fontSize: 8, color: '#333', letterSpacing: 2, marginBottom: 6},
  statValue: {fontSize: 22, fontWeight: '800', color: '#fff'},
  statUnit: {fontSize: 8, color: '#333', marginTop: 2, letterSpacing: 1},

  // Coords
  coordText: {fontSize: 10, color: '#222', letterSpacing: 1, marginBottom: 28},

  // Buttons
  buttonRow: {flexDirection: 'row', gap: 12},
  mainBtn: {paddingHorizontal: 40, paddingVertical: 16, borderRadius: 50},
  startBtn: {backgroundColor: '#00e676', paddingHorizontal: 40, paddingVertical: 16, borderRadius: 50},
  stopBtn: {backgroundColor: '#ff1744'},
  mainBtnText: {color: '#000', fontWeight: '900', fontSize: 14, letterSpacing: 2},
  resetBtn: {
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderRadius: 50,
    backgroundColor: '#0a0a1a',
    borderWidth: 1,
    borderColor: '#111128',
  },
  resetText: {color: '#444', fontWeight: '700', fontSize: 18},

  // Map
  mapOverlay: {
    position: 'absolute',
    top: 20,
    left: 20,
    backgroundColor: 'rgba(5,5,16,0.85)',
    borderRadius: 16,
    paddingHorizontal: 20,
    paddingVertical: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#111128',
  },
  mapSpeed: {fontSize: 36, fontWeight: '900'},
  mapSpeedUnit: {fontSize: 10, color: '#444', letterSpacing: 2},
  mapMarker: {
    backgroundColor: '#050510',
    borderRadius: 12,
    padding: 6,
    borderWidth: 2,
    borderColor: '#00e676',
    alignItems: 'center',
  },
  mapMarkerText: {color: '#00e676', fontWeight: '900', fontSize: 14},
  mapMarkerUnit: {color: '#444', fontSize: 8},
  mapStartOverlay: {
    position: 'absolute',
    bottom: 40,
    alignSelf: 'center',
    alignItems: 'center',
    gap: 12,
  },
  mapStartText: {color: '#fff', fontSize: 13, marginBottom: 8},

  // Settings
  settingCard: {
    width: '100%',
    backgroundColor: '#0a0a1a',
    borderRadius: 20,
    padding: 20,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#111128',
  },
  settingRow: {flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center'},
  settingTitle: {color: '#fff', fontWeight: '700', fontSize: 15, marginBottom: 4},
  settingDesc: {color: '#333', fontSize: 11},
  unitToggle: {flexDirection: 'row', alignItems: 'center', gap: 8},
  unitLabel: {color: '#333', fontSize: 12, fontWeight: '600'},
  unitActive: {color: '#00e676'},
  settingStats: {flexDirection: 'row', marginTop: 16, gap: 8},
  settingStatBox: {flex: 1, alignItems: 'center', backgroundColor: '#050510', borderRadius: 12, padding: 12},
  settingStatVal: {color: '#fff', fontSize: 20, fontWeight: '800'},
  settingStatLabel: {color: '#333', fontSize: 9, textAlign: 'center', marginTop: 4},
  dangerBtn: {
    width: '100%',
    backgroundColor: '#1a0505',
    borderRadius: 16,
    padding: 16,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#ff1744',
  },
  dangerBtnText: {color: '#ff1744', fontWeight: '700', fontSize: 14},

  // Tab bar
  tabBar: {
    flexDirection: 'row',
    backgroundColor: '#080818',
    borderTopWidth: 1,
    borderTopColor: '#111128',
    paddingBottom: 8,
    paddingTop: 8,
  },
  tabItem: {flex: 1, alignItems: 'center', paddingVertical: 6, position: 'relative'},
  tabIcon: {fontSize: 20},
  tabLabel: {fontSize: 10, color: '#333', marginTop: 4, letterSpacing: 1},
  tabLabelActive: {color: '#00e676'},
  tabIndicator: {
    position: 'absolute',
    bottom: 0,
    width: 20,
    height: 2,
    backgroundColor: '#00e676',
    borderRadius: 2,
  },
});