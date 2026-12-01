import {
  NAME,
  ZIP,
  LINKS,
  BACKGROUND_IMAGE,
  BACKGROUND_IMAGE_OPACITY,
  CALENDAR_EMBED_URL,
  CALENDAR_THEME,
  CALENDAR_INVERT_COLORS,
  IDLE_MS,
  DRIFT_AMPLITUDE_PX,
} from './config.js';

const greetingEl = document.getElementById('greeting');
const linksEl = document.getElementById('links');
const weatherEl = document.getElementById('weather');
const bgEl = document.getElementById('bg');
const contentEl = document.getElementById('content');
const dimEl = document.getElementById('screensaver-dim');
const calendarSection = document.getElementById('calendar-section');
const calendarIframe = document.getElementById('calendar-iframe');

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function getGreetingPhrase() {
  const hour = new Date().getHours();
  if (hour >= 5 && hour <= 11) return 'Good Morning';
  if (hour >= 12 && hour <= 16) return 'Good Afternoon';
  if (hour >= 17 && hour <= 20) return 'Good Evening';
  return 'Good Night';
}

function updateGreeting() {
  greetingEl.textContent = `${getGreetingPhrase()}, ${NAME}`;
}

function renderLinks() {
  linksEl.replaceChildren();
  for (const { label, href } of LINKS) {
    const a = document.createElement('a');
    a.className = 'app-btn';
    a.href = href;
    a.textContent = label;
    linksEl.appendChild(a);
  }
}

function weatherIcon(code) {
  if (code === 0) return '☀️';
  if (code <= 3) return '⛅';
  if (code <= 48) return '🌫️';
  if (code <= 57) return '🌦️';
  if (code <= 67) return '🌧️';
  if (code <= 77) return '🌨️';
  if (code <= 82) return '🌧️';
  if (code <= 86) return '🌨️';
  if (code <= 99) return '⛈️';
  return '🌡️';
}

function formatDay(isoDate) {
  const d = new Date(isoDate + 'T12:00:00');
  const today = new Date();
  const isToday =
    d.getFullYear() === today.getFullYear() &&
    d.getMonth() === today.getMonth() &&
    d.getDate() === today.getDate();
  if (isToday) return 'Today';
  return d.toLocaleDateString(undefined, { weekday: 'short' });
}

async function loadWeather() {
  weatherEl.replaceChildren();
  const status = document.createElement('p');
  status.className = 'weather-status';
  status.id = 'weather-status';
  status.textContent = 'Loading weather…';
  weatherEl.appendChild(status);

  try {
    const geoUrl = new URL('https://geocoding-api.open-meteo.com/v1/search');
    geoUrl.searchParams.set('name', ZIP);
    geoUrl.searchParams.set('country', 'US');
    geoUrl.searchParams.set('count', '1');

    const geoRes = await fetch(geoUrl);
    if (!geoRes.ok) throw new Error('Geocoding failed');
    const geoData = await geoRes.json();
    const place = geoData.results?.[0];
    if (!place) throw new Error('ZIP not found');

    const forecastUrl = new URL('https://api.open-meteo.com/v1/forecast');
    forecastUrl.searchParams.set('latitude', String(place.latitude));
    forecastUrl.searchParams.set('longitude', String(place.longitude));
    forecastUrl.searchParams.set(
      'daily',
      'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max',
    );
    forecastUrl.searchParams.set('temperature_unit', 'fahrenheit');
    forecastUrl.searchParams.set('timezone', 'America/New_York');
    forecastUrl.searchParams.set('forecast_days', '7');

    const forecastRes = await fetch(forecastUrl);
    if (!forecastRes.ok) throw new Error('Forecast failed');
    const forecast = await forecastRes.json();
    const daily = forecast.daily;

    weatherEl.replaceChildren();

    const loc = document.createElement('p');
    loc.className = 'weather-location';
    loc.textContent = `${place.name}${place.admin1 ? `, ${place.admin1}` : ''} (${ZIP})`;
    weatherEl.appendChild(loc);

    const grid = document.createElement('div');
    grid.className = 'weather-days';

    for (let i = 0; i < daily.time.length; i++) {
      const day = document.createElement('div');
      day.className = 'weather-day';

      const name = document.createElement('p');
      name.className = 'day-name';
      name.textContent = formatDay(daily.time[i]);

      const icon = document.createElement('p');
      icon.className = 'icon';
      icon.textContent = weatherIcon(daily.weather_code[i]);

      const temps = document.createElement('p');
      temps.className = 'temps';
      const max = Math.round(daily.temperature_2m_max[i]);
      const min = Math.round(daily.temperature_2m_min[i]);
      temps.innerHTML = `<span class="high">${max}°</span> <span class="low">${min}°</span>`;

      day.append(name, icon, temps);

      const precip = daily.precipitation_probability_max[i];
      if (precip != null && precip > 0) {
        const precipEl = document.createElement('p');
        precipEl.className = 'precip';
        precipEl.textContent = `${precip}% rain`;
        day.appendChild(precipEl);
      }

      grid.appendChild(day);
    }

    weatherEl.appendChild(grid);
  } catch (err) {
    weatherEl.replaceChildren();
    const status = document.createElement('p');
    status.className = 'weather-status';
    status.textContent = 'Could not load weather.';
    const retry = document.createElement('button');
    retry.type = 'button';
    retry.className = 'weather-retry';
    retry.textContent = 'Retry';
    retry.addEventListener('click', () => loadWeather());
    weatherEl.append(status, retry);
    console.warn(err);
  }
}

