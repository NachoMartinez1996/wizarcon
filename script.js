import { initializeEditor, setupEditor } from "./editor-access.js?v=4.5.0";

let runTransaction;
let getRemote;

const HOUSE_ORDER = ["Gryffindor", "Hufflepuff", "Ravenclaw", "Slytherin"];
const HOUSE_ICONS = {
    Gryffindor: "🦁",
    Hufflepuff: "🦡",
    Ravenclaw: "🦅",
    Slytherin: "🐍",
};
const HOUSE_THEME_META = {
    Gryffindor: "#740001",
    Hufflepuff: "#ecb939",
    Ravenclaw: "#0e1a40",
    Slytherin: "#1a472a",
};
const SHARE_CARD_THEMES = {
    Gryffindor: {
        primary: "#740001",
        secondary: "#d3a625",
        shadow: "#260001",
        textOnSecondary: "#201209",
    },
    Hufflepuff: {
        primary: "#101010",
        secondary: "#ecb939",
        shadow: "#000000",
        textOnSecondary: "#14110a",
    },
    Ravenclaw: {
        primary: "#0e1a40",
        secondary: "#946b2d",
        shadow: "#040a18",
        textOnSecondary: "#ffffff",
    },
    Slytherin: {
        primary: "#1a472a",
        secondary: "#c0c0c0",
        shadow: "#06140c",
        textOnSecondary: "#111111",
    },
};
const SHARE_CARD_SIZE = {
    width: 1080,
    height: 1350,
};
const CURRENT_CUP_SUMMARY = "La Copa sigue en juego: cada punto cuenta.";
const HOGWARTS_MOTTO_ES = "Nunca le hagas cosquillas a un dragón dormido.";
const DEFAULT_CUP_HISTORY = [
    { copa: 1, anio: "2012", ganador: "Slytherin" },
    { copa: 2, anio: "2013", ganador: "Gryffindor" },
    { copa: 3, anio: "2014", ganador: "Gryffindor" },
    { copa: 4, anio: "2015", ganador: "Ravenclaw" },
    { copa: 5, anio: "2016", ganador: "Slytherin" },
    { copa: 6, anio: "2017", ganador: "Ravenclaw" },
    { copa: 7, anio: "2018", ganador: "Ravenclaw" },
    { copa: 8, anio: "2019", ganador: "Gryffindor" },
    { copa: 9, anio: "2020", ganador: "Gryffindor" },
    { copa: 10, anio: "2021", ganador: "Gryffindor" },
    { copa: 11, anio: "2022", ganador: "Gryffindor" },
    { copa: 12, anio: "2023-2024", ganador: "Ravenclaw" },
    { copa: 13, anio: "2025", ganador: "Ravenclaw" },
];

const ALL_ACTIVITIES_FILTER = "__all__";
const CUP_HISTORY_HASH = "#copas";
const CEREMONY_HASH = "#ceremonia";
const PENDING_STATE_KEY = "wizarcon_copa_pending_state";
const LAST_SYNCED_STATE_KEY = "wizarcon_copa_last_synced_state";

const loadingOverlayEl = document.getElementById("loading-overlay");
const statusBannerEl = document.getElementById("status-banner");
const vistaCopaEl = document.getElementById("vista-copa");
const vistaHistorialCopasEl = document.getElementById("vista-historial-copas");
const vistaCeremoniaEl = document.getElementById("vista-ceremonia");
const ceremoniaContenidoEl = document.getElementById("ceremonia-contenido");
const selectActividadEl = document.getElementById("select-actividad");
const puntosInputEl = document.getElementById("puntos-input");
const tablaPosicionesEl = document.getElementById("tabla-posiciones");
const copaActualResumenEl = document.getElementById("copa-actual-resumen");
const tablaCopasEl = document.getElementById("tabla-copas");
const estadisticasCopasEl = document.getElementById("estadisticas-copas");
const detalleCopaEl = document.getElementById("detalle-copa");
const historialEl = document.getElementById("lista-historial");
const filtroHistorialEl = document.getElementById("filtro-historial");
const listaActividadesEl = document.getElementById("lista-actividades");
const nuevaActividadEl = document.getElementById("nueva-act-nombre");
const themeColorMetaEl = document.querySelector("meta[name=\"theme-color\"]");

const firebaseConfig = {
    apiKey: "AIzaSyAiG3c-wxi7ugArZc0ScZRzWe6cI2pSl4U",
    authDomain: "copa-wizarcon.firebaseapp.com",
    databaseURL: "https://copa-wizarcon-default-rtdb.firebaseio.com/",
    projectId: "copa-wizarcon",
    storageBucket: "copa-wizarcon.firebasestorage.app",
    messagingSenderId: "177951654125",
    appId: "1:177951654125:web:51ee03a5ad4ef059484ce4",
    measurementId: "G-TSJCCLHWRY",
};

function createZeroScores() {
    return {
        Gryffindor: 0,
        Hufflepuff: 0,
        Ravenclaw: 0,
        Slytherin: 0,
    };
}

function cloneScores(scores = {}) {
    const cloned = createZeroScores();

    HOUSE_ORDER.forEach((casa) => {
        cloned[casa] = Number.parseInt(scores[casa], 10) || 0;
    });

    return cloned;
}

function normalizeScoreMap(scores) {
    if (!scores || typeof scores !== "object") {
        return null;
    }

    const normalized = createZeroScores();
    let hasScoreData = false;

    HOUSE_ORDER.forEach((casa) => {
        if (Object.prototype.hasOwnProperty.call(scores, casa)) {
            hasScoreData = true;
        }

        normalized[casa] = Number.parseInt(scores[casa], 10) || 0;
    });

    return hasScoreData ? normalized : null;
}

function createDefaultCupHistory() {
    return DEFAULT_CUP_HISTORY.map((copa) => ({ ...copa }));
}

function createDefaultState() {
    return {
        bases: createZeroScores(),
        actividades: ["General"],
        puntosEvento: createZeroScores(),
        historial: [],
        copas: createDefaultCupHistory(),
    };
}

function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, (char) => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        "\"": "&quot;",
        "'": "&#39;",
    }[char]));
}

function normalizeHistoryEntry(entry) {
    if (!entry || typeof entry !== "object") {
        return null;
    }

    const casa = HOUSE_ORDER.includes(entry.casa) ? entry.casa : HOUSE_ORDER[0];
    const puntos = Number.parseInt(entry.puntos, 10);

    return {
        casa,
        puntos: Number.isNaN(puntos) ? 0 : puntos,
        actividad: String(entry.actividad ?? "General").trim() || "General",
        fecha: String(entry.fecha ?? entry.dia ?? "").trim(),
        fechaISO: String(entry.fechaISO ?? "").trim(),
        hora: String(entry.hora ?? "").trim() || "--:--",
    };
}

function normalizeCupEntry(entry) {
    if (!entry || typeof entry !== "object") {
        return null;
    }

    const copa = Number.parseInt(entry.copa, 10);
    const anio = String(entry.anio ?? entry.año ?? entry.year ?? "").trim();
    const ganador = HOUSE_ORDER.includes(entry.ganador) ? entry.ganador : "";

    if (!Number.isInteger(copa) || copa <= 0 || !anio || !ganador) {
        return null;
    }

    const normalized = { copa, anio, ganador };
    const puntajesFinales = normalizeScoreMap(entry.puntajesFinales ?? entry.puntajes ?? entry.puntos);
    const bases = normalizeScoreMap(entry.bases);
    const puntosEvento = normalizeScoreMap(entry.puntosEvento);

    if (puntajesFinales) {
        normalized.puntajesFinales = puntajesFinales;
    }

    if (bases) {
        normalized.bases = bases;
    }

    if (puntosEvento) {
        normalized.puntosEvento = puntosEvento;
    }

    if (Array.isArray(entry.actividades)) {
        normalized.actividades = [...new Set(
            entry.actividades
                .map((actividad) => String(actividad ?? "").trim())
                .filter(Boolean),
        )];
    }

    if (Array.isArray(entry.historial)) {
        normalized.historial = entry.historial
            .map((registro) => normalizeHistoryEntry(registro))
            .filter(Boolean);
    }

    const fechaFinalizacion = String(entry.fechaFinalizacion ?? entry.cerradaEn ?? "").trim();
    if (fechaFinalizacion) {
        normalized.fechaFinalizacion = fechaFinalizacion;
    }

    return normalized;
}

function normalizeState(data) {
    const normalized = createDefaultState();

    if (!data || typeof data !== "object") {
        return normalized;
    }

    if (data.bases && typeof data.bases === "object") {
        HOUSE_ORDER.forEach((casa) => {
            normalized.bases[casa] = Number.parseInt(data.bases[casa], 10) || 0;
        });
    }

    if (data.puntosEvento && typeof data.puntosEvento === "object") {
        HOUSE_ORDER.forEach((casa) => {
            normalized.puntosEvento[casa] = Number.parseInt(data.puntosEvento[casa], 10) || 0;
        });
    }

    if (Array.isArray(data.actividades)) {
        const actividades = [...new Set(
            data.actividades
                .map((actividad) => String(actividad ?? "").trim())
                .filter(Boolean),
        )];

        if (actividades.length > 0) {
            normalized.actividades = actividades;
        }
    }

    if (Array.isArray(data.historial)) {
        normalized.historial = data.historial
            .map((entry) => normalizeHistoryEntry(entry))
            .filter(Boolean);
    }

    const copasData = Array.isArray(data.copas)
        ? data.copas
        : Array.isArray(data.historialCopas)
            ? data.historialCopas
            : null;

    if (copasData) {
        const copas = copasData
            .map((entry) => normalizeCupEntry(entry))
            .filter(Boolean)
            .sort((a, b) => a.copa - b.copa);

        if (copas.length > 0) {
            normalized.copas = copas;
        }
    }

    return normalized;
}

