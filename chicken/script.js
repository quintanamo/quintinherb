const STORAGE_KEY = "chicken-nugget-ratings";
const SCORE_MIN = 0;
const SCORE_MAX = 5;
const CRITERIA_KEYS = ["breading", "meat", "sauceFactor", "overall"];

const restaurantListEl = document.querySelector("#restaurant-list");
const emptyStateEl = document.querySelector("#empty-state");
const addRestaurantForm = document.querySelector("#add-restaurant-form");
const addRestaurantError = document.querySelector("#add-restaurant-error");
const addRestaurantModal = document.querySelector("#add-restaurant-modal");
const addRestaurantOpenButton = document.querySelector("#add-restaurant-open");
const addRestaurantCloseButton = document.querySelector("#add-restaurant-close");
const addNameInput = document.querySelector("#add-name");
const storageErrorEl = document.querySelector("#storage-error");
const visualizeButton = document.querySelector("#visualize-button");
const editModeButton = document.querySelector("#edit-mode-button");
const chartModal = document.querySelector("#chart-modal");
const chartCloseButton = document.querySelector("#chart-close-button");
const chartCanvas = document.querySelector("#chart-canvas");
const chartNoteEl = document.querySelector("#chart-note");
const pteToggleEl = document.querySelector("#pte-toggle");
const tabButtons = document.querySelectorAll(".tab-button");
const pteBasisButtons = document.querySelectorAll("[data-pte-basis]");

let state = { restaurants: [] };
let editMode = false;
let openRestaurantIds = new Set();
let activeForm = null;
let activeChartTab = "total";
let pteBasis = "total";
let chartInstance = null;

