# Search and discovery (WP-9.8)

_Last updated 2026-12-25._ How search works, what was checked, and what is open. Rules: BR-090 to BR-101, BR-251, BR-275 and BR-276 in `BUSINESS_RULES.md`. Endpoints: `API_DOCUMENTATION.md` §5.12 and §5.16e.

## 1. From the search box to the results

```
text ─▶ SearchDictionary ─▶ SearchIntent ─▶ SearchQuery ─▶ results ─▶ SearchGuide
        admin's words        what is meant   spelling, order            suggestions, related, alternatives
```

| Part (`app/Support/Discovery`, `app/Services/Discovery`) | What it does |
|---|---|
| `SearchText` | Splits words, takes off plurals, counts spelling mistakes. Allowed: none under 4 letters, 1 up to 7, 2 from 8 |
| `SearchDictionary` | The table `search_terms`: aliases ("make up" is makeup), synonyms ("kainan" also means catering), corrections. Cached for an hour, cleared on every change |
| `SearchVocabulary` | The words we can spell: categories, details, event types, places, dictionary, and names of public suppliers. Cached for 5 minutes |
| `SearchIntent` | Reads categories, details, event types and places out of a sentence |
| `SearchQuery` | Corrects only words nobody knows, applies the search, orders the results |
| `SearchGuide` | Suggestions, popular searches, related categories and searches, alternatives when nothing matches |

Everything runs in the Laravel app on MySQL. No AI service, search server or new package.

**Spelling.** A word is corrected only when no list and no public supplier uses it. It is compared in memory with our own words, never with every database row. A close match is used and reported; a less certain one is only asked about. When nobody matches the words as typed, the nearest known word that does find a supplier is used and reported (WP-9.44); there the first letter may be wrong and a business name may have one more mistake. `exact=1` switches correction off. Filters never change.

**Order.** The strongest match decides (BR-091), then profile completeness, verification, response rate and recent activity. Equal suppliers take turns by day (BR-098). No plan is read (BR-092). Published suppliers that are not verified stay in the results (owner decision 2026-12-25, BR-025); verified ones come first among otherwise equal suppliers, and "Verified suppliers only" hides the rest.

**Nothing found.** The API looks for the same search in other places, then without the other filters, and returns at most 4 real suppliers, apart from the results.

## 2. Analytics and privacy

`search_logs` keeps the words (contact details masked), how they were read, filters, number of results and time taken, for 90 days. It holds no user, address or visitor. Each search has a random token. The browser keeps the last one in the tab and sends it with a profile visit or an inquiry for a supplier that search showed; the server then adds one to that search, for 24 hours. Recent searches, and suppliers opened from the suggestions, stay in the browser. Popular searches are public, so only searches made fully of our own words are shown.

## 3. Admin

- **Search report** (`/admin/search`): searches, share without results, corrected, led to a visit or an inquiry, speed, popular and rising searches, misspellings, categories, places. "Add word" opens the form with a search that found nothing.
- **Search words** (`/admin/search-words`): add, change, switch off, delete. Audited. The meaning must be something search knows.

## 4. What was checked (2026-12-25)

| Scenario | Where |
|---|---|
| Exact, misspelled and partial supplier and category; Filipino, English, mixed; synonym; several words; no results; one and several filters; hidden suppliers; ranking; fairness; analytics; hostile input; number of queries | `tests/Feature/Api/SearchEngineApiTest.php`, on SQLite and on MariaDB 10.11 |
| Notices, chips, suggestions, keyboard, recent searches, failed requests; admin pages | `tests/frontend/behavior/search.test.tsx`, `admin-search.test.tsx` |
| Desktop and phone in a real browser, slow network, counted visit, teaching a word | `tests/e2e/search.pw.ts` (E2E-24) |
| Migration up, down and up again | MariaDB 10.11, throwaway database |

**Speed**, on MariaDB 10.11 with 5,000 made-up suppliers and 20,000 photos in a throwaway database, on a busy development computer (median of 4 whole requests): searches 0.2 to 0.7 s; ten unknown words 0.9 s; suggestions 0.1 to 0.2 s, up to 0.6 s for ten unknown words; alternatives 0.8 s. With `%…%` matching, time grows with the number of suppliers.

**Security.** All input is bound or escaped; length is limited to 100; suggestions are limited to 120 requests a minute and everything else to the normal API limit. Suggestions, corrections, related searches and alternatives use public suppliers only. Admin endpoints need a permission.

## 5. Open points

| Severity | Point | Effect | What is left |
|---|---|---|---|
| Medium | No filter by free date: no table holds suppliers' unavailable dates | Customers cannot search for a free date | A work package of its own: suppliers enter dates first (BR-097) |
| Medium | Not tried with real suppliers and customers | Words people here really use may be missing | Watch "Searches without results" after launch and add words |
| Low | No subcategories of their own; category details take that role | "Prenup" is a detail of Photography, not a subcategory | None unless the owner wants them |
| Low | A visit in a new tab is not counted for the search | The share "led to a visit" is a little low | None; counting it would need a longer-lived identifier |
| Low | A name word of a supplier that was just hidden can stay a spelling suggestion for 5 minutes | The word only; the supplier is not shown | None |
| Low | Text matching reads all suppliers | Slower far above 5,000 suppliers | Measure again near 10,000 |
