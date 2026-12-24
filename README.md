# Privacy Mirror

Privacy Mirror is a React 18 + Vite frontend with an Express 5 API. It checks breach and infostealer sources, calculates a risk score from exposed data types, and presents prioritized remediation. Third-party lookups can be incomplete or unavailable; results identify their mode and provenance.

## Architecture

- `src/` contains the Vite app and browser-side tools.
- `server/` contains the Express API, source adapters, deterministic analysis, and demo data.
- `POST /api/scan` runs enabled source adapters concurrently with a five-second source timeout, merges breach matches, and returns `dataMode`, `sourcesChecked`, `infostealer`, and provenance for each breach.
- Source results are cached for 15 minutes under a SHA-256 hash of the normalized email. Raw email addresses and passwords are not written to application logs.
- Successful responses use `live` or `partial` to describe lookup coverage, not certainty that an account is safe or compromised. If all enabled providers fail, the API returns 503; if all fail and at least one is rate limited, it returns 429 with safe per-provider statuses. It does not substitute demo records for a failed live lookup.
- AI analysis receives the merged lookup metadata and data mode. It does not receive the scanned email. Invalid model output falls back to deterministic analysis.
- Password strength analysis runs in the browser with zxcvbn. The breach check sends only the first five characters of a SHA-1 hash to the HIBP Pwned Passwords range API.

## Sources and limits

- **XposedOrNot**: unauthenticated breach analytics lookup. The public service documents a free usage limit of roughly 1–2 requests per second and about 100 requests per day per IP; limits can change. The adapter handles 404 as clean and 429 as rate limited, and applies a conservative per-process request pace and daily cap. Multiple backend instances do not share this in-memory cap.
- **Hudson Rock Cavalier**: community OSINT search-by-email endpoint. An optional API key is sent as a header. The adapter only returns masked computer/login fields; it never returns plaintext credentials. Endpoint access, response shape, and permitted use can change.
- **Have I Been Pwned**: optional breached-account lookup, enabled only when `HIBP_API_KEY` is configured. Results are deduplicated with XposedOrNot. A 404 means no breach matches from this source.
- **HIBP Pwned Passwords**: browser-side range query with `Add-Padding: true`; only a five-character hash prefix is sent. The password itself is not sent to this app's server.

Check each provider's current free-tier limits, terms, and privacy requirements before commercial use. This project does not guarantee exhaustive breach coverage or monitor dark-web activity.

## Environment variables

| Variable | Where | Required | Description |
|---|---|---:|---|
| `TRUSTED_ORIGINS` | Render | Optional | Additional comma-separated frontend origins. The deployed `https://privacy-mirror.vercel.app` origin is allowed by default. |
| `VITE_API_BASE_URL` | Vercel | Optional | Backend base URL if you do not use the Vercel rewrite proxy. |
| `GEMINI_API_KEY` | Render | Optional | Enables AI summaries; deterministic output is used when absent or unavailable. |
| `GEMINI_MODEL` | Render | Optional | Gemini model name; defaults to `gemini-3.8-flash`. |
| `HIBP_API_KEY` | Render | Optional | Enables Have I Been Pwned breach lookups. |
| `HUDSONROCK_API_KEY` | Render | Optional | Adds the API key header to Hudson Rock lookups. |
| `ENABLE_EMAIL_VERIFICATION` | Render | Optional, default off | Set to `true` to require an email-bound, 15-minute signed verification token for non-demo scans. |
| `EMAIL_VERIFICATION_SECRET` | Render | Required when verification is enabled | Secret used to sign verification tokens. Use a long random value. |
| `PUBLIC_APP_URL` | Render | Optional | Frontend origin used to construct local development verification links. |

## Local development

```sh
npm install
npm run dev:api
npm run dev
```

The API listens on port `3001` by default and Vite on `5173`. A `.env` file can hold local variables; it is ignored by Git.

## Deployment

1. Deploy the repository to Render as a Node web service. Use `npm install` for the build command and `npm start` for the start command.
2. Set Render environment variables, especially `TRUSTED_ORIGINS` to the exact Vercel origin. Add any source and AI keys you choose to use.
3. `vercel.json` forwards requests to `https://privacy-mirror.onrender.com`. Keep the rewrite proxy enabled, or set `VITE_API_BASE_URL` in Vercel to the backend origin.
4. Deploy the frontend to Vercel with `npm run build` and `dist` as the output directory. The rewrite forwards `/api/*` and `/health` to Render.
5. Verify `/health`, then scan with a test address and confirm each result's source badges and data mode.

When email verification is enabled, local development prints a signed link to the API console. `deliverVerificationLink` is the transport interface; connect it to a transactional email provider before enabling verification in production. Production intentionally refuses to use console logging as an email transport.

## Verification

```sh
npm run build
node --test
```

Tests use mocked provider responses; they do not make lookups for real email addresses.
