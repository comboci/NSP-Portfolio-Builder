RR-287 compared 43 original and 120 (77 synthetic additions) pages on the same actual fresh V400 executable from RR-284, same Chrome 151 family/settings, same starter SQLite. Cold dashboard is fresh browser context, warm dashboard repeat within same browser, not a service/OS cold benchmark. Reported measured progress is not a speed pass or a root cause.

| Metric | 43 pages | 120 pages |
|---|---:|---:|
| Dashboard cold / same-browser warm | 1.082 / 0.682 s | 1.433 / 0.903 s |
| Open click to first DOM probe | 27.828 s | 40.128 s |
| Open click to last-page active DOM state (measurement screenshot time excluded) | 49.943 s | 75.563 s |
| Last-card click to active DOM state | 22.087 s | 35.352 s |
| Save click to observed request | 0.983 s | 1.683 s |
| Request to observed HTTP response | 0.120 s | 0.303 s |
| Save click to HTTP response | 1.102 s | 1.985 s |
| Save click to updated visible title | 21.754 s | 37.372 s |
| Save click to independent SQLite readback after other checks/capture | 22.451 s | 38.439 s |
| DOM nodes sampled after last active DOM state | 102,770 | 134,011 |

Both HTTP 200 and exact page ID/revision 51, other pages unchanged, independent SQL PagePayload/Title and FK/integrity; owned processes stopped. SQLite readback measurement includes other observers and capture work, not database commit timestamp. Earlier 120-page RR-245 screenshot/probe emitted 74.821 s to active DOM status and 37.165 s click-to-response; newer event-aware timing shows that aggregation across historical runs is unsafe. No causal diagnosis from this comparison. Product profiling remains RR-363 and RR-365.

Observed viewport mismatch: in 120 case the misleading Playwright-visible active element is outside viewport (page y=3,735,900.75 CSS px at first DOM probe). After last-page active DOM change, screenshot still showed the same cover as the 43-page run (two actual images have identical SHA), not last-page canvas. The UI save screenshots show the visible saved page-list title. The captures preserve exact behavior rather than imply last-page visual readiness. Follow-up RR-397 must assert actual viewport-intersecting non-occluded last document, independent of name and active DOM marker.
