# Low-Water Crop & Sowing Planner + MoistMap AI

One app with every feature from both:

**From the Sowing Planner (Nagpur, PS-02)**
- Planner: three rainfall scenarios (Normal onset, Delayed onset, Deficit rainfall), crop options with sowing windows, status filter and sort, shortlist of options to compare, contingency steps.
- Crop Library: add, edit, duplicate and delete crops, with sowing windows, soil suitability, scenarios, sources and evidence status.
- Scenarios: district baseline, scenario name and description, rainfall and onset triggers, editable contingency steps.
- Expert validation: checklist, expert name, organisation, date, comments and confirmation. A plan is confirmed only when at least two options are shortlisted and the checklist is complete. Changing steps or crops sends the plan back for validation.
- Report: one-page plan summary, print or save as PDF, export and import JSON, export CSV, reset to seed data.
- About: data sources, limitations, implementation plan, SDG contribution, ethics note.

**From MoistMap AI**
- Soil check: GPS location, camera capture, on-device image statistics, and a soil analysis from your Dify agent.
- The planner's current scenario, soil type, onset, rainfall and shortlist are sent with each analysis, so the agent sees the planning context.
- The latest soil result appears in the Report.

## New in this version
- **Languages:** English, मराठी (Marathi) and हिन्दी (Hindi). Use the buttons at the top right. The soil analysis is also written in the chosen language.
- **Light and dark mode:** the moon/sun button at the top right. The app starts in your computer's theme and remembers your choice.

## Run on Windows
1. Install Node.js LTS (18 or newer) from https://nodejs.org.
2. Put your Dify settings in `.env` (see below).
3. Double-click `run-planner.bat`. The first run installs packages.
4. Open http://localhost:5173 (the address the launcher prints).

## Configuration
Copy `.env.example` to `.env` and set:
- `DIFY_API_KEY`: your Dify app API key (starts with `app-`).
- `DIFY_BASE_URL`: `https://api.dify.ai/v1` for Dify Cloud, or your self-hosted `/v1` URL.
- `PORT`: defaults to 5173.

If you already have the MoistMap `.env`, copy it here. Keep it private and never commit it.

### "Dify key not set" or "DIFY_API_KEY is missing"
- The file must be named exactly `.env`. Windows hides file extensions, so a file saved as `.env.txt` or `.evm` is not read. (`.env.txt` is accepted as a fallback, but renaming it to `.env` is better.)
- The file must sit in the same folder as `run-planner.bat` and `package.json`.
- The line must read `DIFY_API_KEY=app-...` with your real key, not the placeholder `your-dify-app-key-here`.
- The launcher window shows which settings file was loaded. Restart `run-planner.bat` after any change.

## Notes
- Planner data is saved in this browser only (localStorage). Use Report → Export JSON to back it up or move it to another computer.
- Camera and GPS need permission. Use localhost on this PC. To test on a phone, serve the page over HTTPS (for example with a tunnel such as ngrok).
- Image statistics describe the photo only. They are not a soil moisture measurement.
- This is screening support. A local expert (for example KVK Nagpur) must confirm any plan before acting on it.
