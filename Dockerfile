FROM oven/bun:1.4
WORKDIR /game
COPY . .
RUN bun install --frozen-lockfile && bun run build:client
ENV PORT=3000
EXPOSE 3000
CMD ["bun", "run", "start"]
