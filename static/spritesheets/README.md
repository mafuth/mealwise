# Mealwise mascot sprite sheets

All sheets use transparent PNG backgrounds and follow the canonical character turnaround at `../mealwise-mascot-reference.png`. Each animation has 12 frames, ordered left-to-right and top-to-bottom. Loops start and finish at the neutral idle pose.

Most generated files are 1086 × 1448 px with a 3-column × 4-row grid (362 × 362 px per cell). The `sadSigh` sheet is 1055 × 1491 px with 3 columns × 4 rows (approximately 352 × 373 px per cell), so the shared mascot component uses its actual frame aspect ratio. Its loop applies per-frame horizontal alignment and adds a slow breath to prevent jitter. The `looking` sheet uses a 4-column × 3-row grid (approximately 272 × 483 px per cell); round grid boundaries when slicing. Check each sheet's grid before slicing.

| Animation | File | Grid | App use |
|---|---|---:|---|
| Idle | `mealwise-mascot-idle-sheet.png` | 3 × 4 | Default mascot state |
| Searching | `mealwise-mascot-searching-sheet.png` | 3 × 4 | Recipe discovery/search |
| Waving | `mealwise-mascot-wave-sheet.png` | 3 × 4 | Greeting |
| Loading | `mealwise-mascot-loading-sheet.png` | 3 × 4 | Loading content |
| Checking prices | `mealwise-mascot-checking-prices-sheet.png` | 3 × 4 | Price comparison |
| Waiting | `mealwise-mascot-waiting-sheet.png` | 3 × 4 | Waiting for an operation |
| Cooking | `mealwise-mascot-cooking-sheet.png` | 3 × 4 | Cooking and preparation |
| Looking | `mealwise-mascot-looking-sheet.png` | 4 × 3 | Noticing or inspecting content |
| Celebrating | `mealwise-mascot-celebrating-sheet.png` | 3 × 4 | Recipe match or savings success |
| Empty results | `mealwise-mascot-empty-sheet.png` | 3 × 4 | No results |
| Error / retry | `mealwise-mascot-error-sheet.png` | 3 × 4 | Recoverable errors |
| Shopping list | `mealwise-mascot-shopping-list-sheet.png` | 3 × 4 | Shopping list page |
| Explore meals | `mealwise-mascot-explore-meals-sheet.png` | 3 × 4 | Meal discovery on Explore |
| Explore drinks | `mealwise-mascot-explore-drinks-sheet.png` | 3 × 4 | Drink discovery on Explore |
| Present meal | `mealwise-mascot-present-meals-sheet.png` | 3 × 4 | Bottom category card; holds a plated meal in every frame |
| Present drink | `mealwise-mascot-present-drinks-sheet.png` | 3 × 4 | Bottom category card; holds a drink in every frame |
| Button peek | `mealwise-mascot-button-peek-sheet.png` | 3 × 4 | Peeking side-eye animation for the Suggest something button |
| Start cooking | `mealwise-mascot-start-cooking-sheet.png` | 3 × 4 | Stirring animation for the recipe page's Start cooking button |
| Mix drink | `mealwise-mascot-mixing-drink-sheet.png` | 3 × 4 | Holding a citrus drink with a subtle blink loop for the recipe page's Start mixing button |
| Sad sigh | `mealwise-mascot-sad-sigh-sheet.png` | 3 × 4 | Gentle blink and breathing loop in the empty cart card |

The presentation sheets are a deliberate exception to the idle start/end convention: every frame keeps the featured item in the mascot's hands, and frames 1 and 12 share the same presentation pose for a seamless loop.

Before adding more sheets, preserve actual transparency, the same 12-frame loop convention, character identity, and idle start/end pose. Validate the output grid because image generation can choose a different arrangement.
