FROM nousresearch/hermes-agent:v0.23.4@sha256:ef0650d523ee1b5ab32c779acabc446d9936869a9932591553688a62bcf0c42f AS base
USER root
RUN npm install --global pnpm@9.0.0 \
 && ln -sf "$(npm prefix -g)/bin/pnpm" /usr/local/bin/pnpm

FROM base AS build
WORKDIR /repo
COPY pnpm-workspace.yaml pnpm-lock.yaml package.json ./
COPY packages/types/package.json ./packages/types/
COPY backend/package.json ./backend/
COPY frontend/package.json ./frontend/
RUN pnpm install --frozen-lockfile --filter backend --filter @evals/types
COPY packages/types ./packages/types
RUN pnpm --filter @evals/types build
WORKDIR /repo/backend
COPY backend/prisma ./prisma
COPY backend .
RUN npm run build

FROM base AS runtime
WORKDIR /repo
COPY --from=build /repo /repo
COPY sample-data /repo/sample-data
COPY scripts /repo/scripts
COPY --chmod=755 scripts/init-evals-runtime.sh /etc/cont-init.d/03-evals-runtime
RUN chmod +x /repo/scripts/*.sh /repo/scripts/*.py \
 && mkdir -p /tmp/evals-runtime /opt/data \
 && chown -R hermes:hermes /repo /tmp/evals-runtime /opt/data
RUN bash /repo/scripts/scaffold-tasks.sh
WORKDIR /repo/backend
ENV HERMES_HOME=/opt/data
CMD ["sh", "-c", "npx prisma db push --skip-generate && node dist/scripts/seed.js && node dist/main.js"]