/* =========================================================
   TIME-ENGINE.JS — REINE ARBZG- & ZEITBERECHNUNGEN (V2.2.3)
   UI-unabhängig, direkt testbar (Browser & Node) und
   Vorbereitung für native Android-Alarme / Wear-OS-Sync.
   ========================================================= */
(function (root) {
    "use strict";

    const PAUSE_30_THRESHOLD_SECS = 6 * 3600 + 30 * 60;  // 23400s (> 06:29:59)
    const PAUSE_45_THRESHOLD_SECS = 9 * 3600 + 45 * 60;  // 35100s (> 09:44:59)
    const MAX_10H_THRESHOLD_SECS  = 10 * 3600 + 45 * 60; // 38700s (> 10:44:59)

    function format2(n) {
        return String(n).padStart(2, "0");
    }

    function timeObjToSecs(t) {
        if (!t || t.h === "" || isNaN(parseInt(t.h, 10))) return null;
        return (parseInt(t.h, 10) * 3600) + ((parseInt(t.m, 10) || 0) * 60) + (parseInt(t.s, 10) || 0);
    }

    function isEndAfterStart(startObj, endObj) {
        if (!startObj || !endObj) return true;
        const sSecs = timeObjToSecs(startObj);
        const eSecs = timeObjToSecs(endObj);
        if (sSecs === null || eSecs === null) return true;
        return eSecs > sSecs;
    }

    function getSessionMetricsFromList(sessionsArr, liveEndSecs = null) {
        if (!Array.isArray(sessionsArr) || sessionsArr.length === 0) {
            return { totalPresSecs: 0, totalGapSecs: 0 };
        }
        const intervals = [];
        for (let i = 0; i < sessionsArr.length; i++) {
            const sSecs = timeObjToSecs(sessionsArr[i].start);
            let eSecs = timeObjToSecs(sessionsArr[i].end);
            const hasExplicitEnd = eSecs !== null;
            if (!hasExplicitEnd && liveEndSecs !== null && i === sessionsArr.length - 1 && sSecs !== null) {
                eSecs = liveEndSecs;
            }
            if (sSecs !== null && eSecs !== null && eSecs > sSecs) {
                intervals.push([sSecs, eSecs]);
            }
        }
        if (intervals.length === 0) return { totalPresSecs: 0, totalGapSecs: 0 };
        intervals.sort((a, b) => a[0] - b[0]);

        const merged = [intervals[0].slice()];
        for (let i = 1; i < intervals.length; i++) {
            const cur = intervals[i];
            const prev = merged[merged.length - 1];
            if (cur[0] <= prev[1]) {
                if (cur[1] > prev[1]) prev[1] = cur[1];
            } else {
                merged.push(cur.slice());
            }
        }

        let totalPresSecs = 0;
        let totalGapSecs = 0;
        for (let i = 0; i < merged.length; i++) {
            totalPresSecs += (merged[i][1] - merged[i][0]);
            if (i > 0) totalGapSecs += (merged[i][0] - merged[i - 1][1]);
        }
        return { totalPresSecs, totalGapSecs };
    }

    function getDeductionDetails(totalPresSecs, smokeSecs = 0, totalGapSecs = 0) {
        let legalPauseSecs = 0;
        if (totalPresSecs >= PAUSE_45_THRESHOLD_SECS) legalPauseSecs = 45 * 60;
        else if (totalPresSecs >= PAUSE_30_THRESHOLD_SECS) legalPauseSecs = 30 * 60;
        const remainingLegalSecs = Math.max(0, legalPauseSecs - Math.max(0, totalGapSecs || 0));
        const totalDeductSecs = Math.max(remainingLegalSecs, Math.max(0, smokeSecs || 0));
        return {
            netSecs: Math.max(0, totalPresSecs - totalDeductSecs),
            totalDeductSecs
        };
    }

    function getRequiredPresenceSecs(targetNetSecs, smokeSecs = 0, totalGapSecs = 0) {
        const cleanNet = Math.max(0, targetNetSecs);
        const cleanSmoke = Math.max(0, smokeSecs);
        const cleanGap = Math.max(0, totalGapSecs);
        if (cleanNet + cleanSmoke < PAUSE_30_THRESHOLD_SECS) return cleanNet + cleanSmoke;
        const remLegal30 = Math.max(0, 1800 - cleanGap);
        const deduct30 = Math.max(remLegal30, cleanSmoke);
        const presWith30 = cleanNet + deduct30;
        if (presWith30 < PAUSE_45_THRESHOLD_SECS) return presWith30;
        const remLegal45 = Math.max(0, 2700 - cleanGap);
        const deduct45 = Math.max(remLegal45, cleanSmoke);
        return cleanNet + deduct45;
    }

    function computePauseBoundarySchedule(firstStartObj, totalGapSecs = 0, smokeSecs = 0, baseDate = null) {
        if (!firstStartObj || firstStartObj.h === "" || isNaN(parseInt(firstStartObj.h, 10))) {
            return {
                limit30SafeTime: "", limit30Time: "",
                limit45SafeTime: "", limit45Time: "",
                limit10hSafeTime: "", limit10hTime: "",
                limit30AtMs: null, limit45AtMs: null, limit10hAtMs: null,
                limit10hPresSecs: MAX_10H_THRESHOLD_SECS,
                totalGapSecs: 0
            };
        }
        const hours = parseInt(firstStartObj.h, 10);
        const minutes = parseInt(firstStartObj.m, 10) || 0;
        const seconds = parseInt(firstStartObj.s, 10) || 0;
        const cleanGap = Math.max(0, totalGapSecs || 0);
        const cleanSmoke = Math.max(0, smokeSecs || 0);
        const remLegal45For10h = Math.max(0, 2700 - cleanGap);
        const deductFor10h = Math.max(remLegal45For10h, cleanSmoke);
        const limit10hPresSecs = (10 * 3600) + deductFor10h; // 38700s (10:45:00) bei 0 Pause/Rauchen

        const startTime = baseDate ? new Date(baseDate.getTime()) : new Date();
        startTime.setHours(hours, minutes, seconds, 0);
        const addS = (s) => new Date(startTime.getTime() + (s + cleanGap) * 1000);
        const formatT = (d) => `${format2(d.getHours())}:${format2(d.getMinutes())}:${format2(d.getSeconds())}`;

        const d30Safe = addS(PAUSE_30_THRESHOLD_SECS - 1);
        const d30     = addS(PAUSE_30_THRESHOLD_SECS);
        const d45Safe = addS(PAUSE_45_THRESHOLD_SECS - 1);
        const d45     = addS(PAUSE_45_THRESHOLD_SECS);
        const d10Safe = addS(limit10hPresSecs - 1);
        const d10     = addS(limit10hPresSecs);

        return {
            limit30SafeTime: formatT(d30Safe),
            limit30Time: formatT(d30),
            limit45SafeTime: formatT(d45Safe),
            limit45Time: formatT(d45),
            limit10hSafeTime: formatT(d10Safe),
            limit10hTime: formatT(d10),
            limit30AtMs: d30.getTime(),
            limit45AtMs: d45.getTime(),
            limit10hAtMs: d10.getTime(),
            limit10hPresSecs,
            totalGapSecs: cleanGap
        };
    }

    const DEFAULT_SPECIAL_DAYS = [
        { id: "sd_1224", datePattern: "12-24", annual: true, label: "Heiligabend", rule: "half_free" },
        { id: "sd_1231", datePattern: "12-31", annual: true, label: "Silvester", rule: "half_free" }
    ];

    function getMondayBasedDow(dateStr) {
        if (!dateStr || typeof dateStr !== "string") return 0;
        const parts = dateStr.split("-").map(Number);
        if (parts.length !== 3 || parts.some(isNaN)) return 0;
        const dt = new Date(parts[0], parts[1] - 1, parts[2]);
        return (dt.getDay() + 6) % 7; // 0=Mo .. 6=So
    }

    function matchSpecialDay(dateStr, specialDays) {
        if (!dateStr || !Array.isArray(specialDays) || specialDays.length === 0) return null;
        const mmdd = dateStr.slice(5);
        // Erst exakte Daten (nicht-jährlich), dann jährliche Muster (MM-DD)
        for (let i = 0; i < specialDays.length; i++) {
            const sd = specialDays[i];
            if (!sd || !sd.datePattern) continue;
            if (!sd.annual && sd.datePattern === dateStr) return sd;
        }
        for (let i = 0; i < specialDays.length; i++) {
            const sd = specialDays[i];
            if (!sd || !sd.datePattern) continue;
            if (sd.annual && (sd.datePattern === mmdd || sd.datePattern.slice(-5) === mmdd)) return sd;
        }
        return null;
    }

    function getActiveSollModelForDate(dateStr, config) {
        const cfg = config || {};
        const fallback = {
            weekdayMode: cfg.weekdayMode === "per_day" ? "per_day" : "uniform",
            defaultSollSecs: Math.max(0, Number(cfg.defaultSollSecs) || 0),
            weekdaySollSecs: Array.isArray(cfg.weekdaySollSecs) ? cfg.weekdaySollSecs : null
        };
        const history = Array.isArray(cfg.sollHistory) ? cfg.sollHistory : [];
        if (!dateStr || history.length === 0) return fallback;

        let best = null;
        for (let i = 0; i < history.length; i++) {
            const entry = history[i];
            if (!entry || !entry.effectiveFrom || entry.effectiveFrom > dateStr) continue;
            if (!best || entry.effectiveFrom > best.effectiveFrom) best = entry;
        }
        if (!best) return fallback;
        return {
            weekdayMode: best.weekdayMode === "per_day" ? "per_day" : "uniform",
            defaultSollSecs: Math.max(0, Number(best.defaultSollSecs) || 0),
            weekdaySollSecs: Array.isArray(best.weekdaySollSecs) ? best.weekdaySollSecs : null
        };
    }

    function resolveDayTarget(dateStr, config) {
        const dowIdx = getMondayBasedDow(dateStr); // 0=Mo .. 6=So
        const model = getActiveSollModelForDate(dateStr, config);
        let baseSollSecs = 0;
        if (model.weekdayMode === "per_day" && Array.isArray(model.weekdaySollSecs) && model.weekdaySollSecs.length === 7) {
            baseSollSecs = Math.max(0, Number(model.weekdaySollSecs[dowIdx]) || 0);
        } else {
            baseSollSecs = (dowIdx === 5 || dowIdx === 6) ? 0 : model.defaultSollSecs;
        }

        const specialDay = matchSpecialDay(dateStr, config && config.specialDays);
        if (!specialDay || baseSollSecs === 0) {
            return {
                baseSollSecs,
                effectiveSollSecs: baseSollSecs,
                specialDay: specialDay || null,
                defaultStatusOverride: null
            };
        }

        switch (specialDay.rule) {
            case "full_free":
                return {
                    baseSollSecs,
                    effectiveSollSecs: 0,
                    specialDay,
                    defaultStatusOverride: "holiday"
                };
            case "half_free":
                return {
                    baseSollSecs,
                    effectiveSollSecs: Math.round(baseSollSecs * 0.5),
                    specialDay,
                    defaultStatusOverride: null
                };
            case "half_free_half_vac":
                return {
                    baseSollSecs,
                    effectiveSollSecs: baseSollSecs,
                    specialDay,
                    defaultStatusOverride: "vacation"
                };
            case "vacation":
                return {
                    baseSollSecs,
                    effectiveSollSecs: baseSollSecs,
                    specialDay,
                    defaultStatusOverride: "vacation"
                };
            default:
                return {
                    baseSollSecs,
                    effectiveSollSecs: baseSollSecs,
                    specialDay,
                    defaultStatusOverride: null
                };
        }
    }

    function resolveDaySollSecs(dateStr, config) {
        return resolveDayTarget(dateStr, config).effectiveSollSecs;
    }

    const api = {
        PAUSE_30_THRESHOLD_SECS,
        PAUSE_45_THRESHOLD_SECS,
        MAX_10H_THRESHOLD_SECS,
        DEFAULT_SPECIAL_DAYS,
        timeObjToSecs,
        isEndAfterStart,
        getSessionMetricsFromList,
        getDeductionDetails,
        getRequiredPresenceSecs,
        computePauseBoundarySchedule,
        matchSpecialDay,
        resolveDayTarget,
        resolveDaySollSecs
    };

    if (typeof module !== "undefined" && module.exports) {
        module.exports = api;
    }
    if (root) {
        root.StempeluhrModules = root.StempeluhrModules || {};
        root.StempeluhrModules.timeEngine = api;
    }
})(typeof window !== "undefined" ? window : globalThis);