function getTotalPoints(casa) {
    return db.bases[casa] + db.puntosEvento[casa];
}

function getScoreSnapshot(state = db) {
    const scores = createZeroScores();

    HOUSE_ORDER.forEach((casa) => {
        scores[casa] = (Number.parseInt(state.bases?.[casa], 10) || 0)
            + (Number.parseInt(state.puntosEvento?.[casa], 10) || 0);
    });

    return scores;
}

function getOrderedCups(copas = db.copas) {
    return [...copas].sort((a, b) => a.copa - b.copa);
}

function getLatestCup() {
    return getOrderedCups().at(-1) ?? null;
}

function getNextCupNumber() {
    const maxCup = getOrderedCups().reduce((max, copa) => Math.max(max, copa.copa), 0);
    return maxCup + 1;
}

function getLeaderInfo(scores = getScoreSnapshot()) {
    const maxScore = Math.max(...HOUSE_ORDER.map((casa) => scores[casa]));
    const leaders = HOUSE_ORDER.filter((casa) => scores[casa] === maxScore);
    const hasPoints = HOUSE_ORDER.some((casa) => scores[casa] !== 0);

    return {
        maxScore,
        leaders,
        hasPoints,
        winner: leaders.length === 1 ? leaders[0] : null,
    };
}

function formatHouseName(casa) {
    return `${HOUSE_ICONS[casa]} ${casa}`;
}

function formatHouseList(casas) {
    if (casas.length <= 1) {
        return casas[0] ? formatHouseName(casas[0]) : "Sin datos";
    }

    const formatted = casas.map((casa) => formatHouseName(casa));
    return `${formatted.slice(0, -1).join(", ")} y ${formatted.at(-1)}`;
}

function formatCupCount(count) {
    return count === 1 ? "1 copa" : `${count} copas`;
}

function formatCupSpan(streak) {
    if (!streak?.start || !streak?.end) {
        return "";
    }

    return streak.start.copa === streak.end.copa
        ? streak.start.anio
        : `${streak.start.anio} a ${streak.end.anio}`;
}

function getCupStats(copas = db.copas) {
    const orderedCups = getOrderedCups(copas);
    const winsByHouse = createZeroScores();

    orderedCups.forEach((copa) => {
        winsByHouse[copa.ganador] += 1;
    });

    const maxWins = Math.max(...HOUSE_ORDER.map((casa) => winsByHouse[casa]));
    const topHouses = maxWins > 0 ? HOUSE_ORDER.filter((casa) => winsByHouse[casa] === maxWins) : [];
    const streaks = [];
    let currentStreak = null;

    orderedCups.forEach((copa) => {
        if (currentStreak?.casa === copa.ganador) {
            currentStreak.count += 1;
            currentStreak.end = copa;
        } else {
            currentStreak = {
                casa: copa.ganador,
                count: 1,
                start: copa,
                end: copa,
            };
            streaks.push(currentStreak);
        }
    });

    const bestStreakCount = Math.max(0, ...streaks.map((streak) => streak.count));
    const bestStreaks = streaks.filter((streak) => streak.count === bestStreakCount);

    return {
        orderedCups,
        winsByHouse,
        maxWins,
        topHouses,
        bestStreakCount,
        bestStreaks,
        activeStreak: streaks.at(-1) ?? null,
    };
}

function getThemeHouse() {
    const currentLeader = getLeaderInfo();

    if (currentLeader.hasPoints && currentLeader.winner) {
        return currentLeader.winner;
    }

    return getLatestCup()?.ganador ?? null;
}

function applyHouseTheme() {
    const themeHouse = getThemeHouse();

    HOUSE_ORDER.forEach((casa) => {
        document.body.classList.remove(`house-${casa.toLowerCase()}`);
    });

    if (themeHouse) {
        document.body.classList.add(`house-${themeHouse.toLowerCase()}`);
    }

    themeColorMetaEl?.setAttribute("content", HOUSE_THEME_META[themeHouse] ?? "#121212");
}

function buildCurrentCupSummary(leaderInfo) {
    if (leaderInfo.hasPoints) {
        return CURRENT_CUP_SUMMARY;
    }

    const latestCup = getLatestCup();
    if (latestCup) {
        return `Última copa: ${formatHouseName(latestCup.ganador)} (${latestCup.anio})`;
    }

    return "Copa sin puntos cargados";
}

function getScoreRowsFromMap(scores) {
    return HOUSE_ORDER
        .map((casa) => ({
            casa,
            puntos: Number.parseInt(scores?.[casa], 10) || 0,
        }))
        .sort((a, b) => {
            const scoreDiff = b.puntos - a.puntos;
            return scoreDiff || HOUSE_ORDER.indexOf(a.casa) - HOUSE_ORDER.indexOf(b.casa);
        });
}

function getCardTheme(casa) {
    return SHARE_CARD_THEMES[casa] ?? SHARE_CARD_THEMES.Ravenclaw;
}

function sanitizeFilePart(value) {
    return String(value)
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/(^-|-$)/g, "") || "copa";
}

function getShareDateLabel() {
    return new Date().toLocaleDateString("es-AR", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
    });
}

function getCurrentShareCardData() {
    const scores = getScoreSnapshot();
    const rows = getScoreRowsFromMap(scores);
    const leaderInfo = getLeaderInfo(scores);
    const themeHouse = leaderInfo.winner ?? getThemeHouse() ?? rows[0]?.casa ?? HOUSE_ORDER[0];
    const status = !leaderInfo.hasPoints
        ? "Copa sin puntos cargados"
        : leaderInfo.winner ? `Lidera ${leaderInfo.winner}` : "Empate en el primer puesto";

    return {
        title: "Copa de las Casas",
        subtitle: `WizarCon • Copa ${getNextCupNumber()} • ${getShareDateLabel()}`,
        badge: "Resultados parciales",
        status,
        detail: null,
        featureLine: HOGWARTS_MOTTO_ES,
        partial: true,
        themeHouse,
        rows,
        hasScores: true,
        fileName: `wizarcon-copa-${getNextCupNumber()}-resultados-parciales-${getShareDateLabel().replace(/\//g, "-")}.png`,
        shareText: `Resultados parciales de la Copa ${getNextCupNumber()} de WizarCon.`,
    };
}

function getCupShareCardData(copa) {
    const scoreRows = getCupScoreRows(copa);
    const hasScores = scoreRows.length > 0;
    const rows = hasScores ? scoreRows : [{ casa: copa.ganador, puntos: null }];

    return {
        title: `Copa ${copa.copa}`,
        subtitle: `WizarCon • ${copa.anio}`,
        badge: "Resultados finales",
        status: `Ganó ${copa.ganador}`,
        detail: hasScores ? "Ranking final archivado" : "Ganador histórico",
        themeHouse: copa.ganador,
        rows,
        hasScores,
        fileName: `wizarcon-copa-${copa.copa}-${sanitizeFilePart(copa.anio)}.png`,
        shareText: `${copa.ganador} ganó la Copa ${copa.copa} de WizarCon (${copa.anio}).`,
    };
}

function drawRoundedRect(ctx, x, y, width, height, radius) {
    const safeRadius = Math.min(radius, width / 2, height / 2);

    ctx.beginPath();
    ctx.moveTo(x + safeRadius, y);
    ctx.lineTo(x + width - safeRadius, y);
    ctx.quadraticCurveTo(x + width, y, x + width, y + safeRadius);
    ctx.lineTo(x + width, y + height - safeRadius);
    ctx.quadraticCurveTo(x + width, y + height, x + width - safeRadius, y + height);
    ctx.lineTo(x + safeRadius, y + height);
    ctx.quadraticCurveTo(x, y + height, x, y + height - safeRadius);
    ctx.lineTo(x, y + safeRadius);
    ctx.quadraticCurveTo(x, y, x + safeRadius, y);
    ctx.closePath();
}

function fillRoundedRect(ctx, x, y, width, height, radius, fillStyle) {
    drawRoundedRect(ctx, x, y, width, height, radius);
    ctx.fillStyle = fillStyle;
    ctx.fill();
}

function drawFittedText(ctx, text, x, y, maxWidth, fontSize, weight = 700) {
    let currentSize = fontSize;

    do {
        ctx.font = `${weight} ${currentSize}px Segoe UI, Arial, sans-serif`;
        if (ctx.measureText(text).width <= maxWidth || currentSize <= 28) {
            break;
        }
        currentSize -= 2;
    } while (currentSize > 28);

    ctx.fillText(text, x, y);
}

