# PoC design tree: seed branches

The root decisions every PoC must settle. Ask them in grilling rounds, frontier first: a branch is on the frontier once its parent is settled. Each one gets a recommended answer.

1. **Problem**: whose pain, how they cope today, what it costs them.
   - 1.1 **Users**: the one primary user for the PoC. Secondary users are out of scope by default.
   - 1.2 **Job to be done**: the moment they would reach for this.
2. **Hypothesis**: the single riskiest belief the PoC tests (desirability, feasibility, or viability: pick one).
   - 2.1 **Success signal**: what we measure, the threshold, and how we collect it.
   - 2.2 **Kill criteria**: the result that means stop or pivot.
3. **Scope cut**: the thinnest end-to-end path that produces the success signal.
   - 3.1 **Must have**: only what the hypothesis needs.
   - 3.2 **Faked or stubbed**: what we hard-code, mock, or do by hand (Wizard of Oz) instead of building.
   - 3.3 **Out of scope**: listed explicitly, each with its reason.
4. **Constraints**: stack (or "free choice"), deadline, budget, data sources, auth, compliance.
5. **Interface**: CLI, API, web UI, mobile, chat, none. Drives whether phase 3 (design) runs.
6. **Data**: what goes in, what comes out, where it lives, real or synthetic.
7. **Risks**: technical unknowns that could kill feasibility; each becomes a candidate spike ticket.
8. **After the PoC**: throwaway, or the seed of the product? Decides how much quality the code carries.
