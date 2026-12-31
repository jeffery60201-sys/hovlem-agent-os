# Manufacturing workflow cases

[繁體中文](README.zh-TW.md) · [Supplier quote case](../case/README.md) · [Agent OS](../README.md)

A buyer keeps the same part number and changes the center hole. Can estimating reuse an older quote? What must inspection check, and which documents should the order desk trust?

![P-20 plate with a larger bore and tighter tolerance in revision B](revisions.svg)

Try [a failed inspection](https://jeffery60201-sys.github.io/hovlem-agent-os/industrial/#2-2) or [swapped order quantities](https://jeffery60201-sys.github.io/hovlem-agent-os/industrial/#3-2). **複製情境連結** copies the public URL for the last preset. Custom readings and search terms stay out of the link. The downloaded review note includes your current entries.

Download the repository, extract it and open [industrial/index.html](index.html). The Traditional Chinese demo runs offline. Each tab has three scenarios and a downloadable review note. All data is fictional. The two 500-unit requests illustrate separate transactions.

| Work area | Try this | Expected result |
| --- | --- | --- |
| [Revision review](drawing.js) | Change the hole from 10 ±0.10 to 12 ±0.05 mm or omit the material | Flag changes for re-estimation. Ask for missing data instead of inheriting a previous value. |
| [Inspection](inspect.js) | Type 12.05, 12.0501 or a blank value for feature 01 | Identify the boundary, the excess and the missing reading separately. |
| [Order intake](order.js) | Keep the total at 500 but shift 20 units from P-21 to P-20 | Show both line discrepancies and the $6 difference. Also block a duplicate PO. |
| [Procedure lookup](knowledge.js) | Select current, superseded or unsupported queries | Display a current clause, request a revision check or state that evidence is missing. |

The prototype uses structured sample fields, nominal dimensional comparisons and a small keyword index. It does not parse uploaded drawings, run a model, authorize production or write to an ERP. In a pilot, I would track obsolete quotes accepted, valid records blocked, time to resolve an exception and repeat usage. No customer impact is claimed.

From the root folder, run `node --test` with Node.js 24 or later. The full suite includes 29 automated checks for the manufacturing modules.
