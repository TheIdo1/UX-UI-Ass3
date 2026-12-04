# DonkFashion — Returns Center Implementation Prompt

Continue an existing university UX/UI project in the supplied repository. Your task is to develop the desktop interface for the returns-center employee and connect it to the working mobile customer flow. Make the primary journeys usable without assistance, apply all ten of Nielsen's usability heuristics, and keep the two interfaces synchronized. The project documentation is in English or Hebrew. The product interface should use **Hebrew and right-to-left layout**.

## Project and research

DonkFashion is a fictional fashion store. The two main personas are a customer processing an online purchase return on a phone and an employee receiving, inspecting, and processing returns at a desktop workstation.

- Assignment 1 used two interviews and self-reported experiences. The customer wanted to understand the cost, time, and effort before committing, complete the process independently, and know what was happening during the wait. The retailer described checking refunds twice to avoid mistakes and the difficulty of correcting a completed refund. Difficulty identifying repeated return patterns also came up.
- The four Assignment 2 scenarios cover a size exchange by courier, an in-person drop-off with a refund, a dispute about responsibility and delivery fees, and a delayed return followed by a refund correction. The prototype adapts the in-person scenario to store drop-off. Manual delay handling already exists. Responsibility disputes and linked refund corrections are possible extensions.
- The three product decisions are to show costs and expected outcomes before commitment, share progress between the customer and the employee, and show a refund breakdown for verification before execution. The research motivates these decisions. It does not provide usability-test results.
- The YGR prototype is a benchmark for switching between roles and seeing one role's action reflected in the other interface. Terminal X is a benchmark for familiar order, return, and exchange terminology. [YGR dual view](https://yaarong.github.io/ygr-prototype/#both) · [Terminal X returns and exchanges](https://www.terminalx.com/help-returns)

## Start from the current implementation

Read the existing [project context](AGENTS.MD) and inspect the React/Vite code before making changes. Use [workerDemo.jsx](src/workerDemo.jsx) as the starting point for the employee interface. [App.jsx](src/App.jsx) owns the shared return records and navigation. [rules.js](src/rules.js) holds eligibility, pickup, cancellation, and refund logic. [data.js](src/data.js) holds the demo catalog, orders, and policy. [returnFlow.jsx](src/returnFlow.jsx) and [returnStatus.jsx](src/returnStatus.jsx) are the customer journey and tracking.

- The customer can start from an order card or from a general return entry point. A single request can contain multiple items from multiple orders, mixing refunds and size exchanges. The flow includes item selection, per-item reasons and outcomes, delivery, a read-only review, explicit confirmation, and tracking. The return list has a fixed create button and a policy dialog.
- The employee demo already has a queue, request selection, lookup by return number, handoff and intake actions, one confirmation checkbox for the whole inspection, manual delay marking, and refund or exchange completion. The prototype already reflects these changes in the customer's tracking screen.
- Use `npm run dev` to run the prototype, `npm run check` to check the business rules, and `npm run build` to verify the production build. The routes `#customer`, `#worker`, and `#both` show the customer, employee, and dual views. Shared state is in the current browser tab and resets on refresh. Use the same tab for the dual-view demonstration, and prepare a case in that tab for a standalone employee test.

## Business rules to preserve

- Check eligibility per item through the end of day 14 after its delivery date in Israel. Use an item-specific delivery date when available. Explain when an item is ineligible or already in a return request.
- Keep one return ID for the entire request and preserve the source order on each line. The store drop-off review and tracking screens show a Code 128 barcode and a human-readable ID such as `R-5101`. An employee can look up the request after the customer confirms it. Keep lookup by full ID or digits, including Enter submission for a keyboard-style scanner. Barcode decoding has been verified in software.
- Support store drop-off and home courier pickup. Store drop-off is free. Courier pickup costs ₪35 once per request, waived when a return reason is the store's responsibility. The customer's exchange item is handed over at the store or during the same courier visit. Postal delivery was removed from this prototype.
- The customer sees a running refund estimate starting at item selection. Until the customer makes explicit choices, it assumes a refund for each unassigned item and free store drop-off for delivery. These are calculation assumptions only. For a paid courier, distribute its deduction proportionally across the refundable amounts of the original orders. When there is no refund to deduct from, such as an exchange-only request, use simulated payment. Refunds go to the original payment method for each order, with an estimated three business days after intake.
- Allow customer cancellation until the items are picked up or handed over. Keep the canceled entry in the customer's history and release eligible items for a new request. Lock pickup rescheduling from the start of the calendar day before pickup. Treat cancellation and rescheduling as separate rules.

## What to build on the employee side

