---
version: 1
slug: "frontend-src-pages-candidat-progression-jsx"
primary_target: "frontend/src/pages/candidat/Progression.jsx"
related_targets: []
---

Scope: Candidate Progression route, Operate mode. Visitors are candidates preparing for professional concours; the selected level is the concours level, not a school curriculum.
Job: identify the most useful next revision for the selected level, act on it, and understand preparation results alongside real activity.
Proof: level-scoped weak topics and subject attempts, the latest completed mock exam for that level, and the candidate's actual activity streak and XP.
Constraints: preserve existing product behavior, French direct-address voice, ink/paper/gold palette, Plus Jakarta Sans, mobile bottom navigation, and explicit loading, empty, and error states. Never mix levels or invent progress.
Unresolved: none; weak-topic signals require at least three recorded attempts.

## Direction contract

THESIS: Make the candidate's weakest sufficiently practised topic the first useful decision; refuse a global ring, mixed-level subject list, and decorative activity metrics.
OWN-WORLD: Keep the established ink #1D1B4C, paper #F7F7FC, gold #FFB224, slate #5F6180, green #137A55, and red #C8372D roles. Use a crisp ranked matter list and a focused amber priority panel with compact, real numerical evidence; retain Plus Jakarta Sans and existing navigation.
STORY: The candidate sees the selected concours level, understands the next topic to strengthen, and can open revisions for that exact topic. Subject mastery, the latest completed exam, streak, and XP explain preparation without competing with the action.
FIRST VIEWPORT: Put the concise page title and concours-level selector first; immediately follow with the full-width weak-topic panel containing topic, matter, attempt count, success rate, and the primary revision action. Then show the weakest-to-strongest matter list; keep latest exam, active streak, and XP visible as a compact lower summary.
FORM: “Prochaine priorité,” selected as the third of the three dealt structures; code-led build. Seed reference: bec44947a821b51f.
FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
