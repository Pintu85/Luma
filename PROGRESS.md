# Luma Social Studio - Progress Tracker

Project: Luma frontend (React 19 + Vite + TypeScript) + Luma.Api backend (.NET)
Last updated: 2026-12-18

## Done
- Phase 1 and Phase 2 UI work committed and pushed.
- API-first frontend services in place: auth, business, product, media, content, and AI.
- Demo mode still works when the API is offline.
- Post Creator, Reel Creator, and Assistant wired to the backend AI service.
- AI not-configured status shown when keys are missing.
- Server-side credits shown in Settings in API mode.
- Frontend build passes (`npm run build`).
- Real AI tested: Gemini and Groq keys added; post-copy and chat calls succeeded.
- Seed/demo data disabled in backend (DbSeeder) and frontend (business/post/reel services, sample auto-upload).
- Local database dropped and recreated; Test Coffee House business and Espresso product created.
- First-business creation flow added in Business page; `startCreate` TDZ fixed.
- Gemini model set to `gemini-3.5-flash-lite` (answers HTTP 200).
- AI post generation verified end to end (POST /api/ai/post-copy, credit decremented).
- AI reel generation verified end to end (POST /api/ai/generate-reel equivalent, 5 scenes).
- Save flow verified: post and reel persist locally and push to backend (PUT /api/content/... 204).
- Scheduling flow verified: setPostStatus updates status and backend record shows "scheduled".
- MP4 export verified: POST /api/reels/export returns a valid .mp4 file.
- Admin Dashboard shows users, businesses, products, and AI usage.
- Phase 3 done: background removal (Python rembg) + Canvas creative templates (Creative Studio).
- Phase 4 done: Pexels/Pixabay stock search with cache; Pixabay key live-tested; Pexels key paused.
- Phase 5 done: FFmpeg Reels MP4 export (1080x1920, H.264) backend + frontend button.
- Phase 7 partial: product import from DummyJSON live-tested; Shopify/WooCommerce need keys.
- Phase 9 done: admin dashboard (overview, users, AI usage); admin role seeded for demo user.
- Phase 9 done: admin API integrations panel (server-side integration status endpoint + Admin UI).

## Pending
- Phase 6: Meta OAuth and publishing plus background jobs (no keys).
- Phase 7: Shopify and WooCommerce integration (need store keys).
- Phase 8: email (Resend) and payment (Razorpay) test mode (need RESEND_API_KEY, RAZORPAY_KEY_ID/SECRET).
- Phase 10: failure, rate-limit, and security tests.
- Confirm Unback runtime choice: Docker or Python.
- Re-test background removal and reel MP4 export in the UI after latest changes (verified at API/store level).
- Obtain and configure API keys: Meta, Shopify, WooCommerce, Pexels, Resend, Razorpay.
- Fix login form submit in automated browser tests (works for real users).
- Save generated post/reel from the UI and test scheduling in Social Media Calendar (verified at store level).

## Notes
- API base URL default: http://localhost:5066.
- Frontend dev URL: http://127.0.0.1:5173.
- Demo login: demo@luma.app / demo1234.
- Backend process: dotnet (Luma.Api); frontend process: node/vite.
- Database: (localdb)\LumaLocal / LumaDb.
- AI credits start at 48 (adjusted after tests).