function createId() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `id-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function readState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return { restaurants: [] };
    }
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.restaurants)) {
      return { restaurants: [] };
    }
    return parsed;
  } catch {
    return { restaurants: [] };
  }
}

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    storageErrorEl.hidden = true;
    storageErrorEl.textContent = "";
  } catch {
    storageErrorEl.hidden = false;
    storageErrorEl.textContent = "Could not save data. Your browser storage may be full.";
  }
}

function pricePerNugget(restaurant) {
  const price = Number(restaurant.totalPrice);
  const pieces = Number(restaurant.pieceCount);
  if (!Number.isFinite(price) || !Number.isFinite(pieces) || pieces <= 0) {
    return null;
  }
  return price / pieces;
}

function formatMoney(value) {
  return `$${value.toFixed(2)}`;
}

function clampScore(value) {
  const n = Math.round(Number(value));
  if (!Number.isFinite(n)) {
    return SCORE_MIN;
  }
  return Math.min(SCORE_MAX, Math.max(SCORE_MIN, n));
}

function parseRestaurantFields(formData) {
  const name = String(formData.get("name") || "").trim();
  const totalPrice = Number(formData.get("totalPrice"));
  const pieceCount = Number(formData.get("pieceCount"));

  if (!name) {
    return { error: "Name is required." };
  }
  if (!Number.isFinite(totalPrice) || totalPrice <= 0) {
    return { error: "Total price must be greater than 0." };
  }
  if (!Number.isInteger(pieceCount) || pieceCount < 1) {
    return { error: "Piece count must be a whole number of at least 1." };
  }

  return {
    name,
    totalPrice,
    pieceCount
  };
}

function parseRatingFields(formData) {
  const raterName = String(formData.get("raterName") || "").trim();
  if (!raterName) {
    return { error: "Rater name is required." };
  }

  const ratings = {};
  for (const key of CRITERIA_KEYS) {
    ratings[key] = clampScore(formData.get(key));
  }

  return { raterName, ...ratings };
}

function scoreSumForRestaurant(restaurant) {
  let sum = 0;
  for (const rating of restaurant.ratings) {
    for (const key of CRITERIA_KEYS) {
      sum += clampScore(rating[key]);
    }
  }
  return sum;
}

function scoreAverageForRestaurant(restaurant) {
  const count = restaurant.ratings.length;
  if (count === 0) {
    return null;
  }
  return scoreSumForRestaurant(restaurant) / (CRITERIA_KEYS.length * count);
}

function getChartSeries(tab, pteBasisMode) {
  const items = state.restaurants.map((restaurant) => {
    const perNugget = pricePerNugget(restaurant);
    const total = scoreSumForRestaurant(restaurant);
    const average = scoreAverageForRestaurant(restaurant);
    let value = null;
    let eligible = true;

    if (tab === "total") {
      value = restaurant.ratings.length > 0 ? total : 0;
    } else if (tab === "average") {
      value = average !== null ? average : 0;
    } else if (tab === "pte") {
      if (perNugget === null || perNugget <= 0) {
        eligible = false;
      } else if (pteBasisMode === "average") {
        if (average === null) {
          value = 0;
        } else {
          value = average / perNugget;
        }
      } else if (restaurant.ratings.length === 0) {
        value = 0;
      } else {
        value = total / perNugget;
      }
    }

    return {
      name: restaurant.name,
      value,
      eligible,
      hasRatings: restaurant.ratings.length > 0
    };
  });

  const chartItems = items
    .filter((item) => item.eligible)
    .sort((a, b) => (b.value ?? 0) - (a.value ?? 0));

  return chartItems;
}

function chartNoteForTab(tab) {
  if (tab === "total") {
    return "Total = sum of Breading, Meat, Sauce Factor, and Overall Rating across every rater.";
  }
  if (tab === "average") {
    return "Average = mean of every individual score from every rater (4 scores per person).";
  }
  if (pteBasis === "average") {
    return "Price to Enjoyment = average score ÷ price per nugget. Higher is better value.";
  }
  return "Price to Enjoyment = total score ÷ price per nugget. Higher is better value.";
}

function destroyChart() {
  if (chartInstance) {
    chartInstance.destroy();
    chartInstance = null;
  }
}

function renderChart() {
  destroyChart();
  const series = getChartSeries(activeChartTab, pteBasis);
  const labels = series.map((item) => item.name);
  const values = series.map((item) => item.value ?? 0);

  chartNoteEl.textContent = chartNoteForTab(activeChartTab);

  if (labels.length === 0) {
    chartNoteEl.textContent += " No restaurants with valid price data to chart.";
    return;
  }

  chartInstance = new Chart(chartCanvas, {
    type: "bar",
    data: {
      labels,
      datasets: [{
        label: activeChartTab === "pte" ? "Price to Enjoyment" : activeChartTab === "average" ? "Average" : "Total",
        data: values,
        backgroundColor: "#315c49",
        borderRadius: 4
      }]
    },
    options: {
      indexAxis: "y",
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false }
      },
      scales: {
        x: {
          beginAtZero: true,
          ticks: {
            font: { family: "Arial, sans-serif", size: 11 }
          }
        },
        y: {
          ticks: {
            font: { family: "Arial, sans-serif", size: 11 },
            autoSkip: false
          }
        }
      }
    }
  });
}

function setActiveChartTab(tab) {
  activeChartTab = tab;
  tabButtons.forEach((btn) => {
    const isActive = btn.dataset.tab === tab;
    btn.classList.toggle("is-active", isActive);
    btn.setAttribute("aria-selected", isActive ? "true" : "false");
  });
  pteToggleEl.hidden = tab !== "pte";
  renderChart();
}

function setPteBasis(basis) {
  pteBasis = basis;
  pteBasisButtons.forEach((btn) => {
    btn.classList.toggle("is-active", btn.dataset.pteBasis === basis);
  });
  if (activeChartTab === "pte") {
    renderChart();
  }
}

function openChartModal() {
  chartModal.hidden = false;
  setActiveChartTab(activeChartTab);
}

function closeChartModal() {
  chartModal.hidden = true;
  destroyChart();
}

function openAddRestaurantModal() {
  addRestaurantError.textContent = "";
  addRestaurantForm.reset();
  addRestaurantModal.hidden = false;
  addNameInput.focus();
}

function closeAddRestaurantModal() {
  addRestaurantModal.hidden = true;
  addRestaurantError.textContent = "";
}

function clearActiveForm() {
  activeForm = null;
}

function toggleEditMode() {
  editMode = !editMode;
  document.body.classList.toggle("edit-mode", editMode);
  editModeButton.setAttribute("aria-pressed", editMode ? "true" : "false");
  editModeButton.classList.toggle("is-active", editMode);

  if (!editMode && (activeForm?.kind === "restaurant" || activeForm?.ratingId)) {
    clearActiveForm();
    render();
  }
}

function renderRatingForm(restaurantId, rating = null) {
  const isEdit = rating !== null;
  const formId = isEdit ? `edit-rating-${rating.id}` : `add-rating-${restaurantId}`;
  const values = rating || {
    raterName: "",
    breading: 3,
    meat: 3,
    sauceFactor: 3,
    overall: 3
  };

  return `
    <form class="inline-form" data-form-kind="rating" data-restaurant-id="${restaurantId}" ${isEdit ? `data-rating-id="${rating.id}"` : ""}>
      <h3>${isEdit ? "Edit rating" : "Add rating"}</h3>
      <label for="${formId}-name">Rater name</label>
      <input id="${formId}-name" name="raterName" type="text" required value="${escapeHtml(values.raterName)}" autocomplete="off">

      <div class="score-grid">
        ${scoreFieldHtml(formId, "breading", "Breading", values.breading)}
        ${scoreFieldHtml(formId, "meat", "Meat", values.meat)}
        ${scoreFieldHtml(formId, "sauceFactor", "Sauce Factor", values.sauceFactor)}
        ${scoreFieldHtml(formId, "overall", "Overall", values.overall)}
      </div>
      <p class="form-error" data-form-error role="alert"></p>
      <div class="inline-form-actions">
        <button class="primary-button" type="submit">${isEdit ? "Save" : "Add"}</button>
        <button class="secondary-button" type="button" data-cancel-form>Cancel</button>
      </div>
    </form>
  `;
}

function scoreFieldHtml(formId, key, label, value) {
  return `
    <div>
      <label for="${formId}-${key}">${label}</label>
      <input class="score-input" id="${formId}-${key}" name="${key}" type="number" min="0" max="5" step="1" required value="${value}" inputmode="numeric">
    </div>
  `;
}

function renderRestaurantForm(restaurant) {
  return `
    <form class="inline-form" data-form-kind="restaurant" data-restaurant-id="${restaurant.id}">
      <h3>Edit restaurant</h3>
      <label for="edit-name-${restaurant.id}">Name</label>
      <input id="edit-name-${restaurant.id}" name="name" type="text" required value="${escapeHtml(restaurant.name)}" autocomplete="off">

      <div class="form-row">
        <div class="form-field">
          <label for="edit-price-${restaurant.id}">Total price ($)</label>
          <input id="edit-price-${restaurant.id}" name="totalPrice" type="number" min="0.01" step="0.01" required value="${restaurant.totalPrice}" inputmode="decimal">
        </div>
        <div class="form-field">
          <label for="edit-pieces-${restaurant.id}">Piece count</label>
          <input id="edit-pieces-${restaurant.id}" name="pieceCount" type="number" min="1" step="1" required value="${restaurant.pieceCount}" inputmode="numeric">
        </div>
      </div>
      <p class="form-error" data-form-error role="alert"></p>
      <div class="inline-form-actions">
        <button class="primary-button" type="submit">Save</button>
        <button class="secondary-button" type="button" data-cancel-form>Cancel</button>
      </div>
    </form>
  `;
}

function escapeHtml(text) {
  return String(text)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function renderRestaurantCard(restaurant) {
  const isOpen = openRestaurantIds.has(restaurant.id);
  const perNugget = pricePerNugget(restaurant);
  const perNuggetLabel = perNugget === null ? "—" : formatMoney(perNugget);

  let bodyHtml = "";

  if (editMode && activeForm?.kind === "restaurant" && activeForm.restaurantId === restaurant.id) {
    bodyHtml += renderRestaurantForm(restaurant);
  } else if (restaurant.ratings.length === 0) {
    bodyHtml += `<p class="no-ratings">No ratings yet.</p>`;
  } else {
    const rows = restaurant.ratings.map((rating) => `
      <tr>
        <td class="rater-name">${escapeHtml(rating.raterName)}</td>
        <td>${rating.breading}</td>
        <td>${rating.meat}</td>
        <td>${rating.sauceFactor}</td>
        <td>${rating.overall}</td>
        <td class="edit-only">
          <div class="rating-actions">
            <button class="secondary-button" type="button" data-edit-rating data-restaurant-id="${restaurant.id}" data-rating-id="${rating.id}">Edit</button>
            <button class="danger-button" type="button" data-delete-rating data-restaurant-id="${restaurant.id}" data-rating-id="${rating.id}">Delete</button>
          </div>
        </td>
      </tr>
    `).join("");

    bodyHtml += `
      <table class="ratings-table">
        <thead>
          <tr>
            <th>Rater</th>
            <th>Brd</th>
            <th>Meat</th>
            <th>Sauce</th>
            <th>Ovr</th>
            <th class="edit-only"></th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
    `;
  }

  const showEditRatingForm = editMode && activeForm?.kind === "rating"
    && activeForm.restaurantId === restaurant.id
    && activeForm.ratingId;
  const showAddRatingForm = activeForm?.kind === "rating"
    && activeForm.restaurantId === restaurant.id
    && !activeForm.ratingId;

  if (showEditRatingForm) {
    const rating = restaurant.ratings.find((r) => r.id === activeForm.ratingId);
    if (rating) {
      bodyHtml += renderRatingForm(restaurant.id, rating);
    }
  }

  if (showAddRatingForm) {
    bodyHtml += renderRatingForm(restaurant.id);
  }

  bodyHtml += `
    <div class="card-actions">
      <button class="secondary-button" type="button" data-add-rating data-restaurant-id="${restaurant.id}">Add rating</button>
      <button class="secondary-button edit-only" type="button" data-edit-restaurant data-restaurant-id="${restaurant.id}">Edit restaurant</button>
      <button class="danger-button edit-only" type="button" data-delete-restaurant data-restaurant-id="${restaurant.id}">Delete restaurant</button>
    </div>
  `;

  return `
    <article class="restaurant-card${isOpen ? " is-open" : ""}" data-restaurant-id="${restaurant.id}">
      <button class="restaurant-summary" type="button" data-toggle-restaurant aria-expanded="${isOpen ? "true" : "false"}">
        <span class="restaurant-name">${escapeHtml(restaurant.name)}</span>
        <span class="restaurant-meta">
          <span>${formatMoney(Number(restaurant.totalPrice))} total</span>
          <span>${restaurant.pieceCount} pc</span>
          <span>${perNuggetLabel}/nugget</span>
          <span>${restaurant.ratings.length} rating${restaurant.ratings.length === 1 ? "" : "s"}</span>
        </span>
        <span class="chevron" aria-hidden="true">&#9662;</span>
      </button>
      <div class="restaurant-body" ${isOpen ? "" : "hidden"}>
        ${bodyHtml}
      </div>
    </article>
  `;
}

function render() {
  const restaurants = state.restaurants;
  emptyStateEl.hidden = restaurants.length > 0;
  restaurantListEl.innerHTML = restaurants.map(renderRestaurantCard).join("");
}

function findRestaurant(id) {
  return state.restaurants.find((r) => r.id === id);
}

function handleAddRestaurant(event) {
  event.preventDefault();
  addRestaurantError.textContent = "";
  const parsed = parseRestaurantFields(new FormData(addRestaurantForm));
  if (parsed.error) {
    addRestaurantError.textContent = parsed.error;
    return;
  }

  state.restaurants.push({
    id: createId(),
    name: parsed.name,
    totalPrice: parsed.totalPrice,
    pieceCount: parsed.pieceCount,
    ratings: []
  });

  saveState();
  addRestaurantForm.reset();
  closeAddRestaurantModal();
  render();
}

function handleListClick(event) {
  const toggleBtn = event.target.closest("[data-toggle-restaurant]");
  if (toggleBtn) {
    const card = toggleBtn.closest("[data-restaurant-id]");
    const id = card.dataset.restaurantId;
    if (openRestaurantIds.has(id)) {
      openRestaurantIds.delete(id);
    } else {
      openRestaurantIds.add(id);
    }
    render();
    return;
  }

  const addRatingBtn = event.target.closest("[data-add-rating]");
  if (addRatingBtn) {
    openRestaurantIds.add(addRatingBtn.dataset.restaurantId);
    activeForm = { kind: "rating", restaurantId: addRatingBtn.dataset.restaurantId, ratingId: null };
    render();
    return;
  }

  const editRatingBtn = event.target.closest("[data-edit-rating]");
  if (editRatingBtn) {
    openRestaurantIds.add(editRatingBtn.dataset.restaurantId);
    activeForm = {
      kind: "rating",
      restaurantId: editRatingBtn.dataset.restaurantId,
      ratingId: editRatingBtn.dataset.ratingId
    };
    render();
    return;
  }

  const editRestaurantBtn = event.target.closest("[data-edit-restaurant]");
  if (editRestaurantBtn) {
    openRestaurantIds.add(editRestaurantBtn.dataset.restaurantId);
    activeForm = { kind: "restaurant", restaurantId: editRestaurantBtn.dataset.restaurantId };
    render();
    return;
  }

  const deleteRatingBtn = event.target.closest("[data-delete-rating]");
  if (deleteRatingBtn) {
    const restaurant = findRestaurant(deleteRatingBtn.dataset.restaurantId);
    const rating = restaurant?.ratings.find((r) => r.id === deleteRatingBtn.dataset.ratingId);
    if (!restaurant || !rating) {
      return;
    }
    const ok = window.confirm(`Delete ${rating.raterName}'s rating for ${restaurant.name}?`);
    if (!ok) {
      return;
    }
    restaurant.ratings = restaurant.ratings.filter((r) => r.id !== rating.id);
    saveState();
    clearActiveForm();
    render();
    return;
  }

  const deleteRestaurantBtn = event.target.closest("[data-delete-restaurant]");
  if (deleteRestaurantBtn) {
    const restaurant = findRestaurant(deleteRestaurantBtn.dataset.restaurantId);
    if (!restaurant) {
      return;
    }
    const ok = window.confirm(`Delete ${restaurant.name} and all of its ratings?`);
    if (!ok) {
      return;
    }
    state.restaurants = state.restaurants.filter((r) => r.id !== restaurant.id);
    openRestaurantIds.delete(restaurant.id);
    saveState();
    clearActiveForm();
    render();
    return;
  }

  const cancelBtn = event.target.closest("[data-cancel-form]");
  if (cancelBtn) {
    clearActiveForm();
    render();
  }
}

