import { useCallback, useEffect, useRef, useState } from 'react';
import i18n from '../i18n';
import type { TelemetryState } from '../types/sign';

interface DeviceOrientationEventWithWebkit extends DeviceOrientationEvent {
  webkitCompassHeading?: number;
  webkitCompassAccuracy?: number;
}

interface DeviceOrientationEventConstructorWithPermission {
  requestPermission?: () => Promise<'granted' | 'denied'>;
}

function getScreenOrientationAngle(): number {
  if (typeof window === 'undefined') return 0;
  if (window.screen?.orientation && typeof window.screen.orientation.angle === 'number') {
    return window.screen.orientation.angle;
  }
  return 0;
}

function normalizeDeg(deg: number): number {
  return ((deg % 360) + 360) % 360;
}

export interface UseSensorsOptions {
  onLiveReading?: (reading: {
    latitude?: number;
    longitude?: number;
    altitude?: number | null;
    heading?: number;
  }) => void;
}

export function useSensors(options?: UseSensorsOptions) {
  const [state, setState] = useState<TelemetryState>({
    gpsStatus: 'idle',
    gpsError: null,
    latitude: null,
    longitude: null,
    altitude: null,
    accuracy: null,
    gpsUpdatedAt: null,
    gyroStatus: 'idle',
    gyroError: null,
    heading: null,
    isAbsoluteHeading: false,
    pitch: 0,
    roll: 0,
    locked: false,
  });

  const onLiveReadingRef = useRef(options?.onLiveReading);
  onLiveReadingRef.current = options?.onLiveReading;

  const lockedRef = useRef(false);
  lockedRef.current = state.locked;

  const watchIdRef = useRef<number | null>(null);
  const gyroListenerAttachedRef = useRef(false);
  const gotAbsoluteRef = useRef(false);
  const smoothSinRef = useRef<number | null>(null);
  const smoothCosRef = useRef<number | null>(null);
  const lastGyroEmitRef = useRef<number>(0);

  const handleOrientation = useCallback((event: DeviceOrientationEvent, isAbsoluteEvent: boolean) => {
    const ev = event as DeviceOrientationEventWithWebkit;
    let rawHeading: number | null = null;
    let isAbs = isAbsoluteEvent || Boolean(ev.absolute);

    if (typeof ev.webkitCompassHeading === 'number' && !Number.isNaN(ev.webkitCompassHeading)) {
      rawHeading = normalizeDeg(ev.webkitCompassHeading);
      isAbs = true;
    } else if (typeof ev.alpha === 'number' && !Number.isNaN(ev.alpha)) {
      // If absolute event is active, ignore non-absolute fallback events
      if (gotAbsoluteRef.current && !isAbsoluteEvent) return;
      if (isAbsoluteEvent) gotAbsoluteRef.current = true;
      const screenAngle = getScreenOrientationAngle();
      rawHeading = normalizeDeg(360 - ev.alpha + screenAngle);
    }

    const pitch = typeof ev.beta === 'number' ? Math.max(-90, Math.min(90, ev.beta)) : 0;
    const roll = typeof ev.gamma === 'number' ? Math.max(-90, Math.min(90, ev.gamma)) : 0;

    if (rawHeading === null) return;

    // Circular exponential smoothing to prevent 359° <-> 0° jitter
    const rad = (rawHeading * Math.PI) / 180;
    const alpha = 0.22;
    if (smoothSinRef.current === null || smoothCosRef.current === null) {
      smoothSinRef.current = Math.sin(rad);
      smoothCosRef.current = Math.cos(rad);
    } else {
      smoothSinRef.current = smoothSinRef.current * (1 - alpha) + Math.sin(rad) * alpha;
      smoothCosRef.current = smoothCosRef.current * (1 - alpha) + Math.cos(rad) * alpha;
    }

    const smoothedHeading = normalizeDeg(
      (Math.atan2(smoothSinRef.current, smoothCosRef.current) * 180) / Math.PI
    );

    const now = performance.now();
    // Throttle React state updates to ~15Hz for smooth mobile battery & 3D render responsiveness
    if (now - lastGyroEmitRef.current < 65) return;
    lastGyroEmitRef.current = now;

    setState((prev) => ({
      ...prev,
      gyroStatus: 'active',
      gyroError: null,
      heading: smoothedHeading,
      isAbsoluteHeading: isAbs,
      pitch,
      roll,
    }));

    if (!lockedRef.current) {
      onLiveReadingRef.current?.({ heading: Math.round(smoothedHeading) % 360 });
    }
  }, []);

  const absoluteHandlerRef = useRef<((e: Event) => void) | null>(null);
  const relativeHandlerRef = useRef<((e: Event) => void) | null>(null);

  const stopGyro = useCallback(() => {
    if (absoluteHandlerRef.current) {
      window.removeEventListener('deviceorientationabsolute', absoluteHandlerRef.current);
      absoluteHandlerRef.current = null;
    }
    if (relativeHandlerRef.current) {
      window.removeEventListener('deviceorientation', relativeHandlerRef.current);
      relativeHandlerRef.current = null;
    }
    gyroListenerAttachedRef.current = false;
    gotAbsoluteRef.current = false;
  }, []);

  const stopGps = useCallback(() => {
    if (watchIdRef.current !== null && 'geolocation' in navigator) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
  }, []);

  const startGps = useCallback(() => {
    if (typeof window === 'undefined' || !('geolocation' in navigator)) {
      setState((prev) => ({
        ...prev,
        gpsStatus: 'unsupported',
        gpsError: i18n.t('sensors.gpsUnsupported'),
      }));
      return;
    }

    stopGps();
    setState((prev) => ({ ...prev, gpsStatus: 'requesting', gpsError: null }));

    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const { latitude, longitude, altitude, accuracy } = pos.coords;
        setState((prev) => ({
          ...prev,
          gpsStatus: 'active',
          gpsError: null,
          latitude,
          longitude,
          altitude: typeof altitude === 'number' ? altitude : prev.altitude,
          accuracy: typeof accuracy === 'number' ? accuracy : null,
          gpsUpdatedAt: pos.timestamp,
        }));

        if (!lockedRef.current) {
          onLiveReadingRef.current?.({
            latitude,
            longitude,
            altitude: typeof altitude === 'number' ? Math.round(altitude) : undefined,
          });
        }
      },
      (err) => {
        let msg = i18n.t('sensors.gpsFailed');
        let status: TelemetryState['gpsStatus'] = 'error';
        if (err.code === err.PERMISSION_DENIED) {
          status = 'denied';
          msg = i18n.t('sensors.gpsPermissionDenied');
        } else if (err.code === err.POSITION_UNAVAILABLE) {
          msg = i18n.t('sensors.gpsPositionUnavailable');
        } else if (err.code === err.TIMEOUT) {
          msg = i18n.t('sensors.gpsTimeout');
        }
        setState((prev) => ({ ...prev, gpsStatus: status, gpsError: msg }));
      },
      {
        enableHighAccuracy: true,
        maximumAge: 2000,
        timeout: 15000,
      }
    );
  }, [stopGps]);

  const startGyro = useCallback(async () => {
    if (typeof window === 'undefined' || typeof DeviceOrientationEvent === 'undefined') {
      setState((prev) => ({
        ...prev,
        gyroStatus: 'unsupported',
        gyroError: i18n.t('sensors.gyroUnsupported'),
      }));
      return;
    }

    setState((prev) => ({ ...prev, gyroStatus: 'requesting', gyroError: null }));

    const DevOrient = DeviceOrientationEvent as unknown as DeviceOrientationEventConstructorWithPermission;
    if (typeof DevOrient.requestPermission === 'function') {
      try {
        const permission = await DevOrient.requestPermission();
        if (permission !== 'granted') {
          setState((prev) => ({
            ...prev,
            gyroStatus: 'denied',
            gyroError: i18n.t('sensors.gyroPermissionDenied'),
          }));
          return;
        }
      } catch {
        setState((prev) => ({
          ...prev,
          gyroStatus: 'error',
          gyroError: i18n.t('sensors.gyroHttpsRequired'),
        }));
        return;
      }
    }

    stopGyro();
    const absHandler = (e: Event) => handleOrientation(e as DeviceOrientationEvent, true);
    const relHandler = (e: Event) => handleOrientation(e as DeviceOrientationEvent, false);
    absoluteHandlerRef.current = absHandler;
    relativeHandlerRef.current = relHandler;

    window.addEventListener('deviceorientationabsolute', absHandler, true);
    window.addEventListener('deviceorientation', relHandler, true);
    gyroListenerAttachedRef.current = true;

    // Detect desktop browsers with no physical gyroscope after a short window
    window.setTimeout(() => {
      setState((prev) => {
        if (prev.gyroStatus === 'requesting') {
          return {
            ...prev,
            gyroStatus: 'unsupported',
            gyroError: i18n.t('sensors.gyroNoData'),
          };
        }
        return prev;
      });
    }, 2000);
  }, [handleOrientation, stopGyro]);

  const startAllSensors = useCallback(async () => {
    // Must invoke iOS permission prompt first within the user click gesture
    await startGyro();
    startGps();
  }, [startGyro, startGps]);

  const stopAllSensors = useCallback(() => {
    stopGps();
    stopGyro();
    setState((prev) => ({
      ...prev,
      gpsStatus: 'idle',
      gyroStatus: 'idle',
    }));
  }, [stopGps, stopGyro]);

  const toggleLock = useCallback(() => {
    setState((prev) => ({ ...prev, locked: !prev.locked }));
  }, []);

  const setLocked = useCallback((locked: boolean) => {
    setState((prev) => ({ ...prev, locked }));
  }, []);

  useEffect(() => {
    return () => {
      stopGps();
      stopGyro();
    };
  }, [stopGps, stopGyro]);

  return {
    telemetry: state,
    startGps,
    startGyro,
    startAllSensors,
    stopAllSensors,
    toggleLock,
    setLocked,
  };
}
