# Requirements Clarification Questions

I detected a contradiction in your responses that needs clarification:

---

## Contradiction 1: Revision Sequence Logic

Your original specification states:
> "RevisionNo incrementation runs model-wise and parallelly based on fiscal year counters"

But in Question 7 you answered:
> "Single file containing all models, one revision counter shared across models"

These conflict — model-wise parallel counters vs. a single shared counter.

### Clarification Question 1
How should the revision counter work for the export file?

A) One single revision counter per BaseCode — increments each time ANY export file is generated regardless of model content (simple sequential: 00, 01, 02...)
B) One revision counter per model — but all models still go in ONE file. The filename RevisionNo reflects the highest model counter used in that batch.
C) The original spec was wrong — use a single shared counter per fiscal year (your Q7 answer takes priority)
D) Other (please describe after [Answer]: tag below)

[Answer]: A- one single revision counter per basecode

---