function drawShareCardCanvas(cardData) {
    const canvas = document.createElement("canvas");
    if (cardData.kind === "history") return drawHistoryShareCardCanvas(cardData);
    canvas.width = SHARE_CARD_SIZE.width;
    canvas.height = SHARE_CARD_SIZE.height;

    const ctx = canvas.getContext("2d");
    const theme = getCardTheme(cardData.themeHouse);
    const maxScore = Math.max(1, ...cardData.rows.map((row) => row.puntos ?? 0));

    const background = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
    background.addColorStop(0, theme.shadow);
    background.addColorStop(0.42, theme.primary);
    background.addColorStop(1, theme.secondary);
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.save();
    ctx.globalAlpha = 0.12;
    ctx.fillStyle = "#ffffff";
    ctx.translate(-180, 90);
    ctx.rotate(-0.28);
    for (let index = 0; index < 6; index += 1) {
        ctx.fillRect(0, index * 205, 1500, 42);
    }
    ctx.restore();

    fillRoundedRect(ctx, 70, 70, 940, 1210, 34, "rgba(11, 11, 13, 0.82)");
    fillRoundedRect(ctx, 102, 102, 876, 1146, 26, "rgba(255, 255, 255, 0.055)");

    ctx.fillStyle = theme.secondary;
    ctx.font = "800 34px Segoe UI, Arial, sans-serif";
    ctx.fillText("WizarCon", 132, 164);
    ctx.textAlign = "right";
    ctx.fillStyle = "#ffffff";
    ctx.font = "700 28px Segoe UI, Arial, sans-serif";
    ctx.fillText(cardData.badge, 948, 164);
    ctx.textAlign = "left";

    ctx.fillStyle = "#ffffff";
    drawFittedText(ctx, cardData.title, 132, 278, 816, 72, 800);
    ctx.fillStyle = "rgba(255, 255, 255, 0.72)";
    ctx.font = "500 30px Segoe UI, Arial, sans-serif";
    ctx.fillText(cardData.subtitle, 132, 328);

    fillRoundedRect(ctx, 132, 386, 816, 156, 22, "rgba(255, 255, 255, 0.08)");
    ctx.fillStyle = theme.secondary;
    ctx.font = "800 38px Segoe UI, Arial, sans-serif";
    drawFittedText(ctx, cardData.status, 164, 452, 752, 38, 800);
    ctx.fillStyle = "#ffffff";
    if (cardData.featureLine) {
        drawFittedText(ctx, cardData.featureLine, 164, 512, 752, 36, 700);
    } else {
        ctx.font = "700 54px Segoe UI Emoji, Segoe UI, Arial, sans-serif";
        ctx.fillText(`${HOUSE_ICONS[cardData.themeHouse] ?? "🏆"} ${cardData.themeHouse}`, 164, 512);
    }
    if (cardData.detail) {
        ctx.textAlign = "right";
        ctx.fillStyle = "rgba(255, 255, 255, 0.78)";
        drawFittedText(ctx, cardData.detail, 916, 512, 335, 28, 600);
        ctx.textAlign = "left";
    }

    const rowStartY = 610;
    const rowGap = 138;
    cardData.rows.slice(0, 4).forEach((row, index) => {
        const y = rowStartY + index * rowGap;
        const score = row.puntos ?? 0;
        const barWidth = cardData.hasScores ? Math.max(8, Math.round((score / maxScore) * 520)) : 520;

        fillRoundedRect(ctx, 132, y, 816, 104, 18, "rgba(0, 0, 0, 0.24)");
        ctx.fillStyle = "rgba(255, 255, 255, 0.82)";
        ctx.font = "800 30px Segoe UI, Arial, sans-serif";
        const rank = cardData.partial ? cardData.rows.findIndex(other => other.puntos === row.puntos) + 1 : index + 1;
        ctx.fillText(`#${rank}`, 164, y + 63);

        ctx.fillStyle = "#ffffff";
        ctx.font = "700 34px Segoe UI Emoji, Segoe UI, Arial, sans-serif";
        ctx.fillText(`${HOUSE_ICONS[row.casa]} ${row.casa}`, 236, y + 63);

        ctx.textAlign = "right";
        ctx.fillStyle = theme.secondary;
        ctx.font = "800 38px Segoe UI, Arial, sans-serif";
        ctx.fillText(cardData.hasScores ? `${score} pts` : "Ganador", 916, y + 63);
        ctx.textAlign = "left";

        if (cardData.hasScores) {
            fillRoundedRect(ctx, 236, y + 78, 520, 10, 5, "rgba(255, 255, 255, 0.14)");
            fillRoundedRect(ctx, 236, y + 78, barWidth, 10, 5, theme.secondary);
        }
    });

    fillRoundedRect(ctx, 132, 1186, 816, 44, 22, theme.secondary);
    ctx.fillStyle = theme.textOnSecondary;
    ctx.font = "800 22px Segoe UI, Arial, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("Imagen generada desde la Copa WizarCon", 540, 1216);
    ctx.textAlign = "left";

    return canvas;
}

function getHistoryShareCardData(copas = getOrderedCups()) {
    const stats = getCupStats(copas);
    return {
        kind: "history",
        title: "Historial de Copas",
        stats,
        fileName: "wizarcon-historial-de-copas.png",
        shareText: `Historial de la Copa de las Casas WizarCon: ${formatCupCount(stats.orderedCups.length)} finalizadas.`,
    };
}

function drawHistoryShareCardCanvas(cardData) {
    const { stats } = cardData;
    const cups = stats.orderedCups;
    const columns = Math.max(1, Math.ceil(cups.length / 30));
    const rowsPerColumn = Math.ceil(cups.length / columns);
    const canvas = document.createElement("canvas");
    canvas.width = 1080 * columns;
    canvas.height = 696 + Math.max(1, rowsPerColumn) * 76;
    const ctx = canvas.getContext("2d");
    const gold = "#ebc76c";
    const width = canvas.width;
    const height = canvas.height;
    const bg = ctx.createLinearGradient(0, 0, width, height);
    bg.addColorStop(0, "#10162c");
    bg.addColorStop(.55, "#36314b");
    bg.addColorStop(1, "#644927");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);
    fillRoundedRect(ctx, 58, 58, width - 116, height - 116, 34, "#161822");
    ctx.fillStyle = gold;
    ctx.font = "800 34px Segoe UI, Arial, sans-serif";
    ctx.fillText("WizarCon", 108, 124);
    ctx.textAlign = "right";
    ctx.fillStyle = "#ffffff";
    ctx.font = "700 28px Segoe UI, Arial, sans-serif";
    ctx.fillText("Copas finalizadas", width - 108, 124);
    ctx.textAlign = "left";
    drawFittedText(ctx, cardData.title, 108, 210, width - 216, 72, 800);
    ctx.fillStyle = "#d8dee9";
    ctx.font = "500 30px Segoe UI, Arial, sans-serif";
    const range = cups.length ? `${cups[0].anio} – ${cups.at(-1).anio}` : "Sin registros";
    ctx.fillText(`${formatCupCount(cups.length)} • ${range}`, 108, 258);

    // Counts and streaks come from exactly the same archived data as the on-screen history.
    const statsWidth = (width - 216 - 36) / 2;
    HOUSE_ORDER.forEach((house, index) => {
        const x = 108 + (index % 2) * (statsWidth + 36);
        const y = 292 + Math.floor(index / 2) * 78;
        fillRoundedRect(ctx, x, y, statsWidth, 66, 16, "#272a38");
        fillRoundedRect(ctx, x, y, 10, 66, 5, SHARE_CARD_THEMES[house].secondary);
        ctx.fillStyle = "#ffffff";
        ctx.font = "700 32px Segoe UI Emoji, Segoe UI, Arial, sans-serif";
        ctx.fillText(`${HOUSE_ICONS[house]} ${house}`, x + 26, y + 43);
        ctx.textAlign = "right";
        ctx.fillStyle = gold;
        ctx.font = "800 30px Segoe UI, Arial, sans-serif";
        ctx.fillText(String(stats.winsByHouse[house]), x + statsWidth - 22, y + 43);
        ctx.textAlign = "left";
    });
    ctx.fillStyle = "#e5e7ef";
    const bestHouses = [...new Set(stats.bestStreaks.map(streak => streak.casa))];
    drawFittedText(ctx, cups.length ? `Mejor racha: ${bestHouses.join(" / ")} · ${formatCupCount(stats.bestStreakCount)}` : "Sin rachas registradas", 108, 480, width - 216, 30, 600);
    if (stats.activeStreak) {
        drawFittedText(ctx, `Racha vigente: ${stats.activeStreak.casa} · ${formatCupCount(stats.activeStreak.count)}`, 108, 516, width - 216, 30, 600);
    }

    const gap = 36;
    const columnWidth = (width - 216 - gap * (columns - 1)) / columns;
    for (let column = 0; column < columns; column += 1) {
        const x = 108 + column * (columnWidth + gap);
        ctx.fillStyle = gold;
        ctx.font = "700 26px Segoe UI, Arial, sans-serif";
        ctx.fillText("COPA", x + 16, 571);
        ctx.fillText("AÑO", x + 158, 571);
        ctx.fillText("GANADOR", x + 422, 571);
    }
    cups.forEach((cup, index) => {
        const column = Math.floor(index / rowsPerColumn);
        const x = 108 + column * (columnWidth + gap);
        const y = 592 + (index % rowsPerColumn) * 76;
        fillRoundedRect(ctx, x, y, columnWidth, 66, 14, "#272a38");
        const houseTheme = getCardTheme(cup.ganador);
        fillRoundedRect(ctx, x, y, 8, 66, 4, houseTheme.secondary);
        ctx.fillStyle = "#ffffff";
        ctx.font = "800 32px Segoe UI, Arial, sans-serif";
        ctx.fillText(`#${cup.copa}`, x + 16, y + 43);
        drawFittedText(ctx, cup.anio, x + 158, y + 43, 244, 32, 600);
        ctx.fillStyle = "#ffffff";
        ctx.font = "700 32px Segoe UI Emoji, Segoe UI, Arial, sans-serif";
        ctx.fillText(`${HOUSE_ICONS[cup.ganador]} ${cup.ganador}`, x + 422, y + 43);
    });
    const footerY = 592 + Math.max(1, rowsPerColumn) * 76;
    ctx.fillStyle = "#d8dee9";
    ctx.font = "500 22px Segoe UI, Arial, sans-serif";
    ctx.fillText("Historial archivado · La Copa actual no se incluye", 108, footerY + 25);
    return canvas;
}

