import { timelockDecrypt } from "tlock-js";
import { calendarDate, opensAt, openingLabel, quicknet, timezone, totalDays } from "./horario.js";
import sealedSurprises from "./sorpresas-cifradas.json";

const fullDate = new Intl.DateTimeFormat("es-AR", {
  timeZone: "UTC", day: "numeric", month: "long"
});
const argentinaDate = new Intl.DateTimeFormat("sv-SE", {
  timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit"
});

const redeemedDates = new Set(["2026-11-29", "2026-12-01", "2026-12-04", "2026-12-06", "2026-12-07", "2026-12-12"]);

const days = Array.from({ length: totalDays }, (_, index) => {
  const date = calendarDate(index);
  return {
    key: date.toISOString().slice(0, 10),
    number: date.getUTCDate(),
    month: date.getUTCMonth() === 10 ? "nov" : "dic",
    label: fullDate.format(date),
    cutoff: opensAt(index),
    sealed: sealedSurprises[index]
  };
});

const get = (id) => document.getElementById(id);
const hero = get("hoy");
const grid = get("grilla");
const dialog = get("sorpresa");
const title = get("sorpresa-titulo");
const details = get("sorpresa-texto");
const action = get("sorpresa-accion");
const messageBox = get("mensaje");
const messageLabel = get("mensaje-label");
const notice = get("aviso");
let currentDate = "";
const released = new Map();
const network = quicknet();
let eligibleCount = 0;
let checking = false;
let nextRetry = 0;
let selectedDay = null;
let selectedMessage = "";

function makeCalendar() {
  const heroDay = days.find((day) => day.key === currentDate)
    ?? (currentDate < days[0].key ? days[0] : days.at(-1));
  const available = days.filter((day) => isReleased(day)).length;

  get("numero-hoy").textContent = heroDay.number;
  get("etiqueta-hoy").textContent = heroDay.key === currentDate && isReleased(heroDay)
    ? "Tocá para abrir la sorpresa de hoy"
    : currentDate < days[0].key
      ? "Empezamos el " + heroDay.label
      : heroDay.key === currentDate
        ? "La sorpresa de hoy se abre a las " + openingLabel
        : "Volvé a abrir tu sorpresa de Navidad";
  hero.dataset.date = heroDay.key;
  hero.setAttribute("aria-label", "Abrir " + heroDay.label);
  hero.hidden = false;
  get("progreso").textContent = available + " de " + days.length + (available === 1 ? " disponible" : " disponibles");

  const previousFocus = grid.contains(document.activeElement) ? document.activeElement.dataset.date : null;
  grid.replaceChildren(...days.map(makeDoor));
  if (previousFocus) {
    grid.querySelector('[data-date="' + previousFocus + '"]')?.focus();
  }
}

function makeDoor(day) {
  const unlocked = isReleased(day);
  const used = unlocked && redeemedDates.has(day.key);
  const button = document.createElement("button");
  button.type = "button";
  button.className = unlocked ? "door is-open" : "door";
  button.dataset.date = day.key;
  const status = used ? ", usado" : (unlocked ? ", disponible" : ", bloqueado");
  button.setAttribute("aria-label", day.label + status);
  if (day.key === currentDate) button.setAttribute("aria-current", "date");
  button.innerHTML =
    '<span class="mini" aria-hidden="true">' +
    '<img src="calendario.png" alt="" width="418" height="381">' +
    '<span class="paper"></span></span><span class="month" aria-hidden="true"></span>' +
    (unlocked ? "" : '<span class="lock" aria-hidden="true"></span>');
  button.querySelector(".paper").textContent = day.number;
  button.querySelector(".month").textContent = used ? day.month + " · Usado" : day.month;
  return button;
}

function isReleased(day) {
  return Date.now() >= day.cutoff && released.has(day.key);
}

function storeSurprise(day, entry) {
  if (Date.now() < day.cutoff || !Array.isArray(entry) || typeof entry[0] !== "string") return false;
  if (released.has(day.key)) return false;
  released.set(day.key, entry);
  return true;
}

