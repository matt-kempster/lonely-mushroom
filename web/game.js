// @ts-check
import { match } from "./match.js";

const STORE_KEY = "lonely-mushroom:v1";
const EMOJI = {
  coin: "\u{1F7E8}",
  technically: "\u{1F7EA}",
  red: "\u{1F7E5}",
  blue: "\u{1F7E6}",
  star: "\u2b50",
  mushroom: "\u{1F344}",
  none: "\u2b1b",
};

/** @param {string} id */
const $ = (id) => /** @type {HTMLElement} */ (document.getElementById(id));

/** @type {any} */
let data;
let prose = {};
const store = loadStore();

/** @type {{dive: number, index: number, picks: ({name: string, tier: string}|null)[], picked: number|null, deadline: number, timer: number}} */
let run;

function loadStore() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORE_KEY) || "{}");
    return { best: saved.best || {}, noTimer: !!saved.noTimer };
  } catch (_) {
    return { best: {}, noTimer: false };
  }
}

function saveStore() {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(store));
  } catch (_) {
    // Progress just isn't kept when storage is unavailable.
  }
}

/** Look up "a.b" in prose.yaml and fill {placeholders}. */
function t(path, vars = {}) {
  const value = path.split(".").reduce((o, k) => (o == null ? o : o[k]), prose);
  if (value == null) throw new Error(`prose.yaml has no ${path}`);
  if (typeof value !== "string") return value;
  return value.replace(/\{(\w+)\}/g, (_, k) => (k in vars ? String(vars[k]) : `{${k}}`));
}

function fillStaticProse() {
  document.title = t("title");
  const vars = { seconds: data.seconds };
  document.querySelectorAll("[data-prose]").forEach((el) => {
    el.textContent = t(/** @type {string} */ (el.getAttribute("data-prose")), vars);
  });
  document.querySelectorAll("[data-prose-paragraphs]").forEach((el) => {
    el.replaceChildren(
      ...t(/** @type {string} */ (el.getAttribute("data-prose-paragraphs"))).map((text) => {
        const p = document.createElement("p");
        p.textContent = text;
        return p;
      }),
    );
  });
  document.querySelectorAll("[data-prose-list]").forEach((el) => {
    el.replaceChildren(
      ...t(/** @type {string} */ (el.getAttribute("data-prose-list"))).map((text) => {
        const li = document.createElement("li");
        li.textContent = text.replace("{seconds}", data.seconds);
        return li;
      }),
    );
  });

  const [before, after] = t("footer.source").split("{link}");
  const link = document.createElement("a");
  link.href = "https://matt-kempster.github.io/sm64.sql/";
  link.textContent = t("footer.source_link");
  $("source").replaceChildren(before, link, after ?? "");

  $("tier-rows").replaceChildren(
    ...data.tiers.map((/** @type {{id: string, points: number}} */ tier) => {
      const row = document.createElement("tr");
      const name = document.createElement("th");
      name.scope = "row";
      name.className = `tier tier-${tier.id}`;
      name.textContent = t(`tiers.${tier.id}`);
      const points = document.createElement("td");
      points.textContent = String(tier.points);
      row.append(name, points);
      return row;
    }),
  );
}

function show(screen) {
  for (const id of ["start", "play", "results"]) $(id).hidden = id !== screen;
}

function points(tier) {
  return data.tiers.find((/** @type {{id: string}} */ x) => x.id === tier)?.points ?? 0;
}

function renderStart() {
  $("dive-list").replaceChildren(
    ...data.dives.map((/** @type {unknown} */ _, i) => {
      const li = document.createElement("li");
      const button = document.createElement("button");
      button.type = "button";
      const label = document.createElement("span");
      label.textContent = t("start.dive", { n: i + 1 });
      const best = document.createElement("span");
      best.className = "best";
      best.textContent = i in store.best ? t("start.best", { score: store.best[i] }) : t("start.unplayed");
      button.append(label, best);
      button.addEventListener("click", () => startDive(i));
      li.append(button);
      return li;
    }),
  );
  const toggle = /** @type {HTMLInputElement} */ ($("no-timer"));
  toggle.checked = store.noTimer;
  show("start");
}

function currentPrompt() {
  return data.prompts[data.dives[run.dive].prompts[run.index]];
}

function startDive(dive) {
  run = { dive, index: 0, picks: [], picked: null, deadline: 0, timer: 0 };
  show("play");
  startPrompt();
}