function canvasToPngBlob(canvas) {
    return new Promise((resolve, reject) => {
        canvas.toBlob((blob) => {
            if (blob) {
                resolve(blob);
                return;
            }

            reject(new Error("No se pudo generar la imagen."));
        }, "image/png");
    });
}

function downloadBlob(blob, fileName) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = fileName;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
}

async function createShareCardBlob(cardData) {
    const canvas = drawShareCardCanvas(cardData);
    return canvasToPngBlob(canvas);
}

// Convert synchronously for sharing so the original button gesture is still active
// on browsers that require transient user activation for sharing files.
function canvasToShareBlob(canvas) {
    const data = canvas.toDataURL("image/png");
    const encoded = data.split(",")[1];
    if (!encoded) throw new Error("No se pudo generar la imagen.");
    const binary = atob(encoded);
    const bytes = Uint8Array.from(binary, char => char.charCodeAt(0));
    return new Blob([bytes], { type: "image/png" });
}

async function shareCard(cardData) {
    let blob;
    try {
        blob = canvasToShareBlob(drawShareCardCanvas(cardData));
        if (typeof File === "function" && typeof navigator.share === "function") {
            const file = new File([blob], cardData.fileName, { type: "image/png" });
            if (navigator.canShare?.({ files: [file] })) {
                await navigator.share({
                    files: [file],
                    title: cardData.title,
                    text: cardData.shareText,
                });
                showStatus("Tarjeta lista para compartir.", "info");
                return;
            }
        }

        downloadBlob(blob, cardData.fileName);
        showStatus("Este navegador no permite compartir la imagen; descargué el PNG.", "warning");
    } catch (error) {
        if (error?.name === "AbortError") return;

        console.error("No se pudo compartir la tarjeta.", error);
        if (blob && (error?.name === "NotAllowedError" || error?.name === "NotSupportedError")) {
            downloadBlob(blob, cardData.fileName);
            showStatus("No se pudo abrir el menú de compartir; descargué el PNG.", "warning");
            return;
        }
        showStatus("No se pudo compartir la tarjeta. Probá descargar el PNG.", "error");
    }
}

async function downloadShareCard(cardData) {
    try {
        const blob = await createShareCardBlob(cardData);
        downloadBlob(blob, cardData.fileName);
        showStatus("Tarjeta descargada como PNG.", "info");
    } catch (error) {
        console.error("No se pudo descargar la tarjeta.", error);
        showStatus("No se pudo generar la tarjeta PNG.", "error");
    }
}

function buildCupStatsHtml(copas) {
    const stats = getCupStats(copas);

    if (stats.orderedCups.length === 0) {
        return '<p class="empty-state">No hay copas registradas.</p>';
    }

    const bestStreak = stats.bestStreaks[0];
    const activeStreak = stats.activeStreak;
    const bestStreakHouses = [...new Set(stats.bestStreaks.map((streak) => streak.casa))];
    const housesByWins = [...HOUSE_ORDER].sort((a, b) => {
        const winsDiff = stats.winsByHouse[b] - stats.winsByHouse[a];
        return winsDiff || HOUSE_ORDER.indexOf(a) - HOUSE_ORDER.indexOf(b);
    });

    return `
        <div class="cup-stat-list">
            <div class="cup-stat">
                <span>Casa con más copas ganadas</span>
                <strong>${formatHouseList(stats.topHouses)}</strong>
                <small>${formatCupCount(stats.maxWins)}</small>
            </div>
            <div class="cup-stat">
                <span>Casa con la mejor racha</span>
                <strong>${formatHouseList(bestStreakHouses)}</strong>
                <small>${formatCupCount(stats.bestStreakCount)} seguidas (${escapeHtml(formatCupSpan(bestStreak))})</small>
            </div>
            <div class="cup-stat">
                <span>Racha vigente</span>
                <strong>${formatHouseName(activeStreak.casa)}</strong>
                <small>${formatCupCount(activeStreak.count)} (${escapeHtml(formatCupSpan(activeStreak))})</small>
            </div>
        </div>
        <div class="house-win-list">
            ${housesByWins.map((casa) => `
                <div>
                    <span>${formatHouseName(casa)}</span>
                    <strong>${formatCupCount(stats.winsByHouse[casa])}</strong>
                </div>
            `).join("")}
        </div>
    `;
}

function formatStoredDateTime(value) {
    if (!value) {
        return "";
    }

    const parsedDate = new Date(value);
    if (Number.isNaN(parsedDate.getTime())) {
        return String(value);
    }

    return parsedDate.toLocaleString("es-AR", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
    });
}

function getCupScoreRows(copa) {
    if (!copa?.puntajesFinales) {
        return [];
    }

    return HOUSE_ORDER
        .map((casa) => ({
            casa,
            puntos: Number.parseInt(copa.puntajesFinales[casa], 10) || 0,
        }))
        .sort((a, b) => {
            const scoreDiff = b.puntos - a.puntos;
            return scoreDiff || HOUSE_ORDER.indexOf(a.casa) - HOUSE_ORDER.indexOf(b.casa);
        });
}

function buildCupScoreHtml(scoreRows) {
    if (scoreRows.length === 0) {
        return `
            <p class="cup-detail-note">
                Esta copa viene del historial inicial, sin puntajes finales archivados.
            </p>
        `;
    }

    const margin = scoreRows[0].puntos - scoreRows[1].puntos;
    const marginText = margin === 0
        ? "Diferencia: empate en puntaje final"
        : `Diferencia con ${formatHouseName(scoreRows[1].casa)}: ${margin} pts`;

    return `
        <div class="cup-detail-grid">
            <div class="cup-detail-ranking">
                <h4>Ranking final</h4>
                <table>
                    ${scoreRows.map((row, index) => `
                        <tr>
                            <td class="score-house" data-house="${escapeHtml(row.casa)}">${index + 1}. ${formatHouseName(row.casa)}</td>
                            <td style="text-align:right" class="total-pts">${row.puntos}</td>
                        </tr>
                    `).join("")}
                </table>
            </div>
            <div class="cup-detail-summary">
                <span>Margen de victoria</span>
                <strong>${escapeHtml(marginText)}</strong>
            </div>
        </div>
    `;
}

function buildCupActivitiesHtml(copa) {
    if (!Array.isArray(copa.actividades) || copa.actividades.length === 0) {
        return '<p class="cup-detail-note">No hay actividades archivadas para esta copa.</p>';
    }

    return `
        <div class="cup-activity-list">
            ${copa.actividades.map((actividad) => `<span>${escapeHtml(actividad)}</span>`).join("")}
        </div>
    `;
}

function buildCupMovementsHtml(copa) {
    if (!Array.isArray(copa.historial) || copa.historial.length === 0) {
        return '<p class="cup-detail-note">No hay movimientos archivados para esta copa.</p>';
    }

    return `
        <div class="cup-movement-list">
            ${[...copa.historial].reverse().map((registro) => {
                const sign = registro.puntos > 0 ? "+" : "";
                const toneClass = registro.puntos > 0 ? "is-positive" : "is-negative";
                const fecha = formatHistoryDate(registro);

                return `
                    <div class="cup-movement ${toneClass}">
                        <strong>${formatHouseName(registro.casa)} ${sign}${registro.puntos} pts</strong>
                        <span>${escapeHtml(registro.actividad)} • ${escapeHtml(fecha)} • ${escapeHtml(registro.hora)}</span>
                    </div>
                `;
            }).join("")}
        </div>
    `;
}

function buildCupDetailHtml(copa) {
    if (!copa) {
        return '<p class="empty-state">Seleccioná una copa para ver su detalle.</p>';
    }

    const scoreRows = getCupScoreRows(copa);
    const closedAt = formatStoredDateTime(copa.fechaFinalizacion);

    return `
        <div class="cup-detail-header">
            <div>
                <span>Copa ${copa.copa} • ${escapeHtml(copa.anio)}</span>
                <strong>${formatHouseName(copa.ganador)}</strong>
            </div>
            ${closedAt ? `<small>Cerrada: ${escapeHtml(closedAt)}</small>` : ""}
        </div>
        <div class="share-actions share-actions-detail">
            <button onclick="compartirTarjetaCopa(${copa.copa})" class="btn-share-card">✨ Compartir tarjeta</button>
            <button onclick="descargarTarjetaCopa(${copa.copa})" class="btn-download-card">⬇ Descargar PNG</button>
        </div>
        ${buildCupScoreHtml(scoreRows)}
        <div class="cup-detail-section">
            <h4>Actividades</h4>
            ${buildCupActivitiesHtml(copa)}
        </div>
        <div class="cup-detail-section">
            <h4>Movimientos guardados</h4>
            ${buildCupMovementsHtml(copa)}
        </div>
    `;
}

