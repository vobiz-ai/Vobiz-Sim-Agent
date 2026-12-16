# Vobiz MCP Server in single-account Streamable HTTP mode, for Sim and other cloud agent builders.
# Endpoint: <public base URL>/mcp/<VOBIZ_HTTP_SECRET>   Health: /health
#
#   docker build -t vobiz-sim-mcp .
#   docker run --env-file .env -p 127.0.0.1:3000:3000 vobiz-sim-mcp
FROM node:22-alpine

# Keep in sync with package.json (devDependencies) and the README. Check: npm view @vobiz/mcp version
ARG VOBIZ_MCP_VERSION=1.4.3
RUN npm install --global --ignore-scripts --omit=dev "@vobiz/mcp@${VOBIZ_MCP_VERSION}" \
 && npm cache clean --force

# HOST=0.0.0.0 so the port is reachable from outside the container.
# VOBIZ_ENV=production makes the server refuse to start without VOBIZ_HTTP_SECRET
# (instead of generating a throwaway one).
# VOBIZ_REMOTE_ALLOW_CALLS=false keeps the server read-only over HTTP. Override it only on purpose.
ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=3000 \
    VOBIZ_ENV=production \
    VOBIZ_REMOTE_ALLOW_CALLS=false

USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s CMD wget -qO- http://127.0.0.1:3000/health || exit 1
CMD ["vobiz-mcp", "http"]
