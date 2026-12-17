# Security Summary

**Reviewed Files**: 14
**Issues Resolved**: 6

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Build Secret Boundary | `vite.config.ts` | 17 | Legacy `define` entries mapped `GEMINI_API_KEY` and `API_KEY` into the Vite browser build configuration. | High | Fixed | Removed `loadEnv` and the `define` entries so `GEMINI_API_KEY` remains strictly server-side in `server.ts`. |
| Model Allowlisting & Input Validation | `server.ts` | 44 | Backend Gemini routes accepted unvalidated prompt/message payloads, used an invalid model identifier, and allowed arbitrary client-chosen `modelName` values. | Medium | Fixed | Migrated routes to the Gemini Interactions API (`gemini-4-hydrogen`), added strict input type and length checks, and enforced a server-side model allowlist. |
| Error Message Leakage | `server.ts` | 76 | Upstream API error text was interpolated into client-facing fallback responses. | Low | Fixed | Sanitized error mapping so technical details stay in server logs while clients receive clean status codes and actionable messages. |
| Dynamic Link & Avatar Scheme Validation | `src/components/GoogleDriveExplorer.tsx` | 598 | External `webViewLink` anchors and user `photoURL` images were rendered without checking the URL protocol. | Medium | Fixed | Added `isSafeHttpUrl` in `src/firebase.ts` and applied it across `GoogleDriveExplorer` and `SignInModal` to allow only `http:` and `https:` URLs. |
| Upload Size Cap & Async Cleanup | `src/components/GoogleDriveExplorer.tsx` | 226 | Unbounded uploads and uncaught async errors inside `FileReader.onload` could stall the upload state indefinitely. | Low | Fixed | Enforced a 20 MB browser upload cap and moved file reading to `await file.arrayBuffer()` inside a `try/catch/finally` block. |
| Firestore Validation & Atomic Reset | `src/App.tsx` | 94 | Empty string IDs were not filtered before Firestore checklist writes, and checklist resets issued separate unbatched writes. | Low | Fixed | Filtered empty IDs prior to Firestore writes in `App.tsx` and `FeedbackTestingMechanics.tsx`, and switched `Day2ActionChecklist.tsx` reset to `writeBatch`. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| Firestore Security Rules | `firestore.rules` | Default-deny catch-all rule, verified email ownership (`request.auth.uid == userId`), PII isolation under `/users/{userId}/private/profile`, strict field allowlists, size bounds, and `request.time` timestamp checks (verified with `@firebase/eslint-plugin-security-rules`). |
| OAuth & Session Handling | `src/contexts/FirebaseContext.tsx` | Google Drive OAuth access tokens are stored exclusively in React memory and cleared automatically on sign-out without `localStorage` persistence. |
| CSV Export Formula Guard | `src/utils/exportTelemetryCsv.ts` | Neutralizes leading formula characters (`=`, `+`, `-`, `@`, tab, carriage return) on non-numeric cells before generating downloadable CSV files. |
| Server Headers & API Routing | `server.ts` | Suppresses `x-powered-by`, trusts proxy headers cleanly, sends `X-Content-Type-Options: nosniff` and `Referrer-Policy`, and returns explicit JSON `404` for unknown `/api/*` paths. |

## PoC Verification

### Build Secret Isolation
#### Summary
| Field | Value |
|---|---|
| Issue Type | Client Bundle Environment Exposure |
| Impact | High |
| Affected File | `vite.config.ts:17` |
| Test Scenario | Full production Vite build (`vite build`) with `GEMINI_API_KEY` defined on server only |

#### How It Was Fixed
Removed `loadEnv` and `define` replacements for `process.env.API_KEY` and `process.env.GEMINI_API_KEY` from `vite.config.ts`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | `vite build` bundles `src/` using `vite.config.ts` | No `GEMINI_API_KEY` literal replacement rule exists |
| 2 | Client requests AI completions via `/api/gemini/*` | Requests stay within first-party `/api/*` routes |
| 3 | `server.ts` reads `process.env.GEMINI_API_KEY` on the Node server | **Handled Safely** |

#### Conclusion
**Fix Verified** - Server credentials never enter the client build pipeline or browser bundle.

### Server-Side Gemini Model Allowlisting and Validation
#### Summary
| Field | Value |
|---|---|
| Issue Type | Unvalidated Request Payload & Arbitrary Model Selection |
| Impact | Medium |
| Affected File | `server.ts:21` |
| Test Scenario | `POST /api/gemini/chat` with empty `message` or `{ "message": "test", "modelName": "gemini-4-carbon" }` |

#### How It Was Fixed
Added `sanitizeBoundedText`, non-empty input checks returning HTTP `400`, and `getSafeGeminiModel` enforcing `ALLOWED_GEMINI_MODELS`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Request reaches `POST /api/gemini/chat` in `server.ts` | `sanitizeBoundedText` checks `req.body?.message` |
| 2 | Empty or invalid `message` triggers `res.status(400)` | Invalid request rejected early |
| 3 | Unlisted `modelName` hits `getSafeGeminiModel` allowlist check | Coerced to `gemini-4-hydrogen` |
| 4 | Upstream API call uses `ai.interactions.create` with sanitized response mapping | **Handled Safely** |

#### Conclusion
**Fix Verified** - Invalid payloads are rejected at the API boundary and clients cannot force unapproved model selections or trigger raw error leaks.

### Dynamic Link Scheme Validation
#### Summary
| Field | Value |
|---|---|
| Issue Type | Unsafe Dynamic URL Scheme in `href` / `src` |
| Impact | Medium |
| Affected File | `src/firebase.ts:79` |
| Test Scenario | Google Drive metadata or profile containing `webViewLink: "javascript:alert(1)"` |

#### How It Was Fixed
Implemented `isSafeHttpUrl` in `src/firebase.ts` and gated `webViewLink` anchors and `photoURL` images on `https:` / `http:` protocols.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Untrusted URL value passes to `isSafeHttpUrl(file.webViewLink)` in `GoogleDriveExplorer.tsx` | Parsed via `new URL(val)` |
| 2 | `parsed.protocol` evaluates to `"javascript:"` | Fails `https:` / `http:` check (`false`) |
| 3 | JSX skips rendering the anchor element | **Handled Safely** |

#### Conclusion
**Fix Verified** - Non-HTTP URL schemes are rejected before entering DOM `href` or `src` attributes.
