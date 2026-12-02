---
inclusion: always
---
# Product steering

StitchStock is a decision aid for one person in a small operations team who has two CSV exports and about a minute. Optimise every screen for the question "what should I check first?".

- Audience: operations, purchasing, or inventory staff in a small business. They understand `units_sold` and `on_hand`; they do not want a BI tool.
- Promise: two files in, a ranked short list out, with evidence that can be checked by hand.
- Voice: plain, concrete, calm. No exclamation marks, no growth-hack language, no horror puns inside the product. The Kiroween theme lives in the visual craft, not in the copy.
- English only in the UI, code comments, docs, and commit messages.
- Show numbers with their unit and their source. A recommendation without evidence is a bug.
- The AI is an ordering and labelling layer. It never becomes the source of a number, a product name, or a sentence the user could mistake for verified fact.
- When a requirement and a nice-to-have conflict, the requirement wins; when a rule and a demo look conflict, the demo data changes, not the rule.
