# Todo API - Debugging Exercise

A small Express to-do API with JWT authentication. It is **broken**. Your job is to get it
running and make every check pass.

## Setup

```bash
npm install
```

## Commands (use two terminals)

| Terminal | Command | What it does |
|----------|---------|--------------|
| 1 | `npm run server` | Starts the API on http://localhost:3000 with auto-restart (nodemon). Saving a file restarts it. |
| 2 | `npm run check`  | Calls the **running** server and prints how many checks passed/failed, which routes failed and why. |

Any `console.log` you add shows up in terminal 1. While `npm run check` runs, terminal 1 also prints
`--- check: <name> ---` so you can tell which request your logs belong to.

## What the API should do

| Route | Auth | Behaviour |
|-------|------|-----------|
| `POST /auth/login` `{username, password}` | no | `200 {token, user}`; `400` bad/missing fields; `401` wrong credentials |
| `GET /auth/me` | yes | the logged-in user |
| `GET /todos` | yes | only the caller's todos |
| `POST /todos` `{title, completed?}` | yes | `201`, owned by the caller; `400` on invalid input |
| `GET /todos/:id` | yes | `200`; `404` not found; `403` someone else's todo |
| `PUT /todos/:id` `{title?, completed?}` | yes | `200`; `400` invalid; `404`; `403` someone else's todo |
| `DELETE /todos/:id` | yes | `204`; `404`; `403` someone else's todo |

Missing/invalid/expired token -> `401`.
Todo rules: `title` is a non-empty string after trimming, max 100 chars; `completed` is a boolean.

Dev users (see `users.js`): `alice / password1`, `bob / password2`, `carol / password3`.

## Files

`server.js`, `auth.js`, `users.js`, `todos.js`, `validate.js` - the bugs are in these.
`scripts/check.js` is the test runner; you should not need to change it.

## Goal

`npm run check` reports **0 failed**.