function handleListSubmit(event) {
  const form = event.target.closest("form[data-form-kind]");
  if (!form) {
    return;
  }
  event.preventDefault();

  const errorEl = form.querySelector("[data-form-error]");
  if (errorEl) {
    errorEl.textContent = "";
  }

  const kind = form.dataset.formKind;
  const restaurantId = form.dataset.restaurantId;
  const restaurant = findRestaurant(restaurantId);
  if (!restaurant) {
    return;
  }

  if (kind === "restaurant") {
    const parsed = parseRestaurantFields(new FormData(form));
    if (parsed.error) {
      if (errorEl) {
        errorEl.textContent = parsed.error;
      }
      return;
    }
    restaurant.name = parsed.name;
    restaurant.totalPrice = parsed.totalPrice;
    restaurant.pieceCount = parsed.pieceCount;
    saveState();
    clearActiveForm();
    render();
    return;
  }

  if (kind === "rating") {
    const parsed = parseRatingFields(new FormData(form));
    if (parsed.error) {
      if (errorEl) {
        errorEl.textContent = parsed.error;
      }
      return;
    }

    const payload = {
      id: form.dataset.ratingId || createId(),
      raterName: parsed.raterName,
      breading: parsed.breading,
      meat: parsed.meat,
      sauceFactor: parsed.sauceFactor,
      overall: parsed.overall
    };

    if (form.dataset.ratingId) {
      const idx = restaurant.ratings.findIndex((r) => r.id === form.dataset.ratingId);
      if (idx !== -1) {
        restaurant.ratings[idx] = payload;
      }
    } else {
      restaurant.ratings.push(payload);
    }

    saveState();
    clearActiveForm();
    render();
  }
}