async function loadPublished() {
  try {
    const response = await fetch("sorpresas.json", {
      cache: "no-cache",
      signal: AbortSignal.timeout(2500)
    });
    if (!response.ok) return;
    const entries = await response.json();
    for (const day of days) storeSurprise(day, entries[day.key]);
  } catch {
    // El respaldo de GitHub puede seguir en publicación.
  }
}

async function loadReleased() {
  if (checking || Date.now() < nextRetry) return;
  checking = true;
  const before = released.size;

  try {
    // GitHub evita consultas a la red para los premios ya publicados.
    const published = loadPublished();
    if (before === 0) await published;

    const missing = days.filter((day) => day.cutoff <= Date.now() && !released.has(day.key));
    await Promise.allSettled(missing.map(async (day) => {
      const plaintext = await timelockDecrypt(day.sealed, network);
      storeSurprise(day, JSON.parse(plaintext.toString("utf8")));
    }));
    await published;
    if (released.size !== before) {
      makeCalendar();
      if (dialog.open && selectedDay && isReleased(selectedDay) && title.dataset.state !== "available") {
        showDay(selectedDay);
      }
    }
  } finally {
    checking = false;
    nextRetry = Date.now() + 5000;
  }
}

function refreshDate() {
  const today = argentinaDate.format(new Date());
  const count = days.filter((day) => Date.now() >= day.cutoff).length;
  if (currentDate !== today || eligibleCount !== count) {
    currentDate = today;
    eligibleCount = count;
    nextRetry = 0;
    makeCalendar();
  }
  if (count > released.size) void loadReleased();
}

function openDay(key) {
  refreshDate();
  const day = days.find((entry) => entry.key === key);
  if (!day) return;

  selectedDay = day;
  showDay(day);
  dialog.showModal();
}

function showDay(day) {
  const unlocked = isReleased(day);
  const used = unlocked && redeemedDates.has(day.key);
  const [gift, description, message, activity] = unlocked ? released.get(day.key) : [];
  const awaitingPublication = !unlocked && Date.now() >= day.cutoff;
  const finalGift = unlocked && day === days.at(-1);
  get("sorpresa-fecha").textContent = used ? day.label + " · Cupón usado" : day.label;
  get("sorpresa-fecha").hidden = finalGift;
  title.dataset.state = unlocked ? "available" : "locked";
  title.textContent = unlocked ? gift : "Todavía falta un poquito";
  details.textContent = unlocked
    ? (description ?? "")
    : awaitingPublication
      ? "Estamos abriendo la ventanita. Se va a actualizar sola."
      : "Esta ventanita se abre el " + day.label + " a las " + openingLabel + ", hora argentina.";
  details.hidden = !details.textContent;
  selectedMessage = used ? "" : (message ?? "");
  action.hidden = !selectedMessage;
  get("indicacion").textContent = message && !activity
    ? "Guardalo y canjealo una vez por chat. Podés mandarme una captura o copiar este mensaje."
    : "Copiá el mensaje y mandámelo por nuestro chat.";
  notice.textContent = "";
  messageBox.hidden = true;
  messageLabel.hidden = true;
}

hero.addEventListener("click", () => {
  refreshDate();
  openDay(hero.dataset.date);
});
grid.addEventListener("click", (event) => {
  const door = event.target.closest("button[data-date]");
  if (door) openDay(door.dataset.date);
});
dialog.querySelector(".close").addEventListener("click", () => dialog.close());
get("copiar").addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(selectedMessage);
    notice.textContent = "Mensaje copiado. Pegalo en nuestro chat 💛";
  } catch {
    messageBox.hidden = false;
    messageLabel.hidden = false;
    messageBox.value = selectedMessage;
    messageBox.focus();
    messageBox.select();
  }
});

refreshDate();
window.setInterval(refreshDate, 1000);
window.addEventListener("pageshow", refreshDate);
document.addEventListener("visibilitychange", refreshDate);
