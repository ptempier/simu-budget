# ======================================================================
#  Simu-Budget — image de production (site statique servi par nginx)
#  Les tests de non-régression tournent PENDANT le build :
#  si un test échoue, l'image n'est pas produite.
#  Rien ne tourne en root, sauf l'installation de npm (globale) au build.
# ======================================================================

# ── Dépendances ───────────────────────────────────────────────────────
FROM node:26-alpine AS deps
# npm livré avec Node 26 : 11.x ; on prend la dernière version (compatible Node >= 26). Installation globale : root.
RUN npm install -g npm@12.2.3 --no-audit --no-fund && mkdir /app && chown node:node /app
USER node
WORKDIR /app
COPY --chown=node:node package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

# ── Typecheck + tests ─────────────────────────────────────────────────
FROM deps AS test
COPY --chown=node:node . .
RUN npm run typecheck && npm test

# ── Build du front ────────────────────────────────────────────────────
FROM test AS build
RUN npm run build

# ── Runtime : nginx sans root, sur le port 8080 ───────────────────────
FROM nginx:alpine
RUN sed -i -e '/^user /d' -e 's|^pid .*|pid /tmp/nginx.pid;|' /etc/nginx/nginx.conf \
 && chown -R nginx:nginx /var/cache/nginx
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
USER nginx
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s CMD wget -qO- http://127.0.0.1:8080/ >/dev/null || exit 1
