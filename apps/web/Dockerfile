# Builds the web app and its API into one container for Google Cloud Run.
# deploy/deploy.sh runs this. No secret is used here or stored in the result.

FROM node:22-slim AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

# Packages first: Docker reuses this step until package-lock.json changes.
COPY package.json package-lock.json .npmrc ./
# The cache keeps what was downloaded, so after a dropped connection the next try
# carries on from there. It stays on your computer and out of the container.
RUN --mount=type=cache,target=/root/.npm npm ci --prefer-offline --no-audit --no-fund --fetch-retries=5

COPY . .

# Next.js writes these into the browser code, so they are needed while building.
# They are public: every visitor's browser receives them.
ARG NEXT_PUBLIC_APP_ENV
ARG NEXT_PUBLIC_FIREBASE_API_KEY
ARG NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN
ARG NEXT_PUBLIC_FIREBASE_PROJECT_ID
ARG NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET
ARG NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID
ARG NEXT_PUBLIC_FIREBASE_APP_ID
RUN npm run build

# Start again from a clean image, with only what the server needs.
FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=0.0.0.0 PORT=8080
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
COPY --from=build /app/public ./public
# The one folder the server may write to: it keeps ready-made pages there.
RUN mkdir -p .next/cache && chown node:node .next/cache
# Not the administrator, so a break-in could not change the app's files.
USER node
EXPOSE 8080
CMD ["node", "server.js"]