function startPrompt() {
  const prompt = currentPrompt();
  const total = data.dives[run.dive].prompts.length;
  run.picked = null;
  $("question").textContent = prompt.question;
  $("progress").textContent = t("play.progress", { n: run.index + 1, total });
  $("feedback").textContent = "";
  $("reveal").hidden = true;
  $("guess-form").hidden = false;
  const input = /** @type {HTMLInputElement} */ ($("guess"));
  input.value = "";
  input.focus();

  clearInterval(run.timer);
  const fill = $("timer-fill");
  if (store.noTimer) {
    $("clock").textContent = t("play.no_timer");
    fill.style.width = "100%";
    return;
  }
  run.deadline = performance.now() + data.seconds * 1000;
  const tick = () => {
    const left = Math.max(0, run.deadline - performance.now());
    $("clock").textContent = t("play.seconds", { seconds: Math.ceil(left / 1000) });
    fill.style.width = `${(left / (data.seconds * 1000)) * 100}%`;
    fill.classList.toggle("low", left < 5000);
    if (left === 0) finishPrompt(null, t("play.time_up"));
  };
  tick();
  run.timer = window.setInterval(tick, 100);
}

/**
 * @param {number|null} index the answer picked, or null for none
 * @param {string} [message]
 */
function finishPrompt(index, message) {
  clearInterval(run.timer);
  const prompt = currentPrompt();
  const answer = index == null ? null : prompt.answers[index];
  run.picks.push(answer ? { name: answer.name, tier: answer.tier } : null);
  $("guess-form").hidden = true;
  $("feedback").textContent = message ?? "";
  $("verdict").textContent = answer
    ? t("play.you_said", { answer: answer.name, tier: t(`tiers.${answer.tier}`), points: points(answer.tier) })
    : t("tiers.none");

  const list = $("answer-list");
  list.replaceChildren();
  let lastTier = null;
  prompt.answers.forEach((/** @type {any} */ a, i) => {
    if (a.tier !== lastTier) {
      const head = document.createElement("li");
      head.className = `tier-head tier tier-${a.tier}`;
      head.textContent = `${t(`tiers.${a.tier}`)} \u00b7 ${points(a.tier)}`;
      list.append(head);
      lastTier = a.tier;
    }
    const li = document.createElement("li");
    li.textContent = a.name;
    if (i === index) li.className = "picked";
    list.append(li);
  });

  const last = run.index === data.dives[run.dive].prompts.length - 1;
  const next = $("next");
  next.textContent = t(last ? "play.finish" : "play.next");
  $("reveal").hidden = false;
  next.focus();
}

function showResults() {
  const score = run.picks.reduce((sum, pick) => sum + (pick ? points(pick.tier) : 0), 0);
  if (!(run.dive in store.best) || score > store.best[run.dive]) {
    store.best[run.dive] = score;
    saveStore();
  }
  $("results-heading").textContent = t("results.heading", { n: run.dive + 1 });
  $("results-score").textContent = t("results.score", { score });
  const grid = run.picks.map((pick) => EMOJI[pick ? pick.tier : "none"]).join("");
  $("breakdown").replaceChildren(
    ...run.picks.map((pick, i) => {
      const li = document.createElement("li");
      const question = document.createElement("span");
      question.className = "breakdown-question";
      question.textContent = data.prompts[data.dives[run.dive].prompts[i]].question;
      const result = document.createElement("span");
      result.className = pick ? `tier tier-${pick.tier}` : "tier";
      result.textContent = pick
        ? t("play.you_said", { answer: pick.name, tier: t(`tiers.${pick.tier}`), points: points(pick.tier) })
        : t("tiers.none");
      li.append(question, result);
      return li;
    }),
  );
  const url = location.origin + location.pathname;
  $("share").textContent = `${t("share", { n: run.dive + 1, score })}\n${grid}\n${url}`;
  $("copy-status").textContent = "";
  show("results");
  $("results-heading").focus();
}

function bind() {
  $("guess-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const input = /** @type {HTMLInputElement} */ ($("guess"));
    const guess = input.value.trim();
    if (!guess) return;
    const result = match(guess, currentPrompt().answers);
    if (result.status === "match") {
      finishPrompt(result.index);
    } else {
      $("feedback").textContent = t(result.status === "ambiguous" ? "play.ambiguous" : "play.not_found", { guess });
      input.select();
    }
  });
  $("skip").addEventListener("click", () => finishPrompt(null));
  $("next").addEventListener("click", () => {
    run.index += 1;
    if (run.index < data.dives[run.dive].prompts.length) startPrompt();
    else showResults();
  });
  $("copy").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText($("share").textContent || "");
      $("copy-status").textContent = t("results.copied");
    } catch (_) {
      $("copy-status").textContent = t("results.copy_failed");
    }
  });
  $("back").addEventListener("click", renderStart);
  $("no-timer").addEventListener("change", (event) => {
    store.noTimer = /** @type {HTMLInputElement} */ (event.target).checked;
    saveStore();
  });
  const dialog = /** @type {HTMLDialogElement} */ ($("ai-dialog"));
  document.querySelector("[data-open-ai]")?.addEventListener("click", () => dialog.showModal());
}

async function main() {
  try {
    const response = await fetch("data.json");
    if (!response.ok) throw new Error(`${response.status}`);
    data = await response.json();
  } catch (error) {
    console.error(error);
    $("load-error").hidden = false;
    return;
  }
  prose = data.prose;
  fillStaticProse();
  bind();
  renderStart();
}

main();
