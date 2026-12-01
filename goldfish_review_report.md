# Goldfish Annotated Review Report

**Target:** `docs/recipe-data-model-review.md` (full file, lines 1–58)
**Reviewers:** `design_critic` and `structural` — both completed against `feature-spec-standard`
**Goldfish context:** both raw JSON exports and both API client files

## Prioritized Findings & AI Suggestions

### [Issue 1] [`design_critic`] - Severity: Blocker
* **Affected Scope:** Lines 7–11, 39–50
* **Discrepancy Description:** The target gives one schema path and leaves key choices as questions. It does not state the user problem, goals/non-goals, or evaluate alternatives.
* **Rationale:** The feature-spec standard requires a mandatory alternatives evaluation with concrete trade-offs, plus problem/scope and risks. The document is a useful review target but does not yet meet the standard as a feature specification.
* ***AI Suggestion:*** PROPOSE FIX
* ***Justification:*** Add a concise motivation and goals/non-goals, then compare viable representations such as provider-specific columns versus related metadata/translation rows, and retain raw measure strings versus relying on parsed amount/unit. State scope-based reasons for choices; do not imply these are final implementation decisions until the user accepts them.
* ***Proposed Edit:***
  * Location: After `## Purpose`
  * Change: Add `## Problem Statement`, `## Goals and Non-Goals`, `## Alternatives Considered`, and `## Risks and Mitigations` sections; compare alternatives and record concrete trade-offs.

### [Issue 2] [`structural`] - Severity: Blocker
* **Affected Scope:** `## Proposed recipe record` (lines 7–11); `## Review questions` (lines 39–50)
* **Discrepancy Description:** The questions invite review but do not themselves evaluate alternatives or give concrete reasons to reject them.
* **Rationale:** Same standard gap as Issue 1: a single proposed path without a documented alternatives evaluation fails the standard.
* ***AI Suggestion:*** PROPOSE FIX
* ***Justification:*** This duplicates Issue 1; one set of added sections resolves both findings.
* ***Proposed Edit:***
  * Location: After `## Purpose`
  * Change: Same edit as Issue 1; avoid duplicating the new sections.

### [Issue 3] [`design_critic`] - Severity: Major
* **Affected Scope:** Lines 9, 20, 41–42, 48, 58
* **Discrepancy Description:** The target distinguishes local and external IDs but does not require persisting provider identity/external IDs, define a uniqueness key, or model import runs. The collection envelopes and clients describe partial free-route discovery, not verified full catalogs.
* **Rationale:** Without stable `(provider, external_id)` identity and import provenance, repeat imports and deduplication are ambiguous. Treating absence from an incomplete export as deletion can remove valid recipes. Provider `dateModified` is different from local import time.
* ***AI Suggestion:*** PROPOSE FIX
* ***Justification:*** Add explicit requirements for stable provider identity, external ID, import time/run and coverage metadata, plus safe synchronization behavior. Keep source modification timestamps separate from local import timestamps.
* ***Proposed Edit:***
  * Location: `## Proposed recipe record` and `## Known interpretation constraints`
  * Change: Add a provider/source identifier and source recipe ID; specify uniqueness on their pair and preserve import-run time/coverage. State that missing records in a partial export do not imply deletion.

### [Issue 4] [`design_critic`] - Severity: Major
* **Affected Scope:** Lines 9, 25, 33, 43, 54–55
* **Discrepancy Description:** The model does not decide how app-level `meal`/`drink`, provider `strCategory`, meal `strArea`/`strCountry`, and drink `strAlcoholic`/`strIBA` relate.
* **Rationale:** These fields represent distinct classifications. In the meal export `strArea` is populated in 603/793 records while `strCountry` is populated in 793/793. Drinks expose separate alcoholic and IBA classifications.
* ***AI Suggestion:*** PROPOSE FIX
* ***Justification:*** Preserve distinct source semantics and make nullable fields explicit rather than collapsing them into one subcategory or country field.
* ***Proposed Edit:***
  * Location: `## Proposed recipe record`
  * Change: Specify app-level type, provider category, area, country, alcoholic classification, IBA classification, and glass type as distinct fields with appropriate nullability.

### [Issue 5] [`design_critic`] - Severity: Major
* **Affected Scope:** Lines 9, 34–36, 44
* **Discrepancy Description:** A single instruction field cannot preserve the drink export's localized instruction variants.
* **Rationale:** The export includes DE, ES, FR, IT, and two Chinese instruction variants; their nonblank coverage ranges from 602 to 627 of 628 drink records.
* ***AI Suggestion:*** PROPOSE FIX
* ***Justification:*** Specify a locale-aware representation and identify the locale of the base instructions. A related instruction table avoids one fixed column per supported language.
* ***Proposed Edit:***
  * Location: `## Proposed recipe record`
  * Change: Add locale-tagged instruction records (or an equivalent language-aware representation), including the base instruction locale.

