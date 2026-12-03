# AI Prompts

I used Claude (Anthropic's AI assistant) as a pair-programming partner. Most of the code in this repository was drafted by Claude. My role was to set the scope and pace, run every step myself, test the results, debug failures, and learn the key rules well enough to explain them. Prompts are grouped by purpose and listed roughly in the order I used them. Where the first answer was wrong or unusable, I say so and describe what I did.

## 1. Planning

- **What I asked:** For a plan to build the whole brief with the MERN stack, so I could judge the design first. (Prompt: "First tell me how I should approach to make this project in a day.")
- **Why:** The brief says the reasoning is what is assessed, so I wanted the data model and risks settled before coding.
- **What came back:** A data model, a build order, a risk list and a list of things to cut.
- **What I kept:** Assignments stored as separate rows (many-to-many), "running late" computed at request time, and no stretch features.
- **What I changed:** The plan assumed one day. Ten requirements need more, so I told it: "I have to submit all 10 requirements and a good project, so don't hurry." We then worked in stages over several sessions.

## 2. Building the server, stage by stage

- **What I asked:** Mostly "next" after confirming each stage worked, plus specific requests such as "give me the code for seed.js.
- **Stages:** models and login, jobs and parts, assignment and status rules, job list, bulk assign and CSV, dashboard and alerts.
- **What I did:** I pasted each file after assessing, ran the PowerShell test commands, and moved on only when the output matched.
- **What I verified myself:**
  - A job at 10:30 was refused for a technician already booked 10:00 to 11:00, and a job at 11:00 was accepted (back-to-back is allowed).
  - A technician got 403 on dispatcher-only actions and 404 on a job that was not theirs.
  - A bulk run of four jobs gave 2 assigned and 2 refused, each with a reason.
- **What I studied:** The overlap rule (`startA < endB && endA > startB`), why a dismissed alert stores the `endAt` it applied to, and why technicians get 404 instead of 403.

## 3. Problems and how I fixed them

### 3.1 Git push failed (placeholder and wrong folder)
- **Problem 1:** "no upstream branch". The remote URL still had the placeholder `YOUR-USERNAME` from the instructions.
- **Fix 1:** Set the remote to my real username and used `git push -u origin main`.
- **Problem 2:** A `cd ..` moved me out of the project, and git used a stray repository in my home folder ("index.lock exists").
- **Fix 2:** Returned to the project folder and committed from there.

### 3.2 White screen in the browser
- **Problem:** The page was blank. The Console showed a 404 for a file in `src/components`.
- **Fix:** Checked the file names and folder against the imports and restarted the client.

### 3.3 Render deployment failed (file name casing)
- **Problem:** Render crashed with "Cannot find module .../routes/users.js", then the same for `middleware/errorHandler.js`.
- **Cause:** Git stored some names with different capital letters than the imports. Windows ignores case, but Render runs Linux, which does not. My earlier rename had only changed how Windows showed the name.
- **Fix:** Listed files with `git ls-files`, renamed each wrong one with a two-step `git mv` (temporary name, then correct name), pushed, and the server started.
- **Lesson:** Check file name casing against imports before deploying to Linux.

## 4. Documentation

- **What I asked:** To add the rejected alternatives and one reversed decision. 
- **What I did:** Compared each document with my actual models and routes. I rewrote the reversed-decision section so it matches what really happened in my project.

## 5. What I would do differently

- Ask for smaller steps from the start instead of one large block of code.
- Check file name casing and environment settings before deploying, not after.
- Add automated tests for the overlap rule, the status transitions and the alert-return rule.
- Ask for an independent code review of the assignment and lifecycle services before submitting.