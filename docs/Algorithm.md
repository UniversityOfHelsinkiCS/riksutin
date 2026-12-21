# Algorithm documentation

This app contains an algorithm that calculates different risks for the project based on the answers user has provided in the survey. The algorithm is located in the backend at `util/algorithm`. In general, the algorithm receives a `FormValues` object and returns a `RiskData` object which is appended to the entry that is saved to the database.

## RiskData

`RiskData` object is one of the most important components of the app because it contains information of the risks related to the project. The object consists of the following properties.

### Answers

`Answers` contains all the data collected in the survey. It is a `FormValues` object.

### Country

`Country` includes all the country risks. These risks are based on the country the user has selected. It is a simple key-value object where the key is a title of the risk and value is either a risk level (a number from 1 to 3) or some other value if it requires information from the survey before it can be converted to a risk level.

Where this data comes from and how it stays current is described in [Country data](#country-data). GDPR risk comes from the static lists in [countryLists.ts](#countryliststs).

Risk levels of sanctions, safety level, and universities are calculated based on the form data.

### Risks

`Risks` property is an array of `Risk` objects that are not included in `CountryData`. `Risk` object looks like this

```typescript
export interface Risk {
  id: string // unique id
  title: string // title for the risk that is rendered in the risk table
  level: any // risk level which can be a number from 1 to 3 or a falsy value
  infoText?: string // info text tells more information about the risk level and if the level requires some additional actions. The text is appended to the risk object on the client-side.
}
```

### UpdatedData

The app can recalculate the risks. This action is triggered in two occasions:

1. The user presses a button in the user page
2. A cron job recalculates them once a week

The recalculated data is saved to `UpdatedData`. It is an array of objects, and one object contains the same properties as `RiskData` and additionally `createdAt` string.

## Country data

Every source has one entry in the registry [sources.ts](../src/server/data/sources.ts): its upstream URL, how old its data may get (`maxAgeYears`) and `howToFix`, the instructions that Sentry reports and the admin page show when its refresh fails.

### Sources

| Source                          | What                                                                                                                            | Upstream                                                                                                                                                   | Read from                  |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------- |
| Country list                    | The countries users can select                                                                                                  | [World Bank API v2](https://api.worldbank.org/v2/countries?per_page=1000&format=json)                                                                      | Redis → Postgres → bundled |
| Corruption, political stability | World Bank governance indicators `WB_WDI_GOV_WGI_CC_SC` and `WB_WDI_GOV_WGI_PV_SC`, the newest year with at least 150 countries | [World Bank Data360 API](https://data360.worldbank.org/en/api)                                                                                             | Redis → Postgres → bundled |
| Human development index         | UNDP HDI rank                                                                                                                   | [HDR composite indices CSV](https://hdr.undp.org/data-center/documentation-and-downloads), `<year>_HDR/HDR<yy>_Composite_indices_complete_time_series.csv` | Redis → Postgres → bundled |
| Academic freedom                | V-Dem `v2xca_academ`, through Our World in Data                                                                                 | [OWID CSV](https://ourworldindata.org/grapher/academic-freedom-index)                                                                                      | Redis → Postgres → bundled |
| Rule of law                     | WJP Rule of Law Index overall score, matched by ISO3                                                                            | [WJP CSV](https://worldjusticeproject.org/rule-of-law-index), `data/<year>.csv`                                                                            | Redis → Postgres → bundled |
| Sanctions                       | EU sanctions regimes                                                                                                            | [EU sanctions map API](https://sanctionsmap.eu/api/v1/regime)                                                                                              | Redis → Postgres → bundled |
| Safety level                    | Travel advisories of the Ministry for Foreign Affairs of Finland                                                                | [um.fi RSS](https://um.fi/o/rss?dctype=matkustustiedotteet), per country                                                                                   | Redis → Postgres → null    |
| Universities                    | Universities in [WHED](https://whed.net/results_institutions.php), scraped                                                      | whed.net, per country                                                                                                                                      | Redis → Postgres → null    |

For the yearly files, the fetchers try this year first and then earlier years, and use the newest file they find.

### Reading

Requests never call an upstream API. They read Redis, then the `caches` table in Postgres (which refills Redis), then the bundled JSON in [src/server/data/bundled/](../src/server/data/bundled/). Serving the bundled file means both caches are empty, and it is reported to Sentry. Safety level and WHED have no bundled file, because a snapshot would mislead, so with empty caches they are null.

With `NO_CACHE=true` (CI only), the live sources fetch upstream on every request (the CI mock), and the yearly sources read the bundled files directly so that the tests stay deterministic.

### Refreshing

- **Cron**: every Friday at 18:15 (Helsinki time), `refreshExternalDataCache` in [cache.ts](../src/server/util/cron/cache.ts) refreshes every source, including safety levels and WHED for each country.
- **Startup**: if any source has no stored copy, the same refresh runs in the background.
- **Admin page** `/admin/debug`: the "Country data" table shows each source's status (last checked, last success, last error, `howToFix`) and has a Refresh button per source. Safety level and WHED have no button there; they are refreshed together by the "Per-country data" row below the table.

Updates apply automatically. Datasets with risk levels (HDI, academic freedom, rule of law, corruption and stability) go through `refreshDataSet` in [refresh.ts](../src/server/data/refresh.ts):

1. Fetch the newest year and validate it (country count, value range, the levels of a few anchor countries).
2. Reject a year older than the stored one, which means the newest file has moved or vanished.
3. Reject the update if more than 25% of countries would change level. Real yearly updates change 5–13%.
4. Store it, and notify Slack.

A failure at any step keeps the data in use. On Monday, the risk re-evaluation recalculates existing entries with the new data, and risk-rise emails may follow.

### Notifications

- **Slack**, for information only, through `SLACK_WEBHOOK`. It is set in production only; without it the message is only logged. Messages:
  - a dataset got a new year or changed levels: the old and new year, how many countries changed level (up to 10 named), and how many existing entries are in those countries
  - the set of sanctioned countries changed
- **Sentry**, for problems someone has to fix. Production only, one issue per source, with the source's `howToFix`. Reports:
  - a failed refresh. A connection error, HTTP 5xx or 429 is retried once after 5 seconds. If the source still can't be reached, it is reported only if the previous run failed too. Bad data is reported right away.
  - data older than `maxAgeYears`
  - a request served from the bundled file
  - per-country safety level or WHED failures for the same country two runs in a row, or WHED universities for fewer than 100 countries
  - a country the World Bank renamed, since WHED is searched by name and may need a new entry in `normalizeCountryName`
  - Kosovo or Palestine missing from the academic freedom data, which usually means OWID renamed them and `ALIASES` in `academicFreedom.ts` needs updating

### When someone has to act

- **A Sentry report**: follow its `howToFix`, then press Refresh on that source's row (or on "Per-country data").
- **A refresh rejected by the 25% guard** (`lastErrorKind` `'guard'`, explained on the admin row): this usually means the parser read the new data wrong, so fix it in [src/server/data/upstream/](../src/server/data/upstream/). If the change is real, use Force refresh on that row of the Country data table. Force skips only this guard.
- **A stale dataset**: upstream has probably published its newest year at a new URL. Find it, update the URL in `sources.ts` or its env variable, and refresh.

### Configuration

- `SLACK_WEBHOOK`: Slack incoming webhook, production only.
- `WORLDBANK_YEAR`: optional, pins the governance year. Empty means the newest year.
- Upstream URL overrides in [config/index.ts](../config/index.ts): `WORLDBANK_URL`, `WORLDBANK_360_URL`, `HDR_BASE_URL`, `ACADEMIC_FREEDOM_URL`, `WJP_BASE_URL`, `SANCTIONS_URL`, `SAFETY_LEVEL_URL`, `UNIVERSITIES_URL`. CI points them at the mock in `data_source_mock/`.
- `NO_CACHE`: `true` in CI only (`cienv`).

### Bundled fallbacks

`npm run data:update -- <source>` downloads a source and rewrites `src/server/data/bundled/<source>.json`. It prints the level changes; `all` updates every source, and `--dry-run` writes nothing. The sources are `hdi`, `academicFreedom`, `ruleOfLaw`, `corruption`, `stability`, `countries` and `sanctions`. The files only matter when the caches are empty, so commit fresh ones now and then.

## Structure

The algorithm consists of the following files:

### createRiskData.ts

**What does it do**

This file is the main file of the algorithm. It contains one function - `createRiskData` - that is responsible for collecting all the risks together and returning the ready `RiskData` object to `entryRouter`.

In addition, this function gets all the country risks.

**Props**

`createRiskData` accepts an object with type `FormValues` as props.

---

### getCountryRisks.ts

**What does it do**

This file contains a function `getCountryRisks`. It updates `sanctions`, `gdpr` and `safetyLevel` risks so that they have numeric values.

**Props**

`getCountryRisks` has two parameters: `countryData: CountryData` and `formData: FormValues`

---

### getOtherRisks.ts

**What does it do**

The file contains a `getOtherRisks` function that creates a `Risk[]` object which looks like this:

```typescript
const riskArray: Risk[] = [
  {
    id: 'country',
    title: 'riskTable:countryRiskLevel',
    level: totalCountryRiskLevel,
  },
  {
    id: 'university',
    title: 'riskTable:universityRiskLevel',
    level: universityRisk(formData['20'], country?.universities),
  },
  {
    id: 'duration',
    title: 'riskTable:durationRiskLevel',
    level: questions.find(question => question.id === 12)?.optionData.options.find(o => o.id === formData[12])?.risk,
  },
  {
    id: 'dualUse' || 'dualUseEU' || 'dualUseNonEU', // all possible id's for dualUse: the infotext depends based on the id
    title: 'riskTable:dualUseRiskLevel',
    level: dualUseRiskValue,
  },
  {
    id: 'organisation',
    title: 'riskTable:organisationRiskLevel',
    level: organisationRiskValue,
  },
  {
    id: 'economic',
    title: 'riskTable:economicRiskLevel',
    level: totalEconomicalRisk < 4 ? totalEconomicalRisk : 3,
  },
  {
    id: 'ethical',
    title: 'riskTable:ethicalRiskLevel',
    level: ethicalRiskValue,
  },
]
```

If the project is funded by the company or there are no previous funding from the same funder, the economic risk is increased by one.
Economic scope risk is added separately to ensure correct order of risks in the risk table.
Economic currency risk is added if necessary.
Consortium risk is added to the array if necessary.

Finally all risks that have null or undefined risk level are filtered out.

**Props**

`getOtherRisks(country: UpdatedCountryData, questions: Question[], formData: FormValues)`

---

### getTotalRisk.ts

**What does it do**

This file contains a function `getTotalRisk` which calculates a total risk level for the projects based on all the individual risks.

The level is calculated by calculating an average level of all risks and rounding it to the nearest integer. After that, the level is multiplied with a few multiplier and if the level happens to be over 3, it is set to 3.

**Props**

`getTotalRisk(riskArray: Risk[], country: UpdatedCountryData | undefined, formData: FormValues)`

---

### countryLists.ts

[countryLists.ts](../src/common/countryLists.ts) in `src/common` holds every country list kept by hand. Nothing refreshes them.

- `euCountries` and `eeaCountries` (EU plus Iceland, Liechtenstein and Norway), used for GDPR risk
- `adequateProtectionCountries`, used for GDPR risk: based on the European Commission's [adequacy decisions](https://commission.europa.eu/law/law-topic/data-protection/international-dimension-data-protection/adequacy-decisions_en)
- `globalSouthCountries`, from [globalSouth.json](../src/common/globalSouth.json). It only adds a text in the results.
- `highRiskControlCountries`: entries with these countries go to control. A team decision.
- `extraCountries`: countries the World Bank list leaves out (Taiwan), added to the selectable countries. A team decision.

Each list has its source and the date it was last checked next to its codes. They are shown under "Hand-maintained lists" at `/admin/debug`, where the countries on each list can be opened for comparison. When you check a list against its source, set its `lastChecked` to that day, even if nothing changed.

---

### utils.ts

`utils.ts` contains a few different utility functions that are used to calculate specific risks. The file contains functions for:

- GDPR
- University
- Dual Use
- Organisation
- Consortium
- Total country risk
