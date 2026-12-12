# No-Key APIs (verified 2026-12-11, sequential polite requests, no key)

## Games / cards / creatures
- **PokÃ©API** `https://pokeapi.co/api/v2/` â€” pokemon/ability/move/type stats + sprites. Cache locally; don't fan out across every linked URL.
  - e.g. `GET /pokemon/pikachu`, `GET /pokemon?limit=20&offset=0`
- **Scryfall** `https://api.scryfall.com/` â€” MTG search syntax (`q=`), rulings, printings, art URLs. No key; pace requests (policy: ~100ms+), identify with `User-Agent`.
  - e.g. `GET /cards/named?exact=Black+Lotus`, `GET /cards/search?q=format:commander+type:legendary`
- **Chess.com Public Data** `https://api.chess.com/pub/` â€” player profiles, rating archives, games. No key; **sequential only, no parallel bursts**.
  - e.g. `GET /player/hikaru`, `GET /player/hikaru/stats`, `GET /player/hikaru/games/archives`
- **Open Trivia DB** `https://opentdb.com/api.php` â€” questions by category/difficulty. No key, fair-use.
  - e.g. `?amount=10&category=9&difficulty=medium&type=multiple`

## Web development (mock / reference data)
- **JSONPlaceholder** `https://jsonplaceholder.typicode.com` â€” fake REST (posts/comments/todos/users/albums/photos). No signup. Good for fetch()/loading/error/mock-CRUD wiring.
  - e.g. `GET /posts/1`, `GET /users`, `POST /posts` (mock, not persisted)
- **REST Countries** `https://restcountries.com/v5/` â€” names, capitals, population, currencies, borders, flags. **Changed 2026: legacy v1-v4 deprecated; v5 now needs a free API key (`Authorization: Bearer â€¦`, account at restcountries.com).** Field names/shape differ from v3.1, so expect a small mapping pass. Was key-free; treat as key-required-free-tier now.
- **Open Library** `https://openlibrary.org/` â€” book metadata/editions/subjects/covers. No key on standard read/search.
  - e.g. `GET /search.json?q=...&limit=`, `GET /works/OL82563W.json`, cover: `https://covers.openlibrary.org/b/isbn/{isbn}-L.jpg`
- **Hacker News Firebase** `https://hacker-news.firebaseio.com/v0/` â€” live items/stories JSON. No key.
  - e.g. `GET /topstories.json`, `GET /item/{id}.json`, `GET /user/{name}.json`

## Package registries (devtools / changelogs / dashboards)
- **PyPI** `https://pypi.org/pypi/<pkg>/json` â€” metadata + version info, no key. e.g. `/pypi/requests/json`, `/pypi/requests/{version}/json`
- **npm registry** `https://registry.npmjs.org` â€” e.g. `/electron`, `/electron/latest`, `/react/-/react-18.2.0.tgz`

## Notes