function applyBackground() {
  if (!BACKGROUND_IMAGE) return;

  const opacity = Math.min(1, Math.max(0, BACKGROUND_IMAGE_OPACITY));
  const gradient =
    'linear-gradient(135deg, #1a0a2e 0%, #2d1b4e 25%, #4c2a85 55%, #6b3fa0 78%, #8b5cf6 100%)';
  bgEl.style.backgroundImage = `linear-gradient(rgba(15,5,30,${1 - opacity}), rgba(15,5,30,${1 - opacity})), url("${BACKGROUND_IMAGE}"), ${gradient}`;
  bgEl.style.backgroundSize = 'cover';
  bgEl.style.backgroundPosition = 'center';
}

function buildCalendarEmbedUrl(baseUrl) {
  const url = new URL(baseUrl.trim());
  for (const [key, value] of Object.entries(CALENDAR_THEME ?? {})) {
    if (value == null || value === '') continue;
    const param =
      key === 'bgcolor' ? `#${String(value).replace(/^#/, '')}` : String(value);
    url.searchParams.set(key, param);
  }
  return url.toString();
}

function setupCalendar() {
  if (!CALENDAR_EMBED_URL?.trim()) {
    calendarSection.classList.add('hidden');
    return;
  }
  calendarSection.classList.remove('hidden');
  calendarIframe.src = buildCalendarEmbedUrl(CALENDAR_EMBED_URL);
  calendarIframe.classList.toggle('calendar-iframe--invert', Boolean(CALENDAR_INVERT_COLORS));
}

// --- Idle screensaver: drift + breathing dim ---

let idle = false;
let lastActivity = Date.now();
let dimTarget = 0;
let dimCurrent = 0;
let driftX = 0;
let driftY = 0;
let driftAngle = 0;
let wakeEasing = false;
let rafId = null;

const DIM_MIN = 0.08;
const DIM_MAX = reducedMotion ? 0.15 : 0.32;
const DIM_BREATH_PERIOD_MS = 12000;
const DRIFT_PERIOD_MS = reducedMotion ? 0 : 180000;

function markActivity() {
  lastActivity = Date.now();
  if (idle) {
    idle = false;
    wakeEasing = true;
    dimTarget = 0;
    dimEl.classList.remove('active');
  }
}

function onActivity() {
  markActivity();
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function tick(now) {
  const timeSinceActivity = Date.now() - lastActivity;
  if (!idle && timeSinceActivity >= IDLE_MS) {
    idle = true;
    wakeEasing = false;
    dimEl.classList.add('active');
  }

  if (idle && !wakeEasing) {
    const breath = (Math.sin((now / DIM_BREATH_PERIOD_MS) * Math.PI * 2) + 1) / 2;
    dimTarget = lerp(DIM_MIN, DIM_MAX, breath);

    if (DRIFT_PERIOD_MS > 0) {
      driftAngle += (Math.PI * 2) / (DRIFT_PERIOD_MS / 16.67);
      driftX = Math.cos(driftAngle) * DRIFT_AMPLITUDE_PX;
      driftY = Math.sin(driftAngle * 0.85) * DRIFT_AMPLITUDE_PX * 0.7;
      contentEl.style.transform = `translate(${driftX.toFixed(2)}px, ${driftY.toFixed(2)}px)`;
    }
  } else {
    const ease = wakeEasing ? 0.045 : 0.08;
    driftX = lerp(driftX, 0, ease);
    driftY = lerp(driftY, 0, ease);
    if (Math.abs(driftX) < 0.05 && Math.abs(driftY) < 0.05) {
      driftX = 0;
      driftY = 0;
      wakeEasing = false;
    }
    contentEl.style.transform =
      driftX || driftY ? `translate(${driftX}px, ${driftY}px)` : '';
    dimTarget = 0;
  }

  dimCurrent = lerp(dimCurrent, dimTarget, idle ? 0.02 : 0.06);
  dimEl.style.opacity = String(dimCurrent);

  rafId = requestAnimationFrame(tick);
}

function startScreensaver() {
  ['mousemove', 'mousedown', 'keydown', 'touchstart', 'scroll', 'wheel'].forEach((ev) => {
    document.addEventListener(ev, onActivity, { passive: true });
  });
  rafId = requestAnimationFrame(tick);
}

updateGreeting();
setInterval(updateGreeting, 60_000);
renderLinks();
applyBackground();
setupCalendar();
loadWeather();
startScreensaver();