// Answer matching. normalize() must stay in step with tools/compile, which
// uses the same rules to reject aliases that collide.

export function normalize(text) {
  return text
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/['\u2019]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/^the /, "");
}

export function distance(a, b) {
  if (a === b) return 0;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(
        prev[j] + 1,
        row[j - 1] + 1,
        prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
    prev = row;
  }
  return prev[b.length];
}

// How many typos a form of this length forgives. Short forms (BoB, SSL)
// must be exact, or they would match each other.
export function allowance(length) {
  if (length <= 4) return 0;
  if (length <= 8) return 1;
  return 2;
}

/**
 * Find which answer a guess names.
 * @param {string} guess
 * @param {{name: string, aliases: string[]}[]} answers
 * @returns {{status: "match", index: number} | {status: "none"} | {status: "ambiguous"}}
 */
export function match(guess, answers) {
  const g = normalize(guess);
  if (!g) return { status: "none" };

  let best = Infinity;
  let hits = new Set();
  answers.forEach((answer, index) => {
    for (const form of [answer.name, ...answer.aliases]) {
      const f = normalize(form);
      const d = distance(g, f);
      if (d > allowance(f.length)) continue;
      if (d < best) {
        best = d;
        hits = new Set([index]);
      } else if (d === best) {
        hits.add(index);
      }
    }
  });

  if (hits.size === 0) return { status: "none" };
  if (hits.size > 1) return { status: "ambiguous" };
  return { status: "match", index: [...hits][0] };
}
