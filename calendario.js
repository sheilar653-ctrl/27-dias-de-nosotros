"use strict";

const timezone = "America/Argentina/Buenos_Aires";
const fullDate = new Intl.DateTimeFormat("es-AR", {
  timeZone: "UTC", day: "numeric", month: "long"
});
const argentinaDate = new Intl.DateTimeFormat("sv-SE", {
  timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit"
});

const days = Array.from({ length: 27 }, (_, index) => {
  const date = new Date(Date.UTC(2026, 10, 29 + index));
  return {
    key: date.toISOString().slice(0, 10),
    number: date.getUTCDate(),
    month: date.getUTCMonth() === 10 ? "nov" : "dic",
    label: fullDate.format(date),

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
let released = Object.create(null);
let selectedMessage = "";

function makeCalendar() {
  const heroDay = days.find((day) => day.key === currentDate)
    ?? (currentDate < days[0].key ? days[0] : days.at(-1));
  const available = days.filter((day) => isReleased(day.key)).length;

  get("numero-hoy").textContent = heroDay.number;
  get("etiqueta-hoy").textContent = heroDay.key === currentDate
    ? "Tocá para abrir la sorpresa de hoy"
    : currentDate < days[0].key
      ? "Empezamos el " + heroDay.label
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
  const unlocked = isReleased(day.key);
  const button = document.createElement("button");
  button.type = "button";
  button.className = unlocked ? "door is-open" : "door";
  button.dataset.date = day.key;
  button.setAttribute("aria-label", day.label + (unlocked ? ", disponible" : ", bloqueado"));
  if (day.key === currentDate) button.setAttribute("aria-current", "date");
  button.innerHTML =
    '<span class="mini" aria-hidden="true">' +
    '<img src="calendario.png" alt="" width="418" height="381">' +
    '<span class="paper"></span></span><span class="month" aria-hidden="true"></span>' +
    (unlocked ? "" : '<span class="lock" aria-hidden="true"></span>');
  button.querySelector(".paper").textContent = day.number;
  button.querySelector(".month").textContent = day.month;
  return button;
}

function isReleased(key) {
  return key <= currentDate && Object.hasOwn(released, key);
}

async function loadReleased() {
  try {
    const response = await fetch("sorpresas.json", { cache: "no-cache" });
    if (!response.ok) return;
    const incoming = await response.json();
    if (Object.keys(incoming).length !== Object.keys(released).length) {
      released = incoming;
      makeCalendar();
    }
  } catch {
    // Conserva las sorpresas ya cargadas hasta que vuelva la conexión.
  }
}

function refreshDate() {
  const today = argentinaDate.format(new Date());
  if (currentDate !== today) {
    currentDate = today;
    makeCalendar();
    void loadReleased();
  }
}

function openDay(key) {
  refreshDate();
  const day = days.find((entry) => entry.key === key);
  if (!day) return;

  const unlocked = isReleased(key);
  const [gift, description, message, activity] = unlocked ? released[key] : [];
  const awaitingPublication = !unlocked && key <= currentDate;
  const finalGift = unlocked && day === days.at(-1);
  get("sorpresa-fecha").textContent = day.label;
  get("sorpresa-fecha").hidden = finalGift;
  title.textContent = unlocked ? gift : "Todavía falta un poquito";
  details.textContent = unlocked
    ? (description ?? "")
    : awaitingPublication
      ? "La sorpresa de hoy se está preparando. Probá en unos minutos."
      : "Esta ventanita se abre el " + day.label + ".";
  details.hidden = !details.textContent;
  selectedMessage = message ?? "";
  action.hidden = !selectedMessage;
  get("indicacion").textContent = message && !activity
    ? "Guardalo y canjealo una vez por chat. Podés mandarme una captura o copiar este mensaje."
    : "Copiá el mensaje y mandámelo por nuestro chat.";
  notice.textContent = "";
  messageBox.hidden = true;
  messageLabel.hidden = true;
  dialog.showModal();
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
window.setInterval(loadReleased, 60000);
window.addEventListener("pageshow", refreshDate);
document.addEventListener("visibilitychange", refreshDate);
