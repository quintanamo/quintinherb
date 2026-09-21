const DEFAULT_DURATION_MINUTES = 20;
const STORAGE_KEY = "timer-state";

const display = document.querySelector("#timer-display");
const startButton = document.querySelector("#start-button");
const settingsButton = document.querySelector("#settings-button");
const modal = document.querySelector("#settings-modal");
const closeButton = document.querySelector("#close-button");
const form = document.querySelector("#settings-form");
const durationInput = document.querySelector("#duration-input");
const formError = document.querySelector("#form-error");
const stopButton = document.querySelector("#stop-button");
const resetButton = document.querySelector("#reset-button");

let durationMinutes = DEFAULT_DURATION_MINUTES;
let endTime = null;
let remainingMilliseconds = null;
let intervalId = null;

function readState() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY));
  } catch {
    return null;
  }
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify({
    durationMinutes,
    endTime,
    remainingMilliseconds
  }));
}

function clearActiveTimer() {
  endTime = null;
  remainingMilliseconds = null;
  localStorage.removeItem(STORAGE_KEY);
  stopUpdating();
  startButton.hidden = false;
  startButton.textContent = "Start";
}

function stopUpdating() {
  if (intervalId !== null) {
    window.clearInterval(intervalId);
    intervalId = null;
  }
}

function formatTime(totalSeconds) {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

function updateDisplay() {
  if (endTime === null) {
    const pausedSeconds = remainingMilliseconds === null
      ? durationMinutes * 60
      : Math.ceil(remainingMilliseconds / 1000);
    display.textContent = formatTime(pausedSeconds);
    return;
  }

  const remainingSeconds = Math.max(0, Math.ceil((endTime - Date.now()) / 1000));
  display.textContent = formatTime(remainingSeconds);

  if (remainingSeconds === 0) {
    clearActiveTimer();
  }
}

function startTimer() {
  const durationMilliseconds = remainingMilliseconds === null
    ? durationMinutes * 60 * 1000
    : remainingMilliseconds;

  endTime = Date.now() + durationMilliseconds;
  remainingMilliseconds = null;
  saveState();
  startButton.hidden = true;
  startButton.textContent = "Start";
  updateDisplay();
  stopUpdating();
  intervalId = window.setInterval(updateDisplay, 250);
}

function pauseTimer() {
  if (endTime === null) {
    closeModal();
    return;
  }

  remainingMilliseconds = Math.max(0, endTime - Date.now());

  if (remainingMilliseconds === 0) {
    clearActiveTimer();
  } else {
    endTime = null;
    saveState();
    stopUpdating();
    startButton.hidden = false;
    startButton.textContent = "Resume";
  }

  updateDisplay();
  closeModal();
}

function openModal() {
  durationInput.value = durationMinutes;
  formError.textContent = "";
  modal.hidden = false;
  durationInput.focus();
}

function closeModal() {
  modal.hidden = true;
}

function resetTimer() {
  durationMinutes = DEFAULT_DURATION_MINUTES;
  clearActiveTimer();
  updateDisplay();
  closeModal();
}

function restoreState() {
  const savedState = readState();

  if (!savedState || !Number.isFinite(savedState.durationMinutes)) {
    updateDisplay();
    return;
  }

  durationMinutes = Math.max(1, savedState.durationMinutes);
  endTime = Number.isFinite(savedState.endTime) ? savedState.endTime : null;
  remainingMilliseconds = Number.isFinite(savedState.remainingMilliseconds)
    ? savedState.remainingMilliseconds
    : null;

  if (endTime !== null && endTime > Date.now()) {
    startButton.hidden = true;
    updateDisplay();
    intervalId = window.setInterval(updateDisplay, 250);
  } else if (endTime !== null) {
    clearActiveTimer();
    updateDisplay();
  } else if (remainingMilliseconds !== null && remainingMilliseconds > 0) {
    startButton.textContent = "Resume";
    updateDisplay();
  } else {
    updateDisplay();
  }
}

startButton.addEventListener("click", startTimer);
settingsButton.addEventListener("click", openModal);
closeButton.addEventListener("click", closeModal);
stopButton.addEventListener("click", () => {
  pauseTimer();
});
resetButton.addEventListener("click", resetTimer);

modal.addEventListener("click", (event) => {
  if (event.target === modal) {
    closeModal();
  }
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && !modal.hidden) {
    closeModal();
  }
});

form.addEventListener("submit", (event) => {
  event.preventDefault();
  const newDuration = Number(durationInput.value);

  if (!Number.isInteger(newDuration) || newDuration < 1) {
    formError.textContent = "Enter a whole number of at least 1 minute.";
    durationInput.focus();
    return;
  }

  durationMinutes = newDuration;
  clearActiveTimer();
  updateDisplay();
  closeModal();
});

restoreState();
