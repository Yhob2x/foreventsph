# Performance audit

Measured before the changes of WP-9.55 on a build for production, with gzip, as a slow phone: 375 px, 1.6 Mbit/s, processor four times slower. One computer, local server, made-up small pictures. Real photos and a real distance to the server will be slower.

| Page | Largest content visible | Transferred | Layout shift |
|---|---|---|---|
| Home | 3.6 s | 377 kB | up to 0.010 |
| Supplier profile | 4.3 s | 348 kB | up to 0.010 |
| Supplier list | 3.1 s | not noted | up to 0.010 |
| Help | 3.0 s | not noted | up to 0.010 |

Google calls up to 2.5 s good and above 4 s poor for real visitors. The layout is stable. The wait is mostly the program itself: without server rendering (ADR-0007) a page shows its content only after the JavaScript has run.

| ID | P | Finding | Status |
|---|---|---|---|
| PE-01 | P2 | First visit on a slow phone takes 3 to 4.3 s (KI-004) | Open. The large step is server rendering, which ADR-0007 rules out: owner decision M-06 |
| PE-02 | P3 | Limits on messages read the whole table | Fixed, see TE-01 |
| PE-03 | P3 | Counts and rankings are worked out on each request (L-12, L-13) | Open: no effect at the present size |

The measurement was **not repeated** after the changes. They add no package; the build stays split per page.

**Next step at launch:** measure the real site on a real phone in Kabankalan, over mobile data.
