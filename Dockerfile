# Runs the TenkeyBridge MCP server (@tenkeybridge/mcp) over stdio, built from
# the source in this repository.
#
#   docker build -t tenkeybridge-mcp .
#   docker run -i --rm -v tenkeybridge-tokens:/home/node/.tenkeybridge \
#     -e TKB_COMPANY_ID -e TKB_CLIENT_ID -e TKB_CLIENT_SECRET -e TKB_REFRESH_TOKEN \
#     tenkeybridge-mcp
#
# Keep the volume: every token refresh returns a new refresh token, and the
# server stores the latest one there.
FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json tsconfig.base.json ./
COPY packages ./packages
RUN npm ci --no-audit --no-fund \
 && npm run build \
 && npm prune --omit=dev --ignore-scripts --no-audit --no-fund

FROM node:24-alpine
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/packages/client/package.json ./packages/client/package.json
COPY --from=build /app/packages/client/dist ./packages/client/dist
COPY --from=build /app/packages/mcp/package.json ./packages/mcp/package.json
COPY --from=build /app/packages/mcp/dist ./packages/mcp/dist
RUN mkdir -p /home/node/.tenkeybridge && chown node:node /home/node/.tenkeybridge
VOLUME /home/node/.tenkeybridge
USER node
ENTRYPOINT ["node", "packages/mcp/dist/cli.js"]
