# LeadHunter hero: design notes

Scope: the home page hero (pre-search state) and its compact form once a search runs.
The rest of the app keeps its existing system (graphite ramp, one amber accent, IBM Plex).

## Brief

- Subject: LeadHunter, a keyless lead finder for freelance web designers and small agencies.
- Audience: designers looking for local clients to pitch.
- Job: make the visitor type a city into the search box in the first ten seconds.
- Theatre: product page. No loader, no WebGL. Craft lives in type, layout and one moving system.

## Concepts considered

| | Idea | Anchor | Signature | O/F/Fe/P |
|---|---|---|---|---|
| A. Material | The hero is a live survey: an audit line sweeps a street plan and every business it crosses gets its verdict | the app's real pipeline: pins start "pending" (dashed) and resolve after the audit | the amber sweep re-checks the street on a loop, pins flash from dashed to verdict as it passes | 4 / 5 / 5 / 2 |
| B. Formal | The headline is the map legend: the status key (red square, grey square, hollow square) is the type system | the app's shape-based severity key in StatusMarker | the period of the headline is the red hot-lead marker | 4 / 4 / 5 / 2 |
| C. Process | From pin to pitch: a card types its own cold email | the pitch generator | typing email | 3 / 4 / 3 / 3 |

Pick A, and take one detail from B: the headline's period is the red hot-lead marker, so type
and map speak the same key. C is dropped (typing text is a common trope).

## Concept card

```
Idea:        LeadHunter audits a whole street while you watch, and shows you who needs a website.
Metaphor:    a survey sweep over a city plan (a scan line, a surveyor's pass)
Signature:   the amber audit line sweeps the plan on a 10 s loop; each pin flips to dashed
             "checking" just before the line reaches it and stamps its verdict as it passes.
             The legend chips under the map highlight one verdict class (hover, focus or tap).
Emotion:     calm precision, with a small hit of "there are clients right there"
Motion verb: sweep (left to right, linear for the scan, expo-out for everything it touches)
Screenshot:  the headline "Your next client has no website" ending in a red square, beside a
             dark street plan with the amber line halfway across it
```

## System

- Palette (existing tokens): ground `#141415`, plan `#0f0f10`, ink `#ededed`,
  muted `#a1a1a6` / `#85858b`, line `rgba(237,237,237,.08)`, accent `#f5a524` (the sweep and
  the CTA only), hot `#e5484d` (hot-lead marker only).
- Type: Instrument Sans 600 for the headline only (display role, tracking -0.035em, leading
  0.95); IBM Plex Sans for text; IBM Plex Mono for map labels and data.
- Grid: 12 columns. Text on columns 1 to 6, the plan on 7 to 12, both hung from the same top
  line. Phone: one column, text first, plan full bleed under the search.
- Shape: 16 px radius on the two panels (search and plan), 8 px on chips and labels.
- Motion: one CSS timeline. The sweep and every pin share one duration (`--sweep: 10s`), and
  each pin's delay is its x position on the plan, so they never drift apart. Intro: headline
  lines rise from a mask (80 ms stagger), the plan is revealed by a left-to-right clip in the
  sweep's direction. CTA hover: a light fill sweeps across the button from the left.
- Idle: the sweep is the idle state. It pauses off screen, has a visible pause toggle, and is
  off under reduced motion (all verdicts shown, line parked).

## Composition

```
desktop                                         phone
+---------------------------+-----------------+  +------------------+
| Your next client          |  plan header    |  | Your next client |
| has no website■           | +-------------+ |  | has no website■  |
|                           | |  street     | |  | sub copy         |
| sub copy (2 lines)        | |  plan with  | |  | [ city ][Find]   |
| [ city input   ][Find]    | |  sweep and  | |  | meta line        |
| meta line                 | |  pins       | |  +------------------+
|                           | +-------------+ |  | plan (full width)|
| 01 Map  02 Audit 03 Pitch | legend chips    |  | legend chips     |
+---------------------------+-----------------+  | 01 / 02 / 03     |
                                                 +------------------+
```

After a search the hero collapses to the headline at small size and the search panel; the plan
and steps leave so results start high on the page.

## Genericness test

A generic answer: centered headline over a gradient, search box, three equal feature cards.
Changed: split frame hung from one top line; the image is the product's own audit, not
decoration; the steps are a true sequence, set as a numbered row of text, not cards.
