# Atelier Design Theory — preview for approval

**Preview:** https://atelier-design-theory-studio-preview.netlify.app/  
**Production:** https://atelierdesigntheory.com/ — unchanged. The original `atelier-design-theory/` directory has no modified Git entries. The preview lives in a separate untracked directory and a distinct Netlify site, not the production site.

## Changed
- Repositioned the copy and page architecture around an independent premium branding studio. The hero uses “We design brands worth remembering.” with Start a Project and Explore Our Work CTAs.
- Added selected-work presentations for three **self-initiated fictional concept studies**, each with an identity visual, digital/campaign application, and expandable overview/strategic rationale. These are *not* client case studies, testimonials, or commercial results.
- Added four requested capabilities, one cohesive **The Complete Brand Experience** at **$20,000 fixed project investment**, six process steps, a proposed **4–6-week** scope-dependent timeline, and **two consolidated revision rounds per major creative phase**.
- Included strategy/research, messaging, identity, guidelines, a responsive website of up to five pages, social identity and 10 templates, five promotional assets, and editable files within the single package. No monthly retainer or additional service tier was added.
- Added a concise inquiry form with required name, company, business email, project objective, desired timeline, and investment confirmation; optional company website. Added accessible mobile navigation, skip link, reduced-motion handling, metadata/social descriptions, a no-index preview directive, and `robots.txt`.

## Preserved
- Atelier Design Theory name and existing domain. The dark editorial atmosphere, warm cream/gold, red accents, dramatic typography, entry splash, refined transitions, and gallery sensibility remain. An independent preview prevents any live-site replacement before approval.
- Relevant interaction pattern: entry splash and section navigation. Removed obsolete interior-design service language **in the preview only**.

## Verified
- Deployed preview returns HTTP 200 and Netlify reported the published deploy `6b131fc882beeee9b1cb27c0` in `ready` state; its form `atelier-project-inquiry` is registered and HTML form processing is enabled.
- Desktop **1440×900** and mobile **390×844**: no horizontal overflow; all nine images eventually load; internal links resolve to existing targets; primary CTA reaches inquiry; portfolio disclosure opens; mobile menu toggles and closes after navigation.
- HTML required-field validation rejects an empty submission. A synthetic valid submission produced the success state and appeared in the exact Netlify form's **Spam** submissions, confirming intake but **not** approved-inbox delivery. The test submission was deleted and its absence read back.
- All six SVG visuals total **9,564 bytes**, are local assets, and introduce no third-party image/font dependency. Lazy-loaded portfolio imagery and no-index preview metadata were checked. This is not a full Lighthouse/Core Web Vitals audit.
- Public production page returned HTTP 200 without the new hero. Git status showed only the separate preview directory as untracked; original site source was unchanged.

## Not completed / launch limitations
- There are **no verified real client branding portfolio assets** in the original site. Its existing PNG/video material depicts interiors; usage rights for every original clip were not established. Concept studies are only directional. The visual polish is premium, but a convincing $20,000 case-study-led sales argument needs genuine brand-identity, web, launch, and process work supplied or approved by the studio. No results were invented.
- Netlify classified the synthetic form test as **Spam**. An intended inquiry-recipient email was not verified or configured, so inbox notifications and production lead delivery remain unproven. Review spam handling and establish a verified notification destination before publishing the form live.
- No production deployment, production DNS change, live-site update, real client portfolio replacement, inbox notification test, or formal Lighthouse audit was performed. SEO title/description are prepared on the preview, but preview indexing is intentionally blocked until an approved production launch.

## Approval screenshots
- Desktop hero: `preview-desktop.png`; desktop full page: `preview-desktop-full.png`.
- Mobile hero: `preview-mobile.png`; mobile full page: `preview-mobile-full.png`.

## Quality judgment
- The offer is immediately identifiable as one $20,000 fixed-price transformation; inquiry is straightforward; visual language is consistent; generic agency/AI/discount claims are absent. The creative work is foregrounded, yet all showcased work is concept work, so the page cannot independently demonstrate delivery at that fee without authentic portfolio material. Approval of the direction should not be mistaken for approval to replace the live site or treat inquiry notifications as operational.
