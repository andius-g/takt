/* =========================================================
   PLATFORM-BRIDGE.JS — KAPSELUNG FÜR CAPACITOR & WEAR OS (V2.2.3)
   Im Web/iOS-PWA komplett passiv (No-Op). Auf nativem Android
   koppelt diese Bridge an das StempeluhrNative-Capacitor-Plugin:
   - AlarmManager / lokale Benachrichtigungen (30m / 45m / 10h)
   - Wearable Data Layer (DataClient) Sync zur Pixel Watch
   - Rückkanal für Stempel-Events von der Pixel Watch
   ========================================================= */
(function (root) {
    "use strict";

    function isCapacitor() {
        return !!(root && root.Capacitor && typeof root.Capacitor.isNativePlatform === "function" && root.Capacitor.isNativePlatform());
    }

    function getPlatform() {
        if (isCapacitor() && typeof root.Capacitor.getPlatform === "function") {
            return root.Capacitor.getPlatform();
        }
        return "web";
    }

    function isNativeAndroid() {
        return getPlatform() === "android";
    }

    function getNativePlugin() {
        if (!isNativeAndroid()) return null;
        return (root && root.Capacitor && root.Capacitor.Plugins && root.Capacitor.Plugins.StempeluhrNative) || null;
    }

    function generateSessionId() {
        const rand = Math.random().toString(36).slice(2, 7);
        return `s_${Date.now().toString(36)}_${rand}`;
    }

    function normalizeTimePoint(tp) {
        if (!tp || tp.h === "" || tp.h === undefined || tp.h === null) return null;
        return {
            h: parseInt(tp.h, 10) || 0,
            m: parseInt(tp.m, 10) || 0,
            s: parseInt(tp.s, 10) || 0
        };
    }

    function normalizeSessionsForNative(sessions) {
        if (!Array.isArray(sessions)) return [];
        return sessions
            .map((blk, idx) => {
                if (!blk) return null;
                const start = normalizeTimePoint(blk.start);
                const end = normalizeTimePoint(blk.end);
                if (!start && !end) return null;
                return {
                    id: blk.id || `s_${idx}`,
                    start,
                    end
                };
            })
            .filter(Boolean);
    }

    function normalizeEventsForNative(events) {
        if (!Array.isArray(events)) return [];
        return events
            .map((ev) => {
                if (!ev || !ev.id || !ev.action) return null;
                const tp = normalizeTimePoint(ev.time);
                return {
                    id: String(ev.id),
                    action: String(ev.action),
                    timestampMs: Number(ev.timestampMs) || Date.now(),
                    source: String(ev.source || "phone"),
                    time: tp || { h: 0, m: 0, s: 0 }
                };
            })
            .filter(Boolean);
    }

    const listeners = new Set();

    function onDayStateChanged(handler) {
        if (typeof handler === "function") listeners.add(handler);
        return () => listeners.delete(handler);
    }

    function notifyDayStateChanged(reason, payload) {
        const eventObj = {
            reason: reason || "update",
            timestamp: Date.now(),
            platform: getPlatform(),
            ...payload
        };
        listeners.forEach((fn) => {
            try { fn(eventObj); } catch (e) {}
        });
        if (isNativeAndroid()) {
            schedulePauseAlarms(eventObj);
            syncWatchState(eventObj);
        }
    }

    function toTimestampMs(val) {
        if (!val) return 0;
        if (typeof val === "number") return val;
        if (val instanceof Date) return val.getTime();
        const parsed = Date.parse(val);
        return isNaN(parsed) ? 0 : parsed;
    }

    function schedulePauseAlarms(eventObj) {
        const plugin = getNativePlugin();
        if (!plugin || !eventObj) return;

        const dayData = eventObj.dayData || {};
        const settings = eventObj.settings || {};
        const schedule = eventObj.schedule || null;
        const sessions = Array.isArray(dayData.sessions) ? dayData.sessions : [];
        const hasOpenSession = sessions.some((b) => b && b.start && b.start.h !== "" && (!b.end || b.end.h === ""));

        if (!settings.pauseNotifyEnabled || dayData.dayFinalized || !hasOpenSession || !schedule) {
            cancelPauseAlarms(eventObj.dateStr);
            return;
        }

        const leadMins = Math.min(60, Math.max(1, parseInt(settings.pauseNotifyLeadMins, 10) || 10));
        const leadMs = leadMins * 60 * 1000;
        const nowMs = Date.now();
        const alarms = [];

        const limit30Ms = toTimestampMs(schedule.limit30At);
        const limit45Ms = toTimestampMs(schedule.limit45At);
        const limit10hMs = toTimestampMs(schedule.limit10hAt);

        if (limit30Ms > 0 && (limit30Ms - leadMs) > nowMs + 1000) {
            alarms.push({
                id: 3001,
                triggerAtMs: limit30Ms - leadMs,
                title: "30-Min-Pause bald fällig",
                body: `In ${leadMins} Min wird die 30-Minuten-Pause fällig (${schedule.limit30Time || "06:30"}).`
            });
        }
        if (limit45Ms > 0 && (limit45Ms - leadMs) > nowMs + 1000) {
            alarms.push({
                id: 3002,
                triggerAtMs: limit45Ms - leadMs,
                title: "45-Min-Pause bald fällig",
                body: `In ${leadMins} Min wird die 45-Minuten-Pause fällig (${schedule.limit45Time || "09:45"}).`
            });
        }
        if (limit10hMs > 0 && (limit10hMs - leadMs) > nowMs + 1000) {
            alarms.push({
                id: 3003,
                triggerAtMs: limit10hMs - leadMs,
                title: "10h-Höchstarbeitszeit bald erreicht",
                body: `In ${leadMins} Min wird die 10-Stunden-Grenze erreicht (${schedule.limit10hTime || "10:45"}).`
            });
        }

        try {
            if (alarms.length === 0) {
                plugin.cancelPauseAlarms().catch(() => {});
            } else {
                plugin.schedulePauseAlarms({ alarms }).catch(() => {});
            }
        } catch (e) {}
    }

    function cancelPauseAlarms(_dateStr) {
        const plugin = getNativePlugin();
        if (!plugin) return;
        try {
            plugin.cancelPauseAlarms().catch(() => {});
        } catch (e) {}
    }

    function syncWatchState(eventObj) {
        const plugin = getNativePlugin();
        if (!plugin || !eventObj) return;

        const dayData = eventObj.dayData || {};
        const settings = eventObj.settings || {};
        const normalizedSessions = normalizeSessionsForNative(dayData.sessions);
        const normalizedEvents = normalizeEventsForNative(dayData.stampEvents);

        try {
            plugin.syncDayState({
                dateStr: String(eventObj.dateStr || ""),
                eventsJson: JSON.stringify(normalizedEvents),
                sessionsJson: JSON.stringify(normalizedSessions),
                dayFinalized: !!dayData.dayFinalized,
                smokeCount: parseInt(dayData.smokeCount, 10) || 0,
                smokeMinutesPerBreak: parseInt(settings.smokeMinutesPerBreak, 10) || 5,
                isSmoker: !!settings.isSmoker,
                sollHours: parseInt(settings.sollHours, 10) || 8,
                sollMinutes: parseInt(settings.sollMinutes, 10) || 0,
                appHue: typeof settings.appHue === "number" ? settings.appHue : 210,
                selectedScribblesJson: JSON.stringify(Array.isArray(settings.selectedScribbles) ? settings.selectedScribbles : ["bolt", "loop-arrow"]),
                manualOverrideAt: Number(dayData.manualOverrideAt) || 0,
                updatedAt: Number(dayData.updatedAt) || Date.now()
            }).catch(() => {});
        } catch (e) {}
    }

    async function requestNativeNotificationPermission() {
        const plugin = getNativePlugin();
        if (!plugin || typeof plugin.requestNotificationPermissions !== "function") {
            return false;
        }
        try {
            const res = await plugin.requestNotificationPermissions();
            return !!(res && res.granted);
        } catch (e) {
            return false;
        }
    }

    let watchChannelInitialized = false;
    function initWatchReturnChannel(onWatchPayload) {
        if (watchChannelInitialized || typeof onWatchPayload !== "function") return;
        const plugin = getNativePlugin();
        if (!plugin) return;
        watchChannelInitialized = true;

        const handleRawPayload = (payloadJson) => {
            if (!payloadJson || typeof payloadJson !== "string") return;
            try {
                const parsed = JSON.parse(payloadJson);
                onWatchPayload(parsed);
            } catch (e) {}
        };

        try {
            if (typeof plugin.addListener === "function") {
                plugin.addListener("watchDayUpdate", (data) => {
                    if (data && data.payloadJson) handleRawPayload(data.payloadJson);
                });
            }
        } catch (e) {}

        const pullNow = () => {
            try {
                if (typeof plugin.pullPendingWatchUpdates === "function") {
                    plugin.pullPendingWatchUpdates()
                        .then((res) => {
                            if (res && res.hasUpdate && res.payloadJson) {
                                handleRawPayload(res.payloadJson);
                            }
                        })
                        .catch(() => {});
                }
            } catch (e) {}
        };

        pullNow();
        if (root && typeof root.addEventListener === "function") {
            root.addEventListener("focus", pullNow);
        }
        if (root && root.document && typeof root.document.addEventListener === "function") {
            root.document.addEventListener("visibilitychange", () => {
                if (!root.document.hidden) pullNow();
            });
        }
    }

    const api = {
        isCapacitor,
        getPlatform,
        isNativeAndroid,
        generateSessionId,
        onDayStateChanged,
        notifyDayStateChanged,
        schedulePauseAlarms,
        cancelPauseAlarms,
        syncWatchState,
        requestNativeNotificationPermission,
        initWatchReturnChannel
    };

    if (typeof module !== "undefined" && module.exports) {
        module.exports = api;
    }
    if (root) {
        root.StempeluhrModules = root.StempeluhrModules || {};
        root.StempeluhrModules.platformBridge = api;
    }
})(typeof window !== "undefined" ? window : globalThis);
