# Product

<!-- impeccable:product-schema 1 -->

## Platform

adaptive

## Users
Church media teams, solo AV volunteers and broadcast directors who run a church service live: Bible verses, worship lyrics, media, lower thirds and the livestream. Often volunteers working under pressure on modest laptops, sometimes alone, with no time to learn complex software mid-service. Pastors, worship leaders and roving volunteers also use the mobile remote. Church admins use the web dashboard for account, team, billing and devices.

## Product Purpose
Make Church Eazy (MCE) is an all-in-one church presentation and live-broadcast system. It shows scriptures, worship lyrics, media, countdowns, clocks and lower thirds on church screens and in the livestream, through OBS Studio or any browser display. Success is a volunteer running a calm, crash-free service without needing a specialist.

Surfaces in this repo: desktop app and live control Dock (`desktop/`, Tauri + React), cloud API (`api/`), web dashboard and marketing site (`dashboard/`, `sites/`), Flutter mobile remote (`makechurcheasy_mobile/`), blog (`blog/`).

## Positioning
Replaces expensive or clunky presentation tools (ProPresenter, EasyWorship, PowerPoint) with a light, offline-capable app that connects straight to OBS and includes Verse AI, which listens to the sermon and stages the Bible verses it hears. Priced and paid for in ways that work for churches in emerging markets (local cards, bank and mobile-money payments, crypto).

## Operating Context
Used live during services, often alongside OBS on low-end laptops, so projection must stay light on CPU and run offline. Bible lookups, lyrics and OBS actions work without internet; sign-in, cloud backup and AI credits need it. Output goes to church screens, a browser presentation link, a stage display, or OBS overlays. Users switch dark/light mode, accent colour and interface font in Settings → Appearance.

## Capabilities and Constraints
- Three plans: free, basic, growth. Plan limits apply to all imported content; the Studio section can use everything.
- Never use the word "sanctuary" anywhere (UI, copy, code). Use "church screens", "main service", "congregation", "media PC" and similar.
- Never name internal cloud vendors to users; frame as the built-in cloud broadcasting engine.
- Design must follow `desktop/docs/DESIGN_SYSTEM.md`: CSS tokens only, shared components (`ModalDialog`, `.app-btn`, `.app-banner`, `.app-surface`, `NativeIcons`), checked in dark and light mode and with a non-blue accent.
- Platform is marked adaptive because the product spans desktop web-tech UI, a Flutter mobile app and a web dashboard; confirm per surface if needed (inferred).

## Brand Commitments
Name: Make Church Eazy (production site spelled makechurcheazy.com). Existing visual system is documented in `desktop/docs/DESIGN_SYSTEM.md` and `docs/DESIGN.md`; the desktop document takes precedence.

## Evidence on Hand
Product assessment and copy deck in `.agents/product-marketing.md`; pricing in `PRICING_STRATEGY.md`; tutorials and docs in `docs/`. Do not invent testimonials, benchmarks or pricing claims beyond these.

## Product Principles
- Calm under pressure: the live Dock must be fast, obvious and hard to break mid-service.
- Light on the machine: keep CPU and memory near minimal while projecting.
- Works offline for everything shown on screen.
- Accessible to volunteers with no technical background, and affordable across regions.
- Follows the church's own choices of theme, accent and font.