1. **Queue and lookup.** Keep a visible desktop queue beside the selected request. Make the request ID, current stage, delivery method, and relevant timing easy to scan. Handle empty queues, unmatched searches, and canceled requests. Preserve both scanner and manual entry. Use filtering or prioritization where it helps the employee identify the next case.
2. **Handoff and intake.** Distinguish the physical pickup or store handoff from intake. Show the expected items and original orders before recording receipt. The employee should be able to tell what was received and what still needs attention. Keep a canceled request from advancing.
3. **Item inspection.** Replace the single inspection checkbox with an understandable per-item workflow. Show the product and size, original order, customer-selected reason, and whether the request is for a refund or exchange. Record the inspection result and give actionable feedback when something blocks progress. For a missing or mismatched item, define how the request can proceed and what the customer should see before implementing that exception.
4. **Refund review and completion.** Before the simulated refund, show the customer, source orders, original payment destinations, gross amounts, deductions, and net amounts. Give the employee a chance to return to inspection and check the totals. Prevent repeated confirmation from issuing another refund. A mixed request must clearly distinguish an exchange that has already been handed over from a refund still in progress.
5. **Delay and recovery.** Make delayed requests easy to find. Show the updated expectation in the customer view and make it clear how the case returns to normal processing. A 24-hour escalation and a correction linked to an original refund were Assignment 2 concepts. They can follow once the core flow works. If implemented, define the escalation start event and the outcome of a correction in both interfaces.

**Synchronization is a functional requirement.** Both interfaces should read and update the same request and item records through the existing app state. A newly confirmed return should enter the employee queue, and pickup, handoff, intake, inspection, delay, completion, and cancellation should be reflected in the relevant customer view. Use customer-facing wording for customer updates. Verify the journey in `#both` without reloading or copying data between interfaces.

## Apply all ten of Nielsen's heuristics

Use these points as implementation and review criteria. [Nielsen Norman Group — the ten usability heuristics](https://www.nngroup.com/articles/ten-usability-heuristics/)

| # | Heuristic | Existing example and employee-side requirement |
|---|---|---|
| 1 | Visibility of system status | The customer sees steps, a live estimate, and tracking. Show each case's current state and next action in the employee queue and detail screen. Make successful actions visible in both views. |
| 2 | Match between system and real world | The customer sees familiar store, courier, size, and refund terms. Use operational language that distinguishes handoff, receipt, inspection, exchange, and refund. |
| 3 | User control and freedom | Customer drafts retain choices during back navigation, and eligible requests can be canceled. Let the employee back out of the review and revise an inspection before committing. |
| 4 | Consistency and standards | The customer screens share navigation, action styles, and status language. Use the same return ID, stage names, currency formatting, and meaning of status colors across views. |
| 5 | Error prevention | Eligibility rules and confirmation screens protect the customer flow. Require the appropriate prior stage and inspection results before an employee can approve a refund. Show order and payment details before confirmation. |
| 6 | Recognition rather than recall | The customer sees product images, order references, and the text below the barcode. Put the product, order, reason, and requested outcome together during intake and inspection. |
| 7 | Flexibility and efficiency of use | The customer can start from several entry points. Let the employee scan, type, press Enter, or select from the queue. Consider status filters for frequent work. |
| 8 | Aesthetic and minimalist design | Delivery selection and final review have distinct visual treatments. Use a clear desktop hierarchy and show the decisions, evidence, and primary action relevant to the current stage. |
| 9 | Error recognition, diagnosis, and recovery | The customer sees why a choice is blocked, and the employee demo reports unmatched searches. Help the employee recover from unreadable scans, unmatched IDs, or missing items with specific next steps. |
| 10 | Help and documentation | The customer can open the return policy and see delivery instructions in context. Add brief in-context guidance where employees need it, such as what to enter if scanning fails. |

## Assignment 3 and acceptance criteria

Assignment 3 requires a working prototype for both personas, at the device sizes used in each role. Use credible, varied demo content and explain how the screens follow the earlier research and scenarios. Core tasks should work through actual input and navigation. Simulated scanning, processing, and payment are sufficient for the prototype. A production back end is outside the assignment's requirements.

- **Deliverables.** Provide a working link for both interfaces and a PDF with static screens, benchmarks, and a rationale for the visual design of each interface. The [draft submission PDF](submission/DonkFashion-Ass3.pdf) is a starting point. Update the relevant screens and rationale after implementation.
- **Evaluation.** The team conducts a heuristic evaluation using all ten principles and separately runs usability sessions with at least four participants, at least two per persona. Prepare tasks, record the sessions, summarize observations, and refer recommendations back to numbered findings in square brackets. Report technical checks separately from observations gathered with participants.
- **End-to-end happy path.** The customer returns sneakers for a size exchange and jeans from another order for a refund, choosing store drop-off. One return ID opens one employee case. The employee records handoff, intake, and inspection and verifies the ₪239 refund on the jeans' original payment method. The customer sees the replacement handoff and eventual refund in that same request.
- **Recovery path.** Try an unmatched number, find the correct case by typing its barcode number, and mark the case delayed. Verify the customer's updated expectation, then proceed with treatment. Also verify that a request canceled before handoff cannot be processed.
- **Regression checks.** Verify the customer can still complete, track, reschedule, and cancel eligible returns after the employee changes. Run the rule checks and production build. Where browser verification is available, exercise the integrated flow. Report what ran and any remaining verification limits.

Start by inspecting the repository and mapping the existing worker actions to the shared request model. Then implement the employee flow in the existing prototype and verify the two interfaces together. Keep the next implementation focused on the working request lifecycle and record any deliberate assumptions about exceptions or simulated actions.