function buildCeremonySparkles() {
    const sparkles = [
        [8, 16, 0],
        [18, 42, 2],
        [28, 12, 1],
        [42, 28, 3],
        [56, 10, 1],
        [70, 34, 2],
        [84, 14, 0],
        [92, 46, 3],
        [12, 72, 2],
        [34, 84, 0],
        [62, 78, 3],
        [86, 70, 1],
    ];

    return sparkles
        .map(([left, top, delay]) => `<span style="left:${left}%; top:${top}%; animation-delay:${delay * 0.35}s;"></span>`)
        .join("");
}

function buildCeremonyRankingHtml(copa) {
    const scoreRows = getCupScoreRows(copa);

    if (scoreRows.length === 0) {
        return `
            <p class="ceremony-note">
                Esta copa no tiene ranking final archivado. Las copas cerradas desde ahora van a mostrar el ranking completo.
            </p>
        `;
    }

    return `
        <div class="ceremony-ranking">
            ${scoreRows.map((row, index) => `
                <div class="ceremony-rank-row ${index === 0 ? "is-winner" : ""}">
                    <span class="ceremony-rank-place">#${index + 1}</span>
                    <span class="ceremony-rank-house">${formatHouseName(row.casa)}</span>
                    <strong>${row.puntos} pts</strong>
                </div>
            `).join("")}
        </div>
    `;
}

function buildCeremonyMarginHtml(copa) {
    const scoreRows = getCupScoreRows(copa);

    if (scoreRows.length < 2) {
        return "";
    }

    const margin = scoreRows[0].puntos - scoreRows[1].puntos;
    const marginText = margin === 0
        ? "Victoria con empate en puntaje final"
        : `${margin} pts sobre ${formatHouseName(scoreRows[1].casa)}`;

    return `<p class="ceremony-margin">${escapeHtml(marginText)}</p>`;
}

function buildCeremonyHtml(copa) {
    if (!copa) {
        return `
            <div class="ceremony-empty card">
                <h3>🏆 Ceremonia de Copa</h3>
                <p class="empty-state">Todavía no hay una copa finalizada para celebrar.</p>
                <button onclick="mostrarVistaPrincipal()" class="btn-back-view">← Volver a Copa Actual</button>
            </div>
        `;
    }

    const theme = getCardTheme(copa.ganador);
    const scoreRows = getCupScoreRows(copa);
    const winningScore = scoreRows[0]?.puntos;

    return `
        <div
            class="ceremony-view"
            style="--ceremony-primary:${theme.primary}; --ceremony-secondary:${theme.secondary}; --ceremony-shadow:${theme.shadow}; --ceremony-text-on-secondary:${theme.textOnSecondary};"
        >
            <div class="ceremony-sparkles" aria-hidden="true">${buildCeremonySparkles()}</div>
            <div class="ceremony-shell">
                <p class="ceremony-eyebrow">WizarCon presenta</p>
                <h2>Ganador Copa ${copa.copa}</h2>
                <div class="ceremony-winner">${HOUSE_ICONS[copa.ganador]} ${escapeHtml(copa.ganador)}</div>
                <p class="ceremony-year">${escapeHtml(copa.anio)}${winningScore !== undefined ? ` • ${winningScore} pts` : ""}</p>
                ${buildCeremonyMarginHtml(copa)}
                ${buildCeremonyRankingHtml(copa)}
                <div class="ceremony-actions">
                    <button onclick="compartirTarjetaCopa(${copa.copa})" class="btn-share-card">✨ Compartir tarjeta</button>
                    <button onclick="descargarTarjetaCopa(${copa.copa})" class="btn-download-card">⬇ Descargar PNG</button>
                    <button onclick="verCopaEnHistorial(${copa.copa})" class="btn-secondary-view">🏰 Ver en historial</button>
                    <button onclick="mostrarVistaPrincipal()" class="btn-back-view">← Copa actual</button>
                </div>
            </div>
        </div>
    `;
}

function getCeremonyCup() {
    const copas = getOrderedCups();
    return copas.find((copa) => copa.copa === ceremonyCupNumber) ?? copas.at(-1) ?? null;
}

function renderCeremony() {
    if (!ceremoniaContenidoEl) {
        return;
    }

    ceremoniaContenidoEl.innerHTML = buildCeremonyHtml(getCeremonyCup());
}

function renderCupHistory() {
    if (!tablaCopasEl || !estadisticasCopasEl) {
        return;
    }

    const copas = getOrderedCups();
    if (copas.length > 0 && !copas.some((copa) => copa.copa === selectedCupNumber)) {
        selectedCupNumber = copas.at(-1).copa;
    }

    if (copas.length === 0) {
        tablaCopasEl.innerHTML = '<tr><td class="empty-state">No hay copas registradas.</td></tr>';
    } else {
        tablaCopasEl.innerHTML = `
            <tr><th>Copa</th><th>Año</th><th>Ganador</th><th>Detalle</th></tr>
            ${copas.map((copa) => `
                <tr
                    class="cup-row ${selectedCupNumber === copa.copa ? "is-selected" : ""}"
                    onclick="seleccionarCopa(${copa.copa})"
                    tabindex="0"
                    onkeydown="if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); seleccionarCopa(${copa.copa}); }"
                >
                    <td>${copa.copa}</td>
                    <td>${escapeHtml(copa.anio)}</td>
                    <td>${HOUSE_ICONS[copa.ganador]} ${escapeHtml(copa.ganador)}</td>
                    <td><button class="btn-cup-detail" onclick="event.stopPropagation(); seleccionarCopa(${copa.copa})">Ver</button></td>
                </tr>
            `).join("")}
        `;
    }

    estadisticasCopasEl.innerHTML = buildCupStatsHtml(copas);
    if (detalleCopaEl) {
        const selectedCup = copas.find((copa) => copa.copa === selectedCupNumber) ?? copas.at(-1);
        detalleCopaEl.innerHTML = buildCupDetailHtml(selectedCup);
    }
}

function getViewFromLocation() {
    if (window.location.hash === CEREMONY_HASH) {
        return "ceremonia";
    }

    return window.location.hash === CUP_HISTORY_HASH ? "historial-copas" : "copa";
}

function updateViewUrl(viewName) {
    const nextHash = viewName === "historial-copas"
        ? CUP_HISTORY_HASH
        : viewName === "ceremonia"
            ? CEREMONY_HASH
            : "";

    if (nextHash && window.location.hash !== nextHash) {
        window.history.pushState(null, "", nextHash);
        return;
    }

    if (!nextHash && window.location.hash) {
        window.history.pushState(null, "", `${window.location.pathname}${window.location.search}`);
    }
}

function mostrarVista(viewName, updateUrl = true) {
    const showCupHistory = viewName === "historial-copas";
    const showCeremony = viewName === "ceremonia";

    vistaCopaEl?.classList.toggle("is-hidden", showCupHistory || showCeremony);
    vistaHistorialCopasEl?.classList.toggle("is-hidden", !showCupHistory);
    vistaCeremoniaEl?.classList.toggle("is-hidden", !showCeremony);

    if (showCupHistory) {
        renderCupHistory();
    }

    if (showCeremony) {
        renderCeremony();
    }

    if (updateUrl) {
        updateViewUrl(viewName);
    }

    window.scrollTo({ top: 0, behavior: "smooth" });
}

function mostrarVistaDesdeUrl() {
    mostrarVista(getViewFromLocation(), false);
}

function hideLoadingOverlay() {
    loadingOverlayEl.style.display = "none";
}

function showStatus(message, tone = "info") {
    statusBannerEl.textContent = message;
    statusBannerEl.className = `status-banner status-banner-${tone}`;
}

function clearStatus() {
    statusBannerEl.textContent = "";
    statusBannerEl.className = "status-banner is-hidden";
}

function getSelectedActivity(fallback = db.actividades[0]) {
    const currentValue = selectActividadEl.value;
    return db.actividades.includes(currentValue) ? currentValue : fallback;
}

function getSelectedHistoryActivity() {
    return filtroHistorialEl.value || ALL_ACTIVITIES_FILTER;
}

function formatHistoryDate(registro) {
    if (registro.fecha) {
        return registro.fecha;
    }

    if (registro.fechaISO) {
        const parsedDate = new Date(registro.fechaISO);
        if (!Number.isNaN(parsedDate.getTime())) {
            return parsedDate.toLocaleDateString("es-AR", {
                day: "2-digit",
                month: "2-digit",
                year: "numeric",
            });
        }
    }

    return "Fecha no registrada";
}

let db = createDefaultState();
let copaRef = null;
let editor = null;
let endSession;
let draft = null;
let sending = null;
let connected = false;
let receivedCup = false;
let published = readState(LAST_SYNCED_STATE_KEY);
let publishedRaw;
let selectedCupNumber = null;
let ceremonyCupNumber = null;

const roleLabel = document.getElementById("access-label");
const conflictPanel = document.getElementById("draft-warning");
const backupStatus = document.getElementById("cup-backup-feedback");
const exportBackup = document.getElementById("export-cup-backup");