function init() {
  state = readState();

  addRestaurantForm.addEventListener("submit", handleAddRestaurant);
  restaurantListEl.addEventListener("click", handleListClick);
  restaurantListEl.addEventListener("submit", handleListSubmit);

  visualizeButton.addEventListener("click", openChartModal);
  editModeButton.addEventListener("click", toggleEditMode);
  addRestaurantOpenButton.addEventListener("click", openAddRestaurantModal);
  addRestaurantCloseButton.addEventListener("click", closeAddRestaurantModal);
  addRestaurantModal.addEventListener("click", (event) => {
    if (event.target === addRestaurantModal) {
      closeAddRestaurantModal();
    }
  });
  chartCloseButton.addEventListener("click", closeChartModal);
  chartModal.addEventListener("click", (event) => {
    if (event.target === chartModal) {
      closeChartModal();
    }
  });

  tabButtons.forEach((btn) => {
    btn.addEventListener("click", () => setActiveChartTab(btn.dataset.tab));
  });

  pteBasisButtons.forEach((btn) => {
    btn.addEventListener("click", () => setPteBasis(btn.dataset.pteBasis));
  });

  window.addEventListener("resize", () => {
    if (chartInstance) {
      chartInstance.resize();
    }
  });

  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") {
      return;
    }
    if (!addRestaurantModal.hidden) {
      closeAddRestaurantModal();
    } else if (!chartModal.hidden) {
      closeChartModal();
    }
  });

  render();
}

init();