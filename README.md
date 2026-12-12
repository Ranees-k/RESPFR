# Meridian web

React dashboard for Meridian. It talks to the API with relative `/api` and `/socket.io` paths. In development, Vite proxies those to the API on port 4178, so the browser stays on one origin.

## Run

Start the API project first, then:

```bash
npm install
npm run dev
```

The UI is at port 5281.

```bash
npm run build
npm run preview
```

`src/shared` is a copy of the API project's shared schemas and industry labels. Keep the two copies in step when those contracts change.