function readRecord(key) {
    try {
        return JSON.parse(localStorage.getItem(key));
    } catch {
        return null;
    }
}

function knownState(state) {
    return state && typeof state === "object"
        && ["bases", "puntosEvento", "actividades", "historial", "copas"].some(key => Object.hasOwn(state, key));
}

function readState(key) {
    const record = readRecord(key);
    const state = record?.state ?? record;
    return knownState(state) ? normalizeState(state) : null;
}

function storeRecord(key, record) {
    try {
        localStorage.setItem(key, JSON.stringify({ ...record, savedAt: new Date().toISOString() }));
        return true;
    } catch {
        return false;
    }
}

function canonical(value) {
    if (value === null || value === undefined) return undefined;
    if (Array.isArray(value)) value = Object.fromEntries(value.map((v,i)=>[String(i),v]));
    if (typeof value !== "object") return value;
    const entries=Object.keys(value).sort().map(k=>[k,canonical(value[k])]).filter(([,v])=>v!==undefined);
    return entries.length ? Object.fromEntries(entries) : undefined;
}
function sameCup(a,b) { return JSON.stringify(canonical(a))===JSON.stringify(canonical(b)); }
function desiredRemote(base,state) {
    if(base===null) return state;
    const before=normalizeState(base), desired={...base};
    for(const key of Object.keys(state)) {
        if(sameCup(before[key],state[key]) && Object.hasOwn(base,key)) continue;
        if((key==="historial"||key==="copas") && Array.isArray(state[key])) {
            const prior=Array.isArray(base[key])?base[key]:key==="copas"&&Array.isArray(base.historialCopas)?base.historialCopas:[];
            const taken=new Set();
            const normalize=key==="copas"?normalizeCupEntry:normalizeHistoryEntry;
            desired[key]=state[key].map(entry=>{
                const idx=prior.findIndex((raw,i)=>!taken.has(i)&&sameCup(normalize(raw),entry));
                if(idx<0)return entry;
                taken.add(idx);return prior[idx];
            });
        } else desired[key]=state[key];
    }
    return desired;
}
function readRaw(key) { try{return localStorage.getItem(key);}catch{return null;} }
function oldSessionDrafts() {
    const records=[];
    if(!isEditor())return records;
    try {
        for(let i=0;i<localStorage.length;i++) {
            const key=localStorage.key(i);
            if(key.startsWith("wizarcon_copa_draft_v2:")||key.startsWith(PENDING_STATE_KEY+":"+editor.uid+":recovery:")) {
                const raw=readRaw(key), record=readRecord(key);
                records.push({raw,record,account:key.startsWith(PENDING_STATE_KEY+":"+editor.uid+":recovery:")});
            }
        }
    }catch{}
    return records;
}
function renderRecoveredDrafts() {
    const panel=document.getElementById("recovered-session-drafts");
    panel.replaceChildren();
    for(const item of oldSessionDrafts()) {
        const p=document.createElement("p");
        p.textContent=item.account?"Borrador de esta cuenta conservado ante un conflicto entre pestañas.":"Borrador de una versión sin cuenta identificada; no se atribuye a esta cuenta.";
        const button=document.createElement("button");button.type="button";button.textContent="Descargar borrador conservado";
        button.onclick=()=>exportCopy(item.record?.state||{}, "pending",backupStatus,item.raw);
        panel.append(p,button);
    }
    panel.hidden=!panel.children.length;
}
function isEditor(session = editor) {
    return Boolean(session && session === editor && session.isCurrent() && receivedCup);
}

function canEdit() {
    return isEditor() && !draft?.blocked;
}

function beginEdit() {
    if (!canEdit()) return null;
    return { session: editor, state: JSON.stringify(db) };
}

function stillEditing(edit) {
    if (!canEdit() || editor !== edit.session) return false;
    if (JSON.stringify(db) === edit.state) return true;
    showStatus("La Copa cambió mientras confirmabas. Revisá los datos y volvé a intentarlo.", "warning");
    return false;
}

function renderAccess() {
    const allowed = isEditor();
    roleLabel.textContent = allowed ? "Modo edición" : "Solo lectura";
    roleLabel.classList.toggle("is-editor", allowed);
    conflictPanel.hidden = !(allowed && draft?.blocked);
    document.querySelectorAll("[data-editor-only]").forEach(el => {
        el.hidden = el.classList.contains("cup-backup") ? !allowed : !canEdit();
    });
    exportBackup.disabled = !allowed;
    document.getElementById("legacy-backup").hidden = !allowed || !readState(PENDING_STATE_KEY);
    renderRecoveredDrafts();
}

function renderCurrentState() {
    // Sin una lectura ni una copia guardada no hay resultados para compartir.
    for (const view of [vistaCopaEl, vistaHistorialCopasEl, vistaCeremoniaEl]) {
        view.hidden = !published;
    }
    db = normalizeState(canEdit() && draft ? draft.state : published);
    renderAccess();
    renderizarUI();
}

function setEditor(uid, isCurrent) {
    editor = uid ? { uid, isCurrent, key: PENDING_STATE_KEY + ":" + uid, expectedRaw:readRaw(PENDING_STATE_KEY+":"+uid) } : null;
    sending = null;
    draft = null;
    backupStatus.textContent = "";
    nuevaActividadEl.value = "";
    puntosInputEl.value = "10";
    if (editor) {
        const saved = readRecord(editor.key);
        if (knownState(saved?.state) && (knownState(saved?.base)||saved.base===null)) {
            draft = { base: saved.base, state: normalizeState(saved.state), blocked: Boolean(saved.blocked)||!saved.rawBase };
        }
    }
    renderCurrentState();
    updateSyncStatus();
    void syncPendingLocalChanges();
}

function exportCopy(state, syncStatus, status, original = undefined) {
    if (!isEditor() || !state) return;
    try {
        const backup = {
            format: "wizarcon-copa-backup", version: 1, exportedAt: new Date().toISOString(),
            syncStatus, state: normalizeState(state), original,
        };
        const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = "WizarCon-copa-" + syncStatus + "-" + backup.exportedAt.slice(0, 10) + ".json";
        document.body.append(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 30000);
        const message = syncStatus === "pending" ? "Copia de los cambios pendientes preparada." : "Archivo de la Copa preparado.";
        if (status === statusBannerEl) showStatus(message);
        else status.textContent = message;
    } catch {
        if (status === statusBannerEl) showStatus("No se pudo preparar la copia.", "error");
        else status.textContent = "No se pudo preparar la copia.";
    }
}

exportBackup.addEventListener("click", () => {
    const status = draft && !draft.blocked ? "pending" : connected ? "connected" : "local";
    exportCopy(db, status, backupStatus);
});
// Una versión anterior no registraba la identidad de quien editó. Nunca publicar esa copia.
document.getElementById("export-legacy").addEventListener("click", () => {
    if (isEditor()) exportCopy(readState(PENDING_STATE_KEY), "pending", backupStatus);
});
document.getElementById("export-draft").addEventListener("click", () => {
    if (draft?.blocked) exportCopy(draft.state, "pending", statusBannerEl);
});
document.getElementById("discard-draft").addEventListener("click", async () => {
    const previous = draft;
    if (!isEditor() || !previous?.blocked) return;
    if (!await window.PWADialogs.confirm("¿Descartar los cambios locales pendientes? Los puntos publicados se conservarán.")) return;
    if (!isEditor() || draft !== previous) return;
    clearDraft();
    renderCurrentState();
    updateSyncStatus();
});

function clearDraft() {
    const saved = readRecord(editor.key);
    if (saved && readRaw(editor.key)===editor.expectedRaw && sameCup(saved.state, draft.state)) {
        try {
            localStorage.removeItem(editor.key);
        } catch {
            showStatus("No se pudo limpiar la copia local de pendientes.", "warning");
        }
    }
    editor.expectedRaw=readRaw(editor.key);
    draft = null;
}

function updateSyncStatus() {
    if (draft && canEdit()) {
        if (draft.unsaved) {
            showStatus("No hay espacio para guardar los cambios. Mantené abierta la app y descargá una copia.", "error");
        } else if (connected && sending) {
            showStatus("Guardando cambios en la Copa…", "info");
        } else {
            showStatus("Cambios pendientes en este dispositivo. Se sincronizarán al recuperar la conexión y verificar el permiso.", "warning");
        }
    } else if (!connected) {
        showStatus(published ? "Sin conexión. Estás viendo la última copia guardada." : "Esperando los resultados de la Copa…", "warning");
    } else {
        clearStatus();
    }
}

function saveDraft() {
    if(readRaw(editor.key)!==editor.expectedRaw) {
        draft.blocked=true;
        // Otra pestaña de la misma cuenta escribió mientras editábamos.
        // No reemplazarla: conservar la rama conflictiva para exportación.
        editor.key=editor.key.split(":recovery:")[0]+":recovery:"+crypto.randomUUID();
        editor.expectedRaw=null;
    }
    draft.unsaved = !storeRecord(editor.key, { base: draft.base, rawBase:true, state: draft.state, blocked: draft.blocked });
    if(!draft.unsaved) editor.expectedRaw=readRaw(editor.key);
}

