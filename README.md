# Lonely Mushroom

A trivia game about Super Mario 64. Each prompt has a known list of right
answers, and the rarer the answer you give, the more points you score.

Each prompt's answer list comes from a SQL query against
[sm64.sql](https://github.com/matt-kempster/sm64.sql), which loads the SM64
decompilation into SQLite, so "every level with Goombas" means whatever the
level scripts say.

## Made with AI

Claude, an AI model from Anthropic, wrote this repository's code, drafted
its text, and made the first guesses at each answer's rarity tier. The game
says so on its start screen and in a badge on every screen.

## Layout

| File | What it holds |
| --- | --- |
| `prompts.yaml` | Each prompt: its question, SQL, and which answers go in which tier |
| `sets.yaml` | Display names and aliases shared by several prompts (levels, Mario's actions, enemies) |
| `dives.yaml` | Which prompts make up each dive |
| `prose.yaml` | Every other piece of text on the page |
| `web/` | The static page. `web/data.json` is generated and committed |
| `tools/` | Scripts below |

## Working on it

```sh
tools/build-db     # build .cache/sm64.db from the revisions in tools/pins.env
tools/check        # compile web/data.json, lint the prose, run the tests
cd web && python3 -m http.server 8000
```

Requires Python 3.8+ with PyYAML, and Node 18+ for the tests.

`tools/compile` fails if a prompt's SQL returns an answer that has no name or
no tier, or if a tier lists an answer the SQL no longer returns. To re-tier,
move ids between the tier lists in `prompts.yaml` and run `tools/check`.

### Prose

`prose.yaml` holds all the page's text apart from questions and answer
names; `web/index.html` holds none. `tools/lint-prose --list` prints every
string in one column for reading through, and `tools/lint-prose` flags dashes,
stock AI phrases, all-caps labels and eyebrow styling.

## Hosting

kempster.com includes this repository as a submodule and serves `web/` at
`/lonely-mushroom/`. The page uses relative paths, so `web/` also works from
any static host.