### [Issue 6] [`design_critic`] - Severity: Major
* **Affected Scope:** Lines 11, 28, 37, 45–46, 56
* **Discrepancy Description:** Requiring measure and unit implies a reliable split that the source text does not support. The numbered ingredient slots also carry source order.
* **Rationale:** Measures include free-form text (for example `400g`, `1 finely sliced`, and `For frying`). Across the exports, 30 meal ingredient slots and 156 drink ingredient slots have a name but a blank/whitespace measure; there are no measure-only slots. Repeated ingredient names occur within recipes.
* ***AI Suggestion:*** PROPOSE FIX
* ***Justification:*** Preserve original measure text as nullable, make parsed amount/unit optional, and preserve each ingredient's position. Do not prohibit repeated ingredients within one recipe.
* ***Proposed Edit:***
  * Location: `## Proposed recipe record` (ingredient table description)
  * Change: Specify `position`, ingredient name, nullable `measure_text`, and optional parsed amount/unit; allow repeated names and missing measures.

### [Issue 7] [`design_critic`] - Severity: Major
* **Affected Scope:** Lines 9, 47, 57
* **Discrepancy Description:** A required boolean `haram` cannot represent not-yet-assessed recipes, and neither export provides an assessment.
* **Rationale:** Treating unknown as false could incorrectly label a recipe. Assessment may need evidence and a record of who/what assessed it and when.
* ***AI Suggestion:*** PROPOSE FIX
* ***Justification:*** Use an unknown-capable state and retain assessment provenance; related assessment rows are an option if assessments can change independently.
* ***Proposed Edit:***
  * Location: `## Proposed recipe record`
  * Change: Replace the required boolean with a nullable/three-state value or a related assessment record with status, source/reviewer, and timestamp.

### [Issue 8] [`design_critic`] - Severity: Major
* **Affected Scope:** Lines 9, 26–27, 34–35, 48
* **Discrepancy Description:** The proposed fields omit source URLs, image credit/license metadata, and provider modification timestamps; video fields are framed as tutorials although they are optional source URLs.
* **Rationale:** Coverage is uneven: meal source URLs occur in 756/793 records; drink image source in 67/628, attribution in 40/628, and Creative Commons confirmation in 628/628. These values support attribution and provenance. Video URLs exist only for some records.
* ***AI Suggestion:*** PROPOSE FIX
* ***Justification:*** Preserve nullable provenance fields and distinguish recipe source from image attribution/license data. Store video as an optional URL without assuming every link is a tutorial.
* ***Proposed Edit:***
  * Location: `## Proposed recipe record`
  * Change: Add nullable recipe-source URL, image-source/attribution/license metadata, provider-modified timestamp, and optional video URL.

### [Issue 9] [`structural`] - Severity: Major
* **Affected Scope:** `### Meal record fields` and `### Drink record fields` (lines 22–37); `## Known interpretation constraints` (lines 52–58)
* **Discrepancy Description:** The target inventories fields but does not give enough coverage/data-quality evidence to settle nullability and representation.
* **Rationale:** Coverage materially varies: alternate-name fields are blank in all 1,421 records; tags are populated in 199/793 meals and 133/628 drinks; ingredient-name rows can lack measures. A compact coverage table would make schema choices reviewable.
* ***AI Suggestion:*** PROPOSE FIX
* ***Justification:*** Add a concise coverage summary for proposed/uncertain fields and ingredient pairing quality. Keep it focused on facts that change schema decisions.
* ***Proposed Edit:***
  * Location: After `## Source datasets to inspect`
  * Change: Add a small table with field, meal coverage, drink coverage, and schema implication for alternate names, tags, area/country, attribution, video, and ingredient measure completeness.

### [Issue 10] [`structural`] - Severity: Major
* **Affected Scope:** Missing `## Risks and Mitigations` section; lines 52–58
* **Discrepancy Description:** Known constraints are listed without failure modes or mitigations.
* **Rationale:** The feature-spec standard requires risks and mitigations. The target identifies incomplete exports, unreliable measure parsing, and absent halal/haram data but does not say how the design should handle those risks.
* ***AI Suggestion:*** PROPOSE FIX
* ***Justification:*** Add mitigations for partial imports, lossy measure parsing, and unverified dietary assessments. Explicitly state whether security and scalability concerns apply at this project scope.
* ***Proposed Edit:***
  * Location: New `## Risks and Mitigations` section
  * Change: Map each identified data limitation to a concrete handling rule.

### [Issue 11] [`design_critic`] - Severity: Nit
* **Affected Scope:** Lines 9, 41, 44, 50
* **Discrepancy Description:** The target asks how to represent tags and alternate names but gives no import decision. Tags occur in 199 meals and 133 drinks; alternate-name fields are blank in all current records.
* **Rationale:** These could be related rows, nullable source text, or omitted from the initial import. Leaving the choice open may create unnecessary schema elements or lose useful filtering data.
* ***AI Suggestion:*** PROPOSE FIX
* ***Justification:*** Record an explicit initial-import choice. A normalized tag relation supports filtering; alternate names can remain nullable or be deferred if no current export populates them.
* ***Proposed Edit:***
  * Location: `## Proposed recipe record`
  * Change: Specify tag storage and note that current alternate-name fields are unpopulated; defer or preserve them as nullable based on expected future use.

## Reviewer status

- `design_critic`: completed; 1 Blocker, 6 Major, 1 Nit.
- `structural`: completed; 1 Blocker, 2 Major.

No findings were omitted. Issues 1 and 2 describe the same alternatives/spec-completeness gap; one fix can address both. No target edits have been applied. This is one review round; convergence has not been established.

## Resolution status

Awaiting user decision at the EGM resolution gate.