async function syncPendingLocalChanges() {
    if (!canEdit() || !draft || sending || !connected || !copaRef) return false;
    const session = editor;
    const pending = draft;
    sending = pending;
    updateSyncStatus();
    try {
        // La copia confirmada y la de trabajo se mantienen separadas, incluso
        // cuando llegan varios puntos mientras hay una escritura en curso.
        const target=desiredRemote(pending.base,pending.state);
        const fresh=await getRemote(copaRef);
        if(!isEditor(session)||!connected||sending!==pending)return false;
        if(fresh.val()!==null&&!knownState(fresh.val())) throw Error("Copa inválida");
        const result = await runTransaction(copaRef, current => {
            if (!isEditor(session) || !sameCup(current, pending.base)) return;
            return target;
        }, { applyLocally: false });
        if (!isEditor(session)) return false;
        const raw=result.snapshot.val();
        if((raw===null&&publishedRaw!==null)||(!knownState(raw)&&raw!==null)) {
            receivedCup=false;draft.blocked=true;saveDraft();renderCurrentState();
            showStatus("No se confirmó una Copa válida. Se preservaron la copia y los pendientes.","error");
            return false;
        }
        publishedRaw=raw;
        published = normalizeState(raw);
        storeRecord(LAST_SYNCED_STATE_KEY, { state: published });
        if (!result.committed && !sameCup(raw, target)) {
            draft.blocked = true;
            saveDraft();
            renderCurrentState();
            showStatus("No se reemplazaron los resultados publicados. Revisá los cambios pendientes.", "warning");
            return false;
        }
        if (pending === draft) {
            clearDraft();
        } else {
            draft.base = publishedRaw;
            saveDraft();
        }
        sending = null;
        updateSyncStatus();
        if (draft) return syncPendingLocalChanges();
        return true;
    } catch (error) {
        if (!isEditor(session)) return false;
        if (/permission.denied/i.test(error.code || error.message)) {
            draft.blocked = true;
            saveDraft();
            await endSession("Firebase rechazó la edición. Volviste al modo de lectura. Tus cambios no se publicaron.");
        } else {
            showStatus("No se confirmó el envío de los cambios. Descargá una copia o volvé a abrir la aplicación para reintentar.", "error");
        }
        return false;
    } finally {
        if (sending === pending) sending = null;
    }
}

async function guardarCambios() {
    if (!canEdit()) return false;
    draft = { state: normalizeState(db), base: draft ? draft.base : publishedRaw, blocked: false };
    saveDraft();
    if(draft.blocked)renderCurrentState();
    updateSyncStatus();
    return syncPendingLocalChanges();
}

function renderizarUI(selectedActivity = getSelectedActivity(), selectedHistoryActivity = getSelectedHistoryActivity()) {
    if (db.actividades.length === 0) {
        db.actividades = ["General"];
    }

    selectActividadEl.innerHTML = db.actividades
        .map((actividad) => `<option value="${escapeHtml(actividad)}">${escapeHtml(actividad)}</option>`)
        .join("");
    selectActividadEl.value = db.actividades.includes(selectedActivity) ? selectedActivity : db.actividades[0];

    listaActividadesEl.innerHTML = !canEdit() ? "" : db.actividades
        .map((actividad, index) => `
            <div class="act-item">
                <span>${escapeHtml(actividad)}</span>
                <button
                    class="btn-del"
                    onclick="borrarActividad(${index})"
                    ${db.actividades.length === 1 ? "disabled title=\"Debe quedar al menos una actividad\"" : ""}
                >
                    ✕
                </button>
            </div>
        `)
        .join("");

    const actividadesHistorial = [...new Set([
        ...db.actividades,
        ...db.historial.map((registro) => registro.actividad),
    ].filter(Boolean))];
    const filtroActivo = selectedHistoryActivity === ALL_ACTIVITIES_FILTER
        || actividadesHistorial.includes(selectedHistoryActivity)
        ? selectedHistoryActivity
        : ALL_ACTIVITIES_FILTER;

    filtroHistorialEl.innerHTML = `
        <option value="${ALL_ACTIVITIES_FILTER}">Todas las actividades</option>
        ${actividadesHistorial
            .map((actividad) => `<option value="${escapeHtml(actividad)}">${escapeHtml(actividad)}</option>`)
            .join("")}
    `;
    filtroHistorialEl.value = filtroActivo;

    const registrosHistorial = db.historial
        .map((registro, index) => ({ registro, index }))
        .filter(({ registro }) => filtroActivo === ALL_ACTIVITIES_FILTER || registro.actividad === filtroActivo);

    if (db.historial.length === 0) {
        historialEl.innerHTML = '<p class="movement-empty">No hay movimientos registrados.</p>';
    } else if (registrosHistorial.length === 0) {
        historialEl.innerHTML = '<p class="movement-empty">No hay movimientos para esta actividad.</p>';
    } else {
        historialEl.innerHTML = registrosHistorial
            .reverse()
            .map(({ registro, index }) => {
                const sign = registro.puntos > 0 ? "+" : "";
                const movementClass = registro.puntos > 0 ? "movement-positive" : "movement-negative";
                const fecha = formatHistoryDate(registro);

                return `
                    <div class="act-item" style="font-size: 0.85rem; padding: 10px;">
                        <div style="flex-grow: 1;">
                            <strong class="score-house" data-house="${escapeHtml(registro.casa)}">${escapeHtml(registro.casa)}</strong>:
                            <span class="${movementClass}">${sign}${registro.puntos} pts</span>
                            <br>
                            <span class="movement-meta">${escapeHtml(registro.actividad)} • ${escapeHtml(fecha)} • 🕒 ${escapeHtml(registro.hora)}</span>
                        </div>
                        ${canEdit() ? `<button class="btn-undo" onclick="deshacerMovimiento(${index})">↩ Deshacer</button>` : ""}
                    </div>
                `;
            })
            .join("");
    }

    const puntajesActuales = getScoreSnapshot();
    const leaderInfo = getLeaderInfo(puntajesActuales);
    const casasOrdenadas = [...HOUSE_ORDER].sort((a, b) => puntajesActuales[b] - puntajesActuales[a]);

    if (copaActualResumenEl) {
        copaActualResumenEl.textContent = buildCurrentCupSummary(leaderInfo);
        copaActualResumenEl.className = `winner-banner ${leaderInfo.winner ? `winner-${leaderInfo.winner.toLowerCase()}` : ""}`;
    }
    tablaPosicionesEl.innerHTML = `
        <tr><th>Casa</th><th style="text-align:right">Total</th></tr>
        ${casasOrdenadas.map((casa) => `
            <tr class="${leaderInfo.winner === casa ? "is-leading" : ""}">
                <td class="score-house" data-house="${escapeHtml(casa)}">${HOUSE_ICONS[casa]} ${escapeHtml(casa)}</td>
                <td style="text-align:right" class="total-pts">${puntajesActuales[casa]}</td>
            </tr>
        `).join("")}
    `;

    renderCupHistory();
    if (!vistaCeremoniaEl?.classList.contains("is-hidden")) {
        renderCeremony();
    }
    applyHouseTheme();

    HOUSE_ORDER.forEach((casa) => {
        document.getElementById(`base-${casa}`).value = db.bases[casa];
    });
}

window.mostrarHistorialCopas = () => {
    mostrarVista("historial-copas");
};

window.mostrarVistaPrincipal = () => {
    mostrarVista("copa");
};

window.seleccionarCopa = (cupNumber) => {
    const parsedCupNumber = Number.parseInt(cupNumber, 10);
    if (!Number.isInteger(parsedCupNumber)) {
        return;
    }

    selectedCupNumber = parsedCupNumber;
    renderCupHistory();
    detalleCopaEl?.scrollIntoView({ behavior: "smooth", block: "nearest" });
};

window.verCopaEnHistorial = (cupNumber) => {
    const parsedCupNumber = Number.parseInt(cupNumber, 10);
    if (Number.isInteger(parsedCupNumber)) {
        selectedCupNumber = parsedCupNumber;
    }

    mostrarVista("historial-copas");
};

function getCupByNumber(cupNumber) {
    const parsedCupNumber = Number.parseInt(cupNumber, 10);
    return getOrderedCups().find((copa) => copa.copa === parsedCupNumber) ?? null;
}

window.compartirTarjetaActual = async () => {
    await shareCard(getCurrentShareCardData());
};

window.descargarTarjetaActual = async () => {
    await downloadShareCard(getCurrentShareCardData());
};

window.compartirTarjetaHistorial = async () => {
    const card = getHistoryShareCardData();
    if (!card.stats.orderedCups.length) {
        showStatus("No hay copas finalizadas para compartir.", "warning");
        return;
    }
    await shareCard(card);
};

window.descargarTarjetaHistorial = async () => {
    const card = getHistoryShareCardData();
    if (!card.stats.orderedCups.length) {
        showStatus("No hay copas finalizadas para descargar.", "warning");
        return;
    }
    await downloadShareCard(card);
};

window.compartirTarjetaCopa = async (cupNumber) => {
    const copa = getCupByNumber(cupNumber);
    if (!copa) {
        showStatus("No se encontró esa copa para compartir.", "warning");
        return;
    }

    await shareCard(getCupShareCardData(copa));
};

window.descargarTarjetaCopa = async (cupNumber) => {
    const copa = getCupByNumber(cupNumber);
    if (!copa) {
        showStatus("No se encontró esa copa para descargar.", "warning");
        return;
    }

    await downloadShareCard(getCupShareCardData(copa));
};

