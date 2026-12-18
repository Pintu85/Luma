# Luma Social Studio - Progress Tracker

Project: Luma frontend (React 19 + Vite + TypeScript)
Last updated: 2026-12-18

## Done
- Phase 1 and Phase 2 UI work is committed and pushed.
- API-first frontend services are in place: auth, business, product, media, content, and AI.
- Demo mode still works when the API is offline.
- Post Creator, Reel Creator, and Assistant are wired to the backend AI service.
- AI not-configured status is shown when keys are missing.
- Server-side credits are shown in Settings in API mode.
- Frontend build passes (`npm run build`).
- Real AI tested: Gemini and Groq keys added; post-copy and chat calls succeeded (credits 46/50).

## Pending
- Phase 3 done: background removal (Python rembg) + Canvas creative templates (Creative Studio page).
- Phase 6 partial: Meta OAuth scaffolding (status/connect/callback/publish) added. Not configured (no keys).
- Phase 7 done: product import from DummyJSON (live-tested), Shopify and WooCommerce (needs store keys).
- Phase 9 done: admin dashboard (overview, users, AI usage). Admin role seeded for demo user.
- Phase 4 backend done: Pexels/Pixabay search with 10-minute cache and not-configured handling.
- Pixabay API key added and live search tested.
- Fixed Pixabay per_page minimum (3).
- Pexels key unavailable: new key issuance is paused. Pexels stays not-configured until a key is available.
- Phase 4 frontend: stockMediaApi client added.
- Pending: add real PEXELS_API_KEY and PIXABAY_API_KEY, then test live search.
- Phase 5 done: FFmpeg Reels MP4 export (1080x1920, H.264). Backend endpoint + frontend Export MP4 button.
- Phase 6: Meta OAuth and publishing plus background jobs.
- Phase 7: Shopify, WooCommerce, and DummyJSON integration.
- Phase 8 partial: email (Resend) and payment (Razorpay) test mode scaffolding added with not-configured handling. Needs RESEND_API_KEY and RAZORPAY_KEY_ID/SECRET to live-test.
- Phase 9: admin API integrations dashboard.
- Phase 10: failure, rate-limit, and security tests.
- Confirm Unback runtime choice: Docker or Python.

## Notes
- Latest commit: 40c13da.
- API base URL default: http://localhost:5066.
- Frontend dev URL: http://127.0.0.1:5173.
