FROM node:20-alpine

# Set working directory
WORKDIR /app

# Ensure security updates and curl/wget available
RUN apk update && apk upgrade && apk add --no-cache wget

# Copy package descriptors
COPY package*.json ./

# Install production dependencies only
RUN npm install --omit=dev

# Copy application code
COPY . .

# Ensure uploads directory exists and is owned by node user
RUN mkdir -p uploads && chown -R node:node /app

# Run as unprivileged user
USER node

# Expose API port
EXPOSE 5000

# Container vitality probe
HEALTHCHECK --interval=20s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://localhost:5000/health || exit 1

# Start production server
CMD ["node", "src/server.js"]