window.registrarPuntos = async (casa) => {
    if (!canEdit()) return;
    if (!HOUSE_ORDER.includes(casa)) {
        return;
    }

    const puntos = Number.parseInt(puntosInputEl.value, 10) || 0;
    if (puntos === 0) {
        showStatus("Ingresá un número distinto de 0 para registrar puntos.", "warning");
        return;
    }

    const actividad = getSelectedActivity();
    const ahora = new Date();
    db.puntosEvento[casa] += puntos;
    db.historial.push({
        casa,
        puntos,
        actividad,
        fecha: ahora.toLocaleDateString("es-AR", {
            day: "2-digit",
            month: "2-digit",
            year: "numeric",
        }),
        fechaISO: ahora.toISOString(),
        hora: ahora.toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit" }),
    });

    renderizarUI(actividad);
    await guardarCambios();
};

window.deshacerMovimiento = async (index) => {
    const edit = beginEdit();
    if (!edit) return;
    const registro = db.historial[index];
    if (!registro) {
        return;
    }

    if (!await window.PWADialogs.confirm("¿Estás seguro de deshacer este movimiento?")) {
        return;
    }

    if (!stillEditing(edit)) return;
    db.puntosEvento[registro.casa] -= registro.puntos;
    db.historial.splice(index, 1);

    renderizarUI();
    await guardarCambios();
};

window.actualizarBases = async () => {
    if (!canEdit()) return;
    HOUSE_ORDER.forEach((casa) => {
        db.bases[casa] = Number.parseInt(document.getElementById(`base-${casa}`).value, 10) || 0;
    });

    renderizarUI();
    await guardarCambios();
};

window.crearActividad = async () => {
    if (!canEdit()) return;
    const nombre = nuevaActividadEl.value.trim();

    if (!nombre) {
        showStatus("Escribí un nombre para la actividad.", "warning");
        return;
    }

    if (db.actividades.some((actividad) => actividad.toLowerCase() === nombre.toLowerCase())) {
        showStatus("Esa actividad ya existe.", "warning");
        return;
    }

    db.actividades.push(nombre);
    nuevaActividadEl.value = "";

    renderizarUI(nombre);
    await guardarCambios();
};

window.borrarActividad = async (index) => {
    if (!canEdit()) return;
    if (db.actividades.length === 1) {
        showStatus("Debe quedar al menos una actividad activa.", "warning");
        return;
    }

    db.actividades.splice(index, 1);
    const nextActivity = db.actividades[Math.max(0, index - 1)] ?? db.actividades[0];

    renderizarUI(nextActivity);
    await guardarCambios();
};

window.finalizarCopa = async () => {
    const edit = beginEdit();
    if (!edit) return;
    const puntajesFinales = getScoreSnapshot();
    const leaderInfo = getLeaderInfo(puntajesFinales);

    if (!leaderInfo.hasPoints) {
        showStatus("Cargá puntos antes de finalizar la copa.", "warning");
        return;
    }

    if (!leaderInfo.winner) {
        showStatus(`Hay empate en la punta: ${formatHouseList(leaderInfo.leaders)}. Definí un ganador antes de cerrar.`, "warning");
        return;
    }

    const anioIngresado = await window.PWADialogs.prompt("Año de la copa (por ejemplo 2026 o 2026-2027):", String(new Date().getFullYear()));
    if (anioIngresado === null) {
        return;
    }

    const anio = anioIngresado.trim();
    if (!anio) {
        showStatus("Ingresá un año para finalizar la copa.", "warning");
        return;
    }

    if (!/^\d{4}(?:-\d{4})?$/.test(anio)
        && !await window.PWADialogs.confirm("El año no tiene el formato habitual. ¿Guardar igual?")) {
        return;
    }

    if (db.copas.some((copa) => copa.anio.toLowerCase() === anio.toLowerCase())
        && !await window.PWADialogs.confirm("Ya existe una copa con ese año. ¿Agregar otra igual?")) {
        return;
    }

    const numeroCopa = getNextCupNumber();
    if (!await window.PWADialogs.confirm(`¿Finalizar Copa ${numeroCopa} (${anio}) con ${leaderInfo.winner} como ganador?`)) {
        return;
    }

    if (!stillEditing(edit)) return;
    const nuevaCopa = {
        copa: numeroCopa,
        anio,
        ganador: leaderInfo.winner,
        puntajesFinales,
        bases: cloneScores(db.bases),
        puntosEvento: cloneScores(db.puntosEvento),
        actividades: [...db.actividades],
        historial: db.historial.map((registro) => ({ ...registro })),
        fechaFinalizacion: new Date().toISOString(),
    };
    const actividadesActuales = db.actividades.length > 0 ? [...db.actividades] : ["General"];

    db.copas = getOrderedCups([...db.copas, nuevaCopa]);
    db.bases = createZeroScores();
    db.puntosEvento = createZeroScores();
    db.historial = [];
    db.actividades = actividadesActuales;
    selectedCupNumber = numeroCopa;
    ceremonyCupNumber = numeroCopa;

    renderizarUI();
    if (await guardarCambios() && isEditor(edit.session)) {
        mostrarVista("ceremonia");
        showStatus(`Copa ${numeroCopa} finalizada: ${leaderInfo.winner} (${anio}).`, "info");
    }
};

window.resetearTodo = async () => {
    const edit = beginEdit();
    if (!edit) return;
    if (!await window.PWADialogs.confirm("¿Reiniciar la copa actual? Esto borrará puntos, actividades y movimientos sin tocar el historial de copas.")) {
        return;
    }

    if (!stillEditing(edit)) return;
    const copasArchivadas = db.copas;
    db = createDefaultState();
    db.copas = copasArchivadas;
    renderizarUI();
    await guardarCambios();
};

nuevaActividadEl.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
        event.preventDefault();
        window.crearActividad();
    }
});

filtroHistorialEl.addEventListener("change", () => {
    renderizarUI(getSelectedActivity(), getSelectedHistoryActivity());
});

window.addEventListener("popstate", mostrarVistaDesdeUrl);
window.addEventListener("hashchange", mostrarVistaDesdeUrl);
mostrarVistaDesdeUrl();

renderCurrentState();
if (published) hideLoadingOverlay();
updateSyncStatus();

const loadingTimer = setTimeout(() => {
    hideLoadingOverlay();
    if (!receivedCup && !published) showStatus("Todavía no hay una copia de la Copa. Revisá la conexión para cargar los resultados.", "warning");
}, 8000);

async function connectCup() {
    try {
        const [{ initializeApp }, database] = await Promise.all([
            import("https://www.gstatic.com/firebasejs/10.7.1/firebase-app.js"),
            import("https://www.gstatic.com/firebasejs/10.7.1/firebase-database.js"),
        ]);
        const { getDatabase, onValue, ref } = database;
        runTransaction = database.runTransaction;
        getRemote=database.get;
        const app = initializeApp(firebaseConfig);
        const session = await initializeEditor(app);
        const cloud = getDatabase(app);
        copaRef = ref(cloud, "wizarcon_copa");

        onValue(ref(cloud, ".info/connected"), (snapshot) => {
            connected = snapshot.val() === true;
            updateSyncStatus();
            if (connected) void syncPendingLocalChanges();
        });

        onValue(copaRef, (snapshot) => {
            clearTimeout(loadingTimer);
            const raw=snapshot.val();
            if((raw===null&&published!==null)||(!knownState(raw)&&raw!==null)) {
                receivedCup=false;renderCurrentState();hideLoadingOverlay();
                showStatus("No se confirmó una Copa válida. Se conserva la última copia.","error");
                return;
            }
            receivedCup = true;
            publishedRaw=raw;
            published = normalizeState(raw);
            // Una visita de lectura nunca inicializa ni reescribe la base.
            const saved = storeRecord(LAST_SYNCED_STATE_KEY, { state: published });
            if (!sending) renderCurrentState();
            hideLoadingOverlay();
            updateSyncStatus();
            if (!saved) showStatus("No se pudo guardar una copia para consultar sin conexión.", "warning");
            void syncPendingLocalChanges();
        }, () => {
            clearTimeout(loadingTimer);
            receivedCup = false;
            renderCurrentState();
            hideLoadingOverlay();
            showStatus("No se pudo leer la Copa en Firebase. La edición está bloqueada.", "error");
        });

        if (session) {
            endSession = setupEditor(session, (uid, onValueChanged, onError) =>
                onValue(ref(cloud, "wizarcon_editores/" + uid), onValueChanged, onError), setEditor, showStatus);
        }
    } catch {
        clearTimeout(loadingTimer);
        hideLoadingOverlay();
        setEditor(null);
        const message = "No se pudo conectar con Firebase. Volvé a abrir la app con internet.";
        document.getElementById("editor-feedback").textContent = message;
        showStatus(message, "error");
    }
}

void connectCup();

window.addEventListener("offline", () => {
    connected = false;
    updateSyncStatus();
});
window.addEventListener("online", () => {
    if (!copaRef) void connectCup();
});

if ("serviceWorker" in navigator && window.isSecureContext) {
    window.addEventListener("load", async () => {
        try {
            await navigator.serviceWorker.register("./sw.js");
        } catch (error) {
            console.warn("No se pudo registrar el service worker.", error);
        }
    });
}
