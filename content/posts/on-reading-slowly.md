---
title: "On Reading Slowly"
subtitle: "Attention, annotation, and the pace of scholarship"
slug: "on-reading-slowly"
language: "en"
excerpt: "A sample essay demonstrating the reading layout: footnotes, tables, mathematics, code, and long-form typography."
createdAt: "2026-11-28"
publishedAt: "2026-11-28"
updatedAt: "2026-11-28"
status: "published"
tags:
  - "Reading"
  - "Historiography"
collections:
  - "reading-notes"
featuredImage: "/images/default-cover.svg"
visibility: "public"
---

> **Sample essay.** This piece exists to demonstrate the reading layout. Replace or delete it in the administration interface.

Reading slowly is not a moral virtue. It is a technique, and like most techniques it has a history. The humanist's desk — the lectern, the folded folio, the slips of paper — was built to hold a text still long enough for the eye to return to it.[^desk] What follows is a short note on that return, and on what it costs.

## The economics of attention

A page invites two kinds of movement. The first is forward: the argument, the narrative, the sequence of chapters. The second is backward: the glance at a note, the comparison of a passage with another passage, the sudden return to a sentence that seemed, on first reading, unremarkable.

> A text is not a line but a field. Reading is the practice of moving across it in more than one direction.

Scholarship depends on the second movement. Yet the interfaces through which we now read are designed almost entirely for the first. Infinite scroll, unbroken columns, and the disappearance of the page number all favour velocity. The result is not that we read less, but that we return less.

## A small experiment in notation

One remedy is mechanical: keep a second surface. A notebook, a margin, a file of quotations — anything that lets the reading leave a trace outside the reading itself. Consider the difference between these three annotations:

| Annotation | What it records | What it enables |
| --- | --- | --- |
| Underline | salience | recognition |
| Marginal note | reaction | recollection |
| Quotation with reference | context | argument |

Only the third can be cited. Only the third can be checked by another reader. The first two are private weather; the third is a public claim.

The point is not that every reading must become a publication. It is that the habit of recording context changes what one notices. Once a passage might have to be quoted, one begins to read it as though someone else were looking over one's shoulder.[^shoulder]

## Formulae and other instruments

Even the humanities borrow instruments. A simple model of attention decay might look like this:

$$
A(t) = A_0 e^{-\lambda t} + c
$$

where $A_0$ is initial attention, $\lambda$ the rate of decay, and $c$ a baseline maintained by habit. The model is crude, but it has the virtue of making an assumption visible. Writing the assumption down is itself a form of slow reading.

The same is true of code. A short script that extracts every quoted passage from a set of texts does not replace interpretation; it makes the corpus available to interpretation in a different form:

```python
import re

QUOTE = re.compile(r"“(.+?)”", re.S)

def quotations(text: str) -> list[str]:
    return [q.strip() for q in QUOTE.findall(text)]
```

The scholar still has to decide what counts as a quotation, which editions to use, and what the result means. The instrument merely holds the text still.

## Against frictionlessness

The fashionable word is *frictionless*. But some friction is load-bearing. The page number, the footnote, the index, the shelf mark: each is a small obstacle that also records a location. Remove the obstacle and you remove the location with it.

This is why a reading environment should be designed to be *returned to*, not merely passed through. A table of contents that survives the scroll. A citation that remains visible. A margin wide enough to write in. None of these are nostalgic; they are functional.

---

Reading slowly, then, is less a matter of will than of architecture. Build a desk that expects return, and return becomes easier. The rest is practice.

[^desk]: On the material history of the scholarly desk, see the general literature on reading practices and book history. This footnote is a sample.
[^shoulder]: The metaphor is borrowed from the common experience of preparing a text for quotation; it is not attributed to a specific source here.
