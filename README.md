# ThekedarBolo

A voice-first attendance and wage-tracking prototype for small contractors in India.

## Prototype features

- Add workers and set an hourly wage rate for each worker.
- Record one attendance entry per worker per date, using voice or typed commands.
- Confirm voice-parsed entries before they are saved.
- Calculate earnings from hours × hourly rate.
- Record advances and payments against an individual worker.
- Ask for a worker's earned wages, advances, payments and current balance.
- View a Monday–Sunday weekly summary and read it aloud.
- Export the local records as JSON.

## Run with Docker (required Round 2 setup)

Install Docker Desktop or Docker Engine with the Compose plugin. From this folder, run:

```bash
docker compose up --build
```

Open [http://localhost:3000](http://localhost:3000). Stop the app with `Ctrl+C`, or run `docker compose down` in another terminal.

The Compose file maps host port `3000` to the Nginx container's port `80`. The app's main screen is served at `/`.

## Run without Docker

You can open `index.html` in a recent browser for basic testing. For best results, serve this folder over localhost with a static web server. Microphone access is browser-dependent and generally requires HTTPS or localhost.

## Voice command examples

Use the names that exist in your Workers list. The basic command parser currently understands English command patterns such as:

- `Raju, Suresh, Mahesh, 8 hours today`
- `How much do I owe Raju?`
- `Give Raju 500 rupees advance`
- `Paid Raju 500 rupees`

Attendance, advances and payments show a confirmation step before saving. For attendance, an existing entry for the same worker and date is updated rather than duplicated.

The voice language menu offers locale choices, but the current command parser is English-pattern based. Recognition quality depends on browser, device, connection and selected locale. Typed commands are provided as a fallback. Do not present regional-language command parsing as complete until it has been implemented and tested.

## Data and limitations

- Records are stored in this browser's `localStorage` on this device. They are not synchronized to other devices or users.
- This is a demo prototype, not a production payroll, accounting or worker identity system.
- Back up records with **Export records (JSON)** before clearing browser data.
- Wage balances are calculated as all recorded earnings minus all recorded advances and payments. The weekly summary shows only records dated within the selected Monday–Sunday week.
- Deleting a worker also deletes that worker's associated records from this browser.
- The sample workers and attendance are demonstration data. Edit or delete them before using real records.
- No external API key is required. Speech recognition support varies by browser; typed commands always remain available.

## Main files

- `index.html` — application layout
- `styles.css` — responsive interface
- `app.js` — local data, command parsing, wage calculations and UI behavior
- `Dockerfile`, `docker-compose.yml`, `nginx.conf` — container setup
- `.env.example` — placeholder environment configuration

## Suggested tests before a demo

1. Add a worker with a known hourly rate.
2. Record attendance for 8 hours and confirm the total.
3. Ask for that worker's balance.
4. Record an advance and check that the balance decreases.
5. Record a payment and check that the balance decreases again.
6. Select the relevant week and verify the weekly totals.
7. Refresh the browser and verify local records remain.
8. Test the Docker build and confirm `http://localhost:3000` opens the app.
