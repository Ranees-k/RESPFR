# Meridian web

React dashboard for Meridian. It talks to the API with relative `/api` and `/socket.io` paths. In development, Vite proxies those to the API on port 4178, so the browser stays on one origin.

## Run

Start the API project first, then:

```bash
npm install
npm run dev
```

The UI is at port 5281. Sign in with a sample user ID:

| User ID | Password | Sees |
| --- | --- | --- |
| `owner` | `meridian` | Every workspace and every customer. Admin names the people and bookable roles for a new workspace. |
| `abc.manager` | `clinic123` | ABC Dental Clinic only |
| `abc.reception` | `clinic123` | ABC Dental Clinic only |

```bash
npm run build
npm run preview
```

`src/shared` is a copy of the API project's shared schemas and industry labels. Keep the two copies in step when those contracts change.

Adding or editing a doctor, room, or trainer collects a description, weekly timing, several breaks in one day, leave dates, and other details a customer might ask, along with the name, services, prices, and extra fields. A blank timing day follows the business hours. The desk agent and the voice receptionist read that record. The desk agent books, reschedules, and cancels, and hands the chat to a staff member when it cannot finish.

Voice receptionist is at `/voice`. The API holds `GEMINI_API_KEY` and speaks through Gemini Live. Optional API settings are `GEMINI_LIVE_MODEL` (default `gemini-4-live`) and `GEMINI_LIVE_VOICE` (default `Kore`).
