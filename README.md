# Arcurate

Monorepo for the Arcurate web and mobile applications.

## Projects

- [`apps/mobile`](apps/mobile/README.md) - Flutter employee self-service app.
- [`apps/web`](apps/web/README.md) - Next.js web app for company administrators and employees.

## Development

Run each app from its project directory so its dependencies and Firebase
configuration are used:

```powershell
cd apps\web
npm install
npm run dev
```

```powershell
cd apps\mobile
flutter pub get
flutter run
```

Each project keeps its own README, dependency files, Firebase configuration,
and project-specific ignore rules. Do not commit local environment files such
as `apps/web/.env.local`.